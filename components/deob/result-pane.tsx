'use client'

import { useMemo, useState } from 'react'

import type { DeobResult } from '@/lib/deob/events'

const PREVIEW_LIMIT = 1400

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

type Props = {
  result: DeobResult | null
  busy: boolean
  error: string | null
}

export function ResultPane({ result, busy, error }: Props) {
  const [copied, setCopied] = useState(false)

  const preview = useMemo(() => {
    if (!result) return null
    const all = result.text.split('\n')
    if (all.length > 1 && all[all.length - 1] === '') all.pop()
    const visible = all.slice(0, PREVIEW_LIMIT)
    return { visible, total: all.length, hidden: Math.max(0, all.length - visible.length) }
  }, [result])

  function download() {
    if (!result) return
    const blob = new Blob([result.text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'Sttar-Deobfuscated.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      className="flex h-full min-h-[420px] flex-col border border-line bg-surface lg:min-h-[640px]"
      aria-labelledby="result-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 id="result-heading" className="font-mono text-[11px] uppercase tracking-[0.2em]">
          04 · Recovered source
        </h2>
        {result ? (
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-muted">
            {result.functions != null ? <li>{`${result.functions} functions`}</li> : null}
            <li className={result.unlifted > 0 ? 'text-accent' : undefined}>
              {`${result.unlifted} unresolved`}
            </li>
            <li>{formatBytes(result.bytes)}</li>
            <li>{`${result.seconds.toFixed(1)}s`}</li>
          </ul>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-danger">Analysis stopped</p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">{error}</p>
        </div>
      ) : result && preview ? (
        <>
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-md text-[13px] leading-relaxed text-muted">{result.message}</p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={copy}
                className="border border-line px-3 py-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={download}
                className="bg-accent px-3.5 py-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-accent-ink transition-colors hover:bg-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Download .txt ↓
              </button>
            </div>
          </div>

          <div className="scroll-thin min-h-0 flex-1 overflow-auto bg-background">
            <div className="w-max min-w-full py-3 font-mono text-[11.5px] leading-[1.6]">
              {preview.visible.map((line, index) => {
                const stub = line.includes('[!] not recovered')
                const comment = line.trimStart().startsWith('--')
                return (
                  <div key={index} className={`flex px-4 ${stub ? 'bg-accent/10' : ''}`}>
                    <span className="w-12 shrink-0 select-none pr-4 text-right tabular-nums text-muted/60">
                      {index + 1}
                    </span>
                    <span
                      className={`whitespace-pre ${
                        stub ? 'text-accent' : comment ? 'text-muted' : 'text-foreground/90'
                      }`}
                    >
                      {line || ' '}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {preview.hidden > 0 ? (
            <p className="border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-muted">
              {`Preview shows the first ${preview.visible.length.toLocaleString('en-US')} of ${preview.total.toLocaleString('en-US')} lines — download the .txt for the full file.`}
            </p>
          ) : null}
        </>
      ) : busy ? (
        <div className="flex flex-1 flex-col justify-center gap-3 px-5 py-10" aria-hidden="true">
          {[78, 56, 88, 44, 70, 62].map((width, index) => (
            <div key={index} className="h-2.5 animate-pulse bg-line" style={{ width: `${width}%` }} />
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center px-5 py-12">
          <p className="max-w-sm text-sm leading-relaxed text-muted">
            The recovered source lands here. Upload a script and press{' '}
            <span className="text-foreground">Deobfuscate</span> — the preview keeps line numbers and tags every
            unresolved VM block with{' '}
            <span className="font-mono text-[12px] text-accent">{'-- [!] not recovered'}</span>.
          </p>
        </div>
      )}
    </section>
  )
}
