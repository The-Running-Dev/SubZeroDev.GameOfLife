#requires -Version 7.4
<#
.SYNOPSIS
Refuses to publish unless the release is approved, its tag cannot move, and the tag, the built
packages and the checked-out commit are one.

.DESCRIPTION
Before publishing, everything here must be shown, and whatever cannot be read is a refusal:

- the tag exists at the built commit, and an active ruleset stops it being moved or deleted. A
  ruleset shown with someone on its bypass list does not count;
- the release environment has a required reviewer and administrators cannot bypass it, and this run
  carries an approval by an authorised approver. A re-run is refused, since an approval of an earlier
  attempt would still be listed;
- the shared publisher takes -ExpectedCommit, so that it checks the tag itself before the draft is
  published. Until it does, publishing is switched off;
- the version has a release record, and the commit is on main.

Each package must be the one an acceptance job installed, all of them one build, and the release
folder the one that job was given, file for file.

One thing is not shown and is only warned about: GitHub shows a ruleset's bypass list to a caller that
may edit the ruleset, which the workflow token may not. A list that is not shown is not taken to be
empty. The owner accepted publishing without that proof.

After publishing, the tag is read again and the release must no longer be a draft.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$Commit,
    [Parameter(Mandatory)][string]$Repository,
    [Parameter(Mandatory)][string]$AssetsDirectory,
    [ValidateSet('Before', 'After')][string]$Phase = 'Before',
    # The workflow run that is publishing, whose review history is the evidence of approval.
    [long]$RunId,
    [int]$RunAttempt,
    [string[]]$Approver = @('The-Running-Dev'),
    # The shared Publish-Release.ps1 that will be run.
    [string]$Publisher,
    # What the acceptance jobs recorded: a tested.json for each of Setup, MSI and Portable.
    [string]$TestedDirectory,
    [string]$ReleasesDirectory = (Join-Path $PSScriptRoot '../../releases')
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tag = "v$Version"

function Get-Api([string]$Path) {
    $text = gh api $Path
    if ($LASTEXITCODE) { throw "Could not read $Path." }
    $text | ConvertFrom-Json
}

$reference = Get-Api "repos/$Repository/git/ref/tags/$tag"
$target = $reference.object
# An annotated tag points at a tag object, which points at the commit.
if ($target.type -eq 'tag') { $target = (Get-Api "repos/$Repository/git/tags/$($target.sha)").object }
if ($target.type -ne 'commit' -or $target.sha -ne $Commit) { throw "Tag $tag is at $($target.sha), not at the built commit $Commit." }

$shownEmpty = $false
$notShown = $null
foreach ($summary in @(Get-Api "repos/$Repository/rulesets?targets=tag")) {
    if ($summary.target -ne 'tag' -or $summary.enforcement -ne 'active') { continue }
    $ruleset = Get-Api "repos/$Repository/rulesets/$($summary.id)"
    $include = @($ruleset.conditions.ref_name.include)
    if (@($ruleset.conditions.ref_name.exclude).Count) { continue }
    if (-not ($include -contains '~ALL' -or $include -contains 'refs/tags/v*')) { continue }
    $types = @($ruleset.rules | ForEach-Object type)
    if (-not ($types -contains 'update' -and $types -contains 'deletion')) { continue }
    $bypass = $ruleset.PSObject.Properties['bypass_actors']
    if (-not $bypass -or $null -eq $bypass.Value) { $notShown = $summary.id }
    elseif (-not @($bypass.Value | Where-Object { $_ }).Count) { $shownEmpty = $true }
}
if (-not $shownEmpty) {
    if (-not $notShown) { throw "No active tag ruleset on $Repository stops v* tags being moved and deleted without a bypass list." }
    Write-Warning "GitHub did not show this credential the bypass list of tag ruleset $notShown on $Repository. Nothing here shows that nobody can bypass it."
}

