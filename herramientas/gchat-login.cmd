@echo off
rem v770: doble clic = abre Google Chat con el perfil propio de la oficina (%USERPROFILE%\.oficina\navegador-gchat) para iniciar sesion.
rem Solo hace falta la primera vez o cuando la oficina diga «sin sesion de Google». Despues, cierra esa ventana: la oficina lee sola, sin ventanas.
cd /d "%~dp0"
node gchat-leer.js --login
timeout /t 8 >nul
