import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createMetricsServer } from '../agent/server.ts'
import { makeAgentProbe, monitorPort, parseMetrics, requestMetrics } from '../src/worker/monitor-agent.ts'
import { diagList } from '../src/panel/state.ts'
import { detailStaticInner } from '../src/panel/render.ts'
import { host, metrics } from './helpers.ts'

const env = { id: 'saved', name: 'Cloud', endpoint: 'ws://127.0.0.1:16768' }
const signal = new AbortController().signal
const info = { cpuModel: 'CPU', cores: 2, osLabel: 'Windows 11', hostname: 'cloud' }
function payload() {
  const disk = { ...metrics().disks[0], mount: 'C:', fs: 'ntfs', dev: 'C:' }
  return { schema: 'orca-monitor/1', arch: 'x64', age: 2000, info, metrics: metrics({ disks: [disk], at: Date.now() }) }
}

test('agent port follows paired loopback WebSockets and numeric overrides only', () => {
  assert.equal(monitorPort(env, {}), 16868)
  assert.equal(monitorPort(env, { Cloud: 21999 }), 21999)
  assert.equal(monitorPort(env, { saved: 22999, Cloud: 21999 }), 22999)
  for (const endpoint of ['ws://127.0.0.1:65500', 'ws://host:16768', 'ws://127.0.0.1:16768@bad', 'http://localhost:16768']) {
    assert.equal(monitorPort({ ...env, endpoint }, {}), null)
  }
  for (const saved of [0, -1, '16868', 'bad', 65536, 1234.5]) assert.equal(monitorPort(env, { saved }), null)
})

test('malformed, stale and out-of-range agent samples fall back instead of entering history', () => {
  const p = payload()
  for (const v of [{}, { ...p, schema: 'other' }, { ...p, age: 21_000 }, ...[
    { cpu: null }, { cpu: -1 }, { cores: [] }, { mem: { totalBytes: 0 } }, { disks: [] },
    { net: { rxBps: -1, txBps: 0, iface: 'bad' } }, { disks: [{ ...p.metrics.disks[0], mount: 'network' }] }
  ].map(m => ({ ...p, metrics: { ...p.metrics, ...m } }))]) {
    assert.equal(parseMetrics(JSON.stringify(v), 1000, 10), null)
  }
})

test('agent requests are read-only and return local Windows metrics without the pairing warning', async t => {
  const p = payload()
  let ready = false
  const server = createMetricsServer(() => ready ? {
    ...p, caps: host('local').caps, nics: [], power: { source: 'ac', pct: null }
  } : null)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close() })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  assert.equal(await requestMetrics(address.port, signal), null)
  ready = true
  assert.equal((await fetch(url + '/health')).status, 200)
  assert.equal((await fetch(url + '/metrics', { method: 'POST' })).status, 405)
  assert.equal((await fetch(url + '/metrics?cmd=dir')).status, 404)
  assert.equal((await fetch(url + '/metrics', { headers: { Origin: 'https://example.org' } })).status, 403)
  const r = await requestMetrics(address.port, signal)
  assert.ok(r)
  assert.equal(r.caps.transport, 'monitor-agent')
  assert.deepEqual(r.metrics.net, p.metrics.net)
  assert.equal(r.metrics.mem?.usedBytes, p.metrics.mem?.usedBytes)
  const h = host('runtime:saved', { ...r, kind: 'paired', status: 'full' })
  assert.doesNotMatch(detailStaticInner(h), /dm-scope/)
  assert.match(detailStaticInner(h), /C:/)
  assert.match(detailStaticInner(h), /dm-traffic/)
  assert.ok(!diagList(h).some(d => d.k === 'procs'))
})

test('hung and oversized responses are abandoned', async t => {
  let hang = true
  const server = createServer((_req, res) => {
    if (!hang) res.writeHead(200, { 'Content-Type': 'application/json' }).end(' '.repeat(66_000) + JSON.stringify(payload()))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  assert.equal(await requestMetrics(address.port, signal), null)
  hang = false
  assert.equal(await requestMetrics(address.port, signal), null)
})

test('backoff is per port, clears on recovery and respects worker shutdown', async () => {
  let calls = 0, now = 1
  const ok = parseMetrics(JSON.stringify(payload()), 1000, 35)!
  const probe = makeAgentProbe(async () => ++calls > 2 ? ok : null, async () => ({}), () => now)
  assert.equal(await probe(env, signal), null)
  assert.equal(await probe(env, signal), null)
  assert.equal(calls, 1)
  assert.equal(await probe({ ...env, endpoint: 'ws://localhost:16769' }, signal), null)
  now += 15_000
  assert.equal(await probe(env, signal), ok)
  assert.equal(await probe(env, signal), ok)
  assert.equal(await probe(env, AbortSignal.abort()), null)
  assert.equal(calls, 4)
})
