import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { detectLuraph, ENGINE_LABELS, type EngineKey } from './detect'
import { formatOutput } from './format'
import type { DeobEvent, DeobResult } from './events'

const VENDOR = path.join(process.cwd(), 'vendor')

const ENGINE_DIR: Record<EngineKey, string> = {
  v14: path.join(VENDOR, 'engines', 'v14'),
  v152: path.join(VENDOR, 'engines', 'v152'),
  v15x: path.join(VENDOR, 'engines', 'v15x'),
}

const ENGINE_TIMEOUT_SECONDS = 150
const ENGINE_KILL_MS = (ENGINE_TIMEOUT_SECONDS + 30) * 1000
const MAX_RESULT_BYTES = 8 * 1024 * 1024
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]/g

type Plan = { engine: EngineKey; traceOnly?: boolean }

type Attempt = {
  text: string
  reorganized: boolean
  functions: number | null
  unlifted: number | null
}

function pythonBinary(): string {
  const vendored = path.join(VENDOR, 'python', 'bin', 'python3')
  if (existsSync(vendored)) return vendored
  return process.env.PYTHON_BIN || 'python3'
}

function engineArgs(plan: Plan, input: string, output: string, plugin?: string): string[] {
  const dir = ENGINE_DIR[plan.engine]
  if (plan.engine === 'v14') {
    const args = [
      path.join(dir, 'deob.py'),
      input,
      '-o',
      output,
      '--trace-fallback',
      '--timeout',
      String(ENGINE_TIMEOUT_SECONDS),
    ]
    if (plugin) args.push('--obfuscator', plugin)
    if (plan.traceOnly) args.push('--no-devirt')
    return args
  }
  const args = [path.join(dir, 'deob.js'), input, '-o', output, '--timeout', String(ENGINE_TIMEOUT_SECONDS)]
  if (plan.traceOnly) args.push('--no-devirt')
  return args
}

function runEngine(opts: {
  plan: Plan
  input: string
  output: string
  workdir: string
  plugin?: string
  onLine: (line: string) => void
}): Promise<{ code: number | null; timedOut: boolean }> {
  const dir = ENGINE_DIR[opts.plan.engine]
  const python = pythonBinary()
  const command = opts.plan.engine === 'v14' ? python : process.execPath
  const args = engineArgs(opts.plan, opts.input, opts.output, opts.plugin)
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PYTHON_BIN: python,
    PYTHONDONTWRITEBYTECODE: '1',
    DEOB_LUAU_MEM_KB: '3145728',
    NO_COLOR: '1',
    HOME: opts.workdir,
    TMPDIR: opts.workdir,
  }

  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let pending = ''
    let timedOut = false

    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, ENGINE_KILL_MS)

    const feed = (chunk: Buffer) => {
      pending += chunk.toString('utf8')
      const parts = pending.split(/\r?\n/)
      pending = parts.pop() ?? ''
      for (const raw of parts) {
        const line = raw.replace(ANSI, '').trimEnd()
        if (line) opts.onLine(line)
      }
    }

    child.stdout.on('data', feed)
    child.stderr.on('data', feed)

    child.on('error', (error) => {
      clearTimeout(timer)
      opts.onLine(`[!] could not start the engine: ${error.message}`)
      resolve({ code: null, timedOut })
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      const rest = pending.replace(ANSI, '').trim()
      if (rest) opts.onLine(rest)
      resolve({ code, timedOut })
    })
  })
}

type PhaseHint = { phase: number; label: string }

function phaseFor(line: string): PhaseHint | null {
  const low = line.toLowerCase()
  if (low.startsWith('[!]') && /(could not start|not found|no usable luau)/.test(low)) return null
  if (/tracing |obfuscator:|detect|processing |layer \d+/.test(low)) {
    return { phase: 0, label: 'Running the protected script in an offline sandbox' }
  }
  if (/anti-tamper|path2d answers|alloc.*fingerprint/.test(low)) {
    return { phase: 0, label: 'Disabling anti-tamper probes and re-running' }
  }
  if (/constants decoded|new constant requests/.test(low)) {
    return { phase: 1, label: 'Decoding lazy constants' }
  }
  if (/devirt round|quick walk|devirtualiz|candidate python|keeping candidate/.test(low)) {
    return { phase: 1, label: 'Lifting virtual-machine functions' }
  }
  if (/alternate root|refusing v14|scaffolding/.test(low)) {
    return { phase: 1, label: 'Scoring captured program roots' }
  }
  if (/^\[\+\]|run status|reorganized|artifact/.test(low) || low.startsWith('[+]')) {
    return { phase: 2, label: 'Writing the recovered source' }
  }
  return null
}

