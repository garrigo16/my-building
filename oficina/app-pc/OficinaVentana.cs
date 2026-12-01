// OficinaVentana.cs - v721: ventana propia de la oficina, sin nada del navegador. WebView2 sin marco (FormBorderStyle.None) con
// v742: sin franja nativa: la barra (título y botones) va dentro de la página, escondida hasta llevar el ratón arriba; arrastrable,
// doble clic maximiza, botones minimizar/maximizar/
// cerrar, bordes para redimensionar y tamaño/posición en %APPDATA%\Oficina\ventana.txt. Las DLL de WebView2 para .NET no vienen con
// Windows: se cargan por reflexión desde app-pc\webview2\ (Microsoft.Web.WebView2.Core.dll, .WinForms.dll y WebView2Loader.dll x64).
// Si faltan, si no hay WebView2 Runtime o si no arranca, Abrir() devuelve false y OficinaApp sigue como antes (Edge --app).
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

static class OficinaVentana
{
    public static string RuntimeVersion()
    {
        string c = @"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        string[] rutas = { @"SOFTWARE\WOW6432Node\" + c, @"SOFTWARE\" + c };
        foreach (var raiz in new[] { Registry.LocalMachine, Registry.CurrentUser })
            foreach (var r in rutas)
                using (var k = raiz.OpenSubKey(r))
                {
                    var v = k == null ? null : k.GetValue("pv") as string;
                    if (!string.IsNullOrEmpty(v) && v != "0.0.0.0") return v;
                }
        return null;
    }

    public static string CarpetaDll()
    {
        string exe = Path.GetDirectoryName(System.Diagnostics.Process.GetCurrentProcess().MainModule.FileName);
        foreach (var d in new[] { Path.Combine(exe, "webview2"), exe })
            if (File.Exists(Path.Combine(d, "Microsoft.Web.WebView2.Core.dll")) && File.Exists(Path.Combine(d, "Microsoft.Web.WebView2.WinForms.dll"))
                && File.Exists(Path.Combine(d, "WebView2Loader.dll"))) return d;
        return null;
    }

    public static string Motor() { return RuntimeVersion() != null && CarpetaDll() != null ? "webview2" : "edge"; }

    // la ventana propia ya abierta por otro Oficina.exe (instancia única)
    public static IntPtr Abierta()
    {
        var yo = System.Diagnostics.Process.GetCurrentProcess();
        foreach (var p in System.Diagnostics.Process.GetProcessesByName(yo.ProcessName))
            if (p.Id != yo.Id && p.MainWindowHandle != IntPtr.Zero && p.MainWindowTitle == VentanaOficina.TITULO) return p.MainWindowHandle;
        return IntPtr.Zero;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool SetDllDirectory(string d);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SetCurrentProcessExplicitAppUserModelID(string id);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
    [DllImport("shcore.dll")] static extern int SetProcessDpiAwareness(int v);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    public static bool Abrir(string url, string perfil, string aumid, Action alMostrar, Action<IntPtr> marcar)
    {
        string dir = CarpetaDll();
        if (dir == null || RuntimeVersion() == null) return false;
        try
        {
            SetDllDirectory(dir);
            AppDomain.CurrentDomain.AssemblyResolve += delegate (object s, ResolveEventArgs e)
            {
                string f = Path.Combine(dir, new AssemblyName(e.Name).Name + ".dll");
                return File.Exists(f) ? Assembly.LoadFrom(f) : null;
            };
            Assembly.LoadFrom(Path.Combine(dir, "Microsoft.Web.WebView2.Core.dll"));
            var w = Assembly.LoadFrom(Path.Combine(dir, "Microsoft.Web.WebView2.WinForms.dll"));
            SetCurrentProcessExplicitAppUserModelID(aumid);
            // v742: sin declarar DPI, Windows estira la ventana entera como una imagen (borroso con escala
            // >100 %). Per-monitor v2 (Windows 10 1703+); si no está, per-monitor (8.1) y si no, el de sistema (Vista).
            try { if (!SetProcessDpiAwarenessContext((IntPtr)(-4))) SetProcessDpiAwareness(2); }
            catch { try { SetProcessDpiAwareness(2); } catch { try { SetProcessDPIAware(); } catch { } } }
            Application.EnableVisualStyles();
            var v = new VentanaOficina(w, url, perfil, alMostrar, marcar);
            Application.Run(v);
            return !v.Fallo;
        }
        catch { return false; }
    }
}

class VentanaOficina : Form
{
    public const string TITULO = "Oficina";
    const int BORDE = 6, ALTO = 34;
    static readonly Color FONDO = Color.FromArgb(0x1b, 0x1c, 0x1f), BARRA = Color.FromArgb(0x23, 0x25, 0x2a),
        TEXTO = Color.FromArgb(0xe8, 0xe6, 0xe3), SOBRE = Color.FromArgb(0x33, 0x36, 0x3d), ROJO = Color.FromArgb(0xc4, 0x2b, 0x1c);
    public bool Fallo;
    bool iniciada;
    readonly Control wv;
    readonly Type tipo;
    readonly string url, sitio;
    readonly Action alMostrar;
    readonly Action<IntPtr> marcar;
    readonly Timer reloj = new Timer();

