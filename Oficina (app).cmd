@echo off
rem Oficina (app) - v622: la oficina como aplicacion propia de Windows (oficina\app-pc\Oficina.exe, ver OficinaApp.cs).
rem La primera vez (o si ha cambiado el codigo) la compila con lo que ya trae Windows y crea el acceso "Oficina" en el menu Inicio;
rem desde entonces basta con Inicio > Oficina (o anclarla a la barra de tareas). Si ya esta abierta, la trae al frente.
rem Solo 127.0.0.1: si la oficina no responde, la ventana lo dice y reintenta sola (no la arranca ni la reinicia).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0oficina\app-pc\construir.ps1" -SiHaceFalta || (pause & exit /b 1)
rem v811: si el equipo no deja abrir Oficina.exe (un antivirus), construir.ps1 deja en sin-exe.txt el acceso del navegador
set "OFI_ACC="
if exist "%USERPROFILE%\.oficina\app-pc\sin-exe.txt" set /p OFI_ACC=<"%USERPROFILE%\.oficina\app-pc\sin-exe.txt"
if defined OFI_ACC if exist "%OFI_ACC%" (start "" "%OFI_ACC%" & exit /b 0)
if exist "%~dp0oficina\app-pc\Oficina.exe" start "" "%~dp0oficina\app-pc\Oficina.exe" %*
