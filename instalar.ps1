# instalar.ps1 - deja un equipo listo para atender Slack y ver la oficina (Edificio de IAs).
# Uso (PowerShell, en la carpeta de este repo):   .\instalar.ps1 -Equipo casa
# Hace: comprueba lo necesario, guarda el nombre del equipo y crea las tareas programadas
param([Parameter(Mandatory=$true)][string]$Equipo)
$ErrorActionPreference = 'Stop'
# P0 (28/11): la raíz es la carpeta de este script (u OFICINA_RAIZ), nunca una ruta fija.
$relevo = if ($env:OFICINA_RAIZ) { $env:OFICINA_RAIZ } else { $PSScriptRoot }
if (-not (Test-Path (Join-Path $relevo 'herramientas\oculto-node.vbs'))) { Write-Host "No encuentro $relevo\herramientas\oculto-node.vbs: ejecuta instalar.ps1 desde la carpeta del clon (o pon OFICINA_RAIZ)." -ForegroundColor Red; exit 1 }
$cfg = Join-Path $env:USERPROFILE '.config'
New-Item -ItemType Directory -Force $cfg | Out-Null

Write-Host "1) Comprobaciones"
$falta = @()
$node = (Get-Command node -ErrorAction SilentlyContinue).Source; if (-not $node) { $falta += 'Node.js (nodejs.org, LTS)' }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { $falta += 'Git for Windows' }
# Git puede estar en otra unidad o carpeta: tambien se mira junto al git del PATH (sube desde cmd\git.exe o mingw64\bin\git.exe hasta la carpeta que tenga bin\bash.exe)
$gitExe = (Get-Command git -ErrorAction SilentlyContinue).Source
$bashJunto = ''; if ($gitExe) { $d = Split-Path $gitExe; for ($k = 0; $k -lt 3 -and $d -and -not $bashJunto; $k++) { $d = Split-Path $d; if ($d -and (Test-Path (Join-Path $d 'bin\bash.exe'))) { $bashJunto = Join-Path $d 'bin\bash.exe' } } }
if (-not (Test-Path "$env:LOCALAPPDATA\Programs\Git\bin\bash.exe") -and -not (Test-Path "$env:ProgramFiles\Git\bin\bash.exe") -and -not ($bashJunto -and (Test-Path $bashJunto))) { $falta += 'Git Bash' }
if (-not (Get-Command sf -ErrorAction SilentlyContinue)) { $falta += 'Salesforce CLI (sf) con login a QA, UAT y PRODORG' }
if (-not (Get-ChildItem "$env:APPDATA\Claude\claude-code\*\*\claude.exe" -ErrorAction SilentlyContinue)) { $falta += 'Claude (app de escritorio, pestaña Code abierta al menos una vez)' }
if (-not (Test-Path (Join-Path $cfg 'canal-slack.env'))) { $falta += '~/.config/canal-slack.env (ver .env.example)' }
# v167: las claves que tiene que llevar canal-slack.env (solo se miran los NOMBRES, nunca los valores) y los otros ficheros
$envf = Join-Path $cfg 'canal-slack.env'
if (Test-Path $envf) {
  $hay = @(Get-Content $envf | ForEach-Object { if ($_ -match '^([A-Z_][A-Z0-9_]*)=') { $Matches[1] } })
  foreach ($k in 'SLACK_WEBHOOK_CANAL','CURSOR_API_KEY','CLAUDE_CODE_OAUTH_TOKEN','GROK_WEBHOOK_URL','GROK_WEBHOOK_KEY','SLACK_BOT_TOKEN','SLACK_APP_TOKEN','JIRA_EMAIL','JIRA_API_TOKEN','BITBUCKET_EMAIL','BITBUCKET_API_TOKEN') {
    if ($hay -notcontains $k) { $falta += "linea $k en ~/.config/canal-slack.env (ver .env.example)" }
  }
}
foreach ($f in 'oficina-slack.env','mulesoft.env','oficina-calendario.env') { if (-not (Test-Path (Join-Path $cfg $f))) { $falta += "~/.config/$f (ver .env.example; opcional)" } }
# El clon del repo de tu empresa puede estar en cualquier ruta. Se busca en la ruta configurada (OFICINA_REPO / CANAL_REPO, del entorno o de canal-slack.env),
# en canalGit.repoLocal de config.local.json y en el repo del que cuelgan los worktrees; solo se avisa si no existe ninguna.
$candRepo = @($env:OFICINA_REPO, $env:CANAL_REPO)
if (Test-Path $envf) { $candRepo += @(Get-Content $envf | ForEach-Object { if ($_ -match '^(?:OFICINA_REPO|CANAL_REPO)="?([^"]+)"?\s*$') { $Matches[1] } }) }
$cfgLocal = Join-Path $relevo 'config.local.json'
if (Test-Path $cfgLocal) { try { $rl = (Get-Content $cfgLocal -Raw | ConvertFrom-Json).canalGit.repoLocal; if ($rl) { $candRepo += ($rl -replace '^~', $env:USERPROFILE) } } catch {} }
foreach ($wt in 'wt-canal-claude') {
  $wtp = Join-Path $env:USERPROFILE $wt
  if ((Test-Path $wtp) -and (Get-Command git -ErrorAction SilentlyContinue)) { $comun = (& git -C $wtp rev-parse --path-format=absolute --git-common-dir 2>$null); if ($comun) { $candRepo += (Split-Path -Parent ($comun | Select-Object -First 1)) } }
}
$repo = $candRepo | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $repo) { $falta += "clon del repo de tu empresa (no esta en OFICINA_REPO/CANAL_REPO ni en canalGit.repoLocal de config.local.json)" }
# wt-canal-claude: el worktree de tu canal principal. (El de un segundo canal, wt-proyecto-claude, solo si lo pones en config.local.json.)
foreach ($wt in @('wt-canal-claude')) { if (-not (Test-Path (Join-Path $env:USERPROFILE $wt))) { $falta += "worktree $wt (SETUP.md, paso 4)" } }
if (-not (Test-Path (Join-Path $relevo 'config.local.json'))) { $falta += 'config.local.json (copia config.ejemplo.json y rellena tu nombre, tus IDs de Slack (persona.slackId, slack.ias.*, oficina.appId: solo aqui, ya no en canal-slack.env) y tu rama del canal)' }
if ($falta.Count) { Write-Host "   Falta:" -ForegroundColor Yellow; $falta | ForEach-Object { Write-Host "   - $_" -ForegroundColor Yellow } } else { Write-Host "   Todo listo." -ForegroundColor Green }

