@echo off
net session >nul 2>&1 || (powershell -Command "Start-Process '%~f0' -Verb RunAs" & exit /b)
netsh advfirewall firewall add rule name="Pixel Pistolas LAN" dir=in action=allow protocol=TCP localport=37310 remoteip=localsubnet
if not errorlevel 1 echo Porta 37310 liberada para a rede local.
pause
