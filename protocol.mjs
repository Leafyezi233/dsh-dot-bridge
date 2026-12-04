import { open } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { timingSafeEqual } from 'node:crypto'
export const host = '127.0.0.1'
export const route = '/v1/probe'
export const limit = 256
export function portOf(value = '43831') {
  if (!/^\d{4,5}$/.test(value) || +value < 1024 || +value > 65535)
    throw new Error('Invalid bridge port')
  return +value
}
export function validToken(t) { return typeof t === 'string' && /^[a-f0-9]{64}$/.test(t) }
export function matches(header, token) {
  const value = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : ''
  return validToken(value) && timingSafeEqual(Buffer.from(value), Buffer.from(token))
}
export async function readToken(path) {
  if (!path || !isAbsolute(path)) throw new Error('Set an absolute bridge token file path')
  const f = await open(path, 'r')
  try {
    const stat = await f.stat()
    if (!stat.isFile() || stat.size < 64 || stat.size > 66) throw new Error('Invalid bridge token file')
    const buf = Buffer.alloc(67)
    const { bytesRead } = await f.read(buf, 0, buf.length, 0)
    const token = buf.toString('utf8', 0, bytesRead).replace(/\r?\n$/, '')
    if (!validToken(token)) throw new Error('Invalid bridge token')
    return token
  } finally { await f.close() }
}
