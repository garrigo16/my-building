param([string]$Salida, [string]$Fin, [string]$PidFile, [int]$Ms = 2000)
# vigila-ventanas.ps1 - v652: versión ligera del vigilante de v643 para los tests de zona de sube.sh. Solo lee.
# Cada $Ms: ventanas de nivel superior nuevas (visibles o cloaked) de procesos que descienden de la suite (pid raíz en $PidFile) y
# procesos brave/msedge/chrome nuevos que cuelgan de la suite (los de Humano y los de otros proyectos no cuentan). Al acabar ($Fin existe), los
# huérfanos: descendientes de la suite o navegadores ajenos aún vivos. Última línea: «RESUMEN v/c/n/h» (lo que mira sube.sh).
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
public class VW3 {
  public delegate bool EP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EP f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  public static List<string> All() { var r = new List<string>(); EnumWindows((h,l)=>{ uint p; GetWindowThreadProcessId(h, out p);
    int cl = 0; DwmGetWindowAttribute(h, 14, out cl, 4); r.Add(h.ToInt64() + "|" + p + "|" + (IsWindowVisible(h) ? 1 : 0) + "|" + (cl != 0 ? 1 : 0)); return true; }, IntPtr.Zero); return r; }
}
"@ -ErrorAction SilentlyContinue
$NAV = '^(brave|msedge|chrome)\.exe$'   # chrome-headless-shell (las fotos del Refugio, sin ventana) no cuenta; si queda vivo, es huérfano
$HEADLESS = '^chrome-headless-shell\.exe$'
# vigila-huerfanos: Windows reutiliza los PID. Antes la cadena de ParentProcessId pasaba por un PID muerto (el padre de wininit, el de la bash de
# otra sesión) que había vuelto a nacer como proceso de la suite, y svchost/SearchProtocolHost/sleep ajenos salían «huérfanos» (v669: 903 bien, 0 mal,
# parado 3 veces). Ahora cada proceso es «pid|hora de nacimiento» y es de la suite solo si lo es su padre Y el padre nació antes que él; se decide
# al verlo por primera vez y no cambia (si el padre muere y su PID se reutiliza, el hijo sigue siendo de la suite).
$padre = @{}; $nombre = @{}; $cre = @{}; $miembro = @{}; $raiz = @{}
function Id($p) { "$p|$($cre[$p])" }
# vigila-padre-vivo: la ficha de un PID MUERTO de la suite seguía valiendo como padre. Si Windows da ese PID a un proceso ajeno de vida corta
# que no llega a verse (nace y muere entre dos fotos) y éste lanza una bash/sleep de otra sesión, colgaban de la suite. Ahora un padre muerto
# solo vale para hijos nacidos antes de verlo muerto ($muerte: Id -> hora en que faltó por primera vez).
$vivo = @{}; $muerte = @{}
function Refresca { $nuevos = @(); $ahora = (Get-Date).Ticks; $antes = $script:vivo; $script:vivo = @{}
  foreach ($x in Get-CimInstance Win32_Process) { $p = [int]$x.ProcessId; $c = if ($x.CreationDate) { ([datetime]$x.CreationDate).Ticks } else { 0 }
    $script:vivo["$p|$c"] = 1
    if (-not $cre.ContainsKey($p) -or $cre[$p] -ne $c) { $padre[$p] = [int]$x.ParentProcessId; $nombre[$p] = $x.Name; $cre[$p] = $c; $nuevos += $p } }
  foreach ($k in @($antes.Keys)) { if (-not $script:vivo.ContainsKey($k) -and -not $muerte.ContainsKey($k)) { $muerte[$k] = $ahora } }
  Marca $nuevos }
function PadreVale($q, $p) { $iq = Id $q; $script:vivo.ContainsKey($iq) -or -not $muerte.ContainsKey($iq) -or $cre[$p] -le $muerte[$iq] }
function Marca($nuevos) {
  foreach ($p in $nuevos) { if ($raiz.ContainsKey($p) -and $raiz[$p] -eq 0) { $raiz[$p] = 1; $miembro[(Id $p)] = 1 } }
  do { $mas = $false; foreach ($p in $nuevos) { if ($miembro.ContainsKey((Id $p))) { continue }; $q = $padre[$p]
      if ($q -and $q -ne $p -and $cre.ContainsKey($q) -and $miembro.ContainsKey((Id $q)) -and $cre[$q] -le $cre[$p] -and (PadreVale $q $p)) { $miembro[(Id $p)] = 1; $mas = $true } } } while ($mas) }
