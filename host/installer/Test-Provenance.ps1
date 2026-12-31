#requires -Version 7.4
<# Cases for Provenance.ps1 on a throwaway repository: what a package may be built from and must say. #>
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'Provenance.ps1')
$work = Join-Path ([IO.Path]::GetTempPath()) "provenance-$([Guid]::NewGuid().ToString('N'))"
$failed = 0
$count = 0
function Case([string]$Name, [string]$Refusal, [scriptblock]$Do) {
    $script:count++
    $message = $null
    try { & $Do | Out-Null } catch { $message = $_.Exception.Message }
    $ok = $Refusal ? ($message -and $message -like "*$Refusal*") : (-not $message)
    if (-not $ok) { $script:failed++ }
    Write-Output "$($ok ? 'ok  ' : 'FAIL') $Name$($message ? ": $(($message -split "`n" | Select-Object -First 2) -join ' ')" : '')"
}
function Put([string]$File, [string]$Text) {
    $path = Join-Path $work $File
    New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
    Set-Content -LiteralPath $path -Value $Text
}
function New-Repository {
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
    New-Item -ItemType Directory -Path $work | Out-Null
    git -C $work init -q
    Put '.gitignore' "node_modules/`ndist/`nbin/`n*.local`n*.build.json"
    Put 'client/src/main.ts' 'one'
    git -C $work add -A
    git -C $work -c user.name=t -c user.email=t@t commit -qm one
}
function Test-Clean { Assert-CleanCheckout $work 'the checkout' $GeneratedInCheckout }
try {
    New-Repository
    Put 'client/node_modules/a.js' 'a'; Put 'client/dist/index.html' 'a'; Put 'host/src/App/bin/a.dll' 'a'
    Case 'generated output is accepted' '' { Test-Clean }
    # The candidate build leaves its web stamp behind, and the previous-version build follows it in the same checkout.
    New-Repository
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../../.gitignore') -Destination (Join-Path $work '.gitignore')
    git -C $work add -A; git -C $work -c user.name=t -c user.email=t@t commit -qm two
    Put 'client/dist/index.html' 'built'; Write-WebStamp (Join-Path $work 'client/dist') 'aaa' 'eee'
    Case 'a second build in the same checkout, with the real ignore rules' '' { Test-Clean }
    New-Repository; Put 'host/src/App/Extra.cs' 'x'
    Case 'an untracked source file' 'not in its commit' { Test-Clean }
    New-Repository; Put 'client/.env.local' 'VITE_X=1'
    Case 'an ignored file a build reads' 'not in its commit' { Test-Clean }
    New-Repository; Put 'client/src/main.ts' 'two'
    Case 'a modified source file' 'not in its commit' { Test-Clean }
    New-Repository; Put 'added.ps1' 'x'
    Case 'a modified dependency checkout' 'not in its commit' { Assert-CleanCheckout $work 'SubZeroDev.Automation' }

    New-Repository; Put 'client/dist/index.html' 'built'
    $dist = Join-Path $work 'client/dist'
    Write-WebStamp $dist 'aaa' 'eee'
    Case 'web output from these commits is reused' '' { Assert-WebStamp $dist 'aaa' 'eee' }
    Case 'web output from a previous commit' 'was built from' { Assert-WebStamp $dist 'bbb' 'eee' }
    Case 'web output with another engine' 'was built from' { Assert-WebStamp $dist 'aaa' 'fff' }
    Put 'client/dist/index.html' 'edited'
    Case 'web output changed since it was built' 'was changed' { Assert-WebStamp $dist 'aaa' 'eee' }
    Remove-Item "$dist.build.json"
    Case 'web output of unknown origin' 'does not say' { Assert-WebStamp $dist 'aaa' 'eee' }

    $expected = [ordered]@{ commit = 'c1'; engineCommit = 'e1'; automationCommit = 'a1' }
    $good = @{ version = '0.2.0'; commit = 'c1'; engineCommit = 'e1'; automationCommit = 'a1'; dotnetSdk = '10' }
    function Check($Change) {
        $info = $good.Clone()
        foreach ($key in $Change.Keys) { $info[$key] = $Change[$key] }
        Assert-BuildInfo ($info | ConvertTo-Json) $expected '0.2.0' 'the package'
    }
    Case 'matching build-info is accepted' '' { Check @{} }
    Case 'right version, wrong source commit' 'says commit' { Check @{ commit = 'c2' } }
    Case 'another engine pin' 'says engineCommit' { Check @{ engineCommit = 'e2' } }
    Case 'altered: a field removed' 'says automationCommit' { Check @{ automationCommit = $null } }
    Case 'no build-info' 'has no build-info' { Assert-BuildInfo '' $expected '0.2.0' 'the package' }
    Case 'unreadable build-info' 'cannot be read' { Assert-BuildInfo '{ cut' $expected '0.2.0' 'the package' }
}
finally { if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force } }
if ($failed) { throw "$failed of $count cases failed." }
"$count cases passed."
