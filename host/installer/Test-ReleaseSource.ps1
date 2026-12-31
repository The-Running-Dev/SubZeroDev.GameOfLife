#requires -Version 7.4
<#
Cases for Assert-ReleaseSource.ps1 and Publish-Installer.ps1 against a stand-in for `gh` and for the
shared publisher: what passes, and each refusal. Nothing is tagged or published.
#>
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$commit = 'a' * 40
$folder = Join-Path ([IO.Path]::GetTempPath()) "release-source-$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path "$folder/in/current", "$folder/assets", "$folder/releases/0.2.0" | Out-Null
# The shared publisher as it is now, and as it would be once it can check the tag itself.
Set-Content "$folder/old-publisher.ps1" 'param($Version, $AssetsDirectory, $Repository) $global:published = @{}'
Set-Content "$folder/publisher.ps1" 'param($Version, $AssetsDirectory, $Repository, $ExpectedCommit) if ($global:releaseCase.PublisherFails) { throw "upload failed" }; $global:published = @{ ExpectedCommit = $ExpectedCommit }'

function Fail { $global:LASTEXITCODE = 1 }
function gh {
    $path = $args[1]
    $case = $global:releaseCase
    $global:LASTEXITCODE = 0
    if ($case.Unreadable -and $path -like $case.Unreadable) { Fail; return }
    $answer = switch -Wildcard ($path) {
        '*/git/ref/tags/*' { if (-not $case.Tag) { Fail; return }; @{ object = @{ type = $case.Type; sha = ($case.Type -eq 'tag' ? 'b' * 40 : $case.Tag) } } }
        '*/git/tags/*' { @{ object = @{ type = 'commit'; sha = $case.Tag } } }
        '*/rulesets?targets=tag' { , @(@{ id = 1; target = 'tag'; enforcement = $case.Enforcement }) }
        '*/rulesets/1' {
            $ruleset = @{ conditions = @{ ref_name = @{ include = @('refs/tags/v*'); exclude = @() } }; rules = @($case.Rules | ForEach-Object { @{ type = $_ } }) }
            if ("$($case.Bypass)" -eq 'null') { $ruleset.bypass_actors = $null }
            elseif ("$($case.Bypass)" -ne 'hidden') { $ruleset.bypass_actors = @($case.Bypass) }
            $ruleset
        }
        '*/environments/release' {
            $environment = @{ protection_rules = @($case.Reviewers | ForEach-Object { @{ type = $_ } }) }
            if ($null -ne $case.AdminsBypass) { $environment.can_admins_bypass = $case.AdminsBypass }
            $environment
        }
        '*/actions/runs/7/approvals' { , @($case.Approvals) }
        '*/compare/*' { @{ status = $case.Status } }
        '*/releases/tags/*' { @{ draft = $case.Draft } }
    }
    ConvertTo-Json -InputObject $answer -Depth 8
}
function Approval([string]$User, [string]$State = 'approved', [string]$Environment = 'release') {
    @{ state = $State; user = @{ login = $User }; environments = @(@{ name = $Environment }) }
}

$good = @{ Tag = $commit; Type = 'commit'; Enforcement = 'active'; Rules = @('update', 'deletion'); Status = 'behind'; Draft = $false; Built = $commit; Phase = 'Before'; Reviewers = @('required_reviewers')
    Bypass = @(); AdminsBypass = $false; Approvals = @(Approval 'The-Running-Dev'); Attempt = 1; Publisher = 'publisher.ps1'; Record = '0.2.0'; Unreadable = $null; PublisherFails = $false; Tested = @('Setup', 'MSI', 'Portable'); TestedWrong = @{ Kind = '' }; Changed = '' }
