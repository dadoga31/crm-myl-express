# ─────────────────────────────────────────────────────────────────────────────
#  DESPLIEGUE EN PRODUCCIÓN — MYL Facturación
#
#  Lo lanza deploy.bat desde la carpeta de PRODUCCIÓN. Lleva a producción la
#  última versión de la rama main de GitHub:
#    1. Comprueba que es la carpeta de producción y que nadie ha tocado el código.
#    2. Muestra qué cambios llegan y pide confirmación.
#    3. Para el servicio, hace copia de los datos, actualiza el código
#       (solo avance directo, nunca mezcla) e instala dependencias si cambian.
#    4. Arranca el servicio y comprueba que responde. Si no responde, vuelve
#       solo a la versión anterior.
#
#    deploy.bat            → despliega (pide confirmación)
#    deploy.bat simular    → solo comprueba y enseña qué se desplegaría
#
#  Registro de despliegues: actualizaciones\despliegues.log
# ─────────────────────────────────────────────────────────────────────────────
param(
    [switch]$Simular,   # no cambia nada: comprobaciones y lista de cambios
    [switch]$Si,        # no pedir confirmación
    [string]$Carpeta    # carpeta a desplegar (por defecto, la de este script). Útil para
                        # simular desde desarrollo:  deploy.ps1 -Simular -Carpeta "<producción>"
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\comun.ps1"

$carpeta   = if ($Carpeta) { [IO.Path]::GetFullPath($Carpeta).TrimEnd('\') } else { Get-CarpetaProyecto }
$rama      = 'main'
$puerto    = 3000                       # producción no tiene entorno.json: puerto por defecto
$logDir    = Join-Path $carpeta 'actualizaciones'
$logFile   = Join-Path $logDir 'despliegues.log'
$dirCopias = Join-Path $carpeta 'copias_seguridad'
$safeDir   = $carpeta -replace '\\', '/'

function Registrar([string]$texto) {
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
    Add-Content -Path $logFile -Encoding UTF8 -Value ('{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $texto)
}

# git sobre la carpeta del proyecto. safe.directory evita el bloqueo de git si se
# ejecuta con otra cuenta de administrador distinta de la propietaria de la carpeta.
function Ejecutar-Git {
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $salida = & git.exe -c "safe.directory=$safeDir" -C $carpeta @args 2>&1 | ForEach-Object { "$_" } }
    finally { $ErrorActionPreference = $eap }
    $Script:CodigoGit = $LASTEXITCODE
    return $salida
}

function Instalar-Dependencias {
    $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    Push-Location $carpeta
    try { & npm.cmd install --omit=dev --no-audit --no-fund 2>&1 | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray } }
    finally { Pop-Location; $ErrorActionPreference = $eap }
    return ($LASTEXITCODE -eq 0)
}

function Parar-Servicio {
    $s = Get-Service -Name $NombreServicio
    if ($s.Status -ne 'Stopped') {
        Stop-Service -Name $NombreServicio -Force
        (Get-Service -Name $NombreServicio).WaitForStatus('Stopped', [TimeSpan]::FromSeconds(45))
    }
}

function Arrancar-Servicio {
    Start-Service -Name $NombreServicio
    (Get-Service -Name $NombreServicio).WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
}

# El servidor debe responder dos veces seguidas (para no dar por bueno un
# arranque que se cae a los pocos segundos)
function Test-ServidorResponde([int]$segundos = 45) {
    $limite = (Get-Date).AddSeconds($segundos)
    $seguidas = 0
    while ((Get-Date) -lt $limite) {
        Start-Sleep -Seconds 3
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$puerto/" -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { $seguidas++ } else { $seguidas = 0 }
        } catch { $seguidas = 0 }
        if ($seguidas -ge 2) { return $true }
    }
    return $false
}

function Mostrar-Logs {
    foreach ($f in 'mylfacturacion.err.log', 'mylfacturacion.out.log') {
        $ruta = Join-Path $carpeta "daemon\$f"
        if (Test-Path $ruta) {
            Write-Host "`n  Últimas líneas de daemon\$f :" -ForegroundColor DarkYellow
            Get-Content $ruta -Tail 15 | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
        }
    }
}

# ══════════════════════════════════════════════════════════════════════════════
$titulo = 'DESPLIEGUE EN PRODUCCIÓN'
if ($Simular) { $titulo += '  (SIMULACIÓN: no se cambia nada)' }
Write-Titulo $titulo

# ── 1. ¿Es esta la carpeta de producción? ────────────────────────────────────
Write-Paso 'Comprobando que esta carpeta es la de producción'
$prod = Get-CarpetaProduccion
if (-not $prod) { Write-Fallo "No existe el servicio '$NombreServicio' en este equipo."; exit 1 }
if (-not (Test-MismaCarpeta $prod $carpeta)) {
    Write-Fallo 'Este script solo se ejecuta en la carpeta de producción (la del servicio):'
    Write-Host  "      Producción: $prod"
    Write-Host  "      Estás en:   $carpeta"
    exit 1
}
if (Test-Path (Join-Path $carpeta 'entorno.json')) {
    Write-Fallo 'Hay un entorno.json en producción. Producción no debe tenerlo (es de desarrollo). Revísalo antes de desplegar.'
    exit 1
}
Write-Ok "Producción: $carpeta"
if (-not $Simular -and -not (Test-EsAdministrador)) {
    Write-Fallo 'Hay que ejecutarlo como administrador (para parar y arrancar el servicio).'
    exit 1
}

# ── 2. Estado del código en producción ───────────────────────────────────────
Write-Paso 'Comprobando el código de producción'
$ramaActual = (Ejecutar-Git rev-parse --abbrev-ref HEAD) -join ''
if ($CodigoGit -ne 0) { Write-Fallo "git no funciona en esta carpeta: $ramaActual"; exit 1 }
if ($ramaActual -ne $rama) { Write-Fallo "Producción está en la rama '$ramaActual' y debería estar en '$rama'."; exit 1 }
$modificados = @(Ejecutar-Git status --porcelain --untracked-files=no | Where-Object { $_ })
if ($modificados.Count -gt 0) {
    Write-Fallo 'Hay ficheros del programa modificados a mano en producción. No se toca nada:'
    $modificados | ForEach-Object { Write-Host "      $_" }
    Write-Host  '      Lleva esos cambios a la carpeta de desarrollo y después descártalos aquí.'
    exit 1
}
Write-Ok "Rama $rama sin cambios locales"

# ── 3. Novedades en GitHub ───────────────────────────────────────────────────
Write-Paso "Consultando GitHub (origin/$rama)"
$salidaFetch = Ejecutar-Git fetch origin $rama
if ($CodigoGit -ne 0) { Write-Fallo 'No se pudo conectar con GitHub (git fetch):'; $salidaFetch | ForEach-Object { Write-Host "      $_" }; exit 1 }
$actual = (Ejecutar-Git rev-parse HEAD) -join ''
$nuevo  = (Ejecutar-Git rev-parse "origin/$rama") -join ''
$cortoActual = $actual.Substring(0, 7); $cortoNuevo = $nuevo.Substring(0, 7)
if ($actual -eq $nuevo) {
    Write-Ok "Producción ya tiene la última versión ($cortoActual). Nada que desplegar."
    exit 0
}
Ejecutar-Git merge-base --is-ancestor HEAD "origin/$rama" | Out-Null
if ($CodigoGit -ne 0) {
    Write-Fallo 'Lo que hay en GitHub no es una continuación directa de lo que hay en producción. Hace falta revisarlo a mano.'
    exit 1
}

Write-Host "`n  Cambios que llegan ($cortoActual -> $cortoNuevo):" -ForegroundColor White
Ejecutar-Git log --oneline --no-decorate "HEAD..origin/$rama" | ForEach-Object { Write-Host "    $_" }
Write-Host ''
Ejecutar-Git diff --stat HEAD "origin/$rama" | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }

