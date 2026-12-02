// app-sin-ventana.js - v832 (un arranque de comprobación de v828 abrió una ventana de Edge a la vista y con el foco: Oficina.exe
// lanzada desde una carpeta temporal con msedge --app="file:///…/home/.oficina/app-pc/espera…").
// Las pruebas y los arranques de comprobación de la app de escritorio no abren ninguna ventana: Oficina.exe en modo prueba
// (OFICINA_SIN_VENTANA=1, OFICINA_ACCESOS puesta o la carpeta de datos dentro de la carpeta temporal) hace todo el arranque
// (acceso, espera.html, qué URL y qué Edge) y dice en JSON lo que abriría, sin lanzar Edge (ni --headless: en este equipo
// --headless=new deja una ventana oculta que sale en Alt+Tab, ver ventanas.ps1), sin WebView2 y sin buscar ni traer al frente la
// ventana de verdad. Sin el modo prueba en el código, los casos que arrancan el exe no se corren (abrirían Edge a la vista).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFile } = require("child_process");

const OF = path.join(__dirname, ".."), DIR = path.join(OF, "app-pc"), INST = path.join(DIR, "instalar-oficina.cmd");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
// stdin cerrado (la pausa final del instalador no espera); el exe tiene 20 s: si se queda (ventana abierta), lo mata el timeout
const corre = (exe, args, opts) => new Promise((ok, ko) => execFile(exe, args, { windowsHide: true, encoding: "utf8", timeout: 180000, ...opts },
  (err, so, se) => err ? ko(new Error((err.message || "") + "\n" + so + se)) : ok(String(so))).stdin.end());

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v832: la app de escritorio no abre ventanas en las pruebas ni en los arranques de comprobación");
  const app = fs.readFileSync(path.join(DIR, "OficinaApp.cs"), "utf8");
  const main = app.slice(app.indexOf("static int Main("), app.indexOf("static int Puerto("));
  const hayModo = /OFICINA_SIN_VENTANA/.test(app) && /GetTempPath/.test(app) && main.indexOf("ModoPrueba(") >= 0;

  await prueba("v832: app-sin-ventana: modo prueba (OFICINA_SIN_VENTANA, OFICINA_ACCESOS o datos en la carpeta temporal) antes de buscar, traer al frente o abrir ventanas", async () => {
    casa(app, /OFICINA_SIN_VENTANA/, "variable OFICINA_SIN_VENTANA"); casa(app, /GetTempPath/, "datos en la carpeta temporal = prueba");
    const i = main.indexOf("ModoPrueba(");
    igual(i >= 0, true, "Main mira el modo prueba");
    for (const q of ["OficinaVentana.Abierta(", "VentanaAbierta(", "OficinaVentana.Abrir(", "Process.Start(", "AlFrente("])
      igual(i >= 0 && main.indexOf(q) > i, true, "el modo prueba va antes de " + q);
    const e = app.slice(app.indexOf("static int Ensayo("), app.indexOf("static int Puerto("));
    igual(e.length > 0, true, "Ensayo() existe");
    for (const q of ["Process.Start", "AlFrente", "Aviso(", "OficinaVentana.Abrir", "VentanaAbierta", "Vigilar"]) igual(e.includes(q), false, "Ensayo sin " + q);
  });

  const puede = process.platform === "win32" && fs.existsSync(CSC) && hayModo;
  await prueba("v832: app-sin-ventana: Oficina.exe sin --solo-decir en carpetas temporales sale sola, dice qué abriría y no lanza Edge ni WebView2" + (puede ? "" : " (sin csc o sin modo prueba: no se arranca)"), async () => {
    if (!puede) { igual(hayModo, true, "sin modo prueba en OficinaApp.cs no se arranca el exe (abriría Edge a la vista)"); return; }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-sin-ventana-")), dest = path.join(tmp, "Oficina"), acc = path.join(tmp, "accesos");
    const srv = http.createServer((q, r) => r.end("ok")); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const real = path.join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs", "Oficina.lnk");
    const huella = (f) => { try { const s = fs.statSync(f); return s.size + "@" + s.mtimeMs; } catch (e) { return "no"; } };
    const antesReal = huella(real);
    try {
      await corre(process.env.ComSpec || "cmd.exe", ["/d", "/c", INST, dest]);
      const exe = path.join(dest, "Oficina.exe"); igual(fs.existsSync(exe), true, "instalado en la carpeta temporal");
      const p = srv.address().port, oficina = `http://127.0.0.1:${p}/`;

      // 1) como el arranque de v828: casa y accesos temporales, la oficina responde
      const home1 = path.join(tmp, "home1"), datos1 = path.join(home1, ".oficina", "app-pc");
      const t0 = Date.now();
      const j1 = JSON.parse((await corre(exe, [], { env: { ...process.env, USERPROFILE: home1, OFICINA_PORT: String(p), OFICINA_ACCESOS: acc }, timeout: 20000 })).trim());
      igual(Date.now() - t0 < 15000, true, "sale sola (sin ventana que vigilar)");
      igual(j1.prueba, true, "modo prueba"); igual(j1.responde, true, "ve la oficina"); igual(j1.url, oficina, "abriría la oficina");
      casa(j1.args || "", new RegExp('--app="' + oficina.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"'), "Edge --app con la oficina");
      casa(j1.args || "", /--user-data-dir="[^"]*app-sin-ventana-/, "perfil de Edge en la carpeta temporal");
      igual(j1.acceso, path.join(acc, "Oficina.lnk"), "acceso en la carpeta de accesos de la prueba");
      igual(fs.existsSync(path.join(acc, "Oficina.lnk")), true, "crea el acceso de la prueba");
      igual(fs.existsSync(path.join(datos1, "espera.html")), true, "deja espera.html (arranque de verdad hasta el lanzamiento)");
      igual(fs.existsSync(path.join(datos1, "perfil-edge")), false, "Edge no se ha lanzado (no hay perfil-edge)");
      igual(fs.existsSync(path.join(datos1, "perfil-webview2")), false, "WebView2 no se ha abierto (no hay perfil-webview2)");

      // 2) solo la casa en la carpeta temporal (sin OFICINA_ACCESOS) y la oficina caída: prueba igual y NO toca el menú Inicio real
      const home2 = path.join(tmp, "home2"), cerrado = await new Promise((ok) => { const s = http.createServer(); s.listen(0, "127.0.0.1", () => { const q = s.address().port; s.close(() => ok(q)); }); });
      const env2 = { ...process.env, USERPROFILE: home2, OFICINA_PORT: String(cerrado) }; delete env2.OFICINA_ACCESOS; delete env2.OFICINA_SIN_VENTANA;
      const j2 = JSON.parse((await corre(exe, [], { env: env2, timeout: 20000 })).trim());
      igual(j2.prueba, true, "datos en la carpeta temporal = prueba"); igual(j2.responde, false, "la oficina no responde");
      casa(j2.url, /^file:\/\/\/.*espera\.html\?puerto=\d+$/, "abriría la espera"); igual(j2.acceso, null, "sin acceso");
      igual(huella(real), antesReal, "el acceso «Oficina» del menú Inicio real no se toca");
      igual(fs.existsSync(path.join(home2, ".oficina", "app-pc", "perfil-edge")), false, "Edge no se ha lanzado");

      // 3) OFICINA_SIN_VENTANA=1 basta (casa fuera de la carpeta temporal: TMP/TEMP del exe a otra carpeta)
      const home3 = path.join(tmp, "home3"), otroTmp = path.join(tmp, "otro-tmp"); fs.mkdirSync(otroTmp);
      const env3 = { ...process.env, USERPROFILE: home3, OFICINA_PORT: String(p), TMP: otroTmp, TEMP: otroTmp, OFICINA_SIN_VENTANA: "1" }; delete env3.OFICINA_ACCESOS;
      const j3 = JSON.parse((await corre(exe, [], { env: env3, timeout: 20000 })).trim());
      igual(j3.prueba, true, "OFICINA_SIN_VENTANA=1 = prueba"); igual(j3.url, oficina, "abriría la oficina");
      igual(fs.existsSync(path.join(home3, ".oficina", "app-pc", "perfil-edge")), false, "Edge no se ha lanzado");
    } finally { try { srv.close(); } catch (e) {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