    public VentanaOficina(Assembly w, string url, string perfil, Action alMostrar, Action<IntPtr> marcar)
    {
        this.url = url; this.alMostrar = alMostrar; this.marcar = marcar;
        sitio = Path.Combine(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Oficina"), "ventana.txt");
        Text = TITULO; FormBorderStyle = FormBorderStyle.None; BackColor = FONDO; Padding = new Padding(BORDE);
        MinimumSize = new Size(480, 320); DoubleBuffered = true;
        try { Icon = Icon.ExtractAssociatedIcon(System.Diagnostics.Process.GetCurrentProcess().MainModule.FileName); } catch { }

        tipo = w.GetType("Microsoft.Web.WebView2.WinForms.WebView2", true);
        wv = (Control)Activator.CreateInstance(tipo);
        var props = Activator.CreateInstance(w.GetType("Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties", true));
        props.GetType().GetProperty("UserDataFolder").SetValue(props, perfil, null);
        tipo.GetProperty("CreationProperties").SetValue(wv, props, null);
        var fondo = tipo.GetProperty("DefaultBackgroundColor"); if (fondo != null) fondo.SetValue(wv, FONDO, null);
        var ev = tipo.GetEvent("CoreWebView2InitializationCompleted");
        ev.AddEventHandler(wv, Delegate.CreateDelegate(ev.EventHandlerType, this, GetType().GetMethod("AlIniciar")));
        wv.Dock = DockStyle.Fill;

        Controls.Add(wv);   // v742: la página ocupa toda la ventana (sin franja arriba); la barra va dentro de la página (BARRA_JS)
        Colocar();
        reloj.Interval = 30000; reloj.Tick += delegate { reloj.Stop(); if (!iniciada) { Fallo = true; Close(); } };
    }

    void Alternar() { WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized; }

    protected override CreateParams CreateParams
    {   // con minimizar/maximizar en el estilo: la barra de tareas la minimiza y Win+flechas funcionan
        get { var cp = base.CreateParams; cp.Style |= 0x20000 | 0x10000; return cp; }
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try { if (marcar != null) marcar(Handle); } catch { }
        if (alMostrar != null) alMostrar();
        reloj.Start();
        // v742: primero se prepara WebView2 (arrastre por la página y la barra inyectada) y luego se navega (AlIniciar)
        try
        {
            MethodInfo asegura = null;
            foreach (var mi in tipo.GetMethods()) if (mi.Name == "EnsureCoreWebView2Async" && mi.GetParameters().Length == 1) asegura = mi;
            if (asegura != null) asegura.Invoke(wv, new object[] { null }); else Navegar();
        }
        catch { Fallo = true; Close(); }
    }

    void Navegar()
    {
        try { tipo.GetProperty("Source").SetValue(wv, new Uri(url), null); } catch { Fallo = true; Close(); }
    }

    // v742: la barra de la ventana, DENTRO de la página y solo en la app (chrome.webview): escondida arriba, sale al acercar el ratón
    // al borde de arriba; se arrastra por ella (app-region: drag) y doble clic maximiza; los botones mandan min/max/cerrar.
    const string BARRA_JS = @"(function(){
if(!(window.chrome&&chrome.webview)||window.__ovBarra)return;window.__ovBarra=1;
var CSS='#ov-zona{position:fixed;left:0;right:0;top:0;height:4px;z-index:2147483646}'
+'#ov-barra{position:fixed;left:0;right:0;top:0;height:34px;z-index:2147483647;display:flex;align-items:center;gap:2px;padding:0 6px;'
+'background:rgba(20,22,26,.82);backdrop-filter:blur(8px);color:#eee;font:600 12px Segoe UI,sans-serif;transform:translateY(-100%);'
+'transition:transform .15s ease;app-region: drag;-webkit-app-region:drag}'
+'#ov-barra.ver{transform:none}#ov-barra span{margin-right:auto;padding-left:8px;opacity:.85}'
+'#ov-barra button{app-region: no-drag;-webkit-app-region:no-drag;width:42px;height:28px;border:0;border-radius:6px;background:transparent;'
+'color:#eee;font:13px Segoe MDL2 Assets,Segoe Fluent Icons;cursor:default}'
+'#ov-barra button:hover{background:rgba(255,255,255,.16)}#ov-barra button.x:hover{background:#c42b1c}';
function pon(){
 if(!document.documentElement||document.getElementById('ov-barra'))return;
 var st=document.createElement('style');st.textContent=CSS;document.documentElement.appendChild(st);
 var z=document.createElement('div');z.id='ov-zona';
 var b=document.createElement('div');b.id='ov-barra';
 b.innerHTML='<span>Oficina</span><button data-a=min title=Minimizar>&#xE921;</button><button data-a=max title=Maximizar>&#xE922;</button><button data-a=cerrar class=x title=Cerrar>&#xE8BB;</button>';
 document.documentElement.appendChild(z);document.documentElement.appendChild(b);
 var m=function(a){chrome.webview.postMessage(a);};
 b.addEventListener('click',function(e){var x=e.target.closest('button');if(x)m(x.getAttribute('data-a'));});
 b.addEventListener('mousedown',function(e){if(e.button===0&&!e.target.closest('button'))m(e.detail>1?'max':'arrastra');});
 z.addEventListener('mouseenter',function(){b.classList.add('ver');});
 document.addEventListener('mousemove',function(e){if(e.clientY<=4)b.classList.add('ver');else if(e.clientY>48)b.classList.remove('ver');});
 document.addEventListener('mouseleave',function(){b.classList.remove('ver');});
}
pon();document.addEventListener('DOMContentLoaded',pon);
})();";

