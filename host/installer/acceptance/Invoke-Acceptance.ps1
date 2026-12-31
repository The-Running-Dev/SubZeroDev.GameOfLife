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
Copy-Item (Join-Path $root 'host/installer/Provenance.ps1'), (Join-Path $PSScriptRoot 'DevTools.ps1') $work
# What an installed build must say it was built from, taken from this checkout and not from a package.
. (Join-Path $root 'host/installer/Provenance.ps1')
Get-ExpectedBuildInfo $root | ConvertTo-Json | Set-Content "$work/expected.json"

$user = 'fastlanetest'
$password = "Aa1!$([Guid]::NewGuid().ToString('N'))"
$rule = 'fastlane-acceptance-offline'
$process = $null
$installerPolicy = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Installer'
$previousPolicy = (Get-ItemProperty -LiteralPath $installerPolicy -ErrorAction SilentlyContinue)?.DisableMSI
New-LocalUser -Name $user -Password (ConvertTo-SecureString $password -AsPlainText -Force) | Out-Null
try {
    Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user
    $sid = (Get-LocalUser $user).SID.Value
    icacls $work /grant "*${sid}:(OI)(CI)M" /Q | Out-Null
    if ($LASTEXITCODE) { throw 'Could not give the test account its folder.' }

    # The CI image is Windows Server, whose policy refuses every Windows Installer package a standard user
    # starts. Players run client Windows, where the default allows per-user packages, so use that default
    # for this run and put the image's value back afterwards.
    if (-not (Test-Path -LiteralPath $installerPolicy)) { New-Item -Path $installerPolicy -Force | Out-Null }
    Set-ItemProperty -LiteralPath $installerPolicy -Name DisableMSI -Value 0 -Type DWord
    Write-Output "Windows Installer policy DisableMSI was '$previousPolicy', set to 0 for this run."

    # Everything this account sends off the machine is dropped, for the installers and the game alike.
    Set-NetFirewallProfile -All -Enabled True
    New-NetFirewallRule -Name $rule -DisplayName $rule -Direction Outbound -Action Block -LocalUser "D:(A;;CC;;;$sid)" | Out-Null

    # Started with the account's password, which gives it an interactive logon: Windows Installer
    # refuses a standard user who signed on any other way, a scheduled task included.
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$work\Test-Installer.ps1`" -Installer $Installer " +
        "-Work `"$work`" -CandidateVersion $CandidateVersion -BaselineVersion $BaselineVersion"
    $credential = [pscredential]::new($user, (ConvertTo-SecureString $password -AsPlainText -Force))
    $process = Start-Process -FilePath (Get-Command pwsh).Source -ArgumentList $arguments -WorkingDirectory $work `
        -Credential $credential -LoadUserProfile -UseNewEnvironment -PassThru
    $done = Join-Path $work 'results/done.txt'
    if (-not $process.WaitForExit(20 * 60 * 1000)) { throw 'The tests did not finish in 20 minutes.' }
    if (-not (Test-Path -LiteralPath $done)) { throw "The tests ended without a result, exit code $($process.ExitCode)." }
    $outcome = Get-Content -LiteralPath $done -Raw
    if ($outcome.Trim() -ne 'passed') { throw "Acceptance failed: $outcome" }
}
finally {
    New-Item -ItemType Directory -Force -Path $ResultsDirectory | Out-Null
    Copy-Item "$work/results/*" $ResultsDirectory -Recurse -Force -ErrorAction SilentlyContinue
    $log = Join-Path $ResultsDirectory 'log.txt'
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
    if ($process -and -not $process.HasExited) { $process.Kill($true) }
    if ($null -ne $previousPolicy) { Set-ItemProperty -LiteralPath $installerPolicy -Name DisableMSI -Value $previousPolicy -Type DWord }
    else { Remove-ItemProperty -LiteralPath $installerPolicy -Name DisableMSI -ErrorAction SilentlyContinue }
    Remove-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue
    Get-Process -IncludeUserName -ErrorAction SilentlyContinue | Where-Object UserName -like "*\$user" | Stop-Process -Force -ErrorAction SilentlyContinue
    Remove-LocalUser -Name $user
}
