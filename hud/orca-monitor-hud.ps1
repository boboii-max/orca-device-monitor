param([string]$Endpoint, [switch]$SelfTest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$dir = Join-Path $env:LOCALAPPDATA 'OrcaMonitor'
$utf = [Text.UTF8Encoding]::new($false)
$script:pipe = $null
$script:pending = $null
$script:nextTry = [datetime]::MinValue

function Disconnect-Monitor {
    if ($script:pipe) { $script:pipe.Dispose() }
    $script:pipe = $null
    $script:pending = $null
    $script:nextTry = [datetime]::UtcNow.AddSeconds(3)
}

function Connect-Monitor {
    $files = Get-ChildItem -LiteralPath $dir -Filter 'orca-monitor-hud-*.key' -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTimeUtc -Descending
    foreach ($file in $files) {
        if ($file.BaseName -notmatch '^orca-monitor-hud-[0-9a-f]{32}$') { continue }
        if ($Endpoint -and $file.BaseName -ne $Endpoint) { continue }
        try {
            $credential = [IO.File]::ReadAllText($file.FullName)
            if ($credential -notmatch '^[0-9a-f]{64}$') { continue }
            $script:pipe = [IO.Pipes.NamedPipeClientStream]::new('.', $file.BaseName, 'InOut', 'Asynchronous', 'Identification')
            $script:pipe.Connect(50)
            $script:reader = [IO.StreamReader]::new($script:pipe, $utf)
            $script:writer = [IO.StreamWriter]::new($script:pipe, $utf)
            $script:writer.AutoFlush = $true
            $script:writer.WriteLine($credential)
            $script:pending = $script:reader.ReadLineAsync()
            return
        } catch { Disconnect-Monitor }
    }
    $script:nextTry = [datetime]::UtcNow.AddSeconds(3)
}

function New-MonitorElement([string]$xml) {
    [Windows.Markup.XamlReader]::Parse($xml)
}

$win = New-MonitorElement '
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
    WindowStyle="None" AllowsTransparency="True" Background="Transparent" ResizeMode="NoResize"
    SizeToContent="Height" Width="324" Topmost="True" ShowInTaskbar="False" Opacity="0.98"
    FontFamily="Segoe UI" FontSize="12" Foreground="#ECF0F6" Title="MONITOR" UseLayoutRounding="True" TextOptions.TextFormattingMode="Display">
  <Border Background="#171C25" CornerRadius="12" BorderThickness="1" BorderBrush="#394354" Padding="14,11">
    <StackPanel>
      <Grid Margin="0,0,0,8">
        <TextBlock FontWeight="SemiBold" Foreground="#83DDCC" Text="MONITOR" />
        <TextBlock Text="CPU" Margin="0,0,65,0" HorizontalAlignment="Right" Foreground="#9DAFC5" FontSize="11"/>
        <TextBlock Text="RAM" HorizontalAlignment="Right" Foreground="#9DAFC5" FontSize="11"/>
      </Grid>
      <Border Height="1" Background="#313A49" Margin="0,0,0,3"/>
      <ScrollViewer VerticalScrollBarVisibility="Auto" MaxHeight="410">
        <StackPanel Name="Rows"/>
      </ScrollViewer>
      <TextBlock Name="Footer" Margin="0,6,0,0" FontSize="11" Foreground="#9EADC2" Text="Connecting..."/>
    </StackPanel>
  </Border>
</Window>'
$win.Left = [Windows.SystemParameters]::WorkArea.Right - $win.Width - 22
$win.Top = [Windows.SystemParameters]::WorkArea.Top + 28
$rows = $win.FindName('Rows')
$footer = $win.FindName('Footer')
$win.Add_MouseLeftButtonDown({ $win.DragMove() })
$menu = [Windows.Controls.ContextMenu]::new()
$win.ContextMenu = $menu
function Add-MonitorMenu($title, [scriptblock]$action) {
    $item = [Windows.Controls.MenuItem]::new()
    $item.Header = $title
    $item.Add_Click($action)
    [void]$menu.Items.Add($item)
}
Add-MonitorMenu 'Always on top' { $win.Topmost = $this.IsChecked }
$menu.Items[0].IsCheckable = $true
$menu.Items[0].IsChecked = $true
foreach ($level in 70, 85, 100) {
    Add-MonitorMenu "Opacity $level%" { $win.Opacity = $this.Tag / 100.0 }
    $menu.Items[$menu.Items.Count - 1].Tag = $level
}
Add-MonitorMenu 'Refresh now' {
    try { if ($script:pipe) { $script:writer.WriteLine('refresh') } else { Connect-Monitor } }
    catch { Disconnect-Monitor }
}
Add-MonitorMenu 'Exit' { $win.Close() }

function Show-Monitor($frame) {
    $rows.Children.Clear()
    $footer.Visibility = if ($frame.devices.Count) { 'Collapsed' } else { 'Visible' }
    foreach ($d in $frame.devices) {
        $line = New-MonitorElement '
        <DockPanel xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Height="28">
            <Border Width="6" Height="6" Margin="0,0,9,0" CornerRadius="3"/>
            <TextBlock DockPanel.Dock="Right" Width="64" TextAlignment="Right" VerticalAlignment="Center" FontFamily="Consolas" FontSize="13" Foreground="#ACCAFF"/>
            <TextBlock DockPanel.Dock="Right" Width="64" TextAlignment="Right" VerticalAlignment="Center" FontFamily="Consolas" FontSize="13"/>
            <TextBlock DockPanel.Dock="Right" VerticalAlignment="Center" FontSize="10" Foreground="#AEBDCF"/>
            <TextBlock TextTrimming="CharacterEllipsis" VerticalAlignment="Center" FontWeight="Medium"/>
        </DockPanel>'
        $line.Children[0].Background = switch ($d.status) {
            'full' { '#51D9AC' }
            'basic' { '#71B6FE' }
            'probing' { '#F9C467' }
            default { '#F67985' }
        }
        $i = 1
        $cpuField = if ($d.status -eq 'basic') { 'orcaCpu' } else { 'cpu' }
        foreach ($metric in 'memory', $cpuField) {
            $v = $d.$metric
            $line.Children[$i].Text = if ($null -eq $v -or $d.status -notin 'basic','full') { [string][char]0x2014 }
                elseif ($metric -eq 'orcaCpu' -and $v -gt 0 -and $v -lt 1) {
                    if ($v -lt 0.01) { '<0.01%' } else { '{0:F2}%' -f $v }
                }
                elseif ($metric -eq 'orcaCpu' -and $v -lt 10) { '{0:0.#}%' -f $v }
                else { '{0:N0}%' -f $v }
            $i++
        }
        $line.Children[4].Text = $d.name
        if ($d.status -eq 'basic') { $line.Children[3].Text = 'Orca' }
        if ($d.status -eq 'full' -and $null -ne $d.gpu) { $line.Children[3].Text = 'GPU {0:N0}%' -f $d.gpu }
        $line.ToolTip = if ($d.status -eq 'basic') { "$($d.name) - Orca process estimate / System RAM (system CPU unavailable)" } else { "$($d.name) - $($d.status)" }
        [void]$rows.Children.Add($line)
    }
}

if ($SelfTest) {
    if ($Endpoint) {
        $acl = Get-Acl -LiteralPath (Join-Path $dir ($Endpoint + '.key'))
        $rules = $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])
        if (!$acl.AreAccessRulesProtected -or $rules.Count -ne 1 -or
            $rules[0].IdentityReference.Value -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value) { throw 'Invalid ACL' }
        Connect-Monitor
        if (!$script:pending -or !$script:pending.Wait(3000)) { throw 'No HUD frame' }
        Show-Monitor (ConvertFrom-Json -InputObject $script:pending.Result)
        Disconnect-Monitor
    } else {
        Show-Monitor (ConvertFrom-Json '{"devices":[{"name":"RemoteBox1","cpu":null,"orcaCpu":27,"memory":41,"gpu":null,"status":"basic"}]}')
    }
    if ($rows.Children.Count -ne 1 -or $rows.Children[0].Children[2].Text -ne '27%' -or $rows.Children[0].Children[3].Text -ne 'Orca') { throw 'WPF rendering failed' }
    $win.Close()
    return
}
$timer = [Windows.Threading.DispatcherTimer]::new()
$timer.Interval = [timespan]::FromMilliseconds(350)
$timer.Add_Tick({
    try {
        if (!$script:pipe -and [datetime]::UtcNow -ge $script:nextTry) { Connect-Monitor }
        if (!$script:pending -or !$script:pending.IsCompleted) { return }
        $json = $script:pending.GetAwaiter().GetResult()
        if (!$json) { throw 'Disconnected' }
        $frame = ConvertFrom-Json -InputObject $json
        if ($frame.quit) { $win.Close(); return }
        Show-Monitor $frame
        $script:pending = $script:reader.ReadLineAsync()
    } catch {
        Disconnect-Monitor
        $rows.Children.Clear()
        $footer.Text = 'Connecting...'
        $footer.Visibility = 'Visible'
    }
})
$timer.Start()
try { [void]$win.ShowDialog() }
finally { $timer.Stop(); Disconnect-Monitor }
