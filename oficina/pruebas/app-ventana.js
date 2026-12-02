// app-ventana.js - v721: Oficina.exe abre la oficina en una ventana propia (WebView2 sin marco, barra de título nativa con los
// colores del edificio y botones propios), recuerda tamaño y posición en %APPDATA%\Oficina y, si falta el WebView2 Runtime o sus
// DLL, o falla al arrancar, cae a lo de antes (Edge --app). Solo por texto y compilando en una carpeta temporal: no ejecuta el exe.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");

const DIR = path.join(__dirname, "..", "app-pc");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const lee = (f) => { const p = path.join(DIR, f); if (!fs.existsSync(p)) throw new Error("no existe app-pc/" + f); return fs.readFileSync(p, "utf8"); };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v721: app de escritorio sin navegador (oficina/app-pc)");

  await prueba("v721: app-ventana: ventana sin marco con barra propia arrastrable, botones de ventana y bordes para redimensionar", async () => {
    const t = lee("OficinaVentana.cs");
    casa(t, /FormBorderStyle\s*=\s*FormBorderStyle\.None/, "sin marco");
    casa(t, /WM_NCLBUTTONDOWN[\s\S]*HTCAPTION/, "barra arrastrable");
    casa(t, /FormWindowState\.Minimized/, "minimizar"); casa(t, /FormWindowState\.Maximized/, "maximizar"); casa(t, /Close\(\)/, "cerrar");
    casa(t, /WM_NCHITTEST[\s\S]*HTBOTTOMRIGHT/, "redimensiona por los bordes");
    casa(t, /WM_GETMINMAXINFO/, "maximizada no tapa la barra de tareas");
    casa(t, /Microsoft\.Web\.WebView2\.WinForms\.WebView2/, "usa el control WebView2");
    igual(/https?:\/\/(?!127\.0\.0\.1)/.test(t), false, "ninguna URL fuera de 127.0.0.1");
  });

  await prueba("v721: app-ventana: recuerda tamaño y posición en %APPDATA%\\Oficina y solo los repone si caen en una pantalla", async () => {
    const t = lee("OficinaVentana.cs");
    casa(t, /SpecialFolder\.ApplicationData[\s\S]*"Oficina"[\s\S]*ventana\.txt/, "en %APPDATA%\\Oficina\\ventana.txt");
    casa(t, /RestoreBounds/, "guarda el tamaño normal aunque esté maximizada");
    casa(t, /Screen\.AllScreens/, "comprueba que cae en alguna pantalla");
  });

  await prueba("v721: app-ventana: si falta el WebView2 Runtime o sus DLL, o falla al arrancar, abre como antes (Edge --app)", async () => {
    const t = lee("OficinaVentana.cs"), m = lee("OficinaApp.cs");
    casa(t, /F3017226-FE2A-4295-8BDF-00C3A9A7E4C5/, "mira el WebView2 Runtime en el registro");
    casa(t, /WebView2Loader\.dll/, "mira las DLL"); casa(t, /IsSuccess/, "mira si arrancó bien");
    casa(m, /OficinaVentana\.Abrir\([\s\S]*string edge = Edge\(\)/, "primero la ventana propia y luego Edge");
    casa(m, /--edge/, "--edge fuerza lo de antes"); casa(m, /"motor"/, "--solo-decir dice el motor");
  });

  const puede = process.platform === "win32" && fs.existsSync(CSC);
  // v828: compila el instalador visible (instalar-oficina.cmd, sin PowerShell) a una carpeta temporal; construir.ps1 fuera
  await prueba("v721: app-ventana: el instalador compila las dos fuentes sin ejecutar el exe" + (puede ? "" : " (sin csc: solo texto)"), async () => {
    const c = lee("instalar-oficina.cmd");
    casa(c, /OficinaVentana\.cs/, "compila OficinaVentana.cs"); casa(c, /System\.Windows\.Forms\.dll/, "con WinForms");
    if (!puede) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-ventana-")), exe = path.join(tmp, "Oficina.exe");
    try {
      execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/c", path.join(DIR, "instalar-oficina.cmd"), tmp], { windowsHide: true, stdio: "pipe", input: "", timeout: 180000 });
      igual(fs.existsSync(exe), true, "Oficina.exe compilado");
      igual(fs.readFileSync(exe).includes(Buffer.from("VentanaOficina")), true, "lleva la ventana propia");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });

  // v742: la franja oscura de 34 px con
  // «Oficina» y los botones era un panel WinForms acoplado arriba. Fuera: la página ocupa toda la ventana y la barra (título, minimizar,
  // maximizar, cerrar) va DENTRO de la página, escondida; sale al llevar el ratón al borde de arriba y se arrastra por ella (app-region).
  await prueba("v742: app-ventana: sin franja arriba: ningún panel acoplado arriba; la barra va dentro de la página y sale solo al borde", async () => {
    const t = lee("OficinaVentana.cs");
    igual(/DockStyle\.Top/.test(t), false, "ningún control acoplado arriba (la franja de 34 px)");
    casa(t, /IsNonClientRegionSupportEnabled/, "WebView2 deja arrastrar por la página (app-region)");
    casa(t, /AddScriptToExecuteOnDocumentCreatedAsync/, "la barra se inyecta en la página desde el exe (la web no cambia)");
    casa(t, /app-region:\s*drag/, "la barra arrastra la ventana"); casa(t, /app-region:\s*no-drag/, "los botones no");
    casa(t, /translateY\(-100%\)/, "escondida hasta llevar el ratón arriba");
    casa(t, /WebMessageReceived[\s\S]*"min"[\s\S]*"max"[\s\S]*"cerrar"/, "los botones de la página mandan min/max/cerrar a la ventana");
    casa(t, /chrome\.webview/, "solo dentro de la app (en el navegador no sale nada)");
  });
  // v742: sin declarar DPI, Windows estira la ventana como una imagen con escala >100 %
  await prueba("v742: app-ventana: nítida con escala de Windows: declara DPI por monitor antes de crear la ventana", async () => {
    const t = lee("OficinaVentana.cs");
    casa(t, /SetProcessDpiAwarenessContext\(\(IntPtr\)\(-4\)\)[\s\S]*Application\.EnableVisualStyles\(\)[\s\S]*new VentanaOficina/, "per-monitor v2 antes de la ventana");
    casa(t, /SetProcessDpiAwareness\(2\)/, "per-monitor en Windows 8.1"); casa(t, /SetProcessDPIAware\(\)/, "y el de sistema como último recurso");
  });
};
