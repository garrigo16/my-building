@echo off
rem Oficina (app) - v622: la oficina como aplicacion propia de Windows (Oficina.exe, ver oficina\app-pc\OficinaApp.cs).
rem v828: la app ya no se compila sola al abrirla. Se instala una vez con "Instalar Oficina.cmd" en %LOCALAPPDATA%\Programs\Oficina
rem y, al abrirse, ella misma crea el acceso "Oficina" en el menu Inicio. Si ya esta abierta, la trae al frente.
rem Solo 127.0.0.1: si la oficina no responde, la ventana lo dice y reintenta sola (no la arranca ni la reinicia).
if exist "%LOCALAPPDATA%\Programs\Oficina\Oficina.exe" start "" "%LOCALAPPDATA%\Programs\Oficina\Oficina.exe" %* & exit /b 0
rem v811 (solo lectura): si en este equipo quedo apuntado en sin-exe.txt el acceso del navegador, se abre ese
set "OFI_ACC="
if exist "%USERPROFILE%\.oficina\app-pc\sin-exe.txt" set /p OFI_ACC=<"%USERPROFILE%\.oficina\app-pc\sin-exe.txt"
if defined OFI_ACC if exist "%OFI_ACC%" start "" "%OFI_ACC%" & exit /b 0
echo La app de la Oficina no esta instalada en este equipo.
echo Abre "Instalar Oficina.cmd", que esta en esta misma carpeta, y luego vuelve a abrir esta.
pause
exit /b 1
