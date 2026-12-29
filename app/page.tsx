import { SiteHeader } from '@/components/deob/site-header'
import { Workbench } from '@/components/deob/workbench'

const SUPPORT = [
  { name: 'v14.7 – v14.9', detail: 'dynamic v14 lifter' },
  { name: 'v15 · v15.1', detail: 'v15.x devirtualizer' },
  { name: 'v15.2', detail: 'v15.2 devirtualizer' },
  { name: 'offline', detail: 'sandboxed Luau runtime' },
]

export default function Page() {
  return (
    <div className="min-h-dvh bg-background">
      <SiteHeader />

      <main>
        <section className="relative border-b border-line">
          <div aria-hidden="true" className="grid-backdrop absolute inset-0 opacity-40" />
          <div className="relative mx-auto max-w-[1280px] px-4 pb-10 pt-12 sm:px-6 sm:pb-12 sm:pt-16">
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-accent">
              Luraph · Lua / Luau recovery
            </p>
            <h1 className="mt-4 max-w-3xl text-balance font-mono text-[28px] font-medium leading-[1.15] tracking-tight sm:text-[40px]">
              Read what the virtual machine was hiding.
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">
              Drop a Luraph-protected script. Sttar fingerprints the generation, runs the matching devirtualizer in an
              offline sandbox, streams the engine log while it works and hands back the recovered source with every
              unresolved VM block marked.
            </p>

            <dl className="mt-8 grid max-w-3xl grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
              {SUPPORT.map((item) => (
                <div key={item.name} className="bg-surface px-3 py-3">
                  <dt className="font-mono text-[12px] text-foreground">{item.name}</dt>
                  <dd className="mt-1 text-[11px] leading-snug text-muted">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <div className="pt-6 sm:pt-8">
          <Workbench />
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="max-w-2xl text-xs leading-relaxed text-muted">
            Only analyze scripts you own or are authorized to inspect. Recovered output is untrusted Lua — read it
            before you run it.
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Sttar tools · offline engines</p>
        </div>
      </footer>
    </div>
  )
}
