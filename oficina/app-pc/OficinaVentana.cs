// OficinaVentana.cs - v721: ventana propia de la oficina, sin nada del navegador. WebView2 sin marco (FormBorderStyle.None) con
// una barra de título nativa (WinForms) con los colores del edificio: arrastrable, doble clic maximiza, botones minimizar/maximizar/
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
    readonly Label max;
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

        var barra = new Panel { Dock = DockStyle.Top, Height = ALTO, BackColor = BARRA };
        var titulo = new Label { Text = "  " + TITULO, Dock = DockStyle.Fill, ForeColor = TEXTO, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI Semibold", 10f) };
        var cerrar = Boton("", ROJO, delegate { Close(); });
        max = Boton("", SOBRE, delegate { Alternar(); });
        var min = Boton("", SOBRE, delegate { WindowState = FormWindowState.Minimized; });
        barra.Controls.Add(titulo); barra.Controls.Add(min); barra.Controls.Add(max); barra.Controls.Add(cerrar);
        foreach (Control c in new Control[] { barra, titulo })
        {
            c.MouseDown += delegate (object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left && e.Clicks == 1) { ReleaseCapture(); SendMessage(Handle, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero); } };
            c.DoubleClick += delegate { Alternar(); };
        }
        Controls.Add(wv); Controls.Add(barra);   // primero el relleno, luego la barra (se acopla arriba)
        Colocar();
        reloj.Interval = 30000; reloj.Tick += delegate { reloj.Stop(); if (!iniciada) { Fallo = true; Close(); } };
    }

    Label Boton(string glifo, Color sobre, Action accion)
    {
        var b = new Label { Text = glifo, Dock = DockStyle.Right, Width = 46, ForeColor = TEXTO, BackColor = BARRA, TextAlign = ContentAlignment.MiddleCenter, Font = new Font("Segoe MDL2 Assets", 9f) };
        b.MouseEnter += delegate { b.BackColor = sobre; }; b.MouseLeave += delegate { b.BackColor = BARRA; };
        b.Click += delegate { accion(); };
        return b;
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
        try { tipo.GetProperty("Source").SetValue(wv, new Uri(url), null); } catch { Fallo = true; Close(); }
    }

    public void AlIniciar(object s, EventArgs e)
    {
        iniciada = true;
        var ok = e.GetType().GetProperty("IsSuccess");
        if (ok != null && !(bool)ok.GetValue(e, null)) { Fallo = true; Close(); }
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        bool m = WindowState == FormWindowState.Maximized;
        Padding = new Padding(m ? 0 : BORDE);
        if (max != null) max.Text = m ? "" : "";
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
