// refugio-cdp.js - v636: el arranque de Edge/Chrome headless por CDP que copian pizarra-refugio.js y zoom-suave-refugio.js, en una función.
// Sirve public/ y un /api/estado inventado (estado()), perfil temporal, sin red ni Slack. No es un fichero de casos (no exporta una
// función): correr.js no lo carga.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const buscaNav = () => NAVS.find((f) => fs.existsSync(f));

// cb(h) recibe {ev, manda, hasta, errores, S, url, abre(w,h,dpr,movil)}; todo se cierra al acabar (también si falla)
async function conNavegador(nombre, estado, cb, pub = PUB) {
  const nav = buscaNav(); if (!nav) return false;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), nombre + "-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(pub, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const pr = spawn(nav, [...sinVentana(nav), "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null, cierraNav = async () => {};
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map(), errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
    // v636: cada abre() en una pestaña nueva (la anterior se cierra): navegar la misma pestaña a otro tamaño, con el equipo cargado, a veces
    // dejaba la página a medio cargar (refugio-vivo.js sin refugio-arte.js: «RefugioArte is not defined»)
    let S = null, tid = null;
    const pestana = async () => { if (tid) await manda("Target.closeTarget", { targetId: tid }).catch(() => {});
      tid = (await manda("Target.createTarget", { url: "about:blank" })).targetId; S = (await manda("Target.attachToTarget", { targetId: tid, flatten: true })).sessionId;
      await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S); };
    await pestana();
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 120; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    const url = `http://127.0.0.1:${web.address().port}/`;
    // abre la oficina en ese tamaño con el Refugio a la vista y el motor en marcha (zoom de partida: la vista general)
    // v659: por defecto la página enseña solo el Refugio; estas pruebas miden la página de antes (lo demás a la vista): con solo=true, no
    const abre = async (w, h, dpr, movil, solo) => {
      await pestana();
      await manda("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: !!movil }, S);
      if (movil) await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S);
      await manda("Page.navigate", { url }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
      if (!solo) await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click()");
      await ev(`${solo ? "" : "verTodo(true);"}document.getElementById('det-torre').open=true;document.getElementById('rv-vista').scrollIntoView({block:'start'})`);
      await hasta("refugioVivo.motor().raf&&refugioVivo.camara().vw>0&&refugioVivo.salas().length>0&&document.querySelector('.rv-sala')", "el motor en marcha");
    };
    await cb({ ev, manda, hasta, errores, sesion: () => S, url, abre });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
  return true;
}
module.exports = { conNavegador, buscaNav, espera };
