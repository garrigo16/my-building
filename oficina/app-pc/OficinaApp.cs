// OficinaApp.cs - v622: «app ligera de PC». Oficina.exe abre la oficina (http://127.0.0.1:<puerto>/) en una ventana propia.
// Por qué así: en este PC no hay SDK de .NET (solo runtimes) ni las DLL de WebView2 para .NET (vienen por NuGet), y no se instala
// nada. Se compila con el csc.exe que trae Windows (.NET Framework 4.x, C# 5) y la ventana es Edge en modo app (el mismo motor que
// WebView2) con un perfil propio en %USERPROFILE%\.oficina\app-pc\perfil-edge, sin extensiones ni pestañas.
//   - Instancia única: si ya hay una ventana de la app abierta, la trae al frente (no abre otra). Un mutex evita dos a la vez.
//   - Si la oficina no responde, abre la página de espera (espera.html, va dentro del exe): avisa y reintenta sola cada 3 s.
//     No lanza ni reinicia la oficina. Si se cae con la ventana ya abierta, avisa la propia oficina («Sin conexión…»).
//   - Tamaño y posición: Edge no los recuerda en modo app; los guarda la app en ~/.oficina/app-pc/ventana.txt (un Oficina.exe
//     dormido mira cada segundo mientras la ventana está abierta y sale al cerrarla) y los repone al abrir. 1280x900 la 1ª vez.
//   - Barra de tareas: pone a la ventana un AppUserModelID propio y el comando para relanzarla, igual que el acceso directo que
//     crea construir.ps1; así, anclada, vuelve a abrir Oficina.exe (no un Edge suelto) y se agrupa con su icono.
// Uso:  Oficina.exe [--puerto N]      (o variable OFICINA_PORT; por defecto 4317). Solo 127.0.0.1: nada fuera del equipo.
//       Oficina.exe --solo-decir      dice en JSON qué abriría (para las pruebas) y sale, sin abrir ni buscar ventanas.
//       Oficina.exe --crear-acceso <ruta.lnk>   crea el acceso directo con el icono y el AppUserModelID de la app.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("Oficina")]
[assembly: AssemblyProduct("Oficina")]
[assembly: AssemblyDescription("La oficina de IAs en una ventana propia")]
[assembly: AssemblyVersion("1.0.622.0")]

static class OficinaApp
{
    const string AUMID = "EdificioIAs.Oficina";
    const int PUERTO_DEF = 4317;

    [STAThread]
    static int Main(string[] args)
    {
        int puerto = Puerto(args);
        string datos = Path.Combine(Inicio(), ".oficina", "app-pc");
        string perfil = Path.Combine(datos, "perfil-edge");
        string oficina = "http://127.0.0.1:" + puerto + "/";
        string espera = Path.Combine(datos, "espera.html");
        string esperaUrl = new Uri(espera).AbsoluteUri + "?puerto=" + puerto;

        int ia = Array.IndexOf(args, "--crear-acceso");
        if (ia >= 0 && ia + 1 < args.Length) { CrearAcceso(args[ia + 1], Exe(), Relanzar(puerto)); return 0; }

        if (Array.IndexOf(args, "--solo-decir") >= 0)
        {
            bool r = Responde(oficina);
            Console.Out.Write("{\"puerto\":" + puerto + ",\"responde\":" + (r ? "true" : "false") + ",\"url\":" + Json(r ? oficina : esperaUrl) + ",\"datos\":" + Json(datos) + "," + Json("motor") + ":" + Json(OficinaVentana.Motor()) + "}\n");
            Console.Out.Flush();
            return 0;
        }

        bool mio, soltado = false;
        string sitio = Path.Combine(datos, "ventana.txt");
        using (var mutex = new Mutex(false, "Local\\OficinaApp-" + puerto))
        {
            try { mio = mutex.WaitOne(15000); } catch (AbandonedMutexException) { mio = true; }
            if (!mio) return 0;   // otro Oficina.exe está abriendo la misma: ya la traerá él
            try
            {
                IntPtr hw = OficinaVentana.Abierta();
                if (hw != IntPtr.Zero) { AlFrente(hw); return 0; }
                hw = VentanaAbierta(perfil);
                if (hw != IntPtr.Zero) { AlFrente(hw); Marcar(hw, puerto); mutex.ReleaseMutex(); soltado = true; Vigilar(hw, sitio, puerto); return 0; }

                Directory.CreateDirectory(datos);
                bool primera = !Directory.Exists(perfil);
                File.WriteAllText(espera, Recurso("espera.html"), new UTF8Encoding(false));
                string url = Responde(oficina) ? oficina : esperaUrl;

                // v721: primero la ventana propia (WebView2 sin marco, OficinaVentana.cs); si no puede, lo de antes (Edge --app)
                if (Array.IndexOf(args, "--edge") < 0)
                {
                    Action soltar = delegate { if (!soltado) { mutex.ReleaseMutex(); soltado = true; } };
                    if (OficinaVentana.Abrir(url, Path.Combine(datos, "perfil-webview2"), AUMID, soltar, delegate (IntPtr h) { Marcar(h, puerto); })) return 0;
                }
                string edge = Edge();
                if (edge == null) { Aviso("No encuentro Microsoft Edge (msedge.exe). Abre la oficina en el navegador: " + oficina); return 1; }
                string a = "--app=\"" + url + "\" --user-data-dir=\"" + perfil + "\" --no-first-run --no-default-browser-check --disable-extensions"
                         + " --disable-features=msEdgeSidebarV2,msHubApps" + (primera ? " --window-size=1280,900" : "");
                Process.Start(new ProcessStartInfo(edge, a) { UseShellExecute = false });

                // espera a que salga la ventana (hasta 20 s) para traerla al frente y marcarla como de la app
                for (int i = 0; i < 80; i++)
                {
                    Thread.Sleep(250);
                    hw = VentanaAbierta(perfil);
                    if (hw != IntPtr.Zero) { Marcar(hw, puerto); Colocar(hw, sitio); AlFrente(hw); break; }
                }
                if (!soltado) { mutex.ReleaseMutex(); soltado = true; }
                if (hw != IntPtr.Zero) Vigilar(hw, sitio, puerto);
                return 0;
            }
            finally { if (!soltado) mutex.ReleaseMutex(); }
        }
    }

