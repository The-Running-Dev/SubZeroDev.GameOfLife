#requires -Version 7.4
<#
.SYNOPSIS
Installs, plays, upgrades, reinstalls and uninstalls one kind of package, checking that saved games
are untouched by every one of those steps. Run by Invoke-Acceptance.ps1 as a throwaway user.

.DESCRIPTION
Drives the packaged release build through Windows UI Automation: nothing in the app is changed or
opened up for the test.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Setup', 'MSI', 'Portable')][string]$Installer,
    [Parameter(Mandatory)][string]$Work,
    [Parameter(Mandatory)][string]$CandidateVersion,
    [Parameter(Mandatory)][string]$BaselineVersion
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$results = Join-Path $Work 'results'
Start-Transcript -Path (Join-Path $results 'log.txt') | Out-Null
$checks = [ordered]@{}
$window = $null

. (Join-Path $Work 'Provenance.ps1')
. (Join-Path $Work 'DevTools.ps1')
$expected = Get-Content -LiteralPath (Join-Path $Work 'expected.json') -Raw | ConvertFrom-Json -AsHashtable
$buildInfoHash = $null

$id = 'SubZeroDev.GooseInTheBusLane'
$title = 'Goose in the Bus Lane'
$local = [Environment]::GetFolderPath('LocalApplicationData')
$data = Join-Path $local 'GooseInTheBusLane'
# Where the game kept its saves under its former name. The first start copies them; nothing may change them.
$former = Join-Path $local 'LifeInTheFastLane'
$saves = Join-Path $data 'saves'
$installed = Join-Path $local $id
$portable = Join-Path $Work 'portable'

function Pass([string]$Name, [string]$Detail = 'passed') { $checks[$Name] = $Detail; Write-Output "CHECK $Name : $Detail" }
function Assert([bool]$Condition, [string]$Message) { if (-not $Condition) { throw $Message } }
function Wait-Until([string]$What, [scriptblock]$Condition, [int]$Seconds = 60) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ($true) {
        $value = & $Condition
        if ($value) { return $value }
        if ((Get-Date) -gt $deadline) { throw "Timed out waiting for $What." }
        Start-Sleep -Milliseconds 500
    }
}

# --- what is on disk -------------------------------------------------------------------------
function Get-Inventory([string]$Folder) {
    if (-not (Test-Path -LiteralPath $Folder)) { return @() }
    @(Get-ChildItem -LiteralPath $Folder -Recurse -File -Force | ForEach-Object {
            '{0}  {1}' -f (Get-FileHash -LiteralPath $_.FullName).Hash, [IO.Path]::GetRelativePath($Folder, $_.FullName)
        } | Sort-Object)
}
function Get-BothInventories {
    @(Get-Inventory $data | ForEach-Object { "new  $_" }) + @(Get-Inventory $former | ForEach-Object { "former  $_" })
}
function Assert-FormerUntouched([string]$When) {
    $difference = Compare-Object @($seeded) @(Get-Inventory $former)
    Assert (-not $difference) "The former save folder changed $($When):`n$($difference | Out-String)"
}
# Runs one install, upgrade or uninstall step and requires every file of the player's to be as it was.
function Invoke-Preserving([string]$Name, [scriptblock]$Step) {
    $before = @(Get-BothInventories)
    Assert ($before.Count -ge 5) "There is nothing to preserve before $Name."
    & $Step
    $after = @(Get-BothInventories)
    $difference = Compare-Object $before $after
    $before | Set-Content (Join-Path $results "inventory-$Name-before.txt")
    $after | Set-Content (Join-Path $results "inventory-$Name-after.txt")
    Assert (-not $difference) "$Name changed the player's data:`n$($difference | Out-String)"
    Assert-FormerUntouched "after $Name"
    Pass "saves unchanged by $Name" "$($before.Count) files in the old and new folders, identical SHA-256"
}
function Get-Slots {
    Get-ChildItem -LiteralPath $saves -Filter 'auto-*.json' | ForEach-Object {
        try { $record = Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json; $envelope = $record.current | ConvertFrom-Json }
        catch { return }
        [pscustomobject]@{ Name = $record.slotId; Generation = $record.generation; Week = $envelope.state.kindState.calendar.currentWeek }
    }
}

