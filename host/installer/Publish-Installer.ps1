#requires -Version 7.4
<#
.SYNOPSIS
The publish step: checks the release, runs the shared publisher, then checks what it left.

.DESCRIPTION
The publisher is not reached unless Assert-ReleaseSource.ps1 accepts the release, and it is told the
commit the release tag must be at, so that it can refuse before publishing its draft.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$Commit,
    [Parameter(Mandatory)][string]$Repository,
    [Parameter(Mandatory)][string]$AssetsDirectory,
    [Parameter(Mandatory)][long]$RunId,
    [Parameter(Mandatory)][int]$RunAttempt,
    [Parameter(Mandatory)][string]$Publisher,
    [Parameter(Mandatory)][string]$TestedDirectory,
    [string]$ReleasesDirectory = (Join-Path $PSScriptRoot '../../releases')
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$guard = Join-Path $PSScriptRoot 'Assert-ReleaseSource.ps1'
$source = @{ Version = $Version; Commit = $Commit; Repository = $Repository; AssetsDirectory = $AssetsDirectory; TestedDirectory = $TestedDirectory }
& $guard @source -Phase Before -RunId $RunId -RunAttempt $RunAttempt -Publisher $Publisher -ReleasesDirectory $ReleasesDirectory
& $Publisher -Version $Version -AssetsDirectory $AssetsDirectory -Repository $Repository -ExpectedCommit $Commit
& $guard @source -Phase After
