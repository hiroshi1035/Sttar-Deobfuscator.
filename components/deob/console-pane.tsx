'use client'

import { useEffect, useRef } from 'react'

export type LogLine = { t: number; text: string }

function toneFor(text: string): string {
  if (text.startsWith('[!]')) return 'text-danger'
  if (text.startsWith('[+]')) return 'text-accent'
  if (text.startsWith('[*]')) return 'text-foreground/85'
  return 'text-muted'
}

export function ConsolePane({ logs, busy }: { logs: LogLine[]; busy: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [logs])

  return (
    <section className="flex min-h-0 flex-1 flex-col border border-line bg-surface" aria-labelledby="console-heading">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 id="console-heading" className="font-mono text-[11px] uppercase tracking-[0.2em]">
          03 · Engine log
        </h2>
        <span className="font-mono text-[11px] tabular-nums text-muted">
          {logs.length > 0 ? `${logs.length} lines` : busy ? 'connecting' : 'idle'}
        </span>
      </div>

      <div
        ref={scroller}
        className="scroll-thin h-[300px] overflow-y-auto bg-background px-4 py-3 font-mono text-[11.5px] leading-[1.65] lg:h-[340px]"
        role="log"
        aria-label="Engine output"
        aria-live="off"
      >
        {logs.length === 0 ? (
          <p className="text-muted">
            {busy ? 'Starting the engine…' : 'The devirtualizer prints its own progress here once you run a file.'}
          </p>
        ) : (
          logs.map((entry, index) => (
            <div key={index} className="flex gap-3">
              <span className="w-10 shrink-0 select-none text-right tabular-nums text-muted/60">
                {entry.t.toFixed(1)}s
              </span>
              <span className={`min-w-0 whitespace-pre-wrap break-words ${toneFor(entry.text)}`}>{entry.text}</span>
            </div>
          ))
        )}
      </div>
    </section>
  )
}
