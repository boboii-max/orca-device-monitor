[English](README.md) | 简体中文

# Monitor for Orca

Monitor 是一个零运行时依赖的 [Orca](https://github.com/stablyai/orca) 设备监控插件。侧栏、状态栏与 Windows 浮窗可同时查看本机和已配对设备。WSL 默认关闭，可在设置中开启。

![Monitor for Orca](assets/cover.png)

## 安装方式

### 终端一行安装（推荐）

```bash
orca plugin install uiuing/orca-device-monitor
```

### Orca 桌面端安装

打开 **Settings → Plugins → Install from Git URL**，填入以下仓库地址：

```text
https://github.com/uiuing/orca-device-monitor
```

> 需要 Orca `>=1.4.300`。

## 界面预览

### 设备总览（浅色主题）

![Light overview of GPU Node, Mac Studio and Ubuntu Server with trend lines, temperatures, disk capacity and available memory.](assets/shot-1-overview-light.png)

*在总览中横向比较各设备的 CPU 与内存趋势。*

### 设备总览与状态栏联动（深色主题）

![Dark overview of three devices with a close-up of the Orca status bar showing GPU Node at 46% CPU and 62% memory.](assets/shot-2-overview-dark.png)

*单机模式下，状态栏可跟随当前焦点设备，实时保持 CPU 与内存可见。*

### 设备详情与按需诊断

![Ubuntu Server resource history, load, swap and disk usage next to the Processes table sorted by CPU, with Disk, Cores and Sensors controls.](assets/shot-3-detail-diagnostics.png)

*点击任意设备进入详情页，查看 6 小时资源历史、活跃 Orca Agent，以及按需展开的单项诊断（带内置 SVG 进程图标的 `Processes`、`Disk`、`Cores`、`Sensors`）。*

### 多主题原生适配与设置抽屉

![Mac Studio metrics in Default Light, Default Dark, Tokyo Night and Solarized next to the status bar settings and GPU Node preview.](assets/shot-4-themes-settings.png)

*界面自动适配默认浅色、默认深色、Tokyo Night、Solarized 等任意 Orca 主题，并在三段式设置抽屉中提供状态栏字段实时预览。*

## 核心特性

- **轻浮 Apple 风格总览与自适应排版（`320px` – `1386px+`）**
  - 总览可在趋势卡片与紧凑列表之间切换。设备超过 8 台时可搜索。
  - **单行动态指标与 6 小时渐变曲线（CPU / 内存 / GPU）**：在 `320px` 至 `1386px+` 全宽度范围内保持单行三列/双列紧凑排布，实时数值采用等宽对齐（`tabular-nums`），清晰区分 CPU 与 GPU 温度胶囊，并内置 `15m / 1h（默认）/ 6h` 渐变填充曲线（底层 6 小时 / 1500 点环形缓冲，支持冷启动 X 轴缩放）。鼠标悬停单块曲线即可擦洗查看该项历史时刻数值，移出即恢复实时值。
  - Windows 详情显示本机固定盘的已用空间、总容量、使用率与各盘符进度条。FUSE 网络盘不计入本机容量。面板打开后按物理网卡收发字节差值与实际采样间隔计算速率，上行与下行分别保留历史趋势。首次采样、网卡变更或计数回退时重建基线。
  - **首帧即出真实 CPU%**：本机 Linux、macOS 与 Windows 采集器在首次启动时执行轻量 `250ms` CPU 计数差值采样，首帧即展示真实占用率。
- **原生多主题适配与自动语言跟随**
  - 仅使用 Orca 白名单 `--orca-*` 主题变量配合 `color-mix()` 派生表面色，零 `@keyframes`、零 `infinite` 动画、零 `prefers-color-scheme`，自动兼容默认浅色、默认深色、Tokyo Night、Solarized 及用户自定义主题。
  - 自动跟随 `window.orca.locale`（`zh-CN` / `en-US`），无需手动切换语言。
- **默认静默告警（`devmon.prefs.v6`）与右对齐状态栏**
  - **多机常驻**默认开启。有配对设备时，状态栏显示本机和最多 5 台未隐藏的配对设备，优先按置顶和用户排序分配。标准模式接通电源时，关闭面板后每台设备约 30 秒刷新一次，错峰启动。点击对应项查看设备详情，在 Monitor 设置中关闭多机常驻可恢复单机跟踪。
  - **Windows 整机监控**可通过[只读代理](agent/README.md)启用。插件按配对回环 WebSocket 端口加 100 探测，支持在 `~/.orca-monitor.json` 写入 `{"ports":{"RemoteBox1":18868}}` 覆盖。代理可用时，面板、状态栏和浮窗显示整机 CPU。详情包含固定盘容量和上下行曲线。代理只监听回环地址，能够访问端口的本机或跳板机进程均能读取指标，请只使用可信跳板机。
  - 代理不可用时回退到原生诊断。**Orca CPU** 估算 Orca 及其托管终端占用的整机 CPU 容量。配对接口不提供整机 CPU 使用率。紧凑表格的整机 CPU 列显示 `—`，状态栏和悬浮窗用 `Orca` 标明进程范围。
  - Orca 1.4.327 桌面版汇总时混用了两种单位。Monitor 保留已折算的主进程、渲染进程和浏览器占比，只将其余用量除以逻辑核数。`app.other` 混合了终端守护进程和 Electron 辅助进程，接口无法拆分，统一按单核计量折算可能低估辅助进程的占用。无界面服务的进程用量统一按逻辑核数折算。Windows 进程采样间隔超过 10 秒时基线失效，因此按需补采一次。无法计算有效增量时保留整机内存，CPU 显示 `—`。
  - **Windows 悬浮监视器**可从面板顶部按钮、命令 `Monitor: Toggle Floating HUD` 或插件运行时双击 `hud/Launch-HUD.vbs` 打开。拖动卡片可移动，右键可切换置顶、调整透明度、刷新或退出。蓝色表示原生配对诊断，绿色表示整机采集。命名管道仅向通过凭据验证的客户端发送设备名、状态和 CPU、内存、GPU 使用率。凭据位于 `%LOCALAPPDATA%\OrcaMonitor`，仅当前用户可读。
  - **默认冷静中性（`alerts.enabled: false`）**：在线主机默认在状态栏（`主机名: CPU X% · 内存 Y%`）与面板温度胶囊中保持冷静中性样式，同时始终保留「离线」与「鉴权失败」连接故障提示。
  - **按需开启阈值告警**：在设置抽屉打开阈值告警后，即恢复橙/红异常高亮、异常优先分组，以及状态栏内温度/磁盘异常自动保底展示（严格控制在 Orca `≤64` UTF-16 字符预算与 `≤256` 字符单行提示内）。设备名最多显示 16 个字符，整条文本超出预算时自动收短。单机模式下点击状态栏项可展开或收起侧栏。
  - 配置沿用原存储键，兼容导入旧配置，保留显示名称和温标，忽略旧的远程连接目标。
- **硬件归因真温 °C 与多厂商 GPU 监控**
  - 所有温度读数严格归因到 `'cpu' | 'gpu' | 'disk' | 'battery' | 'other'`，并按部件分别设定告警/严重阈值：CPU / GPU `[80, 92]°C`、磁盘 / NVMe `[60, 70]°C`、电池 `[40, 45]°C`；无真实数字传感器时不伪造文字热感档位。
  - **macOS 免安装原生 AppleSMC + IOHID**：优先使用免密码 CLI 探针（`smctemp` / `macmon` / `osx-cpu-temp`），未安装时自动启用按需常驻 `IOKit.framework` 辅助进程（`python3` ctypes，60s 空闲自动退出，并保留 JXA 兜底），动态枚举 AppleSMC `#KEY`（覆盖 CPU、GPU、NAND/SSD、电池）及 IOHID 传感器。当 Apple Silicon GPU 空闲 0% 硬件断电（Power Gating）时，克制展示淡色「休眠」占位，绝不造假旧温度或闪烁。
  - **Linux `acpitz` 去噪与容器 cgroup**：`coretemp`、`k10temp`、`zenpower`、`cpu_thermal` 归因至 CPU，`nvme`（`Composite` 并按块设备映射）与 `drivetemp` 归因至磁盘，`BAT*` 归因至电池；存在专用 CPU 传感器时跳过慢速 `acpitz`/`iwlwifi`，每轮实时读取容器 cgroup v1/v2 的 CPU 与内存配额。
  - **多厂商与多卡 GPU 遥测**：支持 Apple Silicon（`IOAccelerator`）、Linux Intel DRM（`i915` / `xe` 核显）、多卡 NVIDIA（`nvidia-smi`，详情页展示每卡明细并在电池模式下自动保护混合独显休眠）及 AMD DRM（`gpu_busy_percent`）。
- **官方 Orca 焦点追踪、主机发现与按需诊断**
  - **只读 SQLite 焦点追踪**：`src/worker/orca-focus.ts` 使用 Node 内置 `node:sqlite` 以只读模式读取 `$ORCA_USER_DATA_PATH/profiles/*/profile-state.db`（及各平台默认路径），结合 WAL 感知 mtime 缓存（未变更时 `0` 次查询），按 `workspaceSession.activeWorkspaceExecutionHostId` > `ui.workspaceHostScope` > 本地 `workspace.readContext` > 活跃 Agent 主机 > `'local'` 精确解析焦点设备。
  - **配对接口实查**。2026-12-30 检查 Orca CLI 1.4.327 的 `--help`、`diagnostics --help`、`host --help` 和 `out/cli/diagnostics/diagnostics.js`。诊断仅注册 `diagnostics.memory`。<paired-env> 的 `orca diagnostics memory --json --environment <paired-env>` 返回整机内存、核心数、1 分钟负载及 Orca 进程与工作区 CPU，没有整机 CPU、分区容量、网卡收发字节或速率。额外的整机指标由可选代理提供。
  - 采集间隔可选标准 15 秒、省电 60 秒、实时 5 秒。实时模式在 5 分钟后自动回落。原生配对诊断每轮至少间隔 30 秒。
  - **详情页按需单项诊断**：`Processes`（内置 16×16 SVG 进程图标）、`Disk`、`Cores`、`Sensors` 四枚诊断标签保持单开互斥，仅在展开时按需采集，折叠或返回总览后立即停止；详情页仅在存在活跃（`working` / `waiting` / `blocked`）Agent 时显示 Agents 区块。

## 权限与隐私说明

- **完全本地运行、零外链、零遥测**：`dist/panel.html` 将全部 HTML、CSS、SVG 图标与脚本内联为单文件，零外部网络请求、零 CDN 资源、零埋点上报、零运行时 npm 依赖，完整兼容 Orca 桌面端与 Orca Web（`srcdoc` iframe）。
- **`orca-plugin.json` 中声明的 6 项最小权限及其用途**：

| 权限项 | 实际用途 |
| --- | --- |
| `storage:own` | 在插件独立存储空间持久化用户偏好（`devmon.prefs.v6`）与已确认的语言设置（`devmon.locale.v1`）。 |
| `settings:own` | 读写并同步 Orca 设置页中的 2 个顶层开关（`powerProfile` 与 `statusBarEnabled`）。 |
| `workspace:read` | 读取工作区列表与当前上下文，用于识别所属主机及追踪焦点设备。 |
| `workspace:write` | 在详情页点击活跃 Agent 或工作区入口时，调用 `workspace.open` 跳转至对应工作区。 |
| `agent:read` | 读取各主机上活跃（`working` / `waiting` / `blocked`）的 Agent 列表，用于详情页展示与焦点兜底。 |
| `notifications:show` | 在「实时 5s」自动回落至「标准 15s」，或开启阈值告警并触发持续严重告警时发送桌面通知。 |

## 平台支持

| 主机类型 | 采集方式 | 温度传感器 | GPU 支持 |
| --- | --- | --- | --- |
| **Linux（本机 / WSL）** | 直读 `/proc` 与 `/sys`（首帧 `250ms` CPU 差值； POSIX `sh` 与 BusyBox；感知 cgroup v1/v2 与 WSL 配额） | `coretemp`/`k10temp`/`zenpower`/`cpu_thermal`（CPU）、`nvme`/`drivetemp`（磁盘）、`BAT*`（电池）；`acpitz` 仅作兜底 | Intel DRM（`i915`/`xe`）、NVIDIA（`nvidia-smi`）、AMD DRM（`gpu_busy_percent`） |
| **macOS（本机）** | 原生 `os.cpus()`（首帧 `250ms` 差值）、`statfs('/System/Volumes/Data')`、`vm_stat`、`sysctl`、`pmset`、`df -kP`、`netstat` | 优先 `smctemp`/`macmon`/`osx-cpu-temp`，否则免安装原生 `IOKit` IOHID + AppleSMC（`python3` / JXA）采集 CPU、GPU、NAND/SSD、电池 | Apple Silicon `IOAccelerator` 利用率 |
| **Windows（本机）** | Node OS 和固定盘统计，PowerShell 读取物理网卡计数器 | 传感器可用时展示 | NVIDIA |
| **Windows 配对设备（只读代理）** | 整机 CPU、内存、固定分区与网卡速率 | GPU 温度（可用时） | NVIDIA |
| **Orca 配对设备（原生诊断）** | Orca 进程 CPU 与整机内存 | 未开放 | 未开放 |

## 架构目录

```text
orca-device-monitor/
├── orca-plugin.json           # 插件清单 v2（trusted-worker、插件页视觉资产、6 项最小权限、6 个右对齐状态栏槽位）
├── assets/                    # 静态 PNG 插件图标、封面与 4 张插件页截图
├── dist/panel.html            # 自包含单文件面板产物（HTML + CSS + JS）
├── scripts/build-panel.mjs    # 基于 Node 内置 stripTypeScriptTypes 的零依赖构建脚本
├── src/
│   ├── shared/                # 类型定义、prefs v6 及 v5–v1 迁移、中英 i18n、分部件温度/健康阈值、状态栏格式化
│   ├── worker/                # 调度引擎、6h 环形缓冲、node:sqlite 焦点读取器、CLI 发现、功耗策略、采集器与解析器
│   └── panel/                 # 隔离 HTML 面板（轻浮卡片总览、详情页、渐变曲线、SVG 进程图标、三段式设置抽屉）
└── test/
    ├── *.test.ts              # 单元测试（解析器、IOHID、焦点 DB、功耗策略、主机发现、状态栏、图片契约、远程脚本、引擎与 Worker）
    ├── smoke/local-smoke.ts   # 真实本机采集、首帧 CPU 差值、硬件温度归因与泄漏冒烟测试
    └── e2e/panel-e2e.ts       # 无头 Chrome CDP E2E 与 320px–1386px 响应式视觉矩阵测试
```

## 开发与验证

需要 Node.js `>=22.18`（零运行时依赖，`dist/panel.html` 无需 `node_modules` 即可构建）。

```bash
# 在 Orca 中加载本地开发插件
orca plugin dev load /path/to/orca-device-monitor

# 校验、审查与打包检查
npm run validate
npm run inspect
orca plugin check .

# 构建并校验自包含面板产物
npm run build
npm run check:build

# 运行测试套件
npm run test:node          # 纯 Node 单元测试（解析器、焦点、策略、引擎、包与图片契约）
npm run test               # 完整 Orca 插件测试框架（含 orca/testing Worker 套件）
npm run smoke              # 真实本机冒烟测试
npm run e2e                # 无头 Chrome CDP UI 与 srcdoc 矩阵验证

# 可选静态类型检查（仅安装 devDependencies）
npm install && npm run typecheck
```

> 提示：运行 `orca plugin inspect .` 前请确保插件根目录不含 `node_modules/`（`orca plugin inspect` 会拒绝包内的符号链接）。

## 开源许可

[MIT](LICENSE) © 2026 uiuing
