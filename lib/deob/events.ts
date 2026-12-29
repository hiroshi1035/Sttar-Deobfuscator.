export type DeobEvent =
  | { type: 'detect'; version: string; engine: string; note: string }
  | { type: 'stage'; phase: number; label: string; attempt?: number }
  | { type: 'log'; line: string }
  | { type: 'done'; result: DeobResult }
  | { type: 'error'; message: string }

export type DeobResult = {
  /** Formatted output, ready to download as .txt */
  text: string
  /** true when the output was cut to fit the response cap */
  truncated: boolean
  bytes: number
  lines: number
  seconds: number
  functions: number | null
  unlifted: number
  partial: boolean
  /** output is a behaviour trace, not a lifted program */
  trace: boolean
  /** the lift produced nothing usable, so a trace was returned instead */
  fallback: boolean
  reorganized: boolean
  attempts: number
  engine: string
  version: string
  message: string
}

export const STAGE_LABELS = [
  'Detect & capture',
  'Lift the virtual machine',
  'Write recovered source',
  'Format output',
] as const
