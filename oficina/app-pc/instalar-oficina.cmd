@echo off
rem instalar-oficina.cmd - v828: instala la app de escritorio de la Oficina (Oficina.exe) para este usuario, a la vista.
rem Por defecto en %LOCALAPPDATA%\Programs\Oficina (o en la carpeta que se le pase: instalar-oficina.cmd <carpeta>).
rem Compila con el compilador de C# que ya trae Windows (.NET Framework 4) y nada mas: no toca el antivirus ni pide permisos de
rem administrador. No abre la app: la primera vez que se abre, ella misma crea su acceso "Oficina" en el menu Inicio del usuario.
rem La version (app.txt dentro del exe) la calcula node con version.js, la misma cuenta que usa la oficina para avisar de una nueva.
setlocal
set "APPPC=%~dp0"
set "APPPC=%APPPC:~0,-1%"
set "DEST=%~1"
if "%DEST%"=="" set "DEST=%LOCALAPPDATA%\Programs\Oficina"
set "FALLO="
set "FALLOCSC="
set "SINNODE="
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
echo Instalando la Oficina en %DEST%
if not exist "%CSC%" set "FALLO=No encuentro csc.exe de .NET Framework 4, que viene con Windows."
if not defined FALLO if not exist "%DEST%\" mkdir "%DEST%" 2>nul
if not defined FALLO if not exist "%DEST%\" set "FALLO=No puedo crear la carpeta %DEST%"

rem version: "<huella>" y en la linea 2 la carpeta de este instalador (la app la dice cuando hay una version nueva)
if not defined FALLO where node >nul 2>nul || set "SINNODE=1"
if not defined FALLO if not defined SINNODE node "%APPPC%\version.js" --app-txt "%DEST%\app.txt"
if not defined FALLO if defined SINNODE echo Aviso: no encuentro node; la app no sabra avisar de versiones nuevas.
if not defined FALLO if not exist "%DEST%\app.txt" type nul > "%DEST%\app.txt"

rem compilar: la salida va a instalar.log; CS0016 = no ha podido escribir el exe, casi siempre porque la Oficina esta abierta
if not defined FALLO "%CSC%" /nologo /target:winexe /optimize+ /platform:anycpu "/out:%DEST%\Oficina.exe" "/win32icon:%APPPC%\oficina.ico" "/resource:%APPPC%\espera.html,espera.html" "/resource:%DEST%\app.txt,app.txt" /r:System.Windows.Forms.dll /r:System.Drawing.dll "%APPPC%\OficinaApp.cs" "%APPPC%\OficinaVentana.cs" > "%DEST%\instalar.log" 2>&1 || set "FALLOCSC=1"
if defined FALLOCSC findstr /c:"CS0016" "%DEST%\instalar.log" >nul 2>nul && set "FALLO=No he podido escribir Oficina.exe: esta abierta la Oficina? Cierrala y vuelve a abrir el instalador."
if defined FALLOCSC if not defined FALLO type "%DEST%\instalar.log"
if defined FALLOCSC if not defined FALLO set "FALLO=No ha compilado; el detalle esta en %DEST%\instalar.log"
if not defined FALLO if not exist "%DEST%\Oficina.exe" set "FALLO=Oficina.exe no esta: el antivirus la ha quitado. No se reintenta."

rem las DLL de WebView2 (ventana propia) si estan en app-pc\webview2; si no, la app abre con Edge en modo ventana
if not defined FALLO if exist "%APPPC%\webview2\WebView2Loader.dll" if not exist "%DEST%\webview2\" mkdir "%DEST%\webview2"
if not defined FALLO if exist "%APPPC%\webview2\WebView2Loader.dll" for %%f in (Microsoft.Web.WebView2.Core.dll Microsoft.Web.WebView2.WinForms.dll WebView2Loader.dll) do copy /y "%APPPC%\webview2\%%f" "%DEST%\webview2\" >nul 2>nul

echo.
if defined FALLO echo %FALLO%
if not defined FALLO echo Oficina instalada en %DEST%\Oficina.exe
if not defined FALLO echo Para abrirla: doble clic en ese Oficina.exe o en "Oficina (app).cmd". Al abrirse crea el acceso "Oficina" en el menu Inicio.
if "%~1"=="" pause
if defined FALLO exit /b 1
exit /b 0