$cases = @(
    @{ Name = 'a protected tag at the built commit passes'; Change = @{}; Refusal = $null }
    @{ Name = 'an annotated tag passes'; Change = @{ Type = 'tag' }; Refusal = $null }
    @{ Name = 'the published release passes'; Change = @{ Phase = 'After' }; Refusal = $null }
    @{ Name = 'no tag'; Change = @{ Tag = $null }; Refusal = 'Could not read' }
    @{ Name = 'tag on another commit'; Change = @{ Tag = 'c' * 40 }; Refusal = 'not at the built commit' }
    @{ Name = 'ruleset not enforced'; Change = @{ Enforcement = 'evaluate' }; Refusal = 'No active tag ruleset' }
    @{ Name = 'tag can be moved'; Change = @{ Rules = @('deletion') }; Refusal = 'No active tag ruleset' }
    @{ Name = 'package from another commit'; Change = @{ Built = 'd' * 40 }; Refusal = 'The package is' }
    @{ Name = 'no required reviewer'; Change = @{ Reviewers = @() }; Refusal = 'no required reviewer' }
    @{ Name = 'commit not on main'; Change = @{ Status = 'diverged' }; Refusal = 'is not on main' }
    @{ Name = 'release left a draft'; Change = @{ Phase = 'After'; Draft = $true }; Refusal = 'still a draft' }
    @{ Name = 'ruleset with someone who may bypass it'; Change = @{ Bypass = @(@{ actor_type = 'RepositoryRole' }) }; Refusal = 'No active tag ruleset' }
    @{ Name = 'bypass list not shown: passes and says so'; Change = @{ Bypass = 'hidden' }; Refusal = $null; Warning = 'bypass list' }
    @{ Name = 'bypass list null: passes and says so'; Change = @{ Bypass = 'null' }; Refusal = $null; Warning = 'bypass list' }
    @{ Name = 'rulesets cannot be read'; Change = @{ Unreadable = '*/rulesets*' }; Refusal = 'Could not read' }
    @{ Name = 'environment cannot be read'; Change = @{ Unreadable = '*/environments/*' }; Refusal = 'Could not read' }
    @{ Name = 'administrators can bypass approval'; Change = @{ AdminsBypass = $true }; Refusal = 'bypass' }
    @{ Name = 'administrator bypass not reported'; Change = @{ AdminsBypass = $null }; Refusal = 'bypass' }
    @{ Name = 'run started without any approval'; Change = @{ Approvals = @() }; Refusal = 'No approval' }
    @{ Name = 'approved by someone else'; Change = @{ Approvals = @(Approval 'someone-else') }; Refusal = 'No approval' }
    @{ Name = 'rejected by the owner'; Change = @{ Approvals = @(Approval 'The-Running-Dev' 'rejected') }; Refusal = 'No approval' }
    @{ Name = 'approval of another environment'; Change = @{ Approvals = @(Approval 'The-Running-Dev' 'approved' 'other') }; Refusal = 'No approval' }
    @{ Name = 'approvals cannot be read'; Change = @{ Unreadable = '*/approvals' }; Refusal = 'Could not read' }
    @{ Name = 'a re-run, which an earlier approval would cover'; Change = @{ Attempt = 2 }; Refusal = 'new run' }
    @{ Name = 'publisher cannot verify the tag before publishing'; Change = @{ Publisher = 'old-publisher.ps1' }; Refusal = 'switched off' }
    @{ Name = 'no release record'; Change = @{ Record = $null }; Refusal = 'no release record' }
    @{ Name = 'one distribution was not tested'; Change = @{ Tested = @('Setup', 'Portable') }; Refusal = 'MSI was not tested' }
    @{ Name = 'another package was tested'; Change = @{ TestedWrong = @{ Kind = 'Setup'; sha256 = 'f' * 64 } }; Refusal = 'not the one that was tested' }
    @{ Name = 'one distribution installed another build'; Change = @{ TestedWrong = @{ Kind = 'MSI'; buildInfo = 'f' * 64 } }; Refusal = 'another build' }
    @{ Name = 'full package changed after testing'; Change = @{ Changed = 'package' }; Refusal = 'does not match SHA256SUMS' }
    @{ Name = 'feed and SHA256SUMS changed after testing'; Change = @{ Changed = 'feed and sums' }; Refusal = 'not the release folder that was tested' }
    @{ Name = 'a file SHA256SUMS does not list'; Change = @{ Changed = 'extra' }; Refusal = 'does not match SHA256SUMS' }
)
$failed = 0
function Set-Case($Change) {
    $global:releaseCase = $good.Clone()
    foreach ($key in $Change.Keys) { $global:releaseCase[$key] = $Change[$key] }
    @{ version = '0.2.0'; commit = $global:releaseCase.Built } | ConvertTo-Json | Set-Content "$folder/in/current/build-info.json"
    Compress-Archive -Path "$folder/in/current" -DestinationPath "$folder/assets/x-Portable.zip" -Force
    Set-Content "$folder/assets/x-Setup.exe" 'setup'
    Set-Content "$folder/assets/x.msi" 'msi'
    Remove-Item "$folder/assets/extra.txt", "$folder/assets/SHA256SUMS" -ErrorAction SilentlyContinue
    Set-Content "$folder/assets/x-full.nupkg" 'package'
    Set-Content "$folder/assets/releases.win-stable.json" 'feed'
    function Write-Sums { Get-ChildItem "$folder/assets" -File | Where-Object Name -ne 'SHA256SUMS' | ForEach-Object { "$((Get-FileHash $_.FullName).Hash.ToLowerInvariant())  $($_.Name)" } | Set-Content "$folder/assets/SHA256SUMS" }
    Write-Sums
    $sums = (Get-FileHash "$folder/assets/SHA256SUMS").Hash
    # What the acceptance jobs record: the package each one installed and the build it then found.
    Remove-Item "$folder/tested" -Recurse -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Path "$folder/tested" | Out-Null
    $text = [IO.File]::ReadAllText("$folder/in/current/build-info.json")
    $found = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($text)))
    $packages = @{ Setup = 'x-Setup.exe'; MSI = 'x.msi'; Portable = 'x-Portable.zip' }
    foreach ($kind in $global:releaseCase.Tested) {
        $record = @{ kind = $kind; sha256 = (Get-FileHash "$folder/assets/$($packages[$kind])").Hash; buildInfo = $found; sums = $sums }
        if ($global:releaseCase.TestedWrong.Kind -eq $kind) { foreach ($key in 'sha256', 'buildInfo') { if ($global:releaseCase.TestedWrong.ContainsKey($key)) { $record[$key] = $global:releaseCase.TestedWrong[$key] } } }
        New-Item -ItemType Directory -Path "$folder/tested/$kind" | Out-Null
        $record | ConvertTo-Json | Set-Content "$folder/tested/$kind/tested.json"
    }
    if ($global:releaseCase.Changed -eq 'package') { Set-Content "$folder/assets/x-full.nupkg" 'other' }
    if ($global:releaseCase.Changed -eq 'feed and sums') { Set-Content "$folder/assets/releases.win-stable.json" 'other'; Write-Sums }
    if ($global:releaseCase.Changed -eq 'extra') { Set-Content "$folder/assets/extra.txt" 'extra' }
    Remove-Item "$folder/releases/0.2.0/release.json" -ErrorAction SilentlyContinue
    if ($global:releaseCase.Record) { Set-Content "$folder/releases/0.2.0/release.json" '{}' }
    $global:published = $null
}
# Only what the script under test takes is passed to it.
function Invoke-Script([string]$Script, [hashtable]$Parameters) {
    $path = Join-Path $PSScriptRoot $Script
    if (-not (Test-Path -LiteralPath $path)) { throw "$Script does not exist." }
    $known = (Get-Command $path).Parameters
    $given = @{}
    foreach ($key in $Parameters.Keys) { if ($known.ContainsKey($key)) { $given[$key] = $Parameters[$key] } }
    & $path @given
}
function Get-Arguments {
    @{ Version = '0.2.0'; Commit = $commit; Repository = 'o/r'; AssetsDirectory = "$folder/assets"; RunId = 7; RunAttempt = $global:releaseCase.Attempt
        Publisher = "$folder/$($global:releaseCase.Publisher)"; ReleasesDirectory = "$folder/releases"; TestedDirectory = "$folder/tested" }
}
function Report([bool]$Ok, [string]$Name, $Message) {
    if (-not $Ok) { $script:failed++ }
    Write-Output "$($Ok ? 'ok  ' : 'FAIL') $Name$($Message ? ": $Message" : '')"
}
try {
    foreach ($test in $cases) {
        Set-Case $test.Change
        $message = $null
        $warnings = @()
        try {
            $arguments = Get-Arguments; $arguments.Phase = $global:releaseCase.Phase
            $warnings = @(Invoke-Script 'Assert-ReleaseSource.ps1' $arguments 3>&1 | Where-Object { $_ -is [Management.Automation.WarningRecord] })
        }
        catch { $message = $_.Exception.Message }
        $ok = $test.Refusal ? ($message -and $message -like "*$($test.Refusal)*") : (-not $message)
        # A warning exactly when the case expects one.
        $expected = $test.ContainsKey('Warning') ? $test.Warning : $null
        $ok = $ok -and ($expected ? [bool]($warnings -like "*$expected*") : -not $warnings)
        Report $ok $test.Name ($message ?? "$warnings")
    }
    # The workflow that publishes: a pushed version tag starts it, behind the release environment.
    $workflow = Get-Content (Join-Path $PSScriptRoot '../../.github/workflows/release.yml') -Raw
    $publish = ($workflow -split '(?m)^  publish:')[1]
    foreach ($test in @(
            @{ Name = 'a pushed version tag publishes'; Ok = $publish -match "if: .*github\.event_name == 'push' \|\|" }
            @{ Name = 'the tag gives the version that is built'; Ok = $workflow -match 'with:\s+version: \$\{\{ needs\.check\.outputs\.version \}\}' }
            @{ Name = 'publishing waits for the release environment'; Ok = $publish -match '(?m)^    environment: release\r?$' }
        )) { Report ([bool]$test.Ok) $test.Name $null }
    # The whole publish step: nothing reaches the publisher unless every check before it passes.
    foreach ($test in @(
            @{ Name = 'publish passes the built commit to the publisher'; Change = @{}; Published = $true; Fails = $false }
            @{ Name = 'a refusal stops before the publisher'; Change = @{ Approvals = @() }; Published = $false; Fails = $true }
            @{ Name = 'a moved tag stops before the publisher'; Change = @{ Tag = 'c' * 40 }; Published = $false; Fails = $true }
            @{ Name = 'a failure before the draft is published is a failure'; Change = @{ PublisherFails = $true }; Published = $false; Fails = $true }
        )) {
        Set-Case $test.Change
        $message = $null
        try { Invoke-Script 'Publish-Installer.ps1' (Get-Arguments) 3>$null | Out-Null }
        catch { $message = $_.Exception.Message }
        $ok = ([bool]$message -eq $test.Fails) -and ([bool]$global:published -eq $test.Published) -and
            (-not $test.Published -or $global:published.ExpectedCommit -eq $commit) -and "$message" -notlike '*does not exist*'
        Report $ok $test.Name $message
    }
}
finally { Remove-Item -LiteralPath $folder -Recurse -Force }
if ($failed) { throw "$failed of $($cases.Count + 7) cases failed." }
"$($cases.Count + 7) cases passed."
