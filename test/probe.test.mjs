import assert from 'node:assert/strict'
import test from 'node:test'
import { request } from 'node:http'
import { start, apply } from '../index.mjs'
const token = 'a'.repeat(64)
test('fixed local probe; malformed or unauthorized requests denied', async (t) => {
  const b = await start({ token, port: 0 }); t.after(() => b.close())
  const send = (overrides = {}) => {
    const body = overrides.body ?? JSON.stringify({ id: 'fixed_id_1' })
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: b.port, method: overrides.method ?? 'POST', path: overrides.path ?? '/v1/probe',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...overrides.headers } },
        (res) => { let data = ''; res.on('data', x => data += x); res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(data) })) })
      req.on('error', reject); req.end(body)
    })
  }
  const first = await send()
  assert.equal(first.status, 200)
  assert.equal(first.data.id, 'fixed_id_1')
  assert.equal(first.data.status, 'completed')
  assert.deepEqual(await send(), first)
  assert.equal((await send({ headers: { authorization: 'Bearer ' + 'b'.repeat(64) } })).status, 401)
  assert.equal((await send({ headers: { origin: 'https://example.org' } })).status, 403)
  assert.equal((await send({ headers: { host: 'example.org' } })).status, 403)
  assert.equal((await send({ body: JSON.stringify({ id: 'fixed_id_1', command: 'any' }) })).status, 400)
  assert.equal((await send({ body: 'x'.repeat(300) })).status, 413)
  assert.equal((await send({ path: '/v1/probe?token=literal' })).status, 404)
})
test('disabled by default', async () => {
  const old = process.env.DSH_LOCAL_PROBE_ENABLE
  delete process.env.DSH_LOCAL_PROBE_ENABLE
  try { await apply({ effect() { assert.fail('must not enable') } }) }
  finally { if (old !== undefined) process.env.DSH_LOCAL_PROBE_ENABLE = old }
})
