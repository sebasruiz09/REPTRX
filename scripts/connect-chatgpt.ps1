$ErrorActionPreference = 'Stop'
$projectDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$tunnelExecutable = Join-Path $projectDirectory '.reptrx/tools/tunnel-client.exe'
$tunnelConfig = Join-Path $projectDirectory '.reptrx/profiles/reptrx.yaml'
$healthFile = Join-Path $projectDirectory '.reptrx/tunnel-health.url'
if (-not (Test-Path -LiteralPath $tunnelExecutable)) { throw 'Primero ejecuta scripts/install-tunnel.ps1.' }
if (-not (Test-Path -LiteralPath $tunnelConfig)) { throw 'Falta configurar el perfil local del tunel.' }
$previousKey = $env:CONTROL_PLANE_API_KEY
try {
  if (-not $env:CONTROL_PLANE_API_KEY) {
    Write-Host 'Introduce aqui la runtime API key de OpenAI con permisos Tunnels Read + Use.'
    Write-Host 'La entrada queda oculta y no se guarda en archivos ni en el historial de comandos.'
    $secureKey = Read-Host 'Runtime API key' -AsSecureString
    $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    try { $env:CONTROL_PLANE_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer); $secureKey.Dispose() }
  }
  if (-not $env:CONTROL_PLANE_API_KEY) { throw 'No se introdujo una clave.' }
  & $tunnelExecutable doctor --config $tunnelConfig
  if ($LASTEXITCODE -ne 0) { throw 'La comprobacion del tunel fallo. Revisa el mensaje anterior.' }
  Write-Host 'Iniciando tunel. Mantén esta terminal abierta; Ctrl+C lo detiene.'
  & $tunnelExecutable run --config $tunnelConfig --health.url-file $healthFile
  if ($LASTEXITCODE -ne 0) { throw 'El cliente del tunel termino con un error.' }
} finally {
  $env:CONTROL_PLANE_API_KEY = $previousKey
  $previousKey = $null
}
