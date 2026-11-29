@echo off
:: ===========================================================================
::  MYL Express - Servidor de DESARROLLO
::  Arranca la aplicacion desde esta carpeta con su configuracion de desarrollo
::  (entorno.json: puerto 3001, solo accesible desde este equipo) y se reinicia
::  sola al guardar cambios en el codigo. Ctrl+C para pararlo.
:: ===========================================================================
setlocal
cd /d "%~dp0"

if not exist "entorno.json" (
    echo.
    echo  [ERROR] Falta entorno.json: esta carpeta no esta preparada como DESARROLLO.
    echo  Si es la carpeta de desarrollo, copia entorno.ejemplo.json como entorno.json.
    echo  Si es la carpeta de PRODUCCION, no uses este script: produccion es el servicio de Windows.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo Instalando dependencias por primera vez...
    call npm install
)

echo.
echo  Arrancando el servidor de DESARROLLO (la direccion aparece abajo; Ctrl+C para parar)
echo.
call npm run dev
