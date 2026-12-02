@echo off
rem Instalar Oficina - v828: instala (o pone al dia) la app de escritorio de la Oficina para este usuario, en
rem %LOCALAPPDATA%\Programs\Oficina (o en la carpeta que se le pase). Todo a la vista; el detalle en oficina\app-pc\instalar-oficina.cmd.
call "%~dp0oficina\app-pc\instalar-oficina.cmd" %*
