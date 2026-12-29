'use client'

import { useRef, useState } from 'react'

const MAX_UPLOAD_BYTES = 16 * 1024 * 1024

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

type Props = {
  file: File | null
  busy: boolean
  onSelect: (file: File | null) => void
  onRun: () => void
}

export function UploadCard({ file, busy, onSelect, onRun }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  function accept(candidate: File | null | undefined) {
    if (!candidate) return
    const extension = candidate.name.split('.').pop()?.toLowerCase() ?? ''
    if (!['lua', 'luau', 'txt'].includes(extension)) {
      setNotice('Unsupported file type. Upload a .lua, .luau or .txt script.')
      return
    }
    if (candidate.size > MAX_UPLOAD_BYTES) {
      setNotice('That file is larger than the 16 MB limit.')
      return
    }
    if (candidate.size === 0) {
      setNotice('That file is empty.')
      return
    }
    setNotice(null)
    onSelect(candidate)
  }

  function clear() {
    if (inputRef.current) inputRef.current.value = ''
    setNotice(null)
    onSelect(null)
  }

  return (
    <section className="border border-line bg-surface" aria-labelledby="source-heading">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 id="source-heading" className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground">
          01 · Source
        </h2>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">auto-detect</span>
      </div>

      <div className="p-4">
        {!file ? (
          <label
            htmlFor="source-file"
            onDragOver={(event) => {
              event.preventDefault()
              if (!busy) setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault()
              setOver(false)
              if (!busy) accept(event.dataTransfer.files?.[0])
            }}
            className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-4 py-10 text-center transition-colors focus-within:border-accent ${
              over ? 'border-accent bg-surface-2' : 'border-line-strong hover:border-accent hover:bg-surface-2'
            } ${busy ? 'pointer-events-none opacity-50' : ''}`}
          >
            <span aria-hidden="true" className="mb-3 font-mono text-2xl leading-none text-accent">
              ↓
            </span>
            <span className="text-sm font-medium">Drop a Luraph-protected script</span>
            <span className="mt-1 text-xs text-muted">or browse · .lua, .luau, .txt · up to 16 MB</span>
            <input
              ref={inputRef}
              id="source-file"
              type="file"
              accept=".lua,.luau,.txt,text/plain"
              className="sr-only"
              disabled={busy}
              onChange={(event) => accept(event.target.files?.[0])}
            />
          </label>
        ) : (
          <div className="flex items-center gap-3 border border-line bg-background px-3 py-3">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center border border-line bg-surface-2 font-mono text-[10px] text-accent"
            >
              LUA
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-[13px]">{file.name}</p>
              <p className="font-mono text-[11px] text-muted">{formatBytes(file.size)}</p>
            </div>
            <button
              type="button"
              onClick={clear}
              disabled={busy}
              className="border border-line px-2.5 py-1.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40"
              aria-label={`Remove ${file.name}`}
            >
              Remove
            </button>
          </div>
        )}

        {notice ? (
          <p role="alert" className="mt-3 border-l-2 border-danger bg-surface-2 px-3 py-2 text-xs text-danger">
            {notice}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted">
            {"Only analyze scripts you own or are authorized to inspect."}
          </p>
          <button
            type="button"
            onClick={onRun}
            disabled={!file || busy}
            className="inline-flex items-center justify-center gap-2 bg-accent px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-accent-ink transition-colors hover:bg-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
          >
            {busy ? 'Working' : 'Deobfuscate'}
            <span aria-hidden="true">{busy ? '···' : '↗'}</span>
          </button>
        </div>
      </div>
    </section>
  )
}