function Cuelga($p) { $cre.ContainsKey($p) -and $miembro.ContainsKey((Id $p)) }
Refresca
$baseW = @{}; foreach ($x in [VW3]::All()) { $baseW[$x.Split('|')[0]] = 1 }
$basePid = @{}; foreach ($k in @($padre.Keys)) { $basePid[(Id $k)] = 1 }   # lo que ya vivía al empezar nunca es huérfano de la suite
$baseNav = @{}; foreach ($k in @($nombre.Keys)) { if ($nombre[$k] -match $NAV) { $baseNav[(Id $k)] = 1 } }
$vis = 0; $clo = 0; $vistas = @{}; $ajenos = @{}
"inicio $(Get-Date -Format HH:mm:ss): $($baseW.Count) ventanas, $($baseNav.Count) navegadores" | Out-File -Encoding utf8 $Salida
while (-not (Test-Path $Fin)) {
  if ($raiz.Count -eq 0 -and (Test-Path $PidFile)) { $r = [int](Get-Content $PidFile -Raw).Trim(); $raiz[$r] = 0; "raíz $r" | Out-File -Append -Encoding utf8 $Salida
    Refresca; Marca @($cre.Keys) }   # la raíz (y sus hijos) pudieron verse antes de leer el fichero
  Refresca
  foreach ($x in [VW3]::All()) { $f = $x.Split('|'); $h = $f[0]
    if ($baseW.ContainsKey($h) -or $vistas.ContainsKey($h)) { continue }
    $p = [int]$f[1]; if (-not (Cuelga $p)) { continue }
    if ($f[2] -eq '1' -or $f[3] -eq '1') { $vistas[$h] = 1; if ($f[2] -eq '1') { $vis++ }; if ($f[3] -eq '1') { $clo++ }
      "VENTANA de la suite: $x <= $($nombre[$p])" | Out-File -Append -Encoding utf8 $Salida } }
  foreach ($k in @($nombre.Keys)) { if ($nombre[$k] -match $NAV -and -not $baseNav.ContainsKey((Id $k)) -and -not $ajenos.ContainsKey((Id $k)) -and (Cuelga $k)) {
      $ajenos[(Id $k)] = 1; "NAVEGADOR de la suite: $($nombre[$k]) pid=$k ppid=$($padre[$k])" | Out-File -Append -Encoding utf8 $Salida } }
  Start-Sleep -Milliseconds $Ms }
# los navegadores de las pruebas tardan unos segundos en cerrarse: huérfano es lo que sigue vivo tras 15 s
for ($i = 0; $i -lt 15; $i++) { Start-Sleep -Milliseconds 1000
  Refresca   # vivo = mismo pid y misma hora de nacimiento; solo los de la suite (y sus navegadores), nunca la raíz
  $vivos = @{}; foreach ($x in Get-CimInstance Win32_Process) { $p = [int]$x.ProcessId; $c = if ($x.CreationDate) { ([datetime]$x.CreationDate).Ticks } else { 0 }; $vivos["$p|$c"] = $x.Name }
  # huérfano = sin padre vivo: si el proceso que hoy tiene el PID de su padre nació antes que él, es su padre y sigue vivo (no cuenta; cuenta el de arriba)
  $crePid = @{}; foreach ($k in $vivos.Keys) { $f = $k.Split('|'); $crePid[[int]$f[0]] = [long]$f[1] }
  $huer = @($vivos.Keys | ? { -not $basePid.ContainsKey($_) -and ($ajenos.ContainsKey($_) -or $miembro.ContainsKey($_)) -and -not $raiz.ContainsKey([int]($_.Split('|')[0])) } |
    ? { $f = $_.Split('|'); $h = [int]$f[0]; $q = $padre[$h]; -not ($q -and $q -ne $h -and $crePid.ContainsKey($q) -and $crePid[$q] -le [long]$f[1]) })
  if ($huer.Count -eq 0) { break } }
if ($huer.Count) { "HUÉRFANOS: $((@($huer | % { "$($vivos[$_])($($_.Split('|')[0]))" })) -join ', ')" | Out-File -Append -Encoding utf8 $Salida }
"RESUMEN $vis/$clo/$($ajenos.Count)/$($huer.Count)" | Out-File -Append -Encoding utf8 $Salida
