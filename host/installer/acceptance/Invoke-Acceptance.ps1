#requires -Version 7.4
<#
.SYNOPSIS
Runs Test-Installer.ps1 as a new standard user with no outbound network, then removes the user.

.DESCRIPTION
For a disposable Windows machine only: it needs an elevated shell, turns the firewall on and creates
and deletes a local account. The tests install, upgrade and uninstall in that account's own profile,
so nobody's real saves are near them.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Setup', 'MSI', 'Portable')][string]$Installer,
    [Parameter(Mandatory)][string]$CandidateDirectory,
    [Parameter(Mandatory)][string]$CandidateVersion,
    [Parameter(Mandatory)][string]$BaselineDirectory,
    [Parameter(Mandatory)][string]$BaselineVersion,
    [Parameter(Mandatory)][string]$ResultsDirectory,
    [Parameter(Mandatory)][switch]$DisposableMachine
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows -or -not $DisposableMachine) { throw 'Run on a disposable Windows machine, with -DisposableMachine.' }
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$work = Join-Path $env:SystemDrive "fastlane-acceptance-$Installer"
if (Test-Path -LiteralPath $work) { throw "$work already exists." }
New-Item -ItemType Directory -Path $work, "$work/candidate", "$work/baseline", "$work/results" | Out-Null
Copy-Item "$CandidateDirectory/*" "$work/candidate"
Copy-Item "$BaselineDirectory/*" "$work/baseline"
Copy-Item (Join-Path $PSScriptRoot 'Test-Installer.ps1') $work
Copy-Item (Join-Path $root 'client/test/fixtures/previous-build.json') $work

$user = 'fastlanetest'
$password = "Aa1!$([Guid]::NewGuid().ToString('N'))"
$rule = 'fastlane-acceptance-offline'
$task = 'fastlane-acceptance'
New-LocalUser -Name $user -Password (ConvertTo-SecureString $password -AsPlainText -Force) | Out-Null
try {
    Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user
    $sid = (Get-LocalUser $user).SID.Value
    icacls $work /grant "*${sid}:(OI)(CI)M" /Q | Out-Null
    if ($LASTEXITCODE) { throw 'Could not give the test account its folder.' }

    # A scheduled task needs the right to log on as a batch job, which ordinary users lack.
    $policy = Join-Path $work 'rights.inf'
    secedit /export /cfg $policy /areas USER_RIGHTS | Out-Null
    $text = Get-Content -LiteralPath $policy
    $line = $text | Where-Object { $_ -like 'SeBatchLogonRight*' }
    $text = if ($line) { $text -replace '^SeBatchLogonRight.*', "$line,*$sid" }
    else { $text -replace '^\[Privilege Rights\]', "[Privilege Rights]`r`nSeBatchLogonRight = *$sid" }
    Set-Content -LiteralPath $policy -Value $text -Encoding unicode
    secedit /configure /db (Join-Path $work 'rights.sdb') /cfg $policy /areas USER_RIGHTS | Out-Null
    if ($LASTEXITCODE) { throw 'Could not grant the batch logon right.' }

    # Everything this account sends off the machine is dropped, for the installers and the game alike.
    Set-NetFirewallProfile -All -Enabled True
    New-NetFirewallRule -Name $rule -DisplayName $rule -Direction Outbound -Action Block -LocalUser "D:(A;;CC;;;$sid)" | Out-Null

    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$work\Test-Installer.ps1`" -Installer $Installer " +
        "-Work `"$work`" -CandidateVersion $CandidateVersion -BaselineVersion $BaselineVersion"
    $action = New-ScheduledTaskAction -Execute (Get-Command pwsh).Source -Argument $arguments -WorkingDirectory $work
    Register-ScheduledTask -TaskName $task -Action $action -User $user -Password $password -RunLevel Limited | Out-Null
    Start-ScheduledTask -TaskName $task
    $done = Join-Path $work 'results/done.txt'
    $deadline = (Get-Date).AddMinutes(20)
    while (-not (Test-Path -LiteralPath $done)) {
        Start-Sleep -Seconds 5
        $state = (Get-ScheduledTask -TaskName $task).State
        if ((Get-Date) -gt $deadline) { throw "The tests did not finish in 20 minutes (task $state)." }
        if ($state -eq 'Ready' -and -not (Test-Path -LiteralPath $done)) {
            Start-Sleep -Seconds 5
            if (-not (Test-Path -LiteralPath $done)) { throw "The task ended without a result: $((Get-ScheduledTaskInfo -TaskName $task).LastTaskResult)." }
        }
    }
    $outcome = Get-Content -LiteralPath $done -Raw
    if ($outcome.Trim() -ne 'passed') { throw "Acceptance failed: $outcome" }
}
finally {
    New-Item -ItemType Directory -Force -Path $ResultsDirectory | Out-Null
    Copy-Item "$work/results/*" $ResultsDirectory -Recurse -Force -ErrorAction SilentlyContinue
    $log = Join-Path $ResultsDirectory 'log.txt'
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue
    Get-Process -IncludeUserName -ErrorAction SilentlyContinue | Where-Object UserName -like "*\$user" | Stop-Process -Force -ErrorAction SilentlyContinue
    Remove-LocalUser -Name $user
}