Write-Host "2) Nombre de este equipo: $Equipo"
Set-Content -Path (Join-Path $cfg 'oficina-equipo.txt') -Value $Equipo.ToLower() -Encoding ascii

if (-not $node) { Write-Host "Sin Node no creo las tareas. Instálalo y vuelve a ejecutar." -ForegroundColor Red; exit 1 }
Write-Host "3) Tareas programadas"
$set = New-ScheduledTaskSettingsSet -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$tr = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$tareas = @{
  'Canal IAs - escucha Slack' = @{ js = Join-Path $relevo 'herramientas\escucha-slack.js'; wd = Join-Path $relevo 'herramientas' }
  'Canal IAs - oficina'       = @{ js = Join-Path $relevo 'oficina\server.js';             wd = Join-Path $relevo 'oficina' }
}
# v154: sin ventana (wscript + oculto-node.vbs). Con powershell -WindowStyle Hidden, Windows Terminal abría una pestaña visible.
$vbsNode = Join-Path $relevo 'herramientas\oculto-node.vbs'
foreach ($n in $tareas.Keys) {
  $a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbsNode`" `"$($tareas[$n].js)`"" -WorkingDirectory $tareas[$n].wd
  Register-ScheduledTask -TaskName $n -Action $a -Trigger $tr -Settings $set -Force | Out-Null
  Write-Host "   $n creada"
}
# v691 (Miquel, punto 1): el túnel público de Coo (cloudflared hacia la pasarela 127.0.0.1:4392) ya no existe en el código
# (tunel-coo.js no está; solo daba 404), pero en equipos instalados antes seguía la tarea «Canal IAs - tunel Coo» y un
# oficina-arranque.vbs que lo relanzaba en cada arranque. Se retiran si existen: la tarea se borra y el .vbs se renombra a
# .retirado (no se borra, por si se recupera la publicación de Coo). Este instalador nunca los crea.
$tunel = 'Canal IAs - tunel Coo'
if (Get-ScheduledTask -TaskName $tunel -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $tunel -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $tunel -Confirm:$false
  Write-Host "   $tunel retirada (el tunel publico de Coo ya no se usa)"
}
$inicio = [Environment]::GetFolderPath('Startup')
foreach ($v in @((Join-Path $relevo 'herramientas\oficina-arranque.vbs'), (Join-Path $relevo 'oficina-arranque.vbs'), (Join-Path $inicio 'oficina-arranque.vbs'), (Join-Path $inicio 'oficina-arranque.lnk'))) {
  if (Test-Path $v) { Move-Item -Force $v "$v.retirado"; Write-Host "   $v retirado (relanzaba el tunel de Coo)" }
}
$vbs = Join-Path $relevo 'herramientas\vigia-canal-oculto.vbs'
$aV = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`""
$tV = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
$sV = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$nV = "Canal IAs - vig$([char]0xED)a"   # sin BOM, PowerShell 5.1 leería mal la «í»
Register-ScheduledTask -TaskName $nV -Action $aV -Trigger $tV -Settings $sV -Force | Out-Null
Write-Host "   $nV creada (cada 15 min)"
# P0 (28/11): vigilante propio de la oficina, cada 5 min, sin Git Bash ni turno: si node cae, la relanza (vigila-oficina.js).
$aO = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbsNode`" `"$(Join-Path $relevo 'herramientas\vigila-oficina.js')`"" -WorkingDirectory (Join-Path $relevo 'herramientas')
$tO = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
$sO = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName 'Canal IAs - vigila oficina' -Action $aO -Trigger $tO -Settings $sO -Force | Out-Null
Write-Host "   Canal IAs - vigila oficina creada (cada 5 min)"
Write-Host ""
Write-Host "Listo. Para que ESTE equipo atienda Slack: doble clic en «Atender desde aqui.cmd»." -ForegroundColor Green
Write-Host "La oficina: http://127.0.0.1:4317 (arranca sola al iniciar sesión; ahora: Start-ScheduledTask 'Canal IAs - oficina')."