# Ficheros que llegan nuevos pero ya existen sueltos en producción: git no podría actualizar
$llegan = @(Ejecutar-Git diff --name-only --diff-filter=A HEAD "origin/$rama" | Where-Object { $_ })
$choques = @($llegan | Where-Object { Test-Path (Join-Path $carpeta $_) })
if ($choques.Count -gt 0) {
    Write-Fallo 'Estos ficheros llegan nuevos desde GitHub, pero ya existen en producción fuera de git:'
    $choques | ForEach-Object { Write-Host "      $_" }
    Write-Host  '      Muévelos o bórralos de producción antes de desplegar.'
    exit 1
}

$cambianDependencias = [bool](@(Ejecutar-Git diff --name-only HEAD "origin/$rama" -- package.json package-lock.json | Where-Object { $_ }).Count)
if ($cambianDependencias) { Write-Aviso 'Cambian las dependencias: se ejecutará npm install.' }

if ($Simular) {
    Write-Host ''
    Write-Ok 'Simulación terminada: no se ha cambiado nada.'
    exit 0
}

Write-Host ''
Write-Aviso 'El servicio se parará unos segundos y los usuarios tendrán que volver a iniciar sesión.'
if (-not $Si -and -not (Confirmar '¿Desplegar estos cambios en producción?')) {
    Write-Host '  Cancelado. No se ha cambiado nada.'
    exit 0
}
Registrar "INICIO  $cortoActual -> $cortoNuevo"

