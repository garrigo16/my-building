// sin-ventanas.js - v648 (26/11, Humano veía «Oficinas extra» en Alt+Tab: eran las suites, con Edge --headless=new; Windows 11
// enseña en Alt+Tab las pestañas de Edge aunque vaya sin ventana). (1) Ninguna prueba lanza Edge: ni la ruta de msedge.exe en
// oficina/pruebas/*.js, y navegadores.js no lo da nunca. (2) El navegador de las pruebas, lanzado como lo lanzan ellas (perfil
// temporal, CDP, la página real de la oficina contra una oficina FALSA), no tiene NINGUNA ventana con título: lo mira EnumWindows
// (ventanas.ps1) en el proceso y en todos sus hijos. Ojo: la de Edge headless es invisible (IsWindowVisible false, DWM cloaked) y
// Alt+Tab la enseña igual, así que cuenta toda ventana Chrome_WidgetWin_* con título, visible o no, y cualquier otra visible. Lo mismo con el navegador entero (pwa-una-ventana.js).
// Para ver que la prueba muerde: SIN_VENTANAS_NAV=<ruta de msedge.exe> fuerza ese navegador (con Edge sale rojo).
// Antes: rojo. Después: verde. Solo en Windows (en otro sistema no hay Alt+Tab que mirar).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, spawnSync } = require("child_process");
const { navegador, navegadorCompleto, sinVentana, esEdge } = require("./navegadores.js");
const { oficinaFalsa, estadoBase, hilo, espera } = require("./navegador-cdp.js");
const PS1 = path.join(__dirname, "ventanas.ps1");

// las ventanas con título del proceso pid y de sus hijos
function ventanasDe(pid) {
  const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", PS1, "-Raices", String(pid)], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  if (r.status !== 0) throw new Error("ventanas.ps1: " + (r.stderr || r.error || r.status));
  const j = JSON.parse(r.stdout.trim()); return { pids: j.pids || [], ventanas: [].concat(j.ventanas || []) };
}

// lanza nav como las pruebas, abre la oficina y, con la página ya pintada, mira las ventanas. Devuelve {pids, ventanas, titulo}
async function mira(nav, url) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "sin-ventanas-"));
  const args = esEdge(nav) ? ["--headless=new"] : sinVentana(nav);
  const pr = spawn(nav, [...args, "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null;
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const { targetId } = await manda("Target.createTarget", { url }); const { sessionId } = await manda("Target.attachToTarget", { targetId, flatten: true });
    let titulo = ""; for (let i = 0; i < 60 && !titulo; i++) { await espera(250); titulo = (await manda("Runtime.evaluate", { expression: "document.title", returnByValue: true }, sessionId)).result.value || ""; }
    await espera(2500);   // lo que tarda Edge en darle a Windows sus pestañas
    return { ...ventanasDe(pr.pid), titulo };
  } finally {
    try { if (ws) ws.close(); } catch (e) {}
    spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
}
// las del navegador con título (la de Edge headless es invisible y «cloaked» y Alt+Tab la enseña igual; «Default IME» no cuenta)
const visibles = (r) => r.ventanas.filter((w) => w.visible || /^Chrome_WidgetWin/.test(w.clase || ""));
const texto = (r) => visibles(r).map((w) => `${w.exe} pid ${w.pid} ${w.clase}${w.visible ? " visible" : " invisible"}${w.oculta ? " cloaked" : ""}: «${w.titulo}»`).join(" | ");

module.exports = async ({ prueba, igual }) => {
  console.log("🪟 Las pruebas de la página no abren ventanas (nada en Alt+Tab)");
  await prueba("v648 sin ventanas: ninguna prueba lanza Edge (ni msedge.exe en oficina/pruebas, ni navegadores.js lo da)", async () => {
    const con = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js") && f !== "sin-ventanas.js" && /msedge\.exe|Microsoft\\\\Edge\\\\Application/i.test(fs.readFileSync(path.join(__dirname, f), "utf8")));
    igual(con, [], "ficheros que lanzan Edge");
    const n = navegador(); igual(n ? esEdge(n) : false, false, "navegador() es Edge");
  });
  if (process.platform !== "win32") { console.log("  ⚠ no es Windows: no se miran las ventanas"); return; }
  const forzado = process.env.SIN_VENTANAS_NAV || "";
  // el de las pruebas (chrome-headless-shell): NINGUNA ventana con título. El entero (Brave/Chrome --headless=new, solo pwa-una-ventana.js,
  // porque el dominio PWA no está en el headless-shell) deja una ventana Chrome_WidgetWin_1 con título pero invisible: Alt+Tab solo
  // enseña ventanas invisibles de Edge (sus pestañas), así que ahí se pide 0 visibles y que no sea Edge.
  // v649: el entero (Chrome for Testing/Brave --headless=new) deja una ventana de nivel superior invisible en el escritorio: solo con
  // OFICINA_PRUEBAS_APP=1 (fuera del PC de Humano o con él delante). Lo comprueba sin-ventanas-app.js.
  const entero = process.env.OFICINA_PRUEBAS_APP === "1" ? [["el entero", navegadorCompleto(), false]] : [];
  if (!entero.length && !forzado) console.log("  ⚠ v649: sin OFICINA_PRUEBAS_APP=1 no se lanza el navegador entero (Alt+Tab de Humano)");
  const navs = forzado ? [["forzado " + path.basename(forzado), forzado, true]] : [["el de las pruebas", navegador(), true], ...entero];
  const of = await oficinaFalsa(() => estadoBase({ hilos: [hilo("648.1", "Tema de prueba")] }));
  try {
    for (const [cual, nav, estricto] of navs) {
      if (!nav || !fs.existsSync(nav)) { console.log(`  ⚠ sin navegador (${cual}): no se mira`); continue; }
      await prueba(`v648 sin ventanas: ${cual} (${path.basename(nav)}) con la oficina abierta, ${estricto ? "0 ventanas del navegador con título" : "0 ventanas visibles y ninguna de Edge"} (EnumWindows)`, async () => {
        const r = await mira(nav, of.url);
        console.log(`      EnumWindows ${path.basename(nav)}: ${r.pids.length} procesos, ${r.ventanas.length} ventanas con título, ${visibles(r).length} del navegador; página «${r.titulo}»${visibles(r).length ? " → " + texto(r) : ""}`);
        if (!r.titulo) throw new Error("la página de la oficina no llega a cargar");
        if (estricto) igual(visibles(r).length, 0, "ventanas con título: " + texto(r));
        else igual(r.ventanas.filter((w) => w.visible || /Edge/i.test(w.titulo)).map((w) => w.titulo), [], "ventanas visibles o de Edge");
      });
    }
  } finally { of.cierra(); }
};
