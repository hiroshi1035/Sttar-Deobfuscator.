# Sttar Deobfuscator

A mobile-friendly web interface for analyzing Lua/Luau files protected by Luraph. Upload a `.lua`, `.luau`, or `.txt` file, watch the processing log stream, and download the recovered output as a `.txt` file.

## Deployment

This repository is configured for Render's Docker runtime. Each image build pins and builds the Linux Rust engine from `2zvh/luraph` at commit `7396bf4ad078b23a1b493f17f3a975af31165dab`, then runs the upload UI in `bot.py`.

Render settings:

- Runtime: Docker
- Dockerfile: `./Dockerfile`
- Health check: `/health`
- Port: `10000` (Render's `PORT` environment variable is also respected)

## Features

- Drag-and-drop and mobile file picker
- Automatic Luraph format detection
- Live processing logs and stage updates
- Temporary `.txt` download link
- Input/output size limits, a single processing worker, and a bounded queue
- Results expire after 10 minutes
- Engine self-tests run during the Docker image build

## Version coverage

The bundled Linux engine documents support for Luraph v14, v15, and v15.1. The separately supplied v15.2 package is Windows x64-only and is not treated as verified on Render's Linux runtime. Detection alone does not mean a version can be fully recovered. Some scripts can produce partial output with explicit `error("devirt: ...")` markers; the UI reports those as partial recovery.

## Attribution

The Rust deobfuscation engine and patched Luau runtime are built from the MIT-licensed `2zvh/luraph` repository. This project adds the Sttar upload interface and Render deployment wrapper. The engine is not affiliated with Roblox or Luraph.

Only analyze scripts that you own or are authorized to inspect. Deobfuscated output is untrusted source code; review it before using it.
