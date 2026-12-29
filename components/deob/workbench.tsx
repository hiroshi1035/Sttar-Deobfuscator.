'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { DeobEvent, DeobResult } from '@/lib/deob/events'
import { ConsolePane, type LogLine } from './console-pane'
import { ResultPane } from './result-pane'
import { StageRail } from './stage-rail'
import { UploadCard } from './upload-card'

type Phase = 'idle' | 'running' | 'done' | 'error'

const MAX_LOG_LINES = 500

export function Workbench() {
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [logs, setLogs] = useState<LogLine[]>([])
  const [stage, setStage] = useState(0)
  const [stageLabel, setStageLabel] = useState('Waiting for a file.')
  const [attempt, setAttempt] = useState(0)
  const [detection, setDetection] = useState<{ version: string; engine: string } | null>(null)
  const [result, setResult] = useState<DeobResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const startedAt = useRef(0)
  const resultRef = useRef<HTMLDivElement>(null)
  const busy = phase === 'running'

  useEffect(() => {
    if (phase !== 'running') return
    const id = window.setInterval(() => {
      setElapsed((Date.now() - startedAt.current) / 1000)
    }, 200)
    return () => window.clearInterval(id)
  }, [phase])

  const handleEvent = useCallback((event: DeobEvent) => {
    if (event.type === 'detect') {
      setDetection({ version: event.version, engine: event.engine })
      return
    }
    if (event.type === 'stage') {
      setStage(event.phase)
      setStageLabel(event.label)
      if (event.attempt) setAttempt(event.attempt)
      return
    }
    if (event.type === 'log') {
      const t = (Date.now() - startedAt.current) / 1000
      setLogs((previous) => {
        const next = [...previous, { t, text: event.line }]
        return next.length > MAX_LOG_LINES ? next.slice(next.length - MAX_LOG_LINES) : next
      })
      return
    }
    if (event.type === 'done') {
      setResult(event.result)
      setPhase('done')
      setStage(3)
      setElapsed(event.result.seconds)
      setStageLabel(event.result.partial ? 'Finished — review the flagged output' : 'Finished — clean lift')
      return
    }
    if (event.type === 'error') {
      setError(event.message)
      setPhase('error')
      setStageLabel('Analysis stopped')
    }
  }, [])

  async function run() {
    if (!file || busy) return

    startedAt.current = Date.now()
    setPhase('running')
    setLogs([])
    setStage(0)
    setStageLabel('Uploading the script to the analysis worker…')
    setAttempt(1)
    setDetection(null)
    setResult(null)
    setError(null)
    setElapsed(0)

    try {
      const response = await fetch('/api/deobfuscate', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })

      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => '')
        throw new Error(text || `Upload failed (${response.status}).`)
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let newline = buffer.indexOf('\n')
        while (newline >= 0) {
          const raw = buffer.slice(0, newline).trim()
          buffer = buffer.slice(newline + 1)
          newline = buffer.indexOf('\n')
          if (!raw) continue
          try {
            handleEvent(JSON.parse(raw) as DeobEvent)
          } catch {
            // ignore a malformed line and keep reading
          }
        }
      }

      const trailing = buffer.trim()
      if (trailing) {
        try {
          handleEvent(JSON.parse(trailing) as DeobEvent)
        } catch {
          // ignore
        }
      }
    } catch (caught) {
      const message =
        caught instanceof Error && caught.message
          ? caught.message
          : 'Could not reach the analysis worker. Try again in a moment.'
      setError(message)
      setPhase('error')
      setStageLabel('Analysis stopped')
    }
  }

  useEffect(() => {
    if (phase !== 'done') return
    if (window.matchMedia('(max-width: 1023px)').matches) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [phase])

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 pb-14 sm:px-6">
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <UploadCard file={file} busy={busy} onSelect={setFile} onRun={run} />
          <StageRail
            phase={stage}
            busy={busy}
            done={phase === 'done'}
            label={stageLabel}
            elapsed={elapsed}
            attempt={attempt}
            version={detection?.version ?? null}
            engine={detection?.engine ?? null}
          />
          <ConsolePane logs={logs} busy={busy} />
        </div>

        <div ref={resultRef} className="lg:col-span-7">
          <ResultPane result={result} busy={busy} error={error} />
        </div>
      </div>
    </div>
  )
}
