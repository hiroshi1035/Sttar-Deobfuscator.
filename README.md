# Sttar Deobfuscator

A mobile-friendly web interface for analyzing Lua/Luau files protected by Luraph. Upload a `.lua`, `.luau`, or `.txt` file, follow the job status and processing logs, then download the output as a `.txt` file.

## Render deployment

This repository uses Render's Docker runtime and builds the pinned Linux engine from `2zvh/luraph`.

- Upload size: 25 MB by default (configurable with `MAX_UPLOAD_MB`)
- Output size: 30 MB by default (configurable with `MAX_OUTPUT_MB`)
- Processing: background job + status polling; browser connections do not need to stay open for the entire deobfuscation run
- Temporary input/output: disk-backed job folders; completed jobs expire after 15 minutes
- Memory guard: the Luau child process is capped at 320 MiB by default using `DEOB_LUAU_MEM_KB`
- Health check: `/health`

## Supported engine formats

The Linux engine documents support for Luraph v14, v15 and v15.1. The separately supplied v15.2 package is Windows x64-only and is not verified on this Linux deployment. Detection does not guarantee full recovery; partial output is marked when unresolved VM blocks remain.

## Output watermark

Every generated file is normalized to begin with:

```lua
-- Deobfuscated by: @sttar.dev | Discord
```

## Attribution and usage

The underlying Rust deobfuscation engine and patched Luau runtime are built from the MIT-licensed `2zvh/luraph` repository. This repository contains the Sttar web interface and Render deployment wrapper; it is not affiliated with Roblox or Luraph.

Only analyze scripts you own or are authorized to inspect. Deobfuscated output is untrusted source code; review it before running it.