$zips = @(Get-ChildItem -LiteralPath $AssetsDirectory -Filter '*-Portable.zip')
if ($zips.Count -ne 1) { throw "Expected one portable zip in $AssetsDirectory." }
$archive = [IO.Compression.ZipFile]::OpenRead($zips[0].FullName)
try {
    $entry = $archive.Entries | Where-Object { $_.FullName.Replace('\', '/') -eq 'current/build-info.json' }
    if (-not $entry) { throw 'The package does not say what it was built from.' }
    $reader = [IO.StreamReader]::new($entry.Open())
    try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $info = $text | ConvertFrom-Json
}
finally { $archive.Dispose() }
if ($info.version -ne $Version -or $info.commit -ne $Commit) { throw "The package is $($info.version) at $($info.commit), not $Version at $Commit." }

# Each package being published is the one a test installed, and each installed the same build.
$build = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($text)))
$tested = @(if ($TestedDirectory -and (Test-Path -LiteralPath $TestedDirectory)) {
        Get-ChildItem -LiteralPath $TestedDirectory -Recurse -Filter tested.json | ForEach-Object { Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json } })
foreach ($kind in @{ Setup = '*-Setup.exe'; MSI = '*.msi'; Portable = '*-Portable.zip' }.GetEnumerator() | Sort-Object Key) {
    $record = @($tested | Where-Object kind -eq $kind.Key)
    if ($record.Count -ne 1) { throw "$($kind.Key) was not tested: there is no one record of it." }
    $package = @(Get-ChildItem -LiteralPath $AssetsDirectory -Filter $kind.Value)
    if ($package.Count -ne 1 -or (Get-FileHash -LiteralPath $package[0].FullName).Hash -ne $record[0].sha256) {
        throw "The $($kind.Key) package is not the one that was tested."
    }
    if ($record[0].buildInfo -ne $build) { throw "$($kind.Key) installed another build than the portable zip holds." }
}

# And the whole folder, the update package and feed included, is the one the tests were given.
$sumsFile = Join-Path $AssetsDirectory 'SHA256SUMS'
if (-not (Test-Path -LiteralPath $sumsFile)) { throw 'The release folder has no SHA256SUMS.' }
$sums = (Get-FileHash -LiteralPath $sumsFile).Hash
if (@($tested | Where-Object { -not $_.PSObject.Properties['sums'] -or $_.sums -ne $sums }).Count) { throw 'This is not the release folder that was tested.' }
$listed = @{}
foreach ($line in Get-Content -LiteralPath $sumsFile) { $hash, $name = $line -split '\s+', 2; $listed[$name.TrimStart('*')] = $hash }
$files = @(Get-ChildItem -LiteralPath $AssetsDirectory -File | Where-Object Name -ne 'SHA256SUMS')
if ($files.Count -ne $listed.Count -or @($files | Where-Object { $listed[$_.Name] -ne (Get-FileHash -LiteralPath $_.FullName).Hash }).Count) {
    throw 'The release folder does not match SHA256SUMS.'
}

if ($Phase -eq 'Before') {
    $environment = Get-Api "repos/$Repository/environments/release"
    if (-not (@($environment.protection_rules | ForEach-Object type) -contains 'required_reviewers')) {
        throw "The release environment of $Repository has no required reviewer. Add one, then publish."
    }
    $adminBypass = $environment.PSObject.Properties['can_admins_bypass']
    if (-not $adminBypass -or $adminBypass.Value -ne $false) {
        throw "The release environment of $Repository is not shown to forbid administrators to bypass its approval."
    }
    if ($RunAttempt -ne 1 -or -not $RunId) { throw 'Publish from a new run: an approval of an earlier attempt does not cover this one.' }
    $approvals = @(Get-Api "repos/$Repository/actions/runs/$RunId/approvals")
    $approved = @($approvals | Where-Object {
            $_ -and $_.state -eq 'approved' -and $_.user.login -in $Approver -and @($_.environments | ForEach-Object name) -contains 'release' })
    if (-not $approved) { throw "No approval of this run for the release environment by $($Approver -join ' or ')." }
    if (-not $Publisher -or -not (Get-Command $Publisher).Parameters.ContainsKey('ExpectedCommit')) {
        throw 'Publishing is switched off: the shared Publish-Release.ps1 cannot yet check the tag before it publishes the draft.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $ReleasesDirectory "$Version/release.json"))) { throw "Version $Version has no release record." }
    $comparison = Get-Api "repos/$Repository/compare/main...$Commit"
    if ($comparison.status -notin 'identical', 'behind') { throw "$Commit is not on main." }
}
else {
    $release = Get-Api "repos/$Repository/releases/tags/$tag"
    if ($release.draft) { throw "Release $tag is still a draft." }
}
Write-Output "$tag, the packages and the checkout are all $Commit ($Phase publishing)."
