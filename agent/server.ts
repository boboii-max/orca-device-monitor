import { createServer } from 'node:http'
import type { LocalSample } from '../src/worker/collectors/local.ts'

export function createMetricsServer(read: () => LocalSample | null) {
  const server = createServer({ maxHeaderSize: 4096, requestTimeout: 3000, headersTimeout: 3000 }, (req, res) => {
    res.setHeader('Connection', 'close')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    const reply = (code: number, value: unknown) => { res.writeHead(code).end(JSON.stringify(value)) }
    if (req.method !== 'GET') return reply(405, {})
    if (!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host ?? '') || req.headers.origin) return reply(403, {})
    if (req.url !== '/health' && req.url !== '/metrics') return reply(404, {})
    const sample = read()
    const age = sample ? Date.now() - sample.metrics.at : -1
    if (!sample || age < 0 || age > 20_000) return reply(503, { ready: false })
    if (req.url === '/health') return reply(200, { ready: true })
    const { info, metrics, caps } = sample
    const mem = metrics.mem
    reply(200, {
      schema: 'orca-monitor/1', info, arch: caps.arch, age,
      metrics: {
        ...metrics,
        mem: mem && { ...mem, freeBytes: mem.totalBytes - mem.usedBytes, pct: mem.usedBytes * 100 / mem.totalBytes },
        disks: metrics.disks.map(d => ({ ...d, pct: d.usedBytes * 100 / d.sizeBytes }))
      }
    })
  })
  server.setTimeout(3000)
  server.maxConnections = 12
  return server
}
