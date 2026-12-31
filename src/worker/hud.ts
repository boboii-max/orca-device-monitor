// The HUD only receives telemetry after presenting the per-worker credential.
// Windows creates its rendezvous file with a protected current-SID-only DACL.
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import { createServer, type Socket } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { run, track } from './exec.ts'
import type { Engine } from './engine.ts'

const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const psArgs = ['-NoLogo', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden']
const hudFile = fileURLToPath(new URL('../../hud/orca-monitor-hud.ps1', import.meta.url))
const register = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = [Security.AccessControl.FileSecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'Allow'))
$path = [Console]::ReadLine()
[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path))
$file = [IO.FileStream]::new($path, 'CreateNew', [Security.AccessControl.FileSystemRights]::Write, 'None', 4096, 'None', $acl)
try {
  $data = [Text.Encoding]::ASCII.GetBytes([Console]::ReadLine())
  $file.Write($data, 0, $data.Length)
} finally { $file.Dispose() }
`

export type HudSource = Pick<Engine, 'hudPayload' | 'setHudSubscribers' | 'sampleNow' | 'visible'>

export function serveHud(source: HudSource, token: string) {
  const sockets = new Set<Socket>()
  const clients = new Set<Socket>()
  let timer: ReturnType<typeof setInterval> | undefined
  let lastRefresh = 0
  function push(): void {
    if (!clients.size) return
    const payload = JSON.stringify(source.hudPayload()) + '\n'
    for (const client of clients) if (!client.writableNeedDrain) client.write(payload)
  }
  const server = createServer((socket) => {
    sockets.add(socket)
    socket.on('error', () => socket.destroy())
    socket.on('close', () => {
      sockets.delete(socket)
      if (!clients.delete(socket)) return
      if (!clients.size) clearInterval(timer)
      source.setHudSubscribers(clients.size)
    })
    socket.setTimeout(4000, () => socket.destroy())
    let pending = ''
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
      pending += chunk
      if (pending.length > 512) return socket.destroy()
      let end: number
      while ((end = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, end).trim()
        pending = pending.slice(end + 1)
        if (!clients.has(socket)) {
          const input = Buffer.from(line)
          if (input.length !== token.length || !timingSafeEqual(input, Buffer.from(token))) return socket.destroy()
          socket.setTimeout(0)
          clients.add(socket)
          source.setHudSubscribers(clients.size)
          if (clients.size === 1) {
            timer = setInterval(push, 2000)
            timer.unref()
          }
          push()
        } else if (line === 'refresh' && Date.now() - lastRefresh > 2000) {
          lastRefresh = Date.now()
          source.sampleNow(source.visible().map((h) => h.id))
        }
      }
    })
  })
  server.maxConnections = 8
  return {
    server,
    dismiss() {
      if (!clients.size) return false
      for (const client of clients) client.end('{"quit":true}\n')
      return true
    },
    close() {
      clearInterval(timer)
      for (const socket of sockets) socket.destroy()
      if (server.listening) server.close()
    }
  }
}

export async function startHud(source: HudSource) {
  const name = 'orca-monitor-hud-' + randomBytes(16).toString('hex')
  const token = randomBytes(32).toString('hex')
  const file = join(process.env.LOCALAPPDATA!, 'OrcaMonitor', name + '.key')
  const service = serveHud(source, token)
  try {
    await new Promise<void>((resolve, reject) => {
      service.server.once('error', reject)
      service.server.listen('\\\\.\\pipe\\' + name, resolve)
    })
    service.server.unref()
    const result = await run(powershell, [...psArgs, '-Command', register], { timeoutMs: 8000, input: file + '\n' + token + '\n' })
    if (result.code !== 0 || result.timedOut) throw new Error('Could not register the private HUD endpoint')
  } catch (err) {
    service.close()
    throw err
  }
  let launching = false
  return {
    endpoint: name,
    async toggle() {
      if (service.dismiss() || launching) return
      launching = true
      const child = spawn(powershell, [...psArgs, '-STA', '-ExecutionPolicy', 'Bypass', '-File', hudFile, '-Endpoint', name], {
        windowsHide: true, stdio: 'ignore'
      })
      track(child)
      child.once('close', () => { launching = false })
      await new Promise<void>((resolve, reject) => {
        child.once('spawn', resolve)
        child.once('error', reject)
      })
    },
    async close() {
      service.close()
      await unlink(file).catch(() => undefined)
    }
  }
}
