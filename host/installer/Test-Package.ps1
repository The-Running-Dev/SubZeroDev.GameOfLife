#requires -Version 7.4
<#
.SYNOPSIS
Checks what is inside a built package against this checkout: the whole web client, a release build
of the host, a bundled .NET runtime and the commit it claims.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$AssetsDirectory
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$channel = $Version.Contains('-preview.') ? 'win-preview' : 'win-stable'
$zip = Join-Path (Resolve-Path -LiteralPath $AssetsDirectory).Path "SubZeroDev.GooseInTheBusLane-$Version-$channel-Portable.zip"
# Uninstalling removes folders named after the app id and the pack title, so neither may be the save folder.
$release = Get-Content (Join-Path $root '.github/release.json') -Raw | ConvertFrom-Json
foreach ($name in 'AppId', 'PackTitle') {
    if ($release.$name -in 'LifeInTheFastLane', 'GooseInTheBusLane') { throw "$name in .github/release.json could be the save folder's name. Uninstalling would delete the saves." }
}
. (Join-Path $PSScriptRoot 'Provenance.ps1')
$work = Join-Path ([IO.Path]::GetTempPath()) "package-$([Guid]::NewGuid().ToString('N'))"
function Get-Tree([string]$Folder) {
    Get-ChildItem -LiteralPath $Folder -Recurse -File | ForEach-Object {
        '{0} {1}' -f [IO.Path]::GetRelativePath($Folder, $_.FullName).Replace('\', '/'), (Get-FileHash -LiteralPath $_.FullName).Hash
    } | Sort-Object
}
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $work)
    $app = Join-Path $work 'current'
    foreach ($file in 'GooseInTheBusLane.exe', 'GooseInTheBusLane.dll', 'coreclr.dll', 'PresentationFramework.dll', 'WebView2Loader.dll', 'build-info.json', 'wwwroot/index.html') {
        if (-not (Test-Path -LiteralPath (Join-Path $app $file))) { throw "The package has no $file." }
    }
    $difference = Compare-Object @(Get-Tree (Join-Path $root 'client/dist')) @(Get-Tree (Join-Path $app 'wwwroot'))
    if ($difference) { throw "wwwroot differs from client/dist:`n$($difference | Out-String)" }
    $script = (Get-ChildItem -LiteralPath (Join-Path $app 'wwwroot') -Recurse -Filter *.js | Get-Content -Raw) -join "`n"
    $campaigns = (Get-Content (Join-Path $root 'content/manifest.json') -Raw | ConvertFrom-Json).campaigns
    foreach ($campaign in $campaigns) {
        if (-not $script.Contains($campaign.id)) { throw "The bundled client does not carry $($campaign.id)." }
    }
    # String literals are UTF-16 in an assembly. These exist only in a TestBuild.
    $assembly = [Text.Encoding]::Unicode.GetString([IO.File]::ReadAllBytes((Join-Path $app 'GooseInTheBusLane.dll')))
    foreach ($literal in 'FASTLANE_DEBUG_PORT', 'FASTLANE_DATA_DIR', 'FASTLANE_WEBVIEW_DIR', '--remote-debugging-port') {
        if ($assembly.Contains($literal)) { throw "This is a test build: the assembly contains $literal." }
    }
    # The same check on a name that is in every build, so that a silent pass would show.
    if (-not $assembly.Contains('GooseInTheBusLane')) { throw 'The assembly string check does not work.' }
    $text = Get-Content -LiteralPath (Join-Path $app 'build-info.json') -Raw
    $expected = Get-ExpectedBuildInfo $root
    Assert-BuildInfo $text $expected $Version 'The portable zip'
    # The package the installers are made from must be the same build as the portable zip.
    $nupkg = Join-Path (Split-Path $zip) "SubZeroDev.GooseInTheBusLane-$Version-$channel-full.nupkg"
    if ((Get-ZipText $nupkg 'lib/app/build-info.json') -cne (Get-ZipText $zip 'current/build-info.json')) {
        throw 'The package the installers carry and the portable zip record different builds.'
    }
    $head = $expected.commit
    $product = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $app 'GooseInTheBusLane.dll')).ProductVersion
    if ($product -and $product.Split('+')[0] -ne $Version) { throw "The assembly is version $product, not $Version." }
    Write-Output "Package contents verified: $Version at $head, $($campaigns.Count) campaigns."
}
finally { if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force } }
