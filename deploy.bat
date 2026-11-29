@echo off
:: ===========================================================================
::  MYL Express - Despliegue en PRODUCCION
::
::  Ejecutar SOLO en la carpeta de produccion (la del servicio de Windows).
::  Lleva a produccion la ultima version de la rama main de GitHub, con copia
::  de seguridad previa y vuelta atras automatica si el servidor no arranca.
::
::    deploy.bat            despliega (pide confirmacion)
::    deploy.bat simular    solo muestra que se desplegaria, sin tocar nada
::
::  La logica esta en scripts\deploy.ps1. Guia: docs\DESARROLLO_Y_DESPLIEGUE.md
::
::  Nota: cada llamada a PowerShell va en la misma linea que su "exit", porque
::  el propio despliegue puede actualizar este fichero mientras se ejecuta.
:: ===========================================================================
setlocal
cd /d "%~dp0"

if /i "%~1"=="simular" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\deploy.ps1" -Simular & pause & exit /b
)

:: Parar y arrancar el servicio requiere permisos de Administrador
NET SESSION >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo Solicitando permisos de Administrador...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs" & exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\deploy.ps1" & pause & exit /b
