import { randomUUID, randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { host, route, portOf, readToken } from './protocol.mjs'
try {
  const path = process.env.DSH_LOCAL_PROBE_TOKEN_FILE
  if (!path || !isAbsolute(path)) throw new Error()
  if (process.argv[2] === 'init') {
    await writeFile(path, randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 })
    console.log('Created token file without displaying it.')
  } else {
    const token = await readToken(path)
    const id = randomUUID()
    const response = await fetch('http://' + host + ':' + portOf(process.env.DSH_LOCAL_PROBE_PORT) + route, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    if (!response.ok) { console.error('Probe failed: HTTP ' + response.status); process.exitCode = 1 }
    else {
      const result = await response.json()
      if (result.id !== id || result.task !== 'host-probe' || result.status !== 'completed') throw new Error()
      console.log(JSON.stringify(result, null, 2))
    }
  }
} catch {
  console.error('Probe failed. Check the local listener and token file; no credential was printed.')
  process.exitCode = 1
}
