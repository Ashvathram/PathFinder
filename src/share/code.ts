import { packSession, parseSession, type Session } from '../core/storage'

/** Far more than any real map needs; a tiny malicious link could otherwise unpack to gigabytes. */
const MAX_UNPACKED = 400_000

async function pump(bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair<Uint8Array, BufferSource>, limit: number) {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel()
      throw new Error('Too large')
    }
    parts.push(new Uint8Array(value))
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

/** A whole setup, map and settings, as text short enough for a link. */
export async function encodeSession(session: Session): Promise<string> {
  // Playback speed is the viewer's own choice.
  const recipe = { ...packSession(session), speed: undefined }
  const bytes = await pump(new TextEncoder().encode(JSON.stringify(recipe)), new CompressionStream('deflate-raw'), Infinity)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** Null for anything that isn't a readable setup. */
export async function decodeSession(code: string): Promise<Session | null> {
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    return parseSession(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'), MAX_UNPACKED)))
  } catch {
    return null
  }
}

export const linkTo = (code: string) => `${location.origin}${location.pathname}#m=${code}`

export const codeInHash = (hash: string) => /^#m=([\w-]+)$/.exec(hash)?.[1] ?? null
