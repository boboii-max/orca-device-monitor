import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWinNics, windowsNetwork } from '../src/worker/collectors/local-win32.ts'
import { columnsToPoints, pointsToColumns } from '../src/shared/history.ts'
import { S } from '../src/panel/state.ts'
import { detailStaticInner, detailDynInner, detailHeadInner, drawerInner, overviewCard, overviewListInner, topbar } from '../src/panel/render.ts'
import { host, metrics, GIB } from './helpers.ts'
import { pairedCpuPct } from '../src/shared/format.ts'

test('light Orca workloads stay distinct from zero CPU', () => {
  assert.equal(pairedCpuPct(null), '—')
  assert.equal(pairedCpuPct(0), '0%')
  assert.equal(pairedCpuPct(0.002), '<0.01%')
  assert.equal(pairedCpuPct(0.03), '0.03%')
  assert.equal(pairedCpuPct(1), '1%')
  assert.equal(pairedCpuPct(1.48), '1.5%')
})

test('Windows throughput uses elapsed seconds and both counters, ignoring resets, new NICs and invalid samples', () => {
  const list = parseWinNics('{"Name":"Ethernet","ReceivedBytes":2552148913262,"SentBytes":741429797862}')
  const prev = { at: 500, list }
  assert.equal(windowsNetwork(null, list, 500).net, null)
  assert.deepEqual(parseWinNics('{"Name":"Ethernet","ReceivedBytes":123}'), [])
  const cur = [{ iface: 'Ethernet', rx: list[0].rx + 2048, tx: list[0].tx + 512 }, { iface: 'New', rx: 9000000, tx: 8000000 }]
  assert.deepEqual(windowsNetwork(prev, cur, 2500).net, { iface: 'Ethernet', rxBps: 1024, txBps: 256 })
  assert.equal(windowsNetwork(prev, cur, 500).net, null)
  assert.equal(windowsNetwork(prev, [{ iface: 'Ethernet', rx: 0, tx: 1 }], 2500).net, null)
  const wifi = { iface: 'Wi-Fi', rx: 25, tx: 30 }
  const combined = windowsNetwork({ at: 500, list: [...list, wifi] }, [...cur, { ...wifi, rx: 125, tx: 50 }], 2500)
  assert.equal(combined.net?.rxBps, 1074)
  assert.equal(combined.net?.txBps, 266)
})

test('Monitor renders both traffic directions, partition totals and pairing limits in both languages', () => {
  const disk = metrics().disks[0]
  const local = host('local', { metrics: metrics({ disks: [{ ...disk, mount: 'C:' }, { ...disk, mount: 'D:', usedBytes: 400 * GIB }] }) })
  local.caps.os = 'win32'
  const cloud = host('runtime:RemoteBox2', { kind: 'paired', status: 'basic', metrics: metrics({ cpu: null, orcaCpu: 1.48, disks: [], net: null }) })
  S.hosts = [local, cloud]
  const history = [0, 1].map((i) => ({ t: local.metrics!.at - (1 - i) * 15000, net: i * 4096, tx: i * 1024, cpu: 0, mem: 0, gpu: null }))
  S.history.set('local', columnsToPoints(pointsToColumns(history)))
  assert.deepEqual(S.history.get('local'), history)
  for (const locale of ['zh-CN', 'en-US'] as const) {
    S.locale = locale
    const html = detailStaticInner(local)
    assert.match(html, /60%/)
    assert.match(html, /C:/)
    assert.match(html, /D:/)
    assert.match(html, /↓/)
    assert.match(html, /↑/)
    assert.equal((html.match(/<polyline/g) ?? []).length, 2)
    const scope = detailStaticInner(cloud)
    assert.match(scope, /磁盘容量与网络速率|Disk capacity and network rates/)
    assert.doesNotMatch(scope, /dm-traffic|dm-static-row/)
    const ui = [overviewCard(cloud), detailHeadInner(cloud), detailDynInner(cloud), scope, drawerInner(), topbar()].join('')
    assert.match(ui, /Monitor/)
    assert.match(ui, /Orca CPU/)
    assert.match(ui, /1.5<small>%/)
    assert.match(scope, /整机 CPU|System CPU/)
    const original = S.prefs.view.overviewDensity
    S.prefs.view.overviewDensity = 'compact'
    const table = overviewListInner()
    S.prefs.view.overviewDensity = original
    assert.match(table, /Orca CPU 1\.5%">.*?—/)
    assert.doesNotMatch(table, />1\.5%</)
    assert.doesNotMatch(ui, /SSH|user@host|bind-go|host-test|dm-basic-bar|host-add|data-bind|旧版|Vi[t]als/i)
  }
})
