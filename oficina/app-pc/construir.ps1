# construir.ps1 - v622: compila Oficina.exe (la app ligera de PC) con el csc.exe que ya trae Windows (.NET Framework 4.x).
# No instala nada ni descarga nada. Hace el icono con el de la oficina (public\icono-512.png) y, salvo -SinAccesos, crea el acceso
# directo «Oficina» en el menú Inicio (con el icono y el AppUserModelID de la app: se puede anclar a la barra de tareas).
#   powershell -ExecutionPolicy Bypass -File oficina\app-pc\construir.ps1                (deja oficina\app-pc\Oficina.exe)
#   ... -SiHaceFalta   solo compila si Oficina.exe no existe o es más viejo que el código
#   ... -Salida <ruta.exe> -SinAccesos   (lo que usan las pruebas: compila en una carpeta temporal y no toca el menú Inicio)
# v740 (H1, ventana propia): las DLL de WebView2 NO van al repo (.gitignore: oficina/app-pc/webview2/). Salen del NuGet oficial
# Microsoft.Web.WebView2 1.0.4314.35 (nuget.org, firmadas por Microsoft): lib\net462\Microsoft.Web.WebView2.Core.dll y
# .WinForms.dll + runtimes\win-x64\native\WebView2Loader.dll, copiadas a oficina\app-pc\webview2\. Si están, se copian a
# <carpeta del exe>\webview2\; si no, el exe compila igual y abre con Edge --app (OficinaVentana.cs las carga por reflexión).
# v811: un antivirus o una política del equipo pone Oficina.exe en cuarentena («Acceso denegado» y el
# exe desaparece). No se fuerza ni se reintenta: si tras compilar el exe no está, no arranca o desaparece, se crea en el menú
# Inicio el acceso «Oficina» a un navegador en modo ventana (--app=http://127.0.0.1:<puerto>/; Edge, Brave o Chrome, el primero
# que haya) con el icono de la oficina; si ya hay un acceso de navegador a la oficina (--app a ese puerto, o --app-id con
# «Oficina» en el nombre), no lo duplica. Lo apunta en ~/.oficina/app-pc/sin-exe.txt (1.ª línea: el acceso): «Oficina (app).cmd»
# abre ese acceso, y -SiHaceFalta no vuelve a compilar mientras el exe siga sin estar (cada compilación sería otra cuarentena).
#   ... -Accesos <carpeta>   dónde van los accesos (por defecto el menú Inicio; las pruebas usan una carpeta temporal)
#   ... -Puerto N            el de la oficina (por defecto OFICINA_PORT o 4317, como OficinaApp.cs y server.js)
#   ... -Navegadores "a;b"   solo pruebas: rutas candidatas en orden en vez de buscar Edge, Brave y Chrome
#   ... -PruebaBorraExe      solo pruebas: borra el exe recién compilado, como haría un antivirus
param([string]$Salida = "", [switch]$SinAccesos, [switch]$SiHaceFalta, [string]$Accesos = "", [int]$Puerto = 0,
  [string]$Navegadores = "", [switch]$PruebaBorraExe)
$ErrorActionPreference = "Stop"
$dir = $PSScriptRoot
if (-not $Salida) { $Salida = Join-Path $dir "Oficina.exe" }
$fuentes = @((Join-Path $dir "OficinaApp.cs"), (Join-Path $dir "OficinaVentana.cs"), (Join-Path $dir "espera.html"), $MyInvocation.MyCommand.Path)
if ($Puerto -le 0 -or $Puerto -ge 65536) { $Puerto = 4317; $pe = 0; if ([int]::TryParse("$env:OFICINA_PORT", [ref]$pe) -and $pe -gt 0 -and $pe -lt 65536) { $Puerto = $pe } }
if (-not $Accesos) { $Accesos = [Environment]::GetFolderPath("Programs") }
$datos = Join-Path $(if ($env:USERPROFILE) { $env:USERPROFILE } else { [Environment]::GetFolderPath("UserProfile") }) ".oficina\app-pc"
$marca = Join-Path $datos "sin-exe.txt"

# icono: el de la oficina en varios tamaños, cada uno como PNG dentro del .ico (Windows lo admite desde Vista)
function New-IconoOficina([string]$ico) {
  Add-Type -AssemblyName System.Drawing
  $orig = [Drawing.Image]::FromFile((Join-Path $dir "..\public\icono-512.png"))
  $pngs = @()
  foreach ($n in 16, 24, 32, 48, 64, 256) {
    $bmp = New-Object Drawing.Bitmap $n, $n
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = "HighQualityBicubic"; $g.SmoothingMode = "HighQuality"; $g.PixelOffsetMode = "HighQuality"
    $g.DrawImage($orig, 0, 0, $n, $n); $g.Dispose()
    $ms = New-Object IO.MemoryStream; $bmp.Save($ms, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
    $pngs += , @($n, $ms.ToArray())
  }
  $orig.Dispose()
  $fs = New-Object IO.MemoryStream; $w = New-Object IO.BinaryWriter $fs
  $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count)
  $off = 6 + 16 * $pngs.Count
  foreach ($p in $pngs) {
    $n = $p[0]; $b = $p[1]; $lado = if ($n -ge 256) { 0 } else { $n }
    $w.Write([byte]$lado); $w.Write([byte]$lado); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$b.Length); $w.Write([uint32]$off); $off += $b.Length
  }
  foreach ($p in $pngs) { $w.Write([byte[]]$p[1]) }
  $w.Flush(); [IO.File]::WriteAllBytes($ico, $fs.ToArray()); $w.Dispose()
}

