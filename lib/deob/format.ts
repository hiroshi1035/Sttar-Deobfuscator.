const STUB_RE = /error\("devirt:/
const STUB_MARKER = ' -- [!] not recovered'

export type OutputMeta = {
  versionLabel: string
  engineLabel: string
  functions: number | null
  unlifted: number
  seconds: number
  attempts: number
  trace: boolean
  fallback: boolean
  reorganized: boolean
}

export type FormattedOutput = {
  text: string
  lines: number
  stubs: number
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function header(meta: OutputMeta, lines: number, stubs: number, bytes: number): string[] {
  const rule = '='.repeat(74)
  const facts = [
    meta.functions != null ? `${meta.functions} functions` : null,
    stubs === 0 ? '0 unresolved blocks' : `${stubs} unresolved block${stubs === 1 ? '' : 's'}`,
    `${lines.toLocaleString('en-US')} lines`,
    formatBytes(bytes),
    `${meta.seconds.toFixed(1)}s`,
    `attempt ${meta.attempts}`,
  ].filter(Boolean)

  const out = [
    `-- ${rule}`,
    `-- STTAR DEOBFUSCATOR  |  ${meta.versionLabel}  |  ${meta.engineLabel}`,
    `-- ${facts.join('  |  ')}`,
  ]

  if (meta.fallback) {
    out.push('-- [!] the lift recovered nothing usable; this is the engine behaviour trace')
  } else if (meta.trace) {
    out.push('-- [!] behaviour trace only: the VM bytecode was not lifted back to source')
  } else if (stubs > 0) {
    out.push('-- [!] partial recovery: lines tagged "not recovered" are unresolved VM states')
  } else {
    out.push('-- every captured VM function lifted cleanly')
  }
  if (meta.reorganized) out.push('-- layout: function index + bannered sections')
  out.push(`-- ${rule}`, '')
  return out
}

/** Placeholder the v14 trace tidy step leaves where it discarded the body. */
const TIDY_PLACEHOLDER = /^removed at so its gonna be shit osrry!?$/i

/**
 * Normalises an engine result: adds the attribution header, tags unresolved VM
 * blocks, and reports what was found so the UI never has to guess.
 */
export function formatOutput(raw: string, meta: OutputMeta): FormattedOutput {
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/\s+$/, '')
  const source = normalized.split('\n')

  let stubs = 0
  const tagged: string[] = []
  for (const line of source) {
    const trimmed = line.replace(/[ \t]+$/, '')
    if (TIDY_PLACEHOLDER.test(trimmed.trim())) continue
    if (STUB_RE.test(trimmed)) {
      stubs++
      tagged.push(trimmed.includes('[!] not recovered') ? trimmed : trimmed + STUB_MARKER)
      continue
    }
    // collapse runs of blank lines left behind by stripped engine noise
    if (!trimmed && tagged.length >= 2 && !tagged[tagged.length - 1] && !tagged[tagged.length - 2]) continue
    tagged.push(trimmed)
  }
  while (tagged.length > 0 && tagged[tagged.length - 1] === '') tagged.pop()

  const bytes = Buffer.byteLength(tagged.join('\n'), 'utf8')
  const head = header(meta, tagged.length, stubs, bytes)
  const text = [...head, ...tagged].join('\n') + '\n'

  return { text, lines: tagged.length, stubs }
}
