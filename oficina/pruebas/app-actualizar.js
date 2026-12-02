// app-actualizar.js - v743: botón para actualizar la app de escritorio cuando Humano quiera. La app de escritorio (Oficina.exe) no se
// actualizaba nunca sola: había que compilar otra y abrirla a mano. Ahora:
//  · el instalador (instalar-oficina.cmd) graba en el exe su versión (app-pc/version.js: huella de las fuentes, sin \r) y la carpeta
//    de donde sale (app.txt);
//  · el servidor da en /api/estado «appPc», la versión que tienen ahora las fuentes (la misma cuenta: version.js);
//  · dentro de la app (chrome.webview) el ↻ lleva el punto y la hoja avisa de que «Hay una app de escritorio nueva» si no coinciden;
//  · v828 (un antivirus puede borrar el exe si se recompila solo con PowerShell oculto): al darle, el exe ya NO se
//    recompila: solo avisa y, si Humano quiere, abre la carpeta con «Instalar Oficina» seleccionado (explorer /select). Nada oculto.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");

const RAIZ = path.join(__dirname, ".."), DIR = path.join(RAIZ, "app-pc");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
const huella = () => require(path.join(DIR, "version.js")).version();   // v828: una sola cuenta (server.js e instalador)

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v743: botón para actualizar la app de escritorio cuando Humano quiera (v828: avisa y abre el instalador)");

  await prueba("v743: app-actualizar: el servidor da en /api/estado la versión de la app de escritorio (huella de app-pc)", async () => {
    const s = lee("server.js");
    casa(s, /appPc:\s*versionAppPc\(\)/, "appPc en /api/estado");
    const m = require(path.join(RAIZ, "server.js"));
    igual(typeof m.versionAppPc, "function", "versionAppPc exportada en pruebas");
    igual(m.versionAppPc(), huella(), "misma huella que las fuentes");
    igual(/^[0-9a-f]{12}$/.test(huella()), true, "12 hex");
  });

  await prueba("v743: app-actualizar: el exe sabe su versión y la deja a la página (window.oficinaApp); al pedírselo solo avisa y abre la carpeta del instalador", async () => {
    const c = lee("app-pc/instalar-oficina.cmd"), v = lee("app-pc/OficinaVentana.cs");
    casa(c, /app\.txt/, "el instalador graba app.txt (versión y carpeta) en el exe");
    casa(v, /oficinaApp/, "la página sabe la versión del exe");
    casa(v, /"actualizar-app"/, "solo actúa cuando la página lo pide (el clic)");
    casa(v, /MessageBox\.Show\([\s\S]*Instalar Oficina/, "avisa y dice que se abra «Instalar Oficina»");
    casa(v, /"explorer\.exe",\s*"\/select,/, "si dice que sí, abre la carpeta con el instalador seleccionado");
    igual(/powershell|Wait-Process|Move-Item|Start-Process|-SinAccesos|csc\.exe/i.test(v), false, "ni PowerShell ni recompilarse solo");
  });

  await prueba("v743: app-actualizar: la hoja ↻ avisa de la app de escritorio nueva solo dentro de la app y con otra versión", async () => {
    const h = lee("public/index.html");
    casa(h, /function appNueva\(j\)/, "appNueva decide si hay app nueva");
    casa(h, /data-act="app"/, "botón en la hoja");
    casa(h, /data-act="app">[^<]*Hay una app de escritorio nueva/, "el botón dice que hay una nueva (v828: no promete cerrarse y abrirse sola)");
    igual(/se cierra y se vuelve a abrir sola/.test(h), false, "sin el texto de antes");
    casa(h, /postMessage\("actualizar-app"\)/, "el botón se lo pide al exe");
    const f = h.match(/function appNueva\(j\)\{[^\n]*\}/);
    igual(!!f, true, "appNueva en una línea");
    const prueba1 = (win, j) => new Function("window", f[0] + "; return appNueva(arguments[1]);")(win, j);
    const enApp = { chrome: { webview: {} }, oficinaApp: { version: "aaa" } };
    igual(prueba1(enApp, { appPc: "bbb" }), true, "otra versión: hay app nueva");
    igual(prueba1(enApp, { appPc: "aaa" }), false, "la misma: no");
    igual(prueba1({}, { appPc: "bbb" }), false, "en el navegador nunca");
    igual(prueba1(enApp, {}), false, "sin dato del servidor: no");
  });

  const puede = process.platform === "win32" && fs.existsSync(CSC);
  await prueba("v743: app-actualizar: el exe compilado lleva la misma huella que da el servidor" + (puede ? "" : " (sin csc: salta)"), async () => {
    if (!puede) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-act-")), exe = path.join(tmp, "Oficina.exe");
    try {
      execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/c", path.join(DIR, "instalar-oficina.cmd"), tmp], { windowsHide: true, stdio: "pipe", input: "", timeout: 180000 });
      igual(fs.readFileSync(exe).includes(Buffer.from(huella())), true, "huella dentro del exe");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