# ── 4. Parar servicio y copia de seguridad ───────────────────────────────────
$fecha = Get-FechaFichero
try {
    Write-Paso 'Parando el servicio'
    Parar-Servicio
    Write-Ok 'Servicio parado'

    Write-Paso 'Copia de seguridad de los datos'
    if (-not (Test-Path $dirCopias)) { New-Item -ItemType Directory -Path $dirCopias | Out-Null }
    $json = Join-Path $carpeta 'base_de_datos.json'
    if (Test-Path $json) { Copy-Item $json (Join-Path $dirCopias "backup_pre-deploy_$fecha.json") }
    $dirSqlite = Join-Path $dirCopias "pre-deploy_$fecha"
    New-Item -ItemType Directory -Path $dirSqlite | Out-Null
    Get-ChildItem -Path $carpeta -Filter 'datos.sqlite*' -File | Copy-Item -Destination $dirSqlite
    # Conservar solo las 10 últimas copias completas de SQLite (las .json se conservan todas)
    Get-ChildItem -Path $dirCopias -Directory -Filter 'pre-deploy_*' | Sort-Object Name -Descending |
        Select-Object -Skip 10 | Remove-Item -Recurse -Force
    Write-Ok "copias_seguridad\backup_pre-deploy_$fecha.json  (+ SQLite en pre-deploy_$fecha\)"
    Registrar "Copia previa: backup_pre-deploy_$fecha.json"
} catch {
    Write-Fallo "Error antes de actualizar el código: $($_.Exception.Message)"
    Registrar "ERROR antes de actualizar: $($_.Exception.Message)"
    try { Arrancar-Servicio; Write-Ok 'Servicio arrancado otra vez con la versión anterior (sin cambios).' }
    catch { Write-Fallo 'No se pudo arrancar el servicio: ejecuta REINICIAR_SERVICIO.bat.' }
    exit 1
}

function Volver-Atras([string]$motivo) {
    Write-Fallo $motivo
    Mostrar-Logs
    Write-Paso "Volviendo a la versión anterior ($cortoActual)"
    try { Parar-Servicio } catch { }
    Ejecutar-Git reset --hard $actual | Out-Null
    if ($cambianDependencias) { Instalar-Dependencias | Out-Null }
    try { Arrancar-Servicio } catch { }
    if (Test-ServidorResponde) {
        Write-Ok 'Producción vuelve a funcionar con la versión anterior.'
        Registrar "VUELTA ATRAS a $cortoActual. Motivo: $motivo"
    } else {
        Write-Fallo 'La versión anterior tampoco responde. Revisa los registros de daemon\ antes de nada.'
        Registrar "VUELTA ATRAS FALLIDA. Motivo: $motivo"
    }
    Write-Aviso "Si la versión nueva llegó a cambiar datos, la copia previa es copias_seguridad\backup_pre-deploy_$fecha.json"
    exit 1
}

# ── 5. Actualizar el código ──────────────────────────────────────────────────
Write-Paso 'Actualizando el código'
Ejecutar-Git merge --ff-only "origin/$rama" | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
if ($CodigoGit -ne 0) {
    Write-Fallo 'git no pudo actualizar el código. Producción sigue con la versión anterior.'
    Registrar 'ERROR en git merge; sin cambios'
    try { Arrancar-Servicio; Write-Ok 'Servicio arrancado otra vez.' } catch { Write-Fallo 'Ejecuta REINICIAR_SERVICIO.bat.' }
    exit 1
}
Write-Ok "Código actualizado a $cortoNuevo"

if ($cambianDependencias) {
    Write-Paso 'Instalando dependencias'
    if (-not (Instalar-Dependencias)) { Volver-Atras 'npm install ha fallado.' }
    Write-Ok 'Dependencias instaladas'
}

# ── 6. Arrancar y comprobar ──────────────────────────────────────────────────
Write-Paso 'Arrancando el servicio'
try { Arrancar-Servicio } catch { Volver-Atras "El servicio no arranca: $($_.Exception.Message)" }
Write-Paso "Comprobando que la aplicación responde (http://localhost:$puerto)"
if (-not (Test-ServidorResponde)) { Volver-Atras 'La aplicación no responde con la versión nueva.' }

Write-Ok 'La aplicación responde'
Registrar "OK  $cortoActual -> $cortoNuevo"
Write-Titulo "DESPLIEGUE COMPLETADO ($cortoActual -> $cortoNuevo)"
Write-Host '  Pide a los usuarios que recarguen el navegador (F5) y vuelvan a iniciar sesión.'
Write-Host "  Copia previa de los datos: copias_seguridad\backup_pre-deploy_$fecha.json"
exit 0
