param([string]$Repo = (Split-Path -Parent $PSScriptRoot))
# reinicia-oficina.ps1 - v652 (sube.sh): mata SOLO los node de la escucha y la oficina de ESTE repo (por su línea de comandos;
# no los de los worktrees ni otros node) y lanza sus tareas programadas, que los arrancan ocultos (oculto-node.vbs).
$Repo = (Resolve-Path $Repo).Path.TrimEnd('\')
$mios = @("$Repo\herramientas\escucha-slack.js", "$Repo\oficina\server.js")
$p = Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $c = [string]$_.CommandLine; @($mios | Where-Object { $c.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 }).Count -gt 0 }
foreach ($x in $p) { Write-Output "mato $($x.ProcessId)"; Stop-Process -Id $x.ProcessId -Force -ErrorAction SilentlyContinue }
# v680c: las tareas tienen MultipleInstances=IgnoreNew; si siguen «Running» (wscript de oculto-node.vbs aún vivo) Windows
# ignora el Start y no queda oficina. Si tras la espera sigue Running, se para; y tras lanzarla se comprueba (un reintento).
function Espera-Parada($t) { for ($i = 0; $i -lt 20 -and (Get-ScheduledTask -TaskName $t).State -eq 'Running'; $i++) { Start-Sleep -Milliseconds 500 } }
foreach ($t in 'Canal IAs - escucha Slack', 'Canal IAs - oficina') {
  for ($intento = 1; $intento -le 2; $intento++) {
    Espera-Parada $t
    if ((Get-ScheduledTask -TaskName $t).State -eq 'Running') { Write-Output "paro $t (seguía en marcha)"; Stop-ScheduledTask -TaskName $t; Espera-Parada $t }
    Start-ScheduledTask -TaskName $t; Write-Output "lanzo $t"
    for ($i = 0; $i -lt 10 -and (Get-ScheduledTask -TaskName $t).State -ne 'Running'; $i++) { Start-Sleep -Milliseconds 500 }
    if ((Get-ScheduledTask -TaskName $t).State -eq 'Running') { break }
    Write-Output "no arrancó $t (intento $intento)"
  }
}
