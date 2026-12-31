# Windows metrics agent

Use a private installation folder on the remote machine with Node.js 22.18+ and the repository's `agent/`, `src/` and `package.json` in their original layout. No npm install is needed. The agent reuses WindowsLocal and its persistent PowerShell helper. It samples roughly every five seconds, caches drive capacity for 30 seconds, and reads NVIDIA data when available. The two HTTP routes only read the cache. A cold or stale sample returns 503.

Only loopback access is supported. Any process with access to the loopback ports on the endpoints or jump host can read this host's metrics. Use a trusted jump host configured to keep reverse forwards on loopback. Check its listeners before use. Never publish these ports. No credentials or key material travel to the plugin.

Run this from a PowerShell terminal on the paired Windows host. Substitute an existing identity **path**, a verified SSH host and its port. The example maps the first machine. Choose a unique reverse port per machine, normally the paired Orca WebSocket port plus 100.

```powershell
.\agent\install-agent.ps1 -ReversePort 16868 -JumpHost user@jump.example -JumpPort 22 -IdentityFile "$HOME\.ssh\id_ed25519" -AtBoot
Invoke-RestMethod http://127.0.0.1:16868/health
```

On the Monitor desktop, forward the same ports through the same jump host.

```powershell
.\agent\install-agent.ps1 -LocalPorts (16868..16871) -JumpHost user@jump.example -JumpPort 22 -IdentityFile "$HOME\.ssh\id_ed25519"
Invoke-RestMethod http://127.0.0.1:16868/metrics
```

The optional tunnel uses SSH with strict host key checks. The agent alone can be installed without any SSH arguments. The installer registers hidden, restartable tasks for the current user. The default is logon. `-AtBoot` uses S4U and requires permission to register a startup task. The desktop needs only the tunnel task. Existing Orca tasks and scripts stay independent.

The worker tries the paired loopback WebSocket port plus 100. To override by saved environment ID or name, put `{"ports":{"RemoteBox1":18868,"RemoteBox2":0}}` in `~/.orca-monitor.json`. Zero disables probing for that machine. The worker only requests numeric loopback ports. It falls back to native diagnostics after a failure or a 900 ms timeout and retries with a 15–120 second backoff. Process details are unavailable through this agent.

To remove, stop and unregister only the tasks installed on that machine (`OrcaMonitorAgent`, `OrcaMonitorTunnel`). Check for surviving child processes with the exact installed agent path or exact monitor forwarding arguments before stopping them. Remove the corresponding launchers in `%LOCALAPPDATA%\OrcaMonitor\startup` and the dedicated installation folder if no longer needed.
