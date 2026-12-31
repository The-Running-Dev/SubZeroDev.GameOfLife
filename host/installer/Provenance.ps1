# What a package may be built from, and what it must say it was built from. Dot-sourced by
# Build-Installer.ps1, Test-Package.ps1 and the installer acceptance test, which runs from a copy.

# Output that building and testing leave behind. Anything else that git does not track or ignores
# could be read by a build without the recorded commit showing it.
$GeneratedInCheckout = @(
    '^node_modules/$'
    '^client/(dist|dist-text|node_modules|test-data|test-results|playwright-report)/$'
    '^client/dist\.build\.json$'
    '^host/(src|tests)/[^/]+/(bin|obj)/$'
    '^host/(out/|build-info\.json)$'
    '^artifacts/$'
)
$GeneratedInEngine = @('^src/engine/(dist|node_modules)/$')

# Refuses a checkout that differs from its commit by anything but the generated paths named.
function Assert-CleanCheckout([string]$Path, [string]$What, [string[]]$Generated = @()) {
    $lines = @(git -C $Path status --porcelain --ignored=matching --untracked-files=all)
    if ($LASTEXITCODE) { throw "Could not read the state of $What." }
    $unexpected = @($lines | Where-Object {
            $line = $_
            $name = $line.Substring(3).Trim('"')
            -not ($line.StartsWith('!!') -and @($Generated | Where-Object { $name -match $_ }))
        })
    if ($unexpected) { throw "$What holds files that are not in its commit:`n$($unexpected -join "`n")" }
}

# The SubZeroDev.Automation commit the workflows check out, which must be one and the same.
function Get-AutomationPin([string]$Root) {
    $pins = @(foreach ($workflow in 'installer.yml', 'release.yml') {
            $text = Get-Content -LiteralPath (Join-Path $Root ".github/workflows/$workflow") -Raw
            [regex]::Matches($text, 'SubZeroDev\.Automation\s+ref:\s*([0-9a-f]{40})') | ForEach-Object { $_.Groups[1].Value }
        }) | Sort-Object -Unique
    if (@($pins).Count -ne 1) { throw 'The workflows do not pin one SubZeroDev.Automation commit.' }
    @($pins)[0]
}

function Get-TreeHash([string]$Folder) {
    $lines = Get-ChildItem -LiteralPath $Folder -Recurse -File -Force | ForEach-Object {
        '{0} {1}' -f [IO.Path]::GetRelativePath($Folder, $_.FullName).Replace('\', '/'), (Get-FileHash -LiteralPath $_.FullName).Hash
    } | Sort-Object -CaseSensitive
    $bytes = [Text.Encoding]::UTF8.GetBytes(($lines -join "`n"))
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes))
}

# A web build is reused only if it says it was made from these commits and is unchanged since.
function Write-WebStamp([string]$Dist, [string]$Commit, [string]$EngineCommit) {
    [ordered]@{ commit = $Commit; engineCommit = $EngineCommit; tree = Get-TreeHash $Dist } |
        ConvertTo-Json | Set-Content -LiteralPath "$Dist.build.json"
}
function Assert-WebStamp([string]$Dist, [string]$Commit, [string]$EngineCommit) {
    if (-not (Test-Path -LiteralPath "$Dist.build.json")) { throw "$Dist does not say what it was built from. Build it again." }
    $stamp = Get-Content -LiteralPath "$Dist.build.json" -Raw | ConvertFrom-Json
    if ($stamp.commit -ne $Commit -or $stamp.engineCommit -ne $EngineCommit) {
        throw "$Dist was built from $($stamp.commit) with engine $($stamp.engineCommit), not from $Commit. Build it again."
    }
    if ($stamp.tree -ne (Get-TreeHash $Dist)) { throw "$Dist was changed after it was built. Build it again." }
}

# What a package built from this checkout must record. The .NET SDK is the builder's own.
function Get-ExpectedBuildInfo([string]$Root) {
    $contract = Get-Content -LiteralPath (Join-Path $Root 'engine/src/engine/schemas/content-contract/v2/campaign.pin.json') -Raw | ConvertFrom-Json
    $project = [xml](Get-Content -LiteralPath (Join-Path $Root 'host/src/FastLane.Host/FastLane.Host.csproj') -Raw)
    $packages = @{}
    foreach ($reference in $project.SelectNodes('//PackageReference')) { $packages[$reference.Include] = $reference.Version }
    [ordered]@{
        commit                = (git -C $Root rev-parse HEAD).Trim()
        engineCommit          = (git -C $Root rev-parse HEAD:engine).Trim()
        serviceContractCommit = $contract.commit
        contentContract       = $contract.versions.contentContract
        automationCommit      = Get-AutomationPin $Root
        velopack              = $packages['Velopack']
        webView2Sdk           = $packages['Microsoft.Web.WebView2']
    }
}

# $Text is a build-info.json as found in a package or an installation; missing is $null or empty.
function Assert-BuildInfo([string]$Text, $Expected, [string]$Version, [string]$Where) {
    if (-not $Text) { throw "$Where has no build-info.json." }
    try { $info = $Text | ConvertFrom-Json -AsHashtable } catch { throw "$Where has a build-info.json that cannot be read." }
    $want = [ordered]@{ version = $Version }
    foreach ($key in $Expected.Keys) { $want[$key] = $Expected[$key] }
    foreach ($key in $want.Keys) {
        if (-not $want[$key] -or $info[$key] -cne $want[$key]) { throw "$Where says $key is '$($info[$key])', not '$($want[$key])'." }
    }
    if (-not $info['dotnetSdk']) { throw "$Where does not record the .NET SDK." }
}

function Get-ZipText([string]$Zip, [string]$Entry) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($Zip)
    try {
        $found = $archive.Entries | Where-Object { $_.FullName.Replace('\', '/') -eq $Entry }
        if (-not $found) { return $null }
        $reader = [IO.StreamReader]::new($found.Open())
        try { $reader.ReadToEnd() } finally { $reader.Dispose() }
    }
    finally { $archive.Dispose() }
}
function Get-TextHash([string]$Text) {
    [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($Text)))
}