    public void AlIniciar(object s, EventArgs e)
    {
        iniciada = true;
        var ok = e.GetType().GetProperty("IsSuccess");
        if (ok != null && !(bool)ok.GetValue(e, null)) { Fallo = true; Close(); return; }
        // v742: arrastrar por la página (app-region), la barra inyectada y sus botones (WebMessageReceived), y luego navegar
        System.Threading.Tasks.Task listo = null;
        try
        {
            object core = tipo.GetProperty("CoreWebView2").GetValue(wv, null);
            Type ct = core.GetType();
            object ajustes = ct.GetProperty("Settings").GetValue(core, null);
            var nc = ajustes.GetType().GetProperty("IsNonClientRegionSupportEnabled"); if (nc != null) nc.SetValue(ajustes, true, null);
            var em = ct.GetEvent("WebMessageReceived");
            em.AddEventHandler(core, Delegate.CreateDelegate(em.EventHandlerType, this, GetType().GetMethod("AlMensaje")));
            listo = ct.GetMethod("AddScriptToExecuteOnDocumentCreatedAsync").Invoke(core, new object[] { BARRA_JS + VersionJs() }) as System.Threading.Tasks.Task;
        }
        catch { }
        if (listo == null) Navegar();
        else listo.ContinueWith(delegate { try { BeginInvoke((Action)Navegar); } catch { } });
    }

    // los botones de la barra de la página: "min", "max", "cerrar"; "arrastra" solo si no hay app-region (WebView2 viejo)
    public void AlMensaje(object s, EventArgs e)
    {
        string a = null;
        try { a = (string)e.GetType().GetMethod("TryGetWebMessageAsString").Invoke(e, null); } catch { }
        if (a == "min") WindowState = FormWindowState.Minimized;
        else if (a == "max") Alternar();
        else if (a == "cerrar") Close();
        else if (a == "arrastra") { ReleaseCapture(); SendMessage(Handle, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero); }
        else if (a == "actualizar-app") Actualizar();
    }

    // ---- v743: actualizar la app cuando Humano le da al botón (hoja ↻ de la página). construir.ps1 graba en el exe «app.txt»: la
    // versión (huella de las fuentes) y la carpeta app-pc de donde sale. La página la recibe en window.oficinaApp y la compara con la
    // que da el servidor (appPc); si no coinciden ofrece «Actualizar la app de escritorio». Al darle: compila la nueva al lado
    // (Oficina.nuevo.exe, -SinAccesos), se cierra y un powershell oculto espera a que acabe, la pone en su sitio y la vuelve a abrir.
    static string[] App()
    {
        try
        {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.txt"))
            using (var r = new StreamReader(s)) return r.ReadToEnd().Split('\n');
        }
        catch { return new string[0]; }
    }

    static string VersionJs()
    {
        string[] a = App(); string v = a.Length > 0 ? a[0].Trim() : "";
        foreach (char c in v) if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return "";
        return v == "" ? "" : ";window.oficinaApp={version:'" + v + "'};";
    }

    static string Q(string s) { return "'" + s.Replace("'", "''") + "'"; }