# --- install, upgrade, uninstall -------------------------------------------------------------
function Get-Package([string]$Version, [string]$Kind) {
    $folder = Join-Path $Work ($Version -eq $CandidateVersion ? 'candidate' : 'baseline')
    $suffix = @{ Setup = '-win-stable-Setup.exe'; MSI = '-win-stable.msi'; Portable = '-win-stable-Portable.zip' }[$Kind]
    Join-Path $folder "$id-$Version$suffix"
}
function Invoke-Program([string]$File, [string[]]$Arguments, [string]$What, [switch]$ExpectFailure) {
    $process = Start-Process -FilePath $File -ArgumentList $Arguments -PassThru
    if (-not $process.WaitForExit(180000)) { $process.Kill($true); throw "$What did not finish in 3 minutes." }
    if ($ExpectFailure) { Assert ($process.ExitCode -ne 0) "$What reported success." }
    else { Assert ($process.ExitCode -eq 0) "$What failed with exit code $($process.ExitCode)." }
    $process.ExitCode
}
function Invoke-Msi([string]$Action, [string]$Package, [string[]]$Extra = @(), [switch]$ExpectFailure) {
    $log = Join-Path $results "msi-$($Action.Trim('/'))-$([Guid]::NewGuid().ToString('N').Substring(0, 6)).log"
    Invoke-Program msiexec.exe (@($Action, "`"$Package`"", '/qn', '/norestart', '/L*v', "`"$log`"") + $Extra) "msiexec $Action" -ExpectFailure:$ExpectFailure | Out-Null
}
function Get-Entries {
    $keys = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    # Entries marked as system components are not shown in Settings; Velopack's MSI hides Windows
    # Installer's own entry that way and writes the visible one itself.
    @(Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object {
            $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq $title -and
            -not ($_.PSObject.Properties['SystemComponent'] -and $_.SystemComponent -eq 1) })
}
function Get-Shortcuts {
    $folders = [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('DesktopDirectory')
    @($folders | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | ForEach-Object { Get-ChildItem -LiteralPath $_ -Recurse -Filter "$title.lnk" })
}
function Install([string]$Version) {
    switch ($Installer) {
        Setup { Invoke-Program (Get-Package $Version Setup) @('--silent', '--log', "`"$results\setup-$Version.log`"") 'Setup.exe' | Out-Null }
        MSI { Invoke-Msi '/i' (Get-Package $Version MSI) }
        Portable {
            if (Test-Path -LiteralPath $portable) { Remove-Item -LiteralPath $portable -Recurse -Force }
            Expand-Archive -LiteralPath (Get-Package $Version Portable) -DestinationPath $portable
        }
    }
}
function Uninstall([string]$Version) {
    switch ($Installer) {
        Setup {
            $command = @(Get-Entries)[0].QuietUninstallString
            $log = Join-Path $results "uninstall-$([Guid]::NewGuid().ToString('N').Substring(0, 6)).log"
            Invoke-Program cmd.exe @('/s', '/c', "`"$command --log `"$log`"`"") 'uninstall' | Out-Null
            # Velopack removes the install folder from a delayed command, about three seconds after
            # the uninstaller has exited. An install made before then is removed by it.
            Wait-Until 'the install folder to be removed' { -not (Test-Path -LiteralPath $installed) } | Out-Null
        }
        MSI { Invoke-Msi '/x' (Get-Package $Version MSI) }
    }
}
function Get-AppFolder { Join-Path ($Installer -eq 'Portable' ? $portable : $installed) 'current' }
function Assert-Installed([string]$Version) {
    $app = Get-AppFolder
    $product = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $app 'GooseInTheBusLane.dll')).ProductVersion.Split('+')[0]
    Assert ($product -eq $Version) "The installed program is $product, not $Version."
    if ($Installer -ne 'Portable') {
        $entries = @(Get-Entries)
        Assert ($entries.Count -eq 1) "Installed apps lists $($entries.Count) entries: $($entries.PSPath -join ', ')"
        Assert ($entries[0].DisplayVersion -eq $Version) "Installed apps says $($entries[0].DisplayVersion), not $Version."
        Assert (@(Get-Shortcuts).Count -ge 1) 'There is no shortcut.'
    }
    $text = Get-Content -LiteralPath (Join-Path $app 'build-info.json') -Raw -ErrorAction SilentlyContinue
    Assert-BuildInfo $text $expected $Version "The installed $Installer package"
    $portableZip = Get-Package $Version Portable
    Assert ($text -ceq (Get-ZipText $portableZip 'current/build-info.json')) 'What was installed is not the build the portable zip holds.'
    $script:buildInfoHash = Get-TextHash $text
    Pass "version $Version installed"
    Pass "installed build $Version" "commit $($expected.commit), engine $($expected.engineCommit), Automation $($expected.automationCommit)"
}

# --- the running game ------------------------------------------------------------------------
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
$UIA = [Windows.Automation.AutomationElement]
function Find([string]$Name, $Type = $null) {
    $all = $script:window.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition)
    foreach ($element in $all) {
        try {
            if ($element.Current.Name -like $Name -and (-not $Type -or $element.Current.ControlType -eq $Type)) { return $element }
        }
        catch [Windows.Automation.ElementNotAvailableException] { }
    }
}
function Button([string]$Name) { Wait-Until "the '$Name' button" { Find $Name ([Windows.Automation.ControlType]::Button) } }
function Press($Element) {
    $pattern = $null
    if ($Element.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) { $pattern.Invoke(); return }
    if ($Element.TryGetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$pattern)) { $pattern.Expand(); return }
    throw "'$($Element.Current.Name)' cannot be pressed."
}
function Get-Processes { @(Get-Process GooseInTheBusLane -ErrorAction SilentlyContinue) }
function Get-Browsers {
    @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like '*GooseInTheBusLane*' })
}
function Start-Game {
    Assert (@(Get-Processes).Count -eq 0) 'The game is already running.'
    $file = if ($Installer -eq 'Portable') { Join-Path $portable "$title.exe" } else { @(Get-Shortcuts)[0].FullName }
    Start-Process -FilePath $file | Out-Null
    $process = Wait-Until 'the game window' { Get-Processes | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1 }
    Assert ($process.Path.StartsWith((Get-AppFolder), [StringComparison]::OrdinalIgnoreCase)) "The game started from $($process.Path)."
    $script:window = $UIA::FromHandle($process.MainWindowHandle)
    Button 'New game' | Out-Null
    $process
}
function Stop-Game {
    $process = Get-Processes | Select-Object -First 1
    Assert ($null -ne $process) 'The game is not running.'
    Assert $process.CloseMainWindow() 'The window did not take a close request.'
    Assert $process.WaitForExit(30000) 'The game did not close.'
    Wait-Until 'the browser processes to end' { @(Get-Browsers).Count -eq 0 } | Out-Null
    $script:window = $null
}
# A click made while the last change is still being written is ignored, so press until it lands.
function Press-Until([string]$Name, [scriptblock]$Done) {
    # Not $Condition: Wait-Until has a parameter of that name, which would hide this one inside the block.
    Wait-Until "'$Name' to take effect" {
        if (& $Done) { return $true }
        $button = Find $Name ([Windows.Automation.ControlType]::Button)
        if ($button) { try { Press $button } catch { Write-Verbose "$_" } }
        Start-Sleep -Seconds 2
        & $Done
    } | Out-Null
}
function Start-NewGame {
    Press (Wait-Until 'the seed field' { Find 'Game seed (optional)' })
    $edit = Wait-Until 'the seed box' { Find '*' ([Windows.Automation.ControlType]::Edit) }
    $edit.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue('parity-1')
    Press-Until 'New game' { Find 'Market*' ([Windows.Automation.ControlType]::Button) }
}

