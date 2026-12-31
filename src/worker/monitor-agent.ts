import { readFile } from 'node:fs/promises'
import { get } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { HostInfo, HostCapabilities, Metrics, GpuDeviceInfo } from '../shared/types.ts'
import type { OrcaEnvEntry } from './orca-cli.ts'
import { defaultCaps } from './caps.ts'

export type AgentReading = { info: HostInfo; metrics: Metrics; caps: HostCapabilities }

export function monitorPort(env: OrcaEnvEntry, ports: Record<string, unknown>): number | null {
  const ws = /^wss?:\/\/(?:127\.0\.0\.1|localhost):(\d{1,5})(?:\/.*)?$/i.exec(env.endpoint ?? '')
  const port = Object.hasOwn(ports, env.id) ? ports[env.id]
    : Object.hasOwn(ports, env.name) ? ports[env.name] : ws ? Number(ws[1]) + 100 : null
  return typeof port === 'number' && Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : null
}

const nonnegative = (v: number) => Number.isFinite(v) && v >= 0
const pct = (v: number) => nonnegative(v) && v <= 100
const label = (s: string) => typeof s === 'string' && s.length <= 512
const validGpu = (g: GpuDeviceInfo) => !!g && label(g.name) && (g.util == null || pct(g.util))
  && [g.vramTotalMiB, g.vramUsedMiB, g.tempC, g.powerW, g.powerMaxW].every(n => n == null || nonnegative(n))

export function parseMetrics(body: string, now: number, ms: number): AgentReading | null {
  try {
    const { schema, info, age, arch, metrics: m } = JSON.parse(body) as {
      schema: string; info: HostInfo; age: number; arch: string; metrics: Metrics
    }
    if (schema !== 'orca-monitor/1' || !nonnegative(age) || age > 20_000
      || !Number.isInteger(info.cores) || info.cores <= 0 || info.cores > 4096
      || !label(info.hostname ?? '') || !label(info.osLabel) || !label(info.cpuModel)
      || m.cpu == null || !pct(m.cpu) || !Array.isArray(m.cores) || m.cores.length !== info.cores
      || !m.cores.every(pct)) return null
    const { mem, disks, net, gpu } = m
    if (!mem || !Number.isSafeInteger(mem.totalBytes) || mem.totalBytes <= 0
      || !nonnegative(mem.usedBytes) || mem.usedBytes > mem.totalBytes
      || !Array.isArray(disks) || !disks.length || disks.length > 26
      || !disks.every(d => /^[A-Z]:$/.test(d.mount) && label(d.fs) && label(d.dev)
        && Number.isSafeInteger(d.sizeBytes) && d.sizeBytes > 0
        && nonnegative(d.usedBytes) && d.usedBytes <= d.sizeBytes
        && nonnegative(d.availBytes) && d.availBytes <= d.sizeBytes)
      || (net != null && (!label(net.iface) || !nonnegative(net.rxBps) || !nonnegative(net.txBps)))
      || (gpu != null && (gpu.kind !== 'nvidia' || !validGpu(gpu)
        || (gpu.gpus != null && (!Array.isArray(gpu.gpus) || !gpu.gpus.every(validGpu)))))) return null

    const caps = defaultCaps('paired')
    caps.os = 'win32'
    caps.arch = arch === 'x64' || arch === 'arm64' ? arch : 'unknown'
    caps.transport = 'monitor-agent'
    if (gpu) caps.gpuSource = 'nvidia'
    if (gpu?.tempC != null) caps.thermalSource = 'nvidia'
    return {
      info: { hostname: info.hostname, osLabel: info.osLabel, cpuModel: info.cpuModel, cores: info.cores },
      caps,
      metrics: {
        at: now, cpu: m.cpu, cores: m.cores, cpuSplit: m.cpuSplit, mem, disks, net, gpu,
        temps: gpu?.tempC != null ? [{ src: 'gpu', label: gpu.name, c: gpu.tempC }] : [],
        uptimeSec: m.uptimeSec, virtualFiltered: 0, rttMs: Math.round(ms), battery: null, load: null, io: null
      }
    }
  } catch {
    return null
  }
}

// Numeric loopback only, no redirects, proxies or credentials. Bound the entire request,
// including a connected tunnel whose reverse side has disappeared.
export function requestMetrics(port: number, signal: AbortSignal): Promise<AgentReading | null> {
  const start = performance.now()
  return new Promise(resolve => {
    const req = get({
      host: '127.0.0.1', port, path: '/metrics', agent: false, maxHeaderSize: 4096,
      signal: AbortSignal.any([signal, AbortSignal.timeout(900)])
    }, res => {
      if (res.statusCode !== 200 || res.headers['content-type'] !== 'application/json') {
        res.destroy()
        return resolve(null)
      }
      let body = ''
      res.setEncoding('utf8')
      res.on('data', part => {
        body += part
        if (body.length > 65_536) { res.destroy(); resolve(null) }
      })
      res.on('error', () => resolve(null))
      res.on('end', () => resolve(parseMetrics(body, Date.now(), performance.now() - start)))
      res.on('close', () => resolve(null))
    })
    req.on('error', () => resolve(null))
  })
}

async function readPorts(): Promise<Record<string, unknown>> {
  try {
    const config = JSON.parse((await readFile(join(homedir(), '.orca-monitor.json'), 'utf8')).replace(/^\uFEFF/, ''))
    if (config?.ports && typeof config.ports === 'object') return config.ports
  } catch { /* Optional per-user overrides. */ }
  return {}
}

export function makeAgentProbe(request = requestMetrics, load = readPorts, now = Date.now) {
  const failures = new Map<number, { next: number; delay: number }>()
  return async (env: OrcaEnvEntry, signal: AbortSignal) => {
    const port = monitorPort(env, await load())
    if (!port || signal.aborted) return null
    const last = failures.get(port)
    if (last && last.next > now()) return null
    const reading = await request(port, signal).catch(() => null)
    if (reading) failures.delete(port)
    else if (!signal.aborted) {
      const delay = Math.min(120_000, (last?.delay ?? 7500) * 2)
      failures.set(port, { next: now() + delay, delay })
    }
    return reading
  }
}
