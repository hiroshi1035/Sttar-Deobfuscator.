# Sttar Deobfuscator

A web workbench for recovering readable Luau from scripts protected by **Luraph** (v14.x → v15.2).
Upload a `.lua`, `.luau` or `.txt` file, watch the engine log stream live, then read and download the
recovered source with every unresolved VM block marked.

## Supported formats

| Luraph version | Engine (vendored in `vendor/engines/`) | Typical result |
| --- | --- | --- |
| v14.7 / v14.8 / v14.9 | `v14` — deobf v14.x dynamic lifter | partial lift or behaviour trace |
| v15.0 / v15.1 | `v152` — v15.x devirtualizer (v15.1 falls back to `v15x`) | lifted source, a few unresolved blocks |
| v15.2 | `v152` — v15.2 devirtualizer | lifted source, a few unresolved blocks |

Detection uses the `Luraph Obfuscator vX.Y` header. Files with the header stripped are matched by
the shape of their outer VM table (`return setmetatable({ ... })` → v15.x, `return({ ... })` → v14.x).

## How a run works

1. `lib/deob/detect.ts` fingerprints the upload and picks an engine order.
2. `lib/deob/run.ts` spawns the engine (Node for v15.x/v15.2, Python for v14.x) inside a temp
   workspace and streams its stdout/stderr as NDJSON events.
3. The v14 engine is called with `--trace-fallback`; if its static lift only recovers a single
   unresolved-block stub, Sttar re-runs it with `--no-devirt` and returns the behaviour trace.
4. `lib/deob/format.ts` adds the attribution header, tags every `error("devirt: ...")` line with
   `-- [!] not recovered`, and drops the v14 trace tidy placeholder.
5. The final event carries the formatted text; the browser previews it with line numbers and builds
   the `.txt` download client-side.

Engine logs (`--verbose`-style `[*]` lines) are parsed for stage changes and the function /
unlifted-block counts reported in the result header.

## Project layout

```
app/
  page.tsx                 hero + workbench
  api/deobfuscate/route.ts streaming NDJSON route (nodejs runtime, 300s max)
components/deob/           upload card, stage rail, console pane, result pane
lib/deob/                  detect.ts · run.ts · format.ts · events.ts
vendor/
  engines/v14/             deobf v14.x engine (Python)
  engines/v152/            v15.x / v15.2 devirtualizer (Node + Python core)
  engines/v15x/            v15.1 devirtualizer (fallback, Node + Python core)
  bin/                     luau + luau-ast, rebuilt from Luau 0.739 (see below)
  python/                  pruned CPython 3.12 for the v14 engine
next.config.mjs            outputFileTracingIncludes for /api/deobfuscate
```

## Engine modifications

The vendored engines are patched copies of their upstream releases. Fixes applied here:

- **v14 (`obfuscators/__init__.py`)** — the v14.7/v14.8/v14.9 plugins exist upstream but were never
  registered, so every v14 file fell through to the generic trace. They are registered now.
- **v14 `deob.py`** — added `--trace-fallback` (the driver already read it, the parser never
  defined it) and `conflict_handler="resolve"` so the three plugins' shared flags no longer crash
  argparse with `conflicting option string: --no-hooks`.
- **v14 drivers** — `_set_dump_root()` wrote with `newline="\n"` passed as a literal backslash-n,
  which truncates the proto dump and then raises; the alt-root scan swallowed it and silently gave
  up. It now writes atomically and warns on failure.
- **`bin/luau`** — rebuilt from Luau 0.739 with the engines' patches (writable vector metatable,
  `BASIC_CI_SIZE + 128`, harness-closure stack ceilings). The shipped binaries required glibc 2.38
  and died with `GLIBC_2.38 not found` on Amazon Linux; the rebuilt one runs on glibc 2.34.
- **`vendor/python`** — stripped, pruned CPython 3.12 so the Python engine runs without a system
  interpreter (needed on Vercel's Node runtime).

## Running locally

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

`vendor/` is self-contained: no extra install step, and the engines never touch the network while a
job runs (the Luau sandbox in each engine fakes the Roblox/executor environment).

Production: `pnpm build && pnpm start`. The API route needs Node's `child_process`, so it must run on
the Node.js runtime (the default for route handlers) with a generous function timeout — `maxDuration`
is set to 300 seconds.

## Attribution

- Lua/Luau runtime: [luau-lang/luau](https://github.com/luau-lang/luau) 0.739 (MIT), patched.
- v15.x / v15.2 devirtualizer: `yooohubyooodev-serverscript/Luraph-v15.2-Deobfuscator`.
- v15.1 devirtualizer: `ServerDeadd/Luraph-v15.1-Deobfuscator`.
- v14.x lifter: `larpcorrupt/luraph-v15-v14.x-deobfuscator` (`deobf`).
- Earlier API design: `2zvh/luraph` (MIT).

This project is not affiliated with Roblox or Luraph. Only analyze scripts you own or are authorized
to inspect. Recovered output is untrusted Lua — read it before you run it.
