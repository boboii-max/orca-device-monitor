English | [简体中文](README.zh-CN.md)

# Monitor for Orca

Monitor displays local and paired device metrics in the [Orca](https://github.com/stablyai/orca) sidebar, status bar and Windows floating HUD. WSL monitoring is opt-in. The plugin has no runtime dependencies.

![Monitor for Orca](assets/cover.png)

## Installation

### Terminal (recommended)

```bash
orca plugin install uiuing/orca-device-monitor
```

### Orca Desktop

Open **Settings → Plugins → Install from Git URL** and enter:

```text
https://github.com/uiuing/orca-device-monitor
```

> Requires Orca `>=1.4.300`.

## Screenshots

### Overview (Light)

![Light overview of GPU Node, Mac Studio and Ubuntu Server with trend lines, temperatures, disk capacity and available memory.](assets/shot-1-overview-light.png)

*Compare CPU and memory trends across local and paired machines.*

### Overview & Status Bar (Dark)

![Dark overview of three devices with a close-up of the Orca status bar showing GPU Node at 46% CPU and 62% memory.](assets/shot-2-overview-dark.png)

*Single-device mode can follow the active device.*

### Device Detail & On-Demand Diagnostics

![Ubuntu Server resource history, load, swap and disk usage next to the Processes table sorted by CPU, with Disk, Cores and Sensors controls.](assets/shot-3-detail-diagnostics.png)

*Drill into any device for 6-hour resource history, active Orca agents, and single-open diagnostics (`Processes` with inline SVG process emblems, `Disk`, `Cores`, and `Sensors`).*

### Native Themes & Settings

![Mac Studio metrics in Default Light, Default Dark, Tokyo Night and Solarized next to the status bar settings and GPU Node preview.](assets/shot-4-themes-settings.png)

*Every surface adapts automatically to Orca's active theme (Default Light, Default Dark, Tokyo Night, Solarized, and custom themes), with a 3-section Settings drawer and live status bar preview.*

## Features

- **Elevated Overview-First Cockpit (`320px` – `1386px+`)**
  - Switch between trend cards and a compact list. Search appears above eight devices.
  - **Single-row dynamic metrics (CPU / Memory / GPU)**: compact inner tiles keep CPU, memory, and GPU on a single row across all widths (`320px` – `1386px+`), pairing live `tabular-nums` readings and clearly attributed CPU/GPU °C pills with gradient-filled sparklines over a `15m / 1h (default) / 6h` window (backed by a 6-hour / 1500-point ring buffer with cold-start X-axis scaling). Hovering scrubs only that tile's historical timestamp and value.
  - Windows details show used and total space for local fixed drives, excluding FUSE mounts. While the panel is open, byte-counter deltas from active physical adapters yield separate download and upload history. New adapters and counter resets establish fresh baselines.
  - **Fast first-frame CPU reading**: local Linux, macOS, and Windows collectors take a lightweight `250ms` CPU counter delta on startup so real CPU% renders on the first frame.
- **Native Themes & Automatic Locale**
  - Styled exclusively with Orca's allowlisted `--orca-*` tokens via `color-mix()` — zero `@keyframes`, zero `infinite` animations, and zero `prefers-color-scheme`. Adapts cleanly across light, dark, and custom Orca themes.
  - Follows `window.orca.locale` automatically (`en-US` and `zh-CN`) with no manual language toggle.
- **Calm by Default (`devmon.prefs.v6`) & Right-Aligned Status Bar**
  - **Show multiple devices** is on by default. When paired devices exist, the status bar shows this machine plus up to five visible paired devices, prioritizing pins and user order. On AC with Standard selected, background samples run every 30 seconds per device with staggered starts. Click a slot to open that device. Turn the switch off in Monitor settings for single-device tracking.
  - **Windows system metrics** use an optional [read-only agent](agent/README.md). Monitor probes the paired loopback WebSocket port plus 100. Override it in `~/.orca-monitor.json` with `{"ports":{"RemoteBox1":18868}}`. The panel, HUD and status bar show system CPU. Details include fixed partitions and bidirectional traffic. Use only trusted jump hosts. Any process with access to the loopback ports can read metrics.
  - When the agent is unavailable, Monitor falls back to native diagnostics. **Orca CPU** estimates the share of machine capacity used by Orca and its managed terminals. Pairing does not expose overall CPU utilization. The compact system CPU column shows `—`. Status items and the HUD label the separate process reading `Orca`.
  - In Orca 1.4.327, Desktop reports normalized Electron CPU and per-core terminal CPU in the same total. Monitor preserves the main, renderer and browser shares and divides the remainder by the logical processor count. The API combines the PTY daemon with Electron helpers in `app.other`. Treating this mixed group as per-core can underestimate the helper share. A headless daemon uses per-core accounting throughout. Windows process deltas expire after 10 seconds, so Monitor takes a second snapshot when needed. An invalid delta leaves CPU unavailable and retains system memory.
  - **Windows floating HUD** opens from the panel toolbar, the command `Monitor: Toggle Floating HUD`, or `hud/Launch-HUD.vbs` with the worker running. Drag to move and right-click to change opacity, toggle always-on-top, refresh or quit. Blue indicates native pairing diagnostics. Green indicates system metrics. A local named pipe requires a per-worker token stored under `%LOCALAPPDATA%\OrcaMonitor` with a current-user-only ACL. The HUD receives device names, status, CPU, memory and GPU usage.
  - **Quiet default (`alerts.enabled: false`)**: online hosts keep a calm, neutral right-aligned status bar (`Host: CPU X% · Mem Y%`) and neutral temperature pills while preserving `offline` and `auth failed` connection alerts.
  - **Opt-in threshold alerts**: enabling threshold alerts in Settings restores automatic warning/critical highlights (orange/red), attention-priority grouping, and automatic thermal/disk escalation in the status bar under Orca's `≤64`-char UTF-16 budget (with a `≤256`-char single-line tooltip). Device names show up to 16 characters and shorten automatically when the text would exceed that budget. In single-device mode, clicking the item toggles the sidebar.
  - Preferences keep their storage key. Legacy imports preserve names and temperature units while discarding old connection targets.
- **Hardware-Attributed True °C Temperatures & Multi-Vendor GPU**
  - Every temperature reading is attributed to `'cpu' | 'gpu' | 'disk' | 'battery' | 'other'` with per-component warning/critical thresholds: CPU/GPU `[80, 92]°C`, Disk/NVMe `[60, 70]°C`, Battery `[40, 45]°C`. Never fabricates text thermal labels when no real numeric sensor exists.
  - **Zero-install native macOS AppleSMC + IOHID**: prefers passwordless CLI probes (`smctemp` / `macmon` / `osx-cpu-temp`) when installed, falling back to an on-demand persistent `IOKit.framework` helper (`python3` ctypes with 60 s idle exit, plus JXA fallback) that dynamically enumerates AppleSMC `#KEY` sensors (CPU, GPU, NAND/SSD, battery) and IOHID die sensors. When Apple Silicon power-gates the GPU at 0% idle, Monitor honestly shows a subtle muted `Idle` badge instead of faking stale temperatures or flickering.
  - **Linux `acpitz` denoising & container cgroups**: attributes `coretemp`, `k10temp`, `zenpower`, and `cpu_thermal` to CPU, `nvme` (`Composite`, mapped per block device) and `drivetemp` to Disk, and `BAT*` to Battery; skips slow `acpitz`/`iwlwifi` when dedicated CPU sensors exist and reads live container cgroup v1/v2 CPU and memory quotas every tick.
  - **GPU telemetry**: supports Apple Silicon (`IOAccelerator`), Linux Intel DRM (`i915` / `xe`), multi-GPU NVIDIA (`nvidia-smi` with per-GPU Detail breakdown and automatic battery dGPU sleep protection), and AMD DRM (`gpu_busy_percent`).
- **Official Orca Focus Tracking, Discovery & On-Demand Diagnostics**
  - **Read-only SQLite focus tracking**: `src/worker/orca-focus.ts` reads `$ORCA_USER_DATA_PATH/profiles/*/profile-state.db` (and platform default Orca data paths) strictly read-only via Node's built-in `node:sqlite` with WAL-aware mtime caching (`0` queries when unchanged), prioritizing `workspaceSession.activeWorkspaceExecutionHostId` > `ui.workspaceHostScope` > local `workspace.readContext` > active agent host > `'local'`.
  - **Pairing verification**. On 2026-12-30, Orca CLI 1.4.327 help, diagnostics and host commands, and `out/cli/diagnostics/diagnostics.js` exposed only `diagnostics.memory` for metrics. Running `orca diagnostics memory --json --environment <paired-env>` returned system memory, core count, one-minute load and Orca process/worktree CPU. It returned no machine-wide CPU, partition capacity, adapter byte counters or rates. The optional agent supplies these extra metrics.
  - Standard, Eco and Live request 15, 60 and 5 second intervals. Live expires after five minutes. Native paired diagnostics run at least 30 seconds apart.
  - **On-demand Detail diagnostics**: four single-open host chips (`Processes` with inline 16×16 SVG process emblems, `Disk`, `Cores`, `Sensors`) collect only while expanded and stop immediately on collapse or return to Overview. The Agents section lists only active (`working` / `waiting` / `blocked`) agents and is omitted when none are active.

## Permissions & Privacy

- **Local-only & self-contained**: `dist/panel.html` bundles all HTML, CSS, SVG icons, and JS into a single file with zero external network requests, zero CDN assets, zero telemetry, and zero runtime npm dependencies. Works identically in Orca Desktop and Orca Web (`srcdoc` iframe).
- **Minimal 6 capabilities declared in `orca-plugin.json`**:

| Capability | Why Monitor Needs It |
| --- | --- |
| `storage:own` | Persists plugin preferences (`devmon.prefs.v6`) and confirmed locale (`devmon.locale.v1`) in Monitor' isolated plugin storage. |
| `settings:own` | Syncs the two top-level Orca Settings entries (`powerProfile` and `statusBarEnabled`). |
| `workspace:read` | Lists workspaces and reads the active workspace context to map hosts and track focus. |
| `workspace:write` | Opens the corresponding Orca workspace (`workspace.open`) when you click an active agent or workspace link in Detail view. |
| `agent:read` | Reads active agent states (`working` / `waiting` / `blocked`) per host for Detail view and focus fallback. |
| `notifications:show` | Notifies when `Live 5s` auto-reverts to `Standard 15s`, or when threshold alerts are enabled and a sustained critical alert fires. |

## Platform Support

| Host Type | Collection Method | Temperature | GPU |
| --- | --- | --- | --- |
| **Linux (local / WSL)** | Direct `/proc` & `/sys` reads (`250ms` initial CPU delta, POSIX `sh` + BusyBox compatible, cgroup v1/v2 & WSL quota aware) | `coretemp`/`k10temp`/`zenpower`/`cpu_thermal` (CPU), `nvme`/`drivetemp` (Disk), `BAT*` (Battery); `acpitz` fallback-only | Intel DRM (`i915`/`xe`), NVIDIA (`nvidia-smi`), AMD DRM (`gpu_busy_percent`) |
| **macOS (local)** | Native `os.cpus()` (`250ms` initial delta), `statfs('/System/Volumes/Data')`, `vm_stat`, `sysctl`, `pmset`, `df -kP`, `netstat` | `smctemp`/`macmon`/`osx-cpu-temp` or zero-install native `IOKit` IOHID + AppleSMC (`python3` / JXA) for CPU, GPU, NAND/SSD, Battery | Apple Silicon `IOAccelerator` utilization |
| **Windows (local)** | Node OS and fixed-drive stats, PowerShell adapter counters | When sensors are available | NVIDIA |
| **Paired Windows with agent** | System CPU, memory, fixed partitions and network rates | GPU when available | NVIDIA |
| **Paired Orca servers (native diagnostics)** | Orca CPU and system memory | Unavailable | Unavailable |

## Architecture

```text
orca-device-monitor/
├── orca-plugin.json           # Plugin manifest v2 (trusted-worker, assets, 6 minimal capabilities, 6 right status bar slots)
├── assets/                    # Static PNG plugin icon, cover, and 4 listing screenshots
├── dist/panel.html            # Built self-contained panel bundle (HTML + CSS + JS)
├── scripts/build-panel.mjs    # Zero-dependency bundler using Node's stripTypeScriptTypes
├── src/
│   ├── shared/                # Types, prefs v6 + v5–v1 migration, i18n, per-component health/temp thresholds, status bar formatter
│   ├── worker/                # Engine, 6h ring buffer, node:sqlite Orca focus reader, CLI discovery, power policy, collectors/parsers
│   └── panel/                 # Isolated HTML UI (elevated Overview cards, Detail view, sparklines, SVG process icons, 3-section Settings)
└── test/
    ├── *.test.ts              # Unit, parser, IOHID, focus-db, policy, discovery, status bar, manifest media, remote-script, engine & worker tests
    ├── smoke/local-smoke.ts   # Real-host local collection, fast CPU delta, hardware temp attribution & leak smoke test
    └── e2e/panel-e2e.ts       # Headless Chrome CDP E2E & responsive visual matrix (320px – 1386px)
```

## Development & Verification

Requires Node.js `>=22.18` (zero runtime dependencies; `dist/panel.html` builds without `node_modules`).

```bash
# Load in Orca for local development
orca plugin dev load /path/to/orca-device-monitor

# Validate, inspect, and check plugin package
npm run validate
npm run inspect
orca plugin check .

# Build & verify self-contained panel bundle
npm run build
npm run check:build

# Run test suites
npm run test:node          # Pure Node unit, parser, focus, policy, engine & package/media tests
npm run test               # Full Orca plugin test harness (includes orca/testing worker suite)
npm run smoke              # Real local-host smoke test
npm run e2e                # Headless Chrome CDP UI & srcdoc matrix verification

# Optional static type check (installs devDependencies only)
npm install && npm run typecheck
```

> Note: Keep `node_modules/` removed before running `orca plugin inspect .`, because `orca plugin inspect` rejects symlinks inside the plugin root.

## License

[MIT](LICENSE) © 2026 uiuing
