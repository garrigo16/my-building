# ventanas.ps1 - v648: las ventanas de nivel superior (EnumWindows) de unos procesos y de todos sus hijos, en JSON.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File ventanas.ps1 -Raices 1234,5678
# Saca [{hwnd, pid, exe, visible, titulo, clase, oculta (DWM cloaked)}] solo de las que tienen título. Lo usa sin-ventanas.js.
# Ojo: la de Edge --headless=new NO es visible (IsWindowVisible false, cloaked) y aun así Alt+Tab enseña sus pestañas: lo que
# cuenta es que haya una ventana del navegador (Chrome_WidgetWin_*) con título, visible o no.
param([string]$Raices = "")
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class Ventanas648 {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  public static List<object[]> Todas() {
    var r = new List<object[]>();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); int n = GetWindowTextLength(h);
      var s = new StringBuilder(n + 1); GetWindowText(h, s, n + 1); var c = new StringBuilder(256); GetClassName(h, c, 256);
      int k = 0; DwmGetWindowAttribute(h, 14, out k, 4);   // DWMWA_CLOAKED
      r.Add(new object[] { h.ToInt64(), (int)p, IsWindowVisible(h), s.ToString(), c.ToString(), k != 0 }); return true; }, IntPtr.Zero);
    return r;
  }
}
"@
$raiz = @($Raices -split "[ ,;]+" | Where-Object { $_ } | ForEach-Object { [int]$_ })
$procs = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name
$hijos = @{}; $nombre = @{}
foreach ($p in $procs) { $nombre[[int]$p.ProcessId] = $p.Name; $k = [int]$p.ParentProcessId; if (-not $hijos.ContainsKey($k)) { $hijos[$k] = @() }; $hijos[$k] += [int]$p.ProcessId }
$nuestros = @{}; $cola = New-Object System.Collections.Queue; foreach ($x in $raiz) { $cola.Enqueue($x) }
while ($cola.Count) { $x = $cola.Dequeue(); if ($nuestros.ContainsKey($x)) { continue }; $nuestros[$x] = $true; if ($hijos.ContainsKey($x)) { foreach ($h in $hijos[$x]) { $cola.Enqueue($h) } } }
$sal = @()
foreach ($w in [Ventanas648]::Todas()) {
  if ($nuestros.ContainsKey($w[1]) -and $w[3]) { $sal += [pscustomobject]@{ hwnd = $w[0]; pid = $w[1]; exe = $nombre[$w[1]]; visible = $w[2]; titulo = $w[3]; clase = $w[4]; oculta = $w[5] } }
}
[pscustomobject]@{ pids = @($nuestros.Keys); ventanas = @($sal) } | ConvertTo-Json -Depth 4 -Compress
