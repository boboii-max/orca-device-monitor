// Read-only cache. A request never causes a command or a fresh collection.
import { WindowsLocal } from '../src/worker/collectors/local-win32.ts'
import { createMetricsServer } from './server.ts'

if (process.platform !== 'win32') throw new Error('The Monitor agent requires Windows')
const collector = new WindowsLocal()
let latest = null, first = true
const server = createMetricsServer(() => latest)
server.listen(16868, '127.0.0.1', () => void poll())

async function poll() {
  const now = Date.now()
  if (latest && (now < latest.metrics.at || now - latest.metrics.at > 30_000)) {
    collector.resetDeltas()
    latest = null
    first = true
  }
  const sample = await collector.sample({
    now, panelOpen: true, wantNetwork: true, dgpuAllowed: true, dgpuOnce: false,
    diskMaxAgeSec: 30, blockDgpuOnBattery: true
  })
  // Wait for the initial CPU and network deltas. A machine with no adapter is valid.
  const warming = first && !sample.metrics.net
  first = false
  if (!warming && sample.metrics.cpu != null) latest = sample
  setTimeout(() => { void poll() }, warming ? 1000 : 5000)
}