try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    Assert (-not ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) 'The test account is an administrator.'
    Pass 'standard user' $identity.Name
    $online = $true
    try { Invoke-WebRequest 'https://www.microsoft.com' -TimeoutSec 10 -UseBasicParsing | Out-Null } catch { $online = $false }
    Assert (-not $online) 'The test account can still reach the network.'
    Pass 'no network for this account' 'outbound blocked by the firewall'
    Assert (-not (Test-Path -LiteralPath $data) -and -not (Test-Path -LiteralPath $former) -and -not (Test-Path -LiteralPath $installed)) 'This profile has been used before.'

    # Saves as a player might already have them, from the unpackaged builds before there was an installer.
    New-Item -ItemType Directory -Force -Path "$former\saves\quarantine", "$former\webview" | Out-Null
    $historical = (Get-Content (Join-Path $Work 'previous-build.json') -Raw | ConvertFrom-Json).worked
    $historicalWeek = ($historical | ConvertFrom-Json).state.kindState.calendar.currentWeek
    $record = [ordered]@{ slotFormat = 1; slotId = 'auto-historical'; generation = 3; current = $historical; savedAt = '2026-01-02T00:00:00.000Z' }
    $record | ConvertTo-Json -Compress | Set-Content "$former\saves\auto-historical.json" -NoNewline
    $record | ConvertTo-Json -Compress | Set-Content "$former\saves\auto-historical.bak" -NoNewline
    '{ a save that was cut off' | Set-Content "$former\saves\quarantine\auto-broken.json" -NoNewline
    '{ and another' | Set-Content "$former\saves\auto-damaged.json" -NoNewline
    'kept' | Set-Content "$former\webview\player-setting.txt" -NoNewline
    $seeded = @(Get-Inventory $former)

    Invoke-Preserving 'install' { Install $BaselineVersion }
    Assert-Installed $BaselineVersion

    # First launch: the old save loads, then a new game is played for a week.
    $process = Start-Game
    Pass 'installed app launches offline'
    # Only the copied files are read: the running browser holds some of its own open.
    $missing = @($seeded | Where-Object {
            $hash, $file = $_ -split '  ', 2
            $path = Join-Path $data $file
            -not (Test-Path -LiteralPath $path) -or (Get-FileHash -LiteralPath $path).Hash -ne $hash
        })
    Assert (-not $missing) "The first start did not copy:`n$($missing -join "`n")"
    Assert-FormerUntouched 'after the first start'
    Pass 'first start copies the saves under the former name' "$($seeded.Count) files, identical SHA-256, former folder unchanged"
    Assert (@(Get-Browsers).Count -gt 0) 'No browser process was found to inspect.'
    $runtime = $process.Modules | Where-Object ModuleName -eq 'coreclr.dll'
    Assert ($runtime.FileName.StartsWith((Get-AppFolder), [StringComparison]::OrdinalIgnoreCase)) "The .NET runtime came from $($runtime.FileName)."
    Pass 'uses its own .NET runtime' $runtime.FileName
    $arguments = @(Get-Browsers | ForEach-Object CommandLine) -join "`n"
    Assert ($arguments -like '*msedgewebview2*') 'No browser process could be inspected.'
    Assert ($arguments -notlike '*--remote-debugging*') 'Remote debugging is switched on.'

    # The historical save is loaded from the list and shows its own week.
    Press (Button "Load: Autosave, Week $historicalWeek*")
    Wait-Until "week $historicalWeek" { Find "Week $historicalWeek*" } | Out-Null
    Pass 'loads a save made before the installer' "week $historicalWeek"
    # Played on from there: the week has an event waiting, which is answered, and the week is ended.
    $next = $historicalWeek + 1
    # Answering may bring up a report of what the event did, which covers the plan until it is closed.
    Wait-Until 'the event to be answered' {
        $button = Find 'Carry on' ([Windows.Automation.ControlType]::Button)
        if (-not $button) {
            # The board counts what is planned on its Plan button.
            if (Find 'Plan [1-9]*' ([Windows.Automation.ControlType]::Button)) { return $true }
            $button = Find 'Endure it*' ([Windows.Automation.ControlType]::Button)
        }
        if ($button) { try { Press $button } catch { Write-Verbose "$_" } }
        Start-Sleep -Seconds 2
        $false
    } | Out-Null
    Press-Until 'End week' { Find 'Not yet' ([Windows.Automation.ControlType]::Button) }
    Press (Button 'End week')
    Press (Button 'Carry on')
    $old = Wait-Until "week $next of the old game on disk" { Get-Slots | Where-Object { $_.Week -eq $next } | Select-Object -First 1 }
    Stop-Game
    $process = Start-Game
    Press (Button 'Continue')
    Wait-Until "week $next" { Find "Week $next*" } | Out-Null
    Pass 'continues the save made before the installer' "week $historicalWeek to week $next, saved as $($old.Name), reopened at week $next"
    Stop-Game

    $process = Start-Game
    Start-NewGame
    Press (Button 'Market*')
    Wait-Until 'the planned step' { Find 'Plan 1' ([Windows.Automation.ControlType]::Button) } | Out-Null
    Press-Until 'End week' { Find 'Not yet' ([Windows.Automation.ControlType]::Button) }
    Press (Button 'End week')
    Press (Button 'Carry on')
    $game = Wait-Until 'week 2 on disk' { Get-Slots | Where-Object { $_.Week -eq 2 } | Sort-Object Generation -Descending | Select-Object -First 1 }
    Pass 'plays a week offline and saves it' "$($game.Name), generation $($game.Generation)"

    # Developer tools: the keys are sent and no tools window may appear. A person still checks this.
    $result = Test-DevToolsClosed -Reaches {
        # Tab moves the focus only if the game is receiving keys.
        $script:window.SetFocus()
        $before = $UIA::FocusedElement.GetRuntimeId() -join '.'
        [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
        Start-Sleep -Seconds 1
        $element = $UIA::FocusedElement
        if (($element.GetRuntimeId() -join '.') -eq $before) { return $false }
        $walker = [Windows.Automation.TreeWalker]::RawViewWalker
        while ($element) {
            if ($element.Current.NativeWindowHandle -eq $script:window.Current.NativeWindowHandle) { return $true }
            $element = $walker.GetParent($element)
        }
        $false
    } -Send {
        [System.Windows.Forms.SendKeys]::SendWait('{F12}')
        [System.Windows.Forms.SendKeys]::SendWait('^+i')
        Start-Sleep -Seconds 3
    } -Titles {
        $UIA::RootElement.FindAll([Windows.Automation.TreeScope]::Children, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }
    }
    if ($result.Passed) { Pass 'no developer tools window' $result.Detail }
    else { $checks['developer tools'] = $result.Detail; Write-Output "CHECK developer tools : $($result.Detail)" }
    Stop-Game

    # Reload: a new process offers the same game, and playing on writes it.
    function Assert-Continues([string]$After) {
        $current = Get-Slots | Where-Object Name -eq $game.Name
        Assert ($current.Week -eq 2) "The game is not at week 2 $After."
        Start-Game | Out-Null
        Press (Button 'Continue')
        Wait-Until 'week 2' { Find 'Week 2*' } | Out-Null
        Press-Until 'Home*' { Find 'Plan 1' ([Windows.Automation.ControlType]::Button) }
        Wait-Until 'the autosave' { (Get-Slots | Where-Object Name -eq $game.Name).Generation -gt $current.Generation } | Out-Null
        Stop-Game
        # Takes the planned step out again, so that the next round starts the same way.
        Start-Game | Out-Null
        Press (Button 'Continue')
        Press (Button 'Plan 1')
        Press (Wait-Until 'the planned step' { Find 'Remove*Travel to Home*' ([Windows.Automation.ControlType]::Button) })
        Wait-Until 'the step to go' { -not (Find 'Remove*Travel to Home*') } | Out-Null
        Stop-Game
        Pass "continues and saves $After"
    }
    Assert-Continues 'after a restart'

    # Failed installs must leave everything as it was, the installed program included.
    # A portable zip has no installation to fail, so there is nothing to check for it.
    if ($Installer -ne 'Portable') { Invoke-Preserving 'a failed install' {
        if ($Installer -eq 'Setup') {
            $broken = Join-Path $results 'broken-Setup.exe'
            $bytes = [IO.File]::ReadAllBytes((Get-Package $CandidateVersion Setup))
            [IO.File]::WriteAllBytes($broken, $bytes[0..([int]($bytes.Length / 2))])
            # It may report the fault in a message box even when asked to be silent, so one that is
            # still there after a minute is stopped, as a person closing that box would stop it.
            $process = Start-Process -FilePath $broken -ArgumentList '--silent' -PassThru
            if ($process.WaitForExit(60000)) {
                Assert ($process.ExitCode -ne 0) 'A cut-off Setup.exe reported success.'
                Pass 'observation: a cut-off Setup.exe' "exit code $($process.ExitCode)"
            }
            else {
                $process.Kill($true)
                Pass 'observation: a cut-off Setup.exe' 'waited, and was stopped'
            }
        }
        elseif ($Installer -eq 'MSI') {
            Invoke-Msi '/i' (Get-Package $CandidateVersion MSI) @('VELOPACK_INSTALLDIR="Q:\nowhere"') -ExpectFailure
        }
    } }
    Assert-Installed $BaselineVersion

    Invoke-Preserving 'upgrade' { Install $CandidateVersion }
    Assert-Installed $CandidateVersion
    Assert-Continues 'after the upgrade'

    Invoke-Preserving 'reinstall' {
        if ($Installer -eq 'MSI') { Invoke-Msi '/i' (Get-Package $CandidateVersion MSI) @('REINSTALL=ALL', 'REINSTALLMODE=vomus') }
        else { Install $CandidateVersion }
    }
    Assert-Installed $CandidateVersion
    Assert-Continues 'after a reinstall'

    if ($Installer -ne 'Portable') {
        Invoke-Preserving 'uninstall' { Uninstall $CandidateVersion }
        Assert (-not (Test-Path -LiteralPath (Join-Path $installed 'current/GooseInTheBusLane.exe'))) 'The program is still there.'
        Assert (@(Get-Entries).Count -eq 0) 'Installed apps still lists the game.'
        Assert (@(Get-Shortcuts).Count -eq 0) 'A shortcut is left behind.'
        Pass 'uninstall removes the program, its entry and shortcuts'
        Invoke-Preserving 'install after uninstall' { Install $CandidateVersion }
        Assert-Continues 'after installing again'
        Invoke-Preserving 'second uninstall' { Uninstall $CandidateVersion }
    }
    if ($Installer -eq 'MSI') {
        # Not supported: the game says to upgrade with the same kind of installer. Recorded so the
        # documentation states what really happens, and required only to leave the saves alone.
        Invoke-Preserving 'Setup over an MSI install' {
            Install $BaselineVersion
            Invoke-Program (Get-Package $CandidateVersion Setup) @('--silent') 'Setup.exe over MSI' | Out-Null
        }
        Pass 'observation: Setup over MSI' "Installed apps then lists $(@(Get-Entries).Count) entries"
    }
    Assert-FormerUntouched 'during the run'
    Pass 'the former save folder is as it was' "$($seeded.Count) files"
    # Which package this run installed, for the publish step to compare with what it is about to publish.
    [ordered]@{ kind = $Installer; sha256 = (Get-FileHash -LiteralPath (Get-Package $CandidateVersion $Installer)).Hash; buildInfo = $buildInfoHash
        sums = (Get-FileHash -LiteralPath (Join-Path $Work 'candidate/SHA256SUMS')).Hash } |
        ConvertTo-Json | Set-Content (Join-Path $results 'tested.json')
    Copy-Item -LiteralPath (Join-Path $saves "$($game.Name).json") -Destination (Join-Path $results 'windows-save.json')
    Set-Content (Join-Path $results 'done.txt') 'passed'
}
catch {
    $report = "$($_.Exception.Message)`n$($_.ScriptStackTrace)"
    Write-Output "FAILED: $report"
    if ($script:window) {
        try {
            $names = $script:window.FindAll([Windows.Automation.TreeScope]::Descendants, [Windows.Automation.Condition]::TrueCondition) |
                ForEach-Object { '{0}: {1}' -f $_.Current.ControlType.ProgrammaticName, $_.Current.Name }
            Write-Output "On screen:`n$($names -join "`n")"
        }
        catch { Write-Output 'The window could not be read.' }
    }
    # Velopack's own logs, which say why a setup or uninstall step failed.
    Get-ChildItem -Path $local, $env:TEMP -Recurse -Depth 2 -Filter '*velopack*.log' -ErrorAction SilentlyContinue |
        ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $results "found-$($_.Name)") -ErrorAction SilentlyContinue }
    Set-Content (Join-Path $results 'done.txt') $report
}
finally {
    Get-Processes | Stop-Process -Force -ErrorAction SilentlyContinue
    $checks | ConvertTo-Json | Set-Content (Join-Path $results 'checks.json')
    Stop-Transcript | Out-Null
}