    static int Puerto(string[] args)
    {
        int p;
        int i = Array.IndexOf(args, "--puerto");
        if (i >= 0 && i + 1 < args.Length && int.TryParse(args[i + 1], out p) && p > 0 && p < 65536) return p;
        string e = Environment.GetEnvironmentVariable("OFICINA_PORT");
        if (!string.IsNullOrEmpty(e) && int.TryParse(e, out p) && p > 0 && p < 65536) return p;
        return PUERTO_DEF;
    }

    // %USERPROFILE% (si la cambian, p. ej. las pruebas, se respeta); si no, la carpeta del usuario
    static string Inicio()
    {
        string u = Environment.GetEnvironmentVariable("USERPROFILE");
        return string.IsNullOrEmpty(u) ? Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) : u;
    }

    static string Exe() { return Process.GetCurrentProcess().MainModule.FileName; }
    static string Relanzar(int puerto) { return "\"" + Exe() + "\"" + (puerto == PUERTO_DEF ? "" : " --puerto " + puerto); }

    // cualquier respuesta HTTP vale (también un 404/500): lo que importa es que hay alguien escuchando en 127.0.0.1
    static bool Responde(string url)
    {
        try
        {
            var q = (HttpWebRequest)WebRequest.Create(url);
            q.Proxy = null; q.Timeout = 2500; q.ReadWriteTimeout = 2500; q.Method = "GET"; q.AllowAutoRedirect = false;
            using (q.GetResponse()) { }
            return true;
        }
        catch (WebException e) { if (e.Response != null) { e.Response.Close(); return true; } return false; }
        catch { return false; }
    }

    static string Json(string s)
    {
        var b = new StringBuilder("\"");
        foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\'); if (c < 32) b.Append("\\u" + ((int)c).ToString("x4")); else b.Append(c); }
        return b.Append('"').ToString();
    }

    static string Recurso(string nombre)
    {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(nombre))
        using (var r = new StreamReader(s, Encoding.UTF8)) return r.ReadToEnd();
    }

    static string Edge()
    {
        foreach (var raiz in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using (var k = raiz.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"))
            {
                var v = k == null ? null : k.GetValue(null) as string;
                if (!string.IsNullOrEmpty(v) && File.Exists(v)) return v;
            }
        }
        foreach (var pf in new[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramFiles") })
        {
            if (string.IsNullOrEmpty(pf)) continue;
            string f = Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(f)) return f;
        }
        return null;
    }

    // ---- ventana abierta: la del proceso principal de Edge que usa NUESTRO perfil (no la de otros Edge del usuario) ----
    static IntPtr VentanaAbierta(string perfil)
    {
        var pids = new HashSet<uint>();
        string marca = ("--user-data-dir=\"" + perfil + "\"").ToLowerInvariant();
        try
        {
            using (var s = new ManagementObjectSearcher("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedge.exe'"))
            foreach (ManagementObject o in s.Get())
            {
                string cl = (o["CommandLine"] as string ?? "").ToLowerInvariant();
                if (cl.Contains(marca) && !cl.Contains("--type=")) pids.Add((uint)o["ProcessId"]);
            }
        }
        catch { }
        if (pids.Count == 0) return IntPtr.Zero;
        IntPtr hallada = IntPtr.Zero;
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            uint pid; GetWindowThreadProcessId(h, out pid);
            if (!pids.Contains(pid) || !IsWindowVisible(h) || GetWindowTextLength(h) == 0) return true;
            var cls = new StringBuilder(64); GetClassName(h, cls, 64);
            if (cls.ToString() != "Chrome_WidgetWin_1") return true;
            hallada = h; return false;
        }, IntPtr.Zero);
        return hallada;
    }

    static void AlFrente(IntPtr hw)
    {
        if (IsIconic(hw)) ShowWindow(hw, 9 /*SW_RESTORE*/); else ShowWindow(hw, 5 /*SW_SHOW*/);
        if (!SetForegroundWindow(hw))
        {   // Windows a veces no deja robar el foco: se engancha un momento a la cola de la ventana de delante
            uint yo = GetCurrentThreadId(), dummy, suyo = GetWindowThreadProcessId(GetForegroundWindow(), out dummy);
            AttachThreadInput(yo, suyo, true); SetForegroundWindow(hw); BringWindowToTop(hw); AttachThreadInput(yo, suyo, false);
        }
    }

    // ---- tamaño y posición: Edge no los guarda para --app, así que los guarda la app (ventana.txt en su carpeta de datos) ----
    // Mientras la ventana está abierta se queda un Oficina.exe dormido (uno solo) que mira cada segundo si se ha movido; al
    // cerrarla, sale. Al abrirla se recoloca donde estaba (si ese sitio sigue cayendo en alguna pantalla).
    static void Vigilar(IntPtr hw, string sitio, int puerto)
    {
        using (var m = new Mutex(false, "Local\\OficinaApp-vigia-" + puerto))
        {
            bool mio;
            try { mio = m.WaitOne(0); } catch (AbandonedMutexException) { mio = true; }
            if (!mio) return;
            try
            {
                string ultimo = File.Exists(sitio) ? File.ReadAllText(sitio).Trim() : "";
                // a dormir ligero: suelta lo que dejó la búsqueda por WMI (de ~30 MB a unos pocos)
                GC.Collect(); GC.WaitForPendingFinalizers(); SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1));
                while (IsWindow(hw))
                {
                    string ahora = Leer(hw);
                    if (ahora != null && ahora != ultimo) { try { File.WriteAllText(sitio, ahora); ultimo = ahora; } catch { } }
                    Thread.Sleep(1000);
                }
            }
            finally { m.ReleaseMutex(); }
        }
    }

    static string Leer(IntPtr hw)
    {
        var wp = new WINDOWPLACEMENT(); wp.length = Marshal.SizeOf(typeof(WINDOWPLACEMENT));
        if (!GetWindowPlacement(hw, ref wp)) return null;
        var r = wp.rcNormalPosition;
        if (r.R - r.L < 200 || r.B - r.T < 150) return null;
        bool max = wp.showCmd == 3 || (wp.showCmd == 2 && (wp.flags & 2 /*WPF_RESTORETOMAXIMIZED*/) != 0);
        return r.L + " " + r.T + " " + r.R + " " + r.B + " " + (max ? "max" : "normal");
    }

    static void Colocar(IntPtr hw, string sitio)
    {
        try
        {
            if (!File.Exists(sitio)) return;
            var p = File.ReadAllText(sitio).Trim().Split(' ');
            if (p.Length < 5) return;
            var r = new RECT { L = int.Parse(p[0]), T = int.Parse(p[1]), R = int.Parse(p[2]), B = int.Parse(p[3]) };
            if (r.R - r.L < 200 || r.B - r.T < 150 || MonitorFromRect(ref r, 0 /*MONITOR_DEFAULTTONULL*/) == IntPtr.Zero) return;
            var wp = new WINDOWPLACEMENT(); wp.length = Marshal.SizeOf(typeof(WINDOWPLACEMENT));
            GetWindowPlacement(hw, ref wp);
            wp.rcNormalPosition = r; wp.showCmd = p[4] == "max" ? 3 : 1; wp.flags = 0;
            SetWindowPlacement(hw, ref wp);
        }
        catch { }
    }

    static void Aviso(string t) { MessageBox(IntPtr.Zero, t, "Oficina", 0x30); }

    // ---- AppUserModelID + relanzar: la barra de tareas la agrupa con el acceso directo de la app y, anclada, abre Oficina.exe ----
    static readonly Guid PKEY_FMT = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
    const int PID_ID = 5, PID_RELAUNCH_CMD = 2, PID_RELAUNCH_ICON = 3, PID_RELAUNCH_NAME = 4;

    static void Marcar(IntPtr hw, int puerto)
    {
        try
        {
            IPropertyStore ps; var iid = typeof(IPropertyStore).GUID;
            if (SHGetPropertyStoreForWindow(hw, ref iid, out ps) != 0 || ps == null) return;
            try
            {
                Poner(ps, PID_RELAUNCH_CMD, Relanzar(puerto));
                Poner(ps, PID_RELAUNCH_ICON, Exe() + ",0");
                Poner(ps, PID_RELAUNCH_NAME, "Oficina");
                Poner(ps, PID_ID, AUMID);   // el ID el último: es el que hace que la barra lea los otros tres
            }
            finally { Marshal.ReleaseComObject(ps); }
        }
        catch { }
    }

    static void Poner(IPropertyStore ps, int pid, string valor)
    {
        var k = new PropertyKey { fmtid = PKEY_FMT, pid = pid };
        var v = new PropVariant { vt = 31 /*VT_LPWSTR*/, p = Marshal.StringToCoTaskMemUni(valor) };
        try { ps.SetValue(ref k, ref v); ps.Commit(); }
        finally { Marshal.FreeCoTaskMem(v.p); }
    }

    static void CrearAcceso(string lnk, string exe, string relanzar)
    {
        var sl = (IShellLinkW)new ShellLink();
        try
        {
            sl.SetPath(exe);
            string args = relanzar.Substring(exe.Length + 2).Trim();
            sl.SetArguments(args);
            sl.SetWorkingDirectory(Path.GetDirectoryName(exe));
            sl.SetIconLocation(exe, 0);
            sl.SetDescription("La oficina de IAs en una ventana propia (127.0.0.1)");
            var ps = (IPropertyStore)sl;
            var k = new PropertyKey { fmtid = PKEY_FMT, pid = PID_ID };
            var v = new PropVariant { vt = 31, p = Marshal.StringToCoTaskMemUni(AUMID) };
            try { ps.SetValue(ref k, ref v); ps.Commit(); } finally { Marshal.FreeCoTaskMem(v.p); }
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(lnk)));
            ((IPersistFile)sl).Save(Path.GetFullPath(lnk), true);
        }
        finally { Marshal.ReleaseComObject(sl); }
    }

    // ---- interop ----
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool f);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("kernel32.dll")] static extern bool SetProcessWorkingSetSize(IntPtr p, IntPtr min, IntPtr max);
    [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT wp);
    [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT wp);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromRect(ref RECT r, uint f);
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct WINDOWPLACEMENT { public int length, flags, showCmd; public POINT min, max; public RECT rcNormalPosition; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int MessageBox(IntPtr h, string t, string c, uint tipo);
    [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr h, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore ps);

    [StructLayout(LayoutKind.Sequential, Pack = 4)] struct PropertyKey { public Guid fmtid; public int pid; }
    [StructLayout(LayoutKind.Sequential)] struct PropVariant { public ushort vt; public ushort r1, r2, r3; public IntPtr p; public IntPtr p2; }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        void GetCount(out uint n);
        void GetAt(uint i, out PropertyKey k);
        void GetValue(ref PropertyKey k, out PropVariant v);
        void SetValue(ref PropertyKey k, ref PropVariant v);
        void Commit();
    }

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")] class ShellLink { }

    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder f, int n, IntPtr fd, uint fl);
        void GetIDList(out IntPtr p);
        void SetIDList(IntPtr p);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetHotkey(out short k);
        void SetHotkey(short k);
        void GetShowCmd(out int c);
        void SetShowCmd(int c);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder s, int n, out int i);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s, int i);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s, uint r);
        void Resolve(IntPtr h, uint f);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
    }

    [ComImport, Guid("0000010b-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPersistFile
    {
        void GetClassID(out Guid g);
        [PreserveSig] int IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string f, uint m);
        void Save([MarshalAs(UnmanagedType.LPWStr)] string f, [MarshalAs(UnmanagedType.Bool)] bool r);
        void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string f);
        void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string f);
    }
}
