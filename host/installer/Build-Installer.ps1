#requires -Version 7.4
<#
.SYNOPSIS
Builds the installers for one version from this checkout. Publishes nothing.

.DESCRIPTION
Builds the engine and web client, publishes the host as a release build and packs it with the shared
SubZeroDev.Automation script (Setup.exe, per-user MSI, portable zip). The commits and tool versions go
into build-info.json inside the package and into the release notes. Then Test-Package.ps1 checks it.

.EXAMPLE
pwsh host/installer/Build-Installer.ps1 -Version 0.2.0 -OutputDirectory artifacts/0.2.0 -AutomationPath ../SubZeroDev.Automation
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$OutputDirectory,
    [Parameter(Mandatory)][string]$AutomationPath,
    [string]$ReleaseNotes,
    # Reuse client/dist from an earlier run of this script in the same checkout.
    [switch]$SkipWebBuild
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$AutomationPath = (Resolve-Path -LiteralPath $AutomationPath).Path
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory, $PWD.Path)
if (-not $ReleaseNotes) { $ReleaseNotes = Join-Path $root "docs/release-notes/v$Version.md" }
$ReleaseNotes = (Resolve-Path -LiteralPath $ReleaseNotes).Path
. (Join-Path $PSScriptRoot 'Provenance.ps1')

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE) { throw "$Command $($Arguments -join ' ') failed ($LASTEXITCODE)." }
}

Push-Location $root
try {
    $commit = (git rev-parse HEAD).Trim()
    $engine = (git -C engine rev-parse HEAD).Trim()
    $pinned = (git rev-parse HEAD:engine).Trim()
    if ($engine -ne $pinned) { throw "engine/ is at $engine; this commit pins $pinned." }
    # A package names one commit, so everything it is built from must be that commit and its pins.
    Assert-CleanCheckout $root 'This checkout' $GeneratedInCheckout
    Assert-CleanCheckout (Join-Path $root 'engine') 'engine/' $GeneratedInEngine
    Assert-CleanCheckout $AutomationPath 'SubZeroDev.Automation'
    $expected = Get-ExpectedBuildInfo $root
    $automation = (git -C $AutomationPath rev-parse HEAD).Trim()
    if ($automation -ne $expected.automationCommit) { throw "SubZeroDev.Automation is at $automation; the workflows pin $($expected.automationCommit)." }

    $dist = Join-Path $root 'client/dist'
    if ($SkipWebBuild) { Assert-WebStamp $dist $commit $engine }
    else {
        # Compiling does not remove what an earlier engine commit left in its output.
        $compiled = Join-Path $root 'engine/src/engine/dist'
        if (Test-Path -LiteralPath $compiled) { Remove-Item -LiteralPath $compiled -Recurse -Force }
        Invoke-Checked npm @('run', 'setup')
        Invoke-Checked npm @('--prefix', 'client', 'ci')
        Invoke-Checked npm @('--prefix', 'client', 'run', 'build')
        Write-WebStamp $dist $commit $engine
    }
    $tools = Get-Content '.config/dotnet-tools.json' -Raw | ConvertFrom-Json
    if ($expected.velopack -ne $tools.tools.vpk.version) { throw 'The Velopack package and vpk tool versions differ.' }
    $info = [ordered]@{ version = $Version }
    foreach ($key in $expected.Keys) { $info[$key] = $expected[$key] }
    $info.dotnetSdk = (dotnet --version).Trim()
    $infoFile = Join-Path $root 'host/build-info.json'
    $notes = Join-Path ([IO.Path]::GetTempPath()) "notes-$([Guid]::NewGuid().ToString('N')).md"
    try {
        $info | ConvertTo-Json | Set-Content -LiteralPath $infoFile
        $lines = @(Get-Content -LiteralPath $ReleaseNotes) + @('', '## Built from', '')
        $lines += $info.GetEnumerator() | ForEach-Object { "- $($_.Key): ``$($_.Value)``" }
        Set-Content -LiteralPath $notes -Value $lines
        # A clean publish: nothing left from a test build.
        Get-ChildItem host/src -Recurse -Directory -Include bin, obj | Remove-Item -Recurse -Force
        & (Join-Path $AutomationPath 'New-ReleasePackage.ps1') -Version $Version -ReleaseNotes $notes -OutputDirectory $OutputDirectory
    }
    finally { Remove-Item -LiteralPath $infoFile, $notes -Force -ErrorAction SilentlyContinue }
    & (Join-Path $PSScriptRoot 'Test-Package.ps1') -Version $Version -AssetsDirectory (Join-Path $OutputDirectory 'assets')
}
finally { Pop-Location }