# v811: el navegador para el acceso en modo ventana: Edge, Brave o Chrome (App Paths del registro y las carpetas de siempre)
function Find-NavegadorOficina {
  $c = @()
  if ($Navegadores) { $c = $Navegadores -split ";" | Where-Object { $_ } }
  else {
    $sub = [ordered]@{ "msedge.exe" = "Microsoft\Edge\Application"; "brave.exe" = "BraveSoftware\Brave-Browser\Application"; "chrome.exe" = "Google\Chrome\Application" }
    foreach ($n in $sub.Keys) {
      foreach ($r in "HKCU:", "HKLM:") {
        try { $v = (Get-ItemProperty -LiteralPath "$r\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$n" -ErrorAction Stop).'(default)'; if ($v) { $c += $v.Trim('"') } } catch { }
      }
      foreach ($pf in ${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) { if ($pf) { $c += Join-Path (Join-Path $pf $sub[$n]) $n } }
    }
  }
  foreach ($f in $c) { if (Test-Path -LiteralPath $f -PathType Leaf) { return $f } }
  return $null
}

# v811: ¿ya hay en los accesos uno de navegador a la oficina? (--app a 127.0.0.1/localhost:<puerto>, o --app-id con «Oficina» en el nombre)
function Find-AccesoNavegadorOficina {
  if (-not (Test-Path -LiteralPath $Accesos)) { return $null }
  $sh = New-Object -ComObject WScript.Shell
  $re = "--app=[`"']?https?://(127\.0\.0\.1|localhost):$Puerto(/|[`"'\s]|$)"
  foreach ($f in Get-ChildItem -LiteralPath $Accesos -Recurse -Filter *.lnk -ErrorAction SilentlyContinue) {
    try { $a = $sh.CreateShortcut($f.FullName).Arguments } catch { continue }
    if ($a -match $re -or ($a -match "--app-id=" -and $f.BaseName -match "Oficina")) { return $f }
  }
  return $null
}

# v811: el exe no se puede usar en este equipo: acceso «Oficina» al navegador en modo ventana (o el que ya hubiera), sin reintentar
function New-AccesoNavegadorOficina([string]$motivo) {
  $q1 = [char]0xAB; $q2 = [char]0xBB
  $url = "http://127.0.0.1:$Puerto/"
  $ya = Find-AccesoNavegadorOficina
  if ($ya) { $lnkNav = $ya.FullName; $nombre = $ya.BaseName; $dice = "ya tienes el acceso $q1$nombre$q2 que abre" }
  else {
    $nav = Find-NavegadorOficina
    if (-not $nav) { throw "Tu equipo no deja abrir Oficina.exe y no encuentro Edge, Brave ni Chrome: abre $url en el navegador." }
    New-Item -ItemType Directory -Force $Accesos, $datos | Out-Null
    $ico = Join-Path $datos "oficina.ico"
    try { New-IconoOficina $ico } catch { $ico = $null }
    $lnkNav = Join-Path $Accesos "Oficina.lnk"
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnkNav)
    $s.TargetPath = $nav; $s.Arguments = "--app=$url"; $s.WorkingDirectory = Split-Path -Parent $nav
    $s.Description = "Oficina"; if ($ico) { $s.IconLocation = "$ico,0" }
    $s.Save()
    $dice = "he creado el acceso $($q1)Oficina$q2 que abre"
  }
  New-Item -ItemType Directory -Force $datos | Out-Null
  # en la página de códigos OEM: es la que usa «set /p» de Oficina (app).cmd para leer la 1.ª línea
  $oem = [Text.Encoding]::GetEncoding([Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage)
  [IO.File]::WriteAllText($marca, "$lnkNav`r`n$(Get-Date -Format s) $motivo`r`n", $oem)
  Write-Host "Tu equipo no deja abrir Oficina.exe; $dice la oficina en una ventana del navegador"
}

$compilar = $true
if ($SiHaceFalta -and (Test-Path $Salida)) {
  $t = (Get-Item $Salida).LastWriteTimeUtc
  $compilar = [bool]($fuentes | Where-Object { (Get-Item $_).LastWriteTimeUtc -gt $t })
} elseif ($SiHaceFalta -and -not $SinAccesos -and (Test-Path $marca)) {
  $compilar = $false   # v811: este equipo ya se lo quitó una vez: no se vuelve a compilar (sería otra cuarentena), se usa el acceso del navegador
}