function parseStats(line: string, current: { functions: number | null; unlifted: number | null }) {
  let m = /(\d+)\s+functions,\s+(\d+)\s+unlifted/.exec(line)
  if (m) {
    current.functions = Number(m[1])
    current.unlifted = Number(m[2])
    return
  }
  m = /\((\d+) unlifted blocks?,\s*(\d+) functions\)/.exec(line)
  if (m) {
    current.unlifted = Number(m[1])
    current.functions = Number(m[2])
  }
}

function countStubs(text: string): number {
  const matches = text.match(/error\("devirt:/g)
  return matches ? matches.length : 0
}

/** A lift that only produced runtime stubs (no real statements) is not a result. */
function isStubOnly(raw: string): boolean {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('--'))
  if (lines.length === 0) return true
  if (lines.length > 12) return false
  const real = lines.filter(
    (line) =>
      !/^local\s+function\s+luraph_runtime\d+/.test(line) &&
      !/^return nil$/.test(line) &&
      !/^end\)?$/.test(line) &&
      !/^error\("devirt:/.test(line),
  )
  return real.length === 0
}

function clipToBytes(text: string, maxBytes: number): string {
  const buffer = Buffer.from(text, 'utf8')
  if (buffer.length <= maxBytes) return text
  let end = maxBytes
  while (end > 0 && (buffer[end] & 0xc0) === 0x80) end--
  return buffer.subarray(0, end).toString('utf8')
}

async function fileSize(file: string): Promise<number> {
  try {
    return (await stat(file)).size
  } catch {
    return 0
  }
}

async function readAttempt(outPath: string): Promise<Attempt | null> {
  const reorganizedPath = outPath.replace(/\.lua$/, '') + '.reorganized.lua'
  if ((await fileSize(reorganizedPath)) > 0) {
    return { text: await readFile(reorganizedPath, 'utf8'), reorganized: true, functions: null, unlifted: null }
  }
  if ((await fileSize(outPath)) > 0) {
    return { text: await readFile(outPath, 'utf8'), reorganized: false, functions: null, unlifted: null }
  }
  return null
}

export async function runDeobfuscation(input: {
  filename: string
  bytes: Buffer
  emit: (event: DeobEvent) => void
}): Promise<void> {
  const { emit } = input
  const detection = detectLuraph(input.bytes)

  emit({
    type: 'detect',
    version: detection.versionLabel,
    engine: ENGINE_LABELS[detection.sequence[0]],
    note: detection.note,
  })

  const workdir = await mkdtemp(path.join(os.tmpdir(), 'sttar-'))
  const inputPath = path.join(workdir, 'input.lua')
  await writeFile(inputPath, input.bytes)

  const started = Date.now()
  const queue: Plan[] = detection.sequence.map((engine) => ({ engine }))

  try {
    let attempts = 0
    let lastFailure = ''

    while (queue.length > 0) {
      const plan = queue.shift() as Plan
      attempts++
      const outPath = path.join(workdir, `result-${attempts}.lua`)
      const stats: { functions: number | null; unlifted: number | null } = { functions: null, unlifted: null }
      const attemptLog: string[] = []
      let phase = 0

      emit({
        type: 'stage',
        phase: 0,
        label: plan.traceOnly
          ? 'Lifting recovered nothing usable — capturing a behaviour trace instead'
          : `Running ${ENGINE_LABELS[plan.engine]}`,
        attempt: attempts,
      })

      const run = await runEngine({
        plan,
        input: inputPath,
        output: outPath,
        workdir,
        plugin: plan.engine === 'v14' && !plan.traceOnly ? detection.v14Plugin : undefined,
        onLine: (line) => {
          attemptLog.push(line)
          emit({ type: 'log', line })
          parseStats(line, stats)
          const hint = phaseFor(line)
          if (hint && hint.phase > phase) {
            phase = hint.phase
            emit({ type: 'stage', phase: hint.phase, label: hint.label, attempt: attempts })
          }
        },
      })

      if (run.timedOut) {
        lastFailure = `The ${ENGINE_LABELS[plan.engine]} ran past the ${ENGINE_TIMEOUT_SECONDS}s budget and was stopped.`
        emit({ type: 'log', line: `[!] ${lastFailure}` })
      }

      const attempt = await readAttempt(outPath)
      if (!attempt) {
        if (!lastFailure) {
          lastFailure =
            run.code === 0
              ? 'The engine exited without writing a result file.'
              : `The engine stopped with exit code ${run.code}.`
        }
        emit({ type: 'log', line: `[!] ${lastFailure}` })
        continue
      }

      const traceHeader = /^-- source: /m.test(attempt.text.slice(0, 600))
      const traceSignal = attemptLog.some((line) => /returning behaviou?r trace|falling back to the behaviou?r trace/i.test(line))

      // The v14 devirtualizer sometimes only recovers the unresolved-block stub
      // for a root that turns out to be VM scaffolding. Ask it for the behaviour
      // trace instead of handing back a two-line error.
      if (plan.engine === 'v14' && !plan.traceOnly && !traceHeader && isStubOnly(attempt.text)) {
        const alreadyQueued = queue.some((item) => item.engine === 'v14' && item.traceOnly)
        if (!alreadyQueued) {
          lastFailure =
            'The v14 lifter only recovered an unresolved VM block; the behaviour trace is shown instead.'
          emit({ type: 'log', line: `[!] ${lastFailure}` })
          queue.unshift({ engine: 'v14', traceOnly: true })
          continue
        }
      }

      const trace = plan.traceOnly === true || traceSignal || traceHeader
      const fallback = plan.traceOnly === true || traceSignal
      const rawStubs = countStubs(attempt.text)
      const unlifted = trace ? rawStubs : Math.max(rawStubs, stats.unlifted ?? 0)
      const functions = trace ? null : stats.functions
      const seconds = (Date.now() - started) / 1000

      const meta = {
        versionLabel: detection.versionLabel,
        engineLabel: ENGINE_LABELS[plan.engine],
        functions,
        unlifted,
        seconds,
        attempts,
        trace,
        fallback,
        reorganized: attempt.reorganized,
      }
      const formatted = formatOutput(attempt.text, meta)
      const truncated = Buffer.byteLength(formatted.text, 'utf8') > MAX_RESULT_BYTES
      const text = truncated ? clipToBytes(formatted.text, MAX_RESULT_BYTES) : formatted.text

      const message = trace
        ? fallback
          ? 'The lift produced no usable source, so the engine returned the behaviour trace instead. Review it as diagnostic output.'
          : 'The engine returned a behaviour trace: what the script did, not lifted source. Review it as diagnostic output.'
        : unlifted > 0
          ? `Partial recovery: ${unlifted} unresolved VM block${unlifted === 1 ? '' : 's'} remain. Those lines are tagged "not recovered".`
          : 'Clean lift: every captured VM function was recovered. Review unfamiliar code before running it.'

      const result: DeobResult = {
        text,
        truncated,
        bytes: Buffer.byteLength(attempt.text, 'utf8'),
        lines: formatted.lines,
        seconds,
        functions,
        unlifted,
        partial: trace || unlifted > 0,
        trace,
        fallback,
        reorganized: attempt.reorganized,
        attempts,
        engine: ENGINE_LABELS[plan.engine],
        version: detection.versionLabel,
        message,
      }

      emit({ type: 'stage', phase: 3, label: 'Formatting the result', attempt: attempts })
      emit({ type: 'done', result })
      return
    }

    emit({ type: 'error', message: lastFailure || 'The engine produced no output for this file.' })
  } finally {
    await rm(workdir, { recursive: true, force: true }).catch(() => undefined)
  }
}
