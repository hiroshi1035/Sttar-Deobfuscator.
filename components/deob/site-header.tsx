const VERSIONS = ['v14.7', 'v14.8', 'v14.9', 'v15.0', 'v15.1', 'v15.2']

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-background">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center border border-line-strong bg-surface font-mono text-base leading-none text-accent"
          >
            S
          </span>
          <div className="leading-tight">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted">Sttar tools</p>
            <p className="font-mono text-sm uppercase tracking-[0.14em]">Deobfuscator</p>
          </div>
        </div>

        <ul className="hidden items-center gap-1.5 md:flex" aria-label="Supported Luraph versions">
          {VERSIONS.map((version) => (
            <li
              key={version}
              className="border border-line bg-surface px-2 py-1 font-mono text-[10px] tracking-wide text-muted"
            >
              {version}
            </li>
          ))}
        </ul>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted md:hidden">
          {'Luraph v14 – v15.2'}
        </span>
      </div>
    </header>
  )
}
