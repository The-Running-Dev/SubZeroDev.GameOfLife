#requires -Version 7.4
<# Cases for DevTools.ps1: a check that was not carried out is never a pass. #>
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'DevTools.ps1')
$failed = 0
$cases = @(
    @{ Name = 'keys delivered, no tools window'; Reaches = { $true }; Send = { }; Titles = { 'Goose in the Bus Lane' }; Passed = $true }
    @{ Name = 'sending fails'; Reaches = { $true }; Send = { throw 'Access is denied' }; Titles = { 'Goose in the Bus Lane' }; Passed = $false }
    @{ Name = 'keys do not reach the game'; Reaches = { $false }; Send = { }; Titles = { 'Goose in the Bus Lane' }; Passed = $false }
    @{ Name = 'reaching cannot be tested'; Reaches = { throw 'no focus' }; Send = { }; Titles = { @() }; Passed = $false }
    @{ Name = 'a tools window opens'; Reaches = { $true }; Send = { }; Titles = { 'DevTools - fastlane.local' }; Passed = $null }
)
foreach ($case in $cases) {
    $result = $null
    $message = $null
    try { $result = Test-DevToolsClosed $case.Reaches $case.Send $case.Titles } catch { $message = $_.Exception.Message }
    $ok = $null -eq $case.Passed ? [bool]($message -like '*tools window opened*') : ($result -and $result.Passed -eq $case.Passed -and ($case.Passed -or $result.Detail -like 'unverified:*'))
    if (-not $ok) { $failed++ }
    Write-Output "$($ok ? 'ok  ' : 'FAIL') $($case.Name): $($result ? $result.Detail : $message)"
}
if ($failed) { throw "$failed of $($cases.Count) cases failed." }
"$($cases.Count) cases passed."
