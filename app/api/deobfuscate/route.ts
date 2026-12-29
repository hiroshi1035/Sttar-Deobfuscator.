import type { DeobEvent } from '@/lib/deob/events'
import { runDeobfuscation } from '@/lib/deob/run'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const MAX_BYTES = 16 * 1024 * 1024
const ALLOWED_EXTENSION = /\.(lua|luau|txt)$/i

function safeFilename(value: string): string {
  const base = value.split(/[\\/]/).pop() ?? ''
  const cleaned = base.replace(/[^A-Za-z0-9._ -]/g, '_').trim()
  return cleaned.slice(0, 100) || 'script.lua'
}

export async function POST(request: Request) {
  let filename = 'script.lua'
  try {
    filename = safeFilename(decodeURIComponent(request.headers.get('x-filename') ?? 'script.lua'))
  } catch {
    filename = 'script.lua'
  }

  if (!ALLOWED_EXTENSION.test(filename)) {
    return new Response('Only .lua, .luau and .txt files are accepted.', { status: 415 })
  }

  const declaredLength = Number(request.headers.get('content-length') ?? '0')
  if (declaredLength > MAX_BYTES) {
    return new Response('The file is larger than the 16 MB upload limit.', { status: 413 })
  }

  const bytes = Buffer.from(await request.arrayBuffer())
  if (bytes.length === 0) {
    return new Response('The uploaded file is empty.', { status: 400 })
  }
  if (bytes.length > MAX_BYTES) {
    return new Response('The file is larger than the 16 MB upload limit.', { status: 413 })
  }
  if (bytes.includes(0)) {
    return new Response('Binary files are not supported. Upload a text Lua/Luau file.', { status: 415 })
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const emit = (event: DeobEvent) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
        } catch {
          closed = true
        }
      }

      void (async () => {
        try {
          await runDeobfuscation({ filename, bytes, emit })
        } catch (error) {
          console.log('[v0] deobfuscate failed:', error)
          emit({
            type: 'error',
            message: error instanceof Error && error.message ? error.message : 'The analysis worker failed unexpectedly.',
          })
        } finally {
          closed = true
          try {
            controller.close()
          } catch {
            // stream already closed by the client
          }
        }
      })()
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-content-type-options': 'nosniff',
    },
  })
}
