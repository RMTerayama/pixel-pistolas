@echo off
title Pixel Pistolas - Servidor
cd /d "%~dp0"
if exist ".salas\ativa" (
  node salas.js iniciar
) else (
  set PORT=37310
  node server.js
)
pause