if ($compilar) {
  $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe" }
  if (-not (Test-Path $csc)) { throw "No encuentro csc.exe de .NET Framework 4 (viene con Windows)." }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("oficina-app-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Force $tmp | Out-Null
  try {
    $ico = Join-Path $tmp "oficina.ico"
    New-IconoOficina $ico

    # v743: versión del exe = huella de sus fuentes (sha256 de las 4 seguidas sin \r, 12 primeras; la misma cuenta que server.js
    # versionAppPc) y la carpeta de donde sale: con eso la app sabe si hay otra nueva y de dónde compilarla al darle a Actualizar
    $mem = New-Object IO.MemoryStream
    foreach ($f in $fuentes) { foreach ($b in [IO.File]::ReadAllBytes($f)) { if ($b -ne 13) { $mem.WriteByte($b) } } }
    $ver = ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($mem.ToArray())) -replace '-', '').ToLower().Substring(0, 12)
    $appTxt = Join-Path $tmp "app.txt"
    [IO.File]::WriteAllText($appTxt, "$ver`n$dir", (New-Object Text.UTF8Encoding $false))

    $salDir = Split-Path -Parent ([IO.Path]::GetFullPath($Salida))
    if (-not (Test-Path $salDir)) { New-Item -ItemType Directory -Force $salDir | Out-Null }
    $out = & $csc /nologo /target:winexe /optimize+ /platform:anycpu "/out:$Salida" "/win32icon:$ico" `
      "/resource:$(Join-Path $dir 'espera.html'),espera.html" "/resource:$appTxt,app.txt" /r:System.Management.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll (Join-Path $dir "OficinaApp.cs") (Join-Path $dir "OficinaVentana.cs") 2>&1
    # v811: CS0016 = no ha podido escribir el exe (el antivirus se lo queda): sin accesos que crear es un error; con ellos, navegador
    if ($LASTEXITCODE -ne 0 -and ($SinAccesos -or -not ("$out" -match "CS0016"))) { $out | Write-Host; throw "csc ha fallado ($LASTEXITCODE)" }
    if ($PruebaBorraExe) { Remove-Item -Force $Salida -ErrorAction SilentlyContinue }
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
  if (Test-Path $Salida) { Write-Host "Oficina.exe listo: $Salida" }
}

# v740: las DLL de WebView2 junto al exe (si existen en app-pc\webview2 y el exe sale en otra carpeta)
$wv = Join-Path $dir "webview2"
$wvSal = Join-Path (Split-Path -Parent ([IO.Path]::GetFullPath($Salida))) "webview2"
if ((Test-Path (Join-Path $wv "WebView2Loader.dll")) -and ([IO.Path]::GetFullPath($wv) -ne [IO.Path]::GetFullPath($wvSal))) {
  New-Item -ItemType Directory -Force $wvSal | Out-Null
  foreach ($f in "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll") {
    # v743: solo si falta o es otra (al actualizar desde la app, las DLL de al lado están en uso y no se pueden pisar)
    $o = Join-Path $wv $f; $d = Join-Path $wvSal $f
    if ((Test-Path $o) -and (-not (Test-Path $d) -or (Get-FileHash $o).Hash -ne (Get-FileHash $d).Hash)) { Copy-Item -Force $o $wvSal }
  }
}

if (-not $SinAccesos) {
  $lnk = Join-Path $Accesos "Oficina.lnk"
  # v811: sin Start-Process (ShellExecute): un exe bloqueado da error aquí, sin cuadros ni ventanas; y una sola vez, sin reintentos
  $motivo = $null
  if (-not (Test-Path $Salida)) { $motivo = "Oficina.exe no esta (cuarentena)" }
  else {
    try {
      New-Item -ItemType Directory -Force $Accesos | Out-Null
      $psi = New-Object Diagnostics.ProcessStartInfo $Salida
      $psi.Arguments = "--crear-acceso `"$lnk`""; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
      $p = [Diagnostics.Process]::Start($psi); $p.WaitForExit()
      if ($p.ExitCode -ne 0) { $motivo = "Oficina.exe sale con $($p.ExitCode)" }
      elseif (-not (Test-Path $Salida)) { $motivo = "Oficina.exe ha desaparecido" }
    } catch { $motivo = "Oficina.exe no arranca: $($_.Exception.Message)" }
  }
  if ($motivo) { New-AccesoNavegadorOficina $motivo }
  else {
    Remove-Item -Force $marca -ErrorAction SilentlyContinue
    Write-Host "Acceso directo: $lnk  (Inicio > Oficina; clic derecho > Anclar a la barra de tareas)"
  }
}
