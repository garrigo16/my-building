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
param([string]$Salida = "", [switch]$SinAccesos, [switch]$SiHaceFalta)
$ErrorActionPreference = "Stop"
$dir = $PSScriptRoot
if (-not $Salida) { $Salida = Join-Path $dir "Oficina.exe" }
$fuentes = @((Join-Path $dir "OficinaApp.cs"), (Join-Path $dir "OficinaVentana.cs"), (Join-Path $dir "espera.html"), $MyInvocation.MyCommand.Path)

$compilar = $true
if ($SiHaceFalta -and (Test-Path $Salida)) {
  $t = (Get-Item $Salida).LastWriteTimeUtc
  $compilar = [bool]($fuentes | Where-Object { (Get-Item $_).LastWriteTimeUtc -gt $t })
}

if ($compilar) {
  $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe" }
  if (-not (Test-Path $csc)) { throw "No encuentro csc.exe de .NET Framework 4 (viene con Windows)." }

  # icono: el de la oficina en varios tamaños, cada uno como PNG dentro del .ico (Windows lo admite desde Vista)
  Add-Type -AssemblyName System.Drawing
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("oficina-app-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Force $tmp | Out-Null
  try {
    $ico = Join-Path $tmp "oficina.ico"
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
    if ($LASTEXITCODE -ne 0) { $out | Write-Host; throw "csc ha fallado ($LASTEXITCODE)" }
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
  Write-Host "Oficina.exe listo: $Salida"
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
  $lnk = Join-Path ([Environment]::GetFolderPath("Programs")) "Oficina.lnk"
  $p = Start-Process -FilePath $Salida -ArgumentList @("--crear-acceso", "`"$lnk`"") -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "no se ha podido crear el acceso directo ($($p.ExitCode))" }
  Write-Host "Acceso directo: $lnk  (Inicio > Oficina; clic derecho > Anclar a la barra de tareas)"
}
