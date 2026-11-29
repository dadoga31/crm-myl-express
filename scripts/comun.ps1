# ─────────────────────────────────────────────────────────────────────────────
#  Utilidades comunes de los scripts de MYL Facturación
#  (se cargan con:  . "$PSScriptRoot\comun.ps1")
# ─────────────────────────────────────────────────────────────────────────────

$Script:NombreServicio = 'mylfacturacion.exe'   # nombre real del servicio de Windows

# Carpeta raíz del proyecto en la que está este script
function Get-CarpetaProyecto {
    return (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
}

# Carpeta de PRODUCCIÓN = la carpeta desde la que el servicio de Windows ejecuta
# la aplicación (su ejecutable está en <carpeta>\daemon\). Devuelve $null si el
# servicio no existe en este equipo.
function Get-CarpetaProduccion {
    $svc = Get-CimInstance Win32_Service -Filter "Name='$Script:NombreServicio'" -ErrorAction SilentlyContinue
    if (-not $svc -or -not $svc.PathName) { return $null }
    $exe = $svc.PathName.Trim()
    if ($exe.StartsWith('"')) { $exe = $exe.Substring(1, $exe.IndexOf('"', 1) - 1) }
    $daemon = Split-Path $exe -Parent
    return (Split-Path $daemon -Parent).TrimEnd('\')
}

function Test-MismaCarpeta([string]$a, [string]$b) {
    if (-not $a -or -not $b) { return $false }
    return ([IO.Path]::GetFullPath($a).TrimEnd('\') -ieq [IO.Path]::GetFullPath($b).TrimEnd('\'))
}

# Lee entorno.json (solo existe en desarrollo). Devuelve $null si no existe.
function Get-ConfigEntorno([string]$carpeta) {
    $f = Join-Path $carpeta 'entorno.json'
    if (-not (Test-Path $f)) { return $null }
    return (Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json)
}

function Test-EsAdministrador {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Test-PuertoEnUso([int]$puerto) {
    return [bool](Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue)
}

function Write-Titulo([string]$texto) {
    Write-Host ''
    Write-Host ('=' * 64) -ForegroundColor DarkCyan
    Write-Host "  $texto" -ForegroundColor Cyan
    Write-Host ('=' * 64) -ForegroundColor DarkCyan
}
function Write-Paso([string]$texto)  { Write-Host "`n> $texto" -ForegroundColor White }
function Write-Ok([string]$texto)    { Write-Host "  OK  $texto" -ForegroundColor Green }
function Write-Aviso([string]$texto) { Write-Host "  !!  $texto" -ForegroundColor Yellow }
function Write-Fallo([string]$texto) { Write-Host "  XX  $texto" -ForegroundColor Red }

function Get-FechaFichero { return (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH-mm-ss-fffZ") }

# Pregunta S/N. Devuelve $true solo si la respuesta es S.
function Confirmar([string]$pregunta) {
    $r = Read-Host "$pregunta (S/N)"
    return ($r -match '^\s*[sS]')
}
