@echo off
:: ===========================================================================
::  MYL Express - Copiar los datos de PRODUCCION a DESARROLLO
::  Ejecutar en la carpeta de DESARROLLO con su servidor parado.
::  Produccion solo se lee: no se modifica nada alli.
:: ===========================================================================
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\copiar-datos-produccion.ps1" & pause & exit /b
