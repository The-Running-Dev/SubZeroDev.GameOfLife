<#
.SYNOPSIS
Copies the built web client into the built documentation site, served at /play/.
#>
[CmdletBinding()]
param ()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$client = Join-Path $root 'client' 'dist'
$play = Join-Path $root 'docs' 'build' 'play'

if (-not (Test-Path -LiteralPath (Join-Path $client 'index.html'))) {
    throw "The web client is not built: '$client' has no index.html."
}

New-Item -ItemType Directory -Path $play -Force | Out-Null
Copy-Item -Path (Join-Path $client '*') -Destination $play -Recurse -Force
