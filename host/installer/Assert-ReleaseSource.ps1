#requires -Version 7.4
<#
.SYNOPSIS
Refuses to publish unless the release tag, the built packages and the checked-out commit are one.

.DESCRIPTION
Publish-Release.ps1 (SubZeroDev.Automation) runs `gh release create v<version>`, which takes an existing
tag as it is and makes a new one on the default branch when there is none. So before it runs, the tag
must exist at the built commit and a ruleset must stop anyone moving or deleting it; after it, the tag
is read again. Anything that cannot be read is a refusal.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$Commit,
    [Parameter(Mandatory)][string]$Repository,
    [Parameter(Mandatory)][string]$AssetsDirectory,
    [ValidateSet('Before', 'After')][string]$Phase = 'Before'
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

$protected = $false
foreach ($summary in @(Get-Api "repos/$Repository/rulesets?targets=tag")) {
    if ($summary.target -ne 'tag' -or $summary.enforcement -ne 'active') { continue }
    $ruleset = Get-Api "repos/$Repository/rulesets/$($summary.id)"
    $include = @($ruleset.conditions.ref_name.include)
    if (@($ruleset.conditions.ref_name.exclude).Count) { continue }
    if (-not ($include -contains '~ALL' -or $include -contains 'refs/tags/v*')) { continue }
    $types = @($ruleset.rules | ForEach-Object type)
    if ($types -contains 'update' -and $types -contains 'deletion') { $protected = $true }
}
if (-not $protected) { throw "No active tag ruleset on $Repository stops v* tags being moved and deleted. Add one, then publish." }

$zips = @(Get-ChildItem -LiteralPath $AssetsDirectory -Filter '*-Portable.zip')
if ($zips.Count -ne 1) { throw "Expected one portable zip in $AssetsDirectory." }
$archive = [IO.Compression.ZipFile]::OpenRead($zips[0].FullName)
try {
    $entry = $archive.Entries | Where-Object { $_.FullName.Replace('\', '/') -eq 'current/build-info.json' }
    if (-not $entry) { throw 'The package does not say what it was built from.' }
    $reader = [IO.StreamReader]::new($entry.Open())
    try { $info = $reader.ReadToEnd() | ConvertFrom-Json } finally { $reader.Dispose() }
}
finally { $archive.Dispose() }
if ($info.version -ne $Version -or $info.commit -ne $Commit) { throw "The package is $($info.version) at $($info.commit), not $Version at $Commit." }

if ($Phase -eq 'Before') {
    # The owner's approval of each publication: without a required reviewer the job would not wait for one.
    $environment = Get-Api "repos/$Repository/environments/release"
    if (-not (@($environment.protection_rules | ForEach-Object type) -contains 'required_reviewers')) {
        throw "The release environment of $Repository has no required reviewer. Add one, then publish."
    }
    $comparison = Get-Api "repos/$Repository/compare/main...$Commit"
    if ($comparison.status -notin 'identical', 'behind') { throw "$Commit is not on main." }
}
else {
    $release = Get-Api "repos/$Repository/releases/tags/$tag"
    if ($release.draft) { throw "Release $tag is still a draft." }
}
Write-Output "$tag, the packages and the checkout are all $Commit ($Phase publishing)."
