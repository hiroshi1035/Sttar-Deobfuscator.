export type EngineKey = 'v14' | 'v152' | 'v15x'

export type Detection = {
  /** Human label for the detected generation, e.g. "Luraph v15.1" */
  versionLabel: string
  /** Engines to try, in order. The first one that produces a usable result wins. */
  sequence: EngineKey[]
  /** Forced obfuscator plugin for the v14 engine (undefined = let the engine detect) */
  v14Plugin?: string
  /** Short explanation of how the version was determined */
  note: string
}

export const ENGINE_LABELS: Record<EngineKey, string> = {
  v14: 'deobf v14.x engine',
  v152: 'v15.2 devirtualizer',
  v15x: 'v15.1 devirtualizer',
}

const HEADER = /This file was protected using Luraph Obfuscator v(\d+(?:\.\d+)?)/i

const V14_PLUGINS: Record<string, string> = {
  '14.7': 'luraph_v14_7',
  '14.8': 'luraph_v14_8',
  '14.9': 'luraph_v14_9',
}

type Shape = 'v15-object' | 'v14-table' | 'v14-init' | 'unknown'

function stripLeadingComments(source: string): string {
  let i = 0
  for (;;) {
    while (i < source.length && /\s/.test(source[i])) i++
    if (source.startsWith('--[[', i)) {
      const end = source.indexOf(']]', i + 4)
      if (end === -1) return source.slice(i)
      i = end + 2
      continue
    }
    if (source.startsWith('--', i)) {
      const end = source.indexOf('\n', i)
      if (end === -1) return ''
      i = end + 1
      continue
    }
    return source.slice(i)
  }
}

function shapeOf(head: string): Shape {
  const body = stripLeadingComments(head)
  if (body.startsWith('return setmetatable({')) return 'v15-object'
  if (body.startsWith('local init = (function(')) return 'v14-init'
  if (body.startsWith('return({')) return 'v14-table'
  if (body.startsWith('return({[')) return 'v15-object'
  return 'unknown'
}

/**
 * Decides which devirtualizer handles an upload. The header comment is the
 * strongest signal; files with the header stripped are matched by the shape of
 * their outer table:
 *   v15.x   `return setmetatable({ [75] = bit32.rrotate, ... })`
 *   v14.x   `return({ name = function(...) ... })` or the `local init = (function` wrapper
 */
export function detectLuraph(bytes: Uint8Array): Detection {
  const head = Buffer.from(bytes.subarray(0, 65536)).toString('latin1')
  const header = HEADER.exec(head)
  const version = header?.[1] ?? null
  const shape = shapeOf(head)

  if (version) {
    if (version.startsWith('14')) {
      const plugin = V14_PLUGINS[version]
      return {
        versionLabel: `Luraph v${version}`,
        sequence: ['v14'],
        v14Plugin: plugin,
        note: `Header declares Luraph v${version}; routed to the v14 devirtualizer.`,
      }
    }
    if (version === '15.2') {
      return {
        versionLabel: 'Luraph v15.2',
        sequence: ['v152', 'v15x'],
        note: 'Header declares Luraph v15.2; routed to the v15.2 devirtualizer.',
      }
    }
    return {
      versionLabel: `Luraph v${version}`,
      sequence: ['v152', 'v15x'],
      note: `Header declares Luraph v${version}; the v15.x devirtualizer handles the v15 family.`,
    }
  }

  if (shape === 'v15-object') {
    return {
      versionLabel: 'Luraph v15.x (headerless)',
      sequence: ['v152', 'v15x'],
      note: 'No version header, but the VM object shape is Luraph v15.x.',
    }
  }
  if (shape === 'v14-table' || shape === 'v14-init') {
    return {
      versionLabel: 'Luraph v14.x (headerless)',
      sequence: ['v14'],
      note: 'No version header, but the VM table shape is Luraph v14.x.',
    }
  }
  return {
    versionLabel: 'Unidentified Luraph format',
    sequence: ['v14'],
    note: 'No Luraph signature found; the engine falls back to a behaviour trace.',
  }
}
