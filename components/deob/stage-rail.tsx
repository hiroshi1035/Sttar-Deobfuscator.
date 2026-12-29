const STAGES = ['Detect', 'Lift VM', 'Write', 'Format'] as const

type Props = {
  phase: number
  busy: boolean
  done: boolean
  label: string
  elapsed: number
  attempt: number
  version: string | null
  engine: string | null
}

function clock(seconds: number): string {
  const total = Math.max(0, seconds)
  const minutes = Math.floor(total / 60)
  const rest = total - minutes * 60
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`
}

export function StageRail({ phase, busy, done, label, elapsed, attempt, version, engine }: Props) {
  const activePhase = done ? STAGES.length : phase

  return (
    <section className="border border-line bg-surface" aria-labelledby="pipeline-heading">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h2 id="pipeline-heading" className="font-mono text-[11px] uppercase tracking-[0.2em]">
          02 · Pipeline
        </h2>
        <div className="flex items-center gap-3 font-mono text-[11px] text-muted">
          {attempt > 0 ? <span>{`run ${attempt}`}</span> : null}
          <span className="tabular-nums text-foreground">{clock(elapsed)}</span>
        </div>
      </div>

      <div className="px-4 py-4">
        <p aria-live="polite" className="min-h-5 text-[13px] leading-relaxed text-foreground">
          {label}
        </p>

        <dl className="mt-3 grid grid-cols-[64px_1fr] gap-x-3 gap-y-1 font-mono text-[11px]">
          <dt className="text-muted">format</dt>
          <dd className={version ? 'text-accent' : 'text-muted'}>{version ?? '—'}</dd>
          <dt className="text-muted">engine</dt>
          <dd className="truncate text-foreground/85">{engine ?? '—'}</dd>
        </dl>

        <ol className="mt-5 grid grid-cols-4 gap-2">
          {STAGES.map((stage, index) => {
            const filled = index < activePhase
            const active = busy && !done && index === phase
            return (
              <li key={stage}>
                <div
                  aria-hidden="true"
                  className={`h-[3px] w-full ${filled ? 'bg-accent' : active ? 'animate-pulse bg-accent/70' : 'bg-line'}`}
                />
                <p
                  className={`mt-2 font-mono text-[10px] uppercase leading-tight tracking-[0.12em] ${
                    filled || active ? 'text-foreground' : 'text-muted'
                  }`}
                >
                  <span className="tabular-nums text-muted/80">{`0${index + 1} `}</span>
                  {stage}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
