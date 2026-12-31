#requires -Version 7.4
<# Cases for Assert-ReleaseSource.ps1 against a stand-in for `gh`: one that passes and each refusal. #>
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$commit = 'a' * 40
$folder = Join-Path ([IO.Path]::GetTempPath()) "release-source-$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path "$folder/in/current", "$folder/assets" | Out-Null

function gh {
    $path = $args[1]
    $global:LASTEXITCODE = 0
    $answer = switch -Wildcard ($path) {
        '*/git/ref/tags/*' { if (-not $global:releaseCase.Tag) { $global:LASTEXITCODE = 1; return }; @{ object = @{ type = $global:releaseCase.Type; sha = ($global:releaseCase.Type -eq 'tag' ? 'b' * 40 : $global:releaseCase.Tag) } } }
        '*/git/tags/*' { @{ object = @{ type = 'commit'; sha = $global:releaseCase.Tag } } }
        '*/rulesets?targets=tag' { , @(@{ id = 1; target = 'tag'; enforcement = $global:releaseCase.Enforcement }) }
        '*/rulesets/1' { @{ conditions = @{ ref_name = @{ include = @('refs/tags/v*'); exclude = @() } }; rules = @($global:releaseCase.Rules | ForEach-Object { @{ type = $_ } }) } }
        '*/environments/release' { @{ protection_rules = @($global:releaseCase.Reviewers | ForEach-Object { @{ type = $_ } }) } }
        '*/compare/*' { @{ status = $global:releaseCase.Status } }
        '*/releases/tags/*' { @{ draft = $global:releaseCase.Draft } }
    }
    ConvertTo-Json -InputObject $answer -Depth 6
}

$good = @{ Tag = $commit; Type = 'commit'; Enforcement = 'active'; Rules = @('update', 'deletion'); Status = 'behind'; Draft = $false; Built = $commit; Phase = 'Before'; Reviewers = @('required_reviewers') }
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
)
$failed = 0
try {
    foreach ($test in $cases) {
        $global:releaseCase = $good.Clone()
        foreach ($key in $test.Change.Keys) { $global:releaseCase[$key] = $test.Change[$key] }
        @{ version = '0.2.0'; commit = $global:releaseCase.Built } | ConvertTo-Json | Set-Content "$folder/in/current/build-info.json"
        Compress-Archive -Path "$folder/in/current" -DestinationPath "$folder/assets/x-Portable.zip" -Force
        $message = $null
        try { & (Join-Path $PSScriptRoot 'Assert-ReleaseSource.ps1') -Version 0.2.0 -Commit $commit -Repository o/r -AssetsDirectory "$folder/assets" -Phase $global:releaseCase.Phase | Out-Null }
        catch { $message = $_.Exception.Message }
        $ok = $test.Refusal ? ($message -and $message -like "*$($test.Refusal)*") : (-not $message)
        if (-not $ok) { $failed++ }
        "$($ok ? 'ok  ' : 'FAIL') $($test.Name)$($message ? ": $message" : '')"
    }
}
finally { Remove-Item -LiteralPath $folder -Recurse -Force }
if ($failed) { throw "$failed of $($cases.Count) cases failed." }
"$($cases.Count) cases passed."
