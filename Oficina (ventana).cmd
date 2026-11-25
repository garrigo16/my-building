@echo off
rem Oficina (ventana) - v621: la oficina en una ventana propia de Edge (modo app: sin pestanas ni barra), no en una pestana de
rem Brave. Usa un perfil aparte (%USERPROFILE%\.oficina\ventana-app) para que no arrastre extensiones ni pestanas del navegador
rem de siempre. Para tenerla en la barra de tareas: clic derecho en la ventana abierta > Anclar a la barra de tareas.
start "" msedge --app=http://127.0.0.1:4317/ --user-data-dir="%USERPROFILE%\.oficina\ventana-app" --no-first-run --disable-extensions --window-size=1280,900
