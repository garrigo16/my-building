@echo off
rem Oficina (app) - v622: la oficina como aplicacion propia de Windows (oficina\app-pc\Oficina.exe, ver OficinaApp.cs).
rem La primera vez (o si ha cambiado el codigo) la compila con lo que ya trae Windows y crea el acceso "Oficina" en el menu Inicio;
rem desde entonces basta con Inicio > Oficina (o anclarla a la barra de tareas). Si ya esta abierta, la trae al frente.
rem Solo 127.0.0.1: si la oficina no responde, la ventana lo dice y reintenta sola (no la arranca ni la reinicia).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0oficina\app-pc\construir.ps1" -SiHaceFalta || (pause & exit /b 1)
start "" "%~dp0oficina\app-pc\Oficina.exe" %*
