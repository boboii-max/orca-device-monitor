import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { connect } from 'node:net'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serveHud, startHud, type HudSource } from '../src/worker/hud.ts'
import { run } from '../src/worker/exec.ts'

test('HUD pipe rejects invalid subscribers, pushes JSON, supports refresh and disconnect', { timeout: 8000 }, async () => {
  const name = 'monitor-test-' + randomUUID()
  const address = process.platform === 'win32' ? '\\\\.\\pipe\\' + name : join(tmpdir(), name)
  const counts: number[] = []
  let refreshed = false
  const service = serveHud({
    hudPayload: () => ({ devices: [{ name: 'RemoteBox1', cpu: 24, memory: 56, gpu: null, status: 'basic' }] }),
    setHudSubscribers: (n) => counts.push(n),
    sampleNow: () => { refreshed = true },
    visible: () => []
  }, 'test-token')
  try {
    service.server.listen(address)
    await once(service.server, 'listening')
    const bad = connect(address)
    bad.write('invalid\n')
    bad.on('data', () => assert.fail('unauthenticated data'))
    await once(bad, 'close')
    assert.deepEqual(counts, [])
    const client = connect(address)
    client.write('test-')
    client.write('token\n')
    const [data] = await once(client, 'data')
    assert.equal(JSON.parse(String(data)).devices[0].cpu, 24)
    assert.deepEqual(counts, [1])
    client.write('refresh\n')
    await once(client, 'data')
    assert.ok(refreshed)
    assert.ok(service.dismiss())
    await once(client, 'close')
    await new Promise((resolve) => setTimeout(resolve, 50))
    assert.deepEqual(counts, [1, 0])
  } finally { service.close() }
})

test('Windows HUD uses a private credential and renders a received frame in WPF', { skip: process.platform !== 'win32', timeout: 20000 }, async () => {
  const source: HudSource = {
    hudPayload: () => ({ devices: [{ name: 'RemoteBox1', cpu: null, orcaCpu: 27, memory: 41, gpu: null, status: 'basic' }] }),
    setHudSubscribers: () => {}, sampleNow: () => {}, visible: () => []
  }
  const service = await startHud(source)
  try {
    const output = await run('powershell.exe', ['-WindowStyle', 'Hidden', '-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass',
      '-File', join(process.cwd(), 'hud', 'orca-monitor-hud.ps1'), '-SelfTest', '-Endpoint', service.endpoint], { timeoutMs: 10000 })
    assert.equal(output.code, 0, output.stderr)
  } finally { await service.close() }
})
