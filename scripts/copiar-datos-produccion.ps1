# ─────────────────────────────────────────────────────────────────────────────
#  COPIAR LOS DATOS DE PRODUCCIÓN A DESARROLLO — MYL Facturación
#
#  Lo lanza COPIAR_DATOS_PRODUCCION.bat desde la carpeta de DESARROLLO.
#  Copia base_de_datos.json de producción (solo lectura: producción no se toca)
#  y borra la base SQLite de desarrollo para que, al arrancar, se importe.
#  Sirve para probar con datos reales sin ningún riesgo para producción.
# ─────────────────────────────────────────────────────────────────────────────
param([switch]$Si)   # no pedir confirmación
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\comun.ps1"

$dev = Get-CarpetaProyecto
Write-Titulo 'COPIAR DATOS DE PRODUCCIÓN A DESARROLLO'

# Solo en desarrollo: debe tener entorno.json con un entorno distinto de producción
$cfg = Get-ConfigEntorno $dev
if (-not $cfg -or -not $cfg.entorno -or $cfg.entorno -ieq 'produccion') {
    Write-Fallo 'Esta carpeta no es de desarrollo (falta entorno.json). Este script no se ejecuta en producción.'
    exit 1
}
$prod = Get-CarpetaProduccion
if (-not $prod) { Write-Fallo 'No se encuentra el servicio de producción en este equipo.'; exit 1 }
if (Test-MismaCarpeta $prod $dev) { Write-Fallo 'Esta carpeta es la de producción. No se hace nada.'; exit 1 }

$puertoDev = if ($cfg.puerto) { [int]$cfg.puerto } else { 3001 }
if (Test-PuertoEnUso $puertoDev) {
    Write-Fallo "El servidor de desarrollo está en marcha (puerto $puertoDev). Páralo (Ctrl+C en su ventana) y vuelve a ejecutar esto."
    exit 1
}

$origen = Join-Path $prod 'base_de_datos.json'
if (-not (Test-Path $origen)) { Write-Fallo "No existe $origen"; exit 1 }
$datos = Get-Content $origen -Raw -Encoding UTF8 | ConvertFrom-Json
$n = { param($x) if ($x) { @($x).Count } else { 0 } }
Write-Host "  Producción: $prod"
Write-Host "  Desarrollo: $dev"
Write-Host ("  Datos a copiar: {0} clientes, {1} facturas, {2} presupuestos, {3} envíos, {4} palets, {5} usuarios" -f `
    (& $n $datos.clientes), (& $n $datos.facturas), (& $n $datos.presupuestos),
    (& $n $datos.logistica.envios), (& $n $datos.logistica.palets), (& $n $datos.usuarios))
Write-Aviso 'Los datos actuales de DESARROLLO se sustituyen (se guarda una copia en copias_seguridad\).'
Write-Aviso 'Los usuarios y contraseñas de desarrollo pasan a ser los mismos que en producción.'
if (-not $Si -and -not (Confirmar '¿Continuar?')) { Write-Host '  Cancelado.'; exit 0 }

$copias = Join-Path $dev 'copias_seguridad'
if (-not (Test-Path $copias)) { New-Item -ItemType Directory -Path $copias | Out-Null }
$jsonDev = Join-Path $dev 'base_de_datos.json'
if (Test-Path $jsonDev) {
    Copy-Item $jsonDev (Join-Path $copias ("backup_dev-previo_{0}.json" -f (Get-FechaFichero)))
}
# Borrar la base SQLite de desarrollo: el servidor importa base_de_datos.json si SQLite está vacía
Get-ChildItem -Path $dev -Filter 'datos.sqlite*' -File | Remove-Item -Force
Copy-Item $origen $jsonDev -Force
Write-Ok 'Datos copiados. Al arrancar el servidor de desarrollo se importarán (y se aplicarán las migraciones pendientes).'
exit 0
