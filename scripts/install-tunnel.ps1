$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$toolDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../.reptrx/tools'))
New-Item -ItemType Directory -Force -Path $toolDirectory | Out-Null
$release = Invoke-RestMethod -Uri 'https://api.github.com/repos/openai/tunnel-client/releases/latest'
$asset = $release.assets | Where-Object { $_.name -match '^tunnel-client-v[0-9.]+-windows-amd64\.zip$' } | Select-Object -First 1
$hashAsset = $release.assets | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1
if (-not $asset -or -not $hashAsset) { throw 'No se encontró el binario oficial Windows x64 o sus hashes.' }
$archive = Join-Path $toolDirectory $asset.name
if (-not (Test-Path -LiteralPath $archive)) {
  Invoke-WebRequest -UseBasicParsing -Uri $asset.browser_download_url -OutFile $archive
}
$sums = (Invoke-WebRequest -UseBasicParsing -Uri $hashAsset.browser_download_url).Content
if ($sums -is [byte[]]) { $sums = [Text.Encoding]::UTF8.GetString($sums) }
$hashLine = $sums -split "`n" | Where-Object { $_.Trim().EndsWith($asset.name) } | Select-Object -First 1
if (-not $hashLine) { throw 'No se encontró el hash del archivo.' }
$expected = ($hashLine.Trim() -split '\s+')[0]
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expected) { throw 'El hash no coincide. No se ejecutará el archivo.' }
Expand-Archive -LiteralPath $archive -DestinationPath $toolDirectory -Force
Write-Output "Cliente oficial instalado y verificado: $($release.tag_name)"
Get-ChildItem -LiteralPath $toolDirectory -Filter tunnel-client.exe -Recurse | Select-Object -ExpandProperty FullName
