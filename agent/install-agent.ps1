# Run from a private per-user installation directory containing agent/ and src/.
[CmdletBinding()]
param(
    [ValidateRange(1024,65535)][int]$ReversePort = 16868,
    [int[]]$LocalPorts,
    [ValidatePattern('^[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.-]+$')][string]$JumpHost,
    [ValidateRange(1,65535)][int]$JumpPort = 22,
    [string]$IdentityFile,
    [string]$SshPath = (Get-Command ssh.exe -ErrorAction Stop | Select-Object -First 1).Source,
    [switch]$AtBoot
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if ($AtBoot) {
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType S4U -RunLevel Limited
} else {
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $account
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
}
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew

function Register-MonitorTask([string]$Name, [string]$Command) {
    if (Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue) { throw "Task $Name exists. Stop and remove it before reinstalling." }
    $launcher = Join-Path $env:LOCALAPPDATA "OrcaMonitor\startup\$Name.vbs"
    New-Item -ItemType Directory -Path (Split-Path $launcher) -Force | Out-Null
    $vb = 'Set shell = CreateObject("WScript.Shell")' + [Environment]::NewLine +
        'result = shell.Run("' + $Command.Replace('"','""') + '", 0, True)' + [Environment]::NewLine +
        'WScript.Quit 1'
    [IO.File]::WriteAllText($launcher, $vb, [Text.Encoding]::Unicode)
    $action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\wscript.exe" -Argument ('//B //NoLogo "{0}"' -f $launcher) -WorkingDirectory $root
    Register-ScheduledTask -TaskName $Name -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null
    Start-ScheduledTask -TaskName $Name
}

if ($LocalPorts -and !$JumpHost) { throw 'Local forwarding needs a jump host.' }
if ($JumpHost) {
    $key = (Get-Item -LiteralPath $IdentityFile -ErrorAction Stop).FullName
    $ssh = (Get-Item -LiteralPath $SshPath -ErrorAction Stop).FullName
    $forward = "-R 127.0.0.1:$($ReversePort):127.0.0.1:16868"
    if ($LocalPorts) {
        $forward = ($LocalPorts | ForEach-Object {
            if ($_ -lt 1024 -or $_ -gt 65535) { throw 'Invalid forward port' }
            "-L 127.0.0.1:$($_):127.0.0.1:$($_)"
        }) -join ' '
    }
    $tunnel = '"{0}" -N -T -F none -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=12 -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes -i "{1}" {2} -p {3} {4}' -f $ssh,$key,$forward,$JumpPort,$JumpHost
}
if (!$LocalPorts) {
    $node = (Get-Command node.exe -ErrorAction Stop | Select-Object -First 1).Source
    if (([version](& $node -p 'process.versions.node')) -lt [version]'22.18.0') { throw 'Node 22.18+ required' }
    Register-MonitorTask 'OrcaMonitorAgent' ('"{0}" "{1}\monitor-agent.mjs"' -f $node,$PSScriptRoot)
}
if ($JumpHost) { Register-MonitorTask 'OrcaMonitorTunnel' $tunnel }
