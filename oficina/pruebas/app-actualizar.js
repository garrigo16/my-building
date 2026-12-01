// app-actualizar.js - v743: botón para actualizar la app de escritorio cuando Humano quiera. La app de escritorio (Oficina.exe) no se
// actualizaba nunca sola: había que compilar otra y abrirla a mano. Ahora:
//  · construir.ps1 graba en el exe su versión (huella de las fuentes de app-pc, sin \r) y la carpeta de donde sale;
//  · el servidor da en /api/estado «appPc», la huella de las fuentes que tiene ahora (misma cuenta);
//  · dentro de la app (chrome.webview) el ↻ lleva el punto y la hoja ofrece «Actualizar la app de escritorio» si no coinciden;
//  · al darle, el exe compila la nueva al lado, se cierra, la pone en su sitio y se vuelve a abrir. Nada sin el clic de Humano.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { execFileSync } = require("child_process");

const RAIZ = path.join(__dirname, ".."), DIR = path.join(RAIZ, "app-pc");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
const huella = () => {   // la misma cuenta que construir.ps1 y server.js: sha256 de las 4 fuentes seguidas, sin \r, 12 primeras
  const h = crypto.createHash("sha256");
  for (const f of ["OficinaApp.cs", "OficinaVentana.cs", "espera.html", "construir.ps1"]) h.update(fs.readFileSync(path.join(DIR, f)).filter((b) => b !== 13));
  return h.digest("hex").slice(0, 12);
};

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v743: botón para actualizar la app de escritorio cuando Humano quiera");

  await prueba("v743: app-actualizar: el servidor da en /api/estado la versión de la app de escritorio (huella de app-pc)", async () => {
    const s = lee("server.js");
    casa(s, /appPc:\s*versionAppPc\(\)/, "appPc en /api/estado");
    const m = require(path.join(RAIZ, "server.js"));
    igual(typeof m.versionAppPc, "function", "versionAppPc exportada en pruebas");
    igual(m.versionAppPc(), huella(), "misma huella que las fuentes");
  });

  await prueba("v743: app-actualizar: el exe sabe su versión y la deja a la página (window.oficinaApp); actualiza solo al pedírselo", async () => {
    const c = lee("app-pc/construir.ps1"), v = lee("app-pc/OficinaVentana.cs");
    casa(c, /app\.txt/, "construir.ps1 graba app.txt (versión y carpeta) en el exe");
    casa(v, /oficinaApp/, "la página sabe la versión del exe");
    casa(v, /"actualizar-app"/, "solo actualiza cuando la página lo pide (el clic)");
    casa(v, /-SinAccesos/, "compila sin tocar los accesos directos");
    casa(v, /Wait-Process[\s\S]*Move-Item[\s\S]*Start-Process/, "espera a cerrarse, pone el nuevo en su sitio y lo abre");
  });

  await prueba("v743: app-actualizar: la hoja ↻ ofrece «Actualizar la app de escritorio» solo dentro de la app y con otra versión", async () => {
    const h = lee("public/index.html");
    casa(h, /function appNueva\(j\)/, "appNueva decide si hay app nueva");
    casa(h, /data-act="app"/, "botón en la hoja");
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
      execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(DIR, "construir.ps1"), "-Salida", exe, "-SinAccesos"], { windowsHide: true, stdio: "pipe" });
      igual(fs.readFileSync(exe).includes(Buffer.from(huella())), true, "huella dentro del exe");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
