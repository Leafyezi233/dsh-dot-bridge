import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { host, route, limit, portOf, matches, validToken, readToken } from './protocol.mjs'
export const name = 'dsh-local-probe'

export async function start({ token, port = 43831 }) {
  if (!validToken(token)) throw new Error('Invalid bridge token')
  const instance = randomUUID()
  const started = Date.now()
  const seen = new Map()
  const server = createServer({ requestTimeout: 4000, headersTimeout: 3000, keepAliveTimeout: 1000, maxHeaderSize: 2048 }, async (req, res) => {
    function reply(status, output) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Connection': 'close',
      })
      res.end(JSON.stringify(output))
    }
    const reject = (s, reason) => reply(s, { error: reason })
    if (req.socket.remoteAddress !== host || req.headers.host !== host + ':' + server.address()?.port ||
        req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined)
      return reject(403, 'not-local-client')
    if (req.url !== route) return reject(404, 'unknown-route')
    if (req.method !== 'POST') return reject(405, 'method-not-allowed')
    if (!matches(req.headers.authorization, token)) return reject(401, 'unauthorized')
    const length = Number(req.headers['content-length'])
    if (!Number.isInteger(length) || length < 1 || length > limit)
      return reject(413, 'body-size')
    if (req.headers['content-type'] !== 'application/json') return reject(415, 'json-required')

    const chunks = []
    let size = 0
    try {
      for await (const chunk of req) {
        size += chunk.length
        if (size > limit) { req.destroy(); return }
        chunks.push(chunk)
      }
      if (size !== length) return reject(400, 'invalid-body')
    } catch { return }
    let input
    try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
    catch { return reject(400, 'invalid-json') }
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length !== 1 || !/^[A-Za-z0-9_-]{8,64}$/.test(typeof input.id === 'string' ? input.id : ''))
      return reject(400, 'invalid-request')
    if (seen.has(input.id)) return reply(200, seen.get(input.id))
    const result = {
      id: input.id, task: 'host-probe', status: 'completed', instance,
      platform: process.platform, uptimeSeconds: Math.max(0, Math.floor((Date.now() - started) / 1000)),
      completedAt: new Date().toISOString(),
    }
    seen.set(input.id, result)
    if (seen.size > 128) seen.delete(seen.keys().next().value)
    return reply(200, result)
  })
  server.maxConnections = 8
  server.setTimeout(4000, (socket) => socket.destroy())
  server.on('checkContinue', (_, res) => { res.writeHead(417, { Connection: 'close' }); res.end() })
  server.on('upgrade', (_, socket) => socket.destroy())
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => { server.off('error', reject); resolve() })
  })
  return {
    port: server.address().port,
    close: () => new Promise((resolve) => {
      server.closeAllConnections()
      server.close(() => resolve())
    }),
  }
}

export async function apply(ctx) {
  if (process.env.DSH_LOCAL_PROBE_ENABLE !== '1') return
  let bridge
  try {
    const token = await readToken(process.env.DSH_LOCAL_PROBE_TOKEN_FILE)
    bridge = await start({ token, port: portOf(process.env.DSH_LOCAL_PROBE_PORT) })
  } catch {
    // Never include the token, local path, or raw request in host logs.
    console.warn('[dsh-local-probe] Disabled: check token file access or try an unused loopback port.')
    return
  }
  ctx.effect(() => () => bridge.close())
  console.info('[dsh-local-probe] Enabled on 127.0.0.1:' + bridge.port)
}