    bool actualizando;
    void Actualizar()
    {
        if (actualizando) return;
        string[] a = App(); string dir = a.Length > 1 ? a[1].Trim() : "";
        string ps1 = dir == "" ? "" : Path.Combine(dir, "construir.ps1");
        string exe = System.Diagnostics.Process.GetCurrentProcess().MainModule.FileName;
        if (ps1 == "" || !File.Exists(ps1)) { MessageBox.Show(this, "No encuentro de dónde sale la app (" + ps1 + ").", TITULO); return; }
        actualizando = true;
        string nuevo = Path.Combine(Path.GetDirectoryName(exe), "Oficina.nuevo.exe");
        var hilo = new System.Threading.Thread(delegate()
        {
            int rc = -1;
            try
            {
                var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("powershell",
                    "-NoProfile -ExecutionPolicy Bypass -File \"" + ps1 + "\" -Salida \"" + nuevo + "\" -SinAccesos") { UseShellExecute = false, CreateNoWindow = true });
                if (p.WaitForExit(180000)) rc = p.ExitCode;
            }
            catch { }
            try
            {
                BeginInvoke((Action)delegate
                {
                    if (rc != 0 || !File.Exists(nuevo)) { actualizando = false; MessageBox.Show(this, "No se ha podido compilar la app nueva (" + rc + "). Sigue la de antes.", TITULO); return; }
                    string cmd = "Wait-Process -Id " + System.Diagnostics.Process.GetCurrentProcess().Id + " -Timeout 30 -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 1200; "
                        + "Move-Item -Force -LiteralPath " + Q(nuevo) + " -Destination " + Q(exe) + "; Start-Process -FilePath " + Q(exe);
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("powershell",
                        "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command \"" + cmd + "\"") { UseShellExecute = false, CreateNoWindow = true });
                    Close();
                });
            }
            catch { }
        });
        hilo.IsBackground = true; hilo.Start();
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        bool m = WindowState == FormWindowState.Maximized;
        Padding = new Padding(m ? 0 : BORDE);
    }

    // ---- tamaño y posición: %APPDATA%\Oficina\ventana.txt «L T R B normal|max»; 1280x900 centrada la 1ª vez ----
    void Colocar()
    {
        StartPosition = FormStartPosition.CenterScreen; Size = new Size(1280, 900);
        try
        {
            if (!File.Exists(sitio)) return;
            var p = File.ReadAllText(sitio).Trim().Split(' ');
            var r = Rectangle.FromLTRB(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
            if (r.Width < 480 || r.Height < 320) return;
            bool cae = false;
            foreach (var sc in Screen.AllScreens) if (sc.WorkingArea.IntersectsWith(r)) cae = true;
            if (!cae) return;
            StartPosition = FormStartPosition.Manual; Bounds = r;
            if (p.Length > 4 && p[4] == "max") WindowState = FormWindowState.Maximized;
        }
        catch { }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        if (Fallo) return;
        try
        {
            var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            Directory.CreateDirectory(Path.GetDirectoryName(sitio));
            File.WriteAllText(sitio, r.Left + " " + r.Top + " " + r.Right + " " + r.Bottom + " " + (WindowState == FormWindowState.Maximized ? "max" : "normal"));
        }
        catch { }
    }

    // ---- sin marco: bordes para redimensionar y maximizada sin tapar la barra de tareas ----
    const int WM_NCHITTEST = 0x84, WM_GETMINMAXINFO = 0x24, WM_NCLBUTTONDOWN = 0xA1, HTCAPTION = 2,
        HTLEFT = 10, HTRIGHT = 11, HTTOP = 12, HTTOPLEFT = 13, HTTOPRIGHT = 14, HTBOTTOM = 15, HTBOTTOMLEFT = 16, HTBOTTOMRIGHT = 17;

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_GETMINMAXINFO)
        {
            var sc = Screen.FromHandle(Handle);
            var mmi = (MINMAXINFO)Marshal.PtrToStructure(m.LParam, typeof(MINMAXINFO));
            mmi.maxPos = new PT { X = sc.WorkingArea.Left - sc.Bounds.Left, Y = sc.WorkingArea.Top - sc.Bounds.Top };
            mmi.maxSize = new PT { X = sc.WorkingArea.Width, Y = sc.WorkingArea.Height };
            Marshal.StructureToPtr(mmi, m.LParam, true);
        }
        base.WndProc(ref m);
        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
        {
            var p = PointToClient(new Point(unchecked((short)(long)m.LParam), unchecked((short)((long)m.LParam >> 16))));
            bool l = p.X < BORDE, r = p.X >= ClientSize.Width - BORDE, t = p.Y < BORDE, b = p.Y >= ClientSize.Height - BORDE;
            int h = t && l ? HTTOPLEFT : t && r ? HTTOPRIGHT : b && l ? HTBOTTOMLEFT : b && r ? HTBOTTOMRIGHT : l ? HTLEFT : r ? HTRIGHT : t ? HTTOP : b ? HTBOTTOM : 0;
            if (h != 0) m.Result = (IntPtr)h;
        }
    }

    [StructLayout(LayoutKind.Sequential)] struct PT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MINMAXINFO { public PT reserved, maxSize, maxPos, minTrack, maxTrack; }
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int msg, IntPtr w, IntPtr l);
}
