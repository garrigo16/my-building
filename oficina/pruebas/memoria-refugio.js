// memoria-refugio.js - v613: el Refugio no acumula planes de sala (memoPlan) mientras los temas entran y salen.
// Cada plan guardaba un lienzo (la máscara de pared) y la clave incluía el tamaño de la sala, que cambia con cada reparto de temas:
// en una jornada la caché crecía sin tope (≈90 lienzos por minuto). Ahora es una caché LRU con tope.
// Edge headless por CDP, perfil temporal y datos inventados; sin Edge ni Chrome, avisa y no cuenta. Solo escucha en 127.0.0.1.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PROY = ["Salesforce", "Oficina", "Relevo", "Ventas", "Datos", "Pruebas", "Infra", "Web"], IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"], ESTS = ["marcha", "marcha", "humano", "parado", "espera_ia", "pausa", "cerrado"];
let ronda = 0;
// estado determinista: cada ronda cambia cuántos temas hay (15-40), de qué proyecto son y quién trabaja
function estado() {
  const t = FechaReal.now(), n = 15 + ((ronda * 7) % 26);
  const hilos = Array.from({ length: n }, (_, i) => { const k = i + ronda * 3, est = ESTS[(k * 5 + ronda) % ESTS.length], ia = IAS[(k + ronda) % IAS.length], viva = est !== "cerrado";
    return { ts: "100." + k, titulo: "Tema " + k, tema: "Tema " + k, proyecto: PROY[(k * 3 + (ronda >> 1)) % PROY.length], url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: viva && est === "marcha" ? [ia] : [], trabajan: viva && est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: est === "espera_ia" ? [ia] : [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola " + ronda, t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 613, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v613: el Refugio no acumula planes de sala al cambiar los temas");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba la memoria del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "memoria-refugio-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null, cierraNav = async () => {};
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map(), errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
    await ev("verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView()");
    await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");

    await prueba("v613: los planes de sala (con su lienzo) tienen tope aunque los temas entren y salgan 60 veces", async () => {
      let max = 0, geos = new Set();
      for (let i = 0; i < 60; i++) {
        ronda++; await ev("carga()"); await espera(120);
        // se mira de cerca una sala distinta cada vez: ahí se pintan sus planes
        await ev(`(()=>{const s=refugioVivo.salas();if(s.length)refugioVivo.enfoca(s[${i}%s.length].id)})()`); await espera(180);
        const m = await ev("({i:RefugioVariantes.info(),g:refugioVivo.salas().map(s=>s.id).join(',')})"); max = Math.max(max, m.i.planes); geos.add(m.g);
      }
      const tope = await ev("RefugioVariantes.info().tope");
      if (!(geos.size > 5)) throw new Error("la prueba no cambia el reparto de salas (" + geos.size + ")");
      if (!(max <= tope)) throw new Error(`planes en caché: ${max} (tope ${tope})`);
    });
    await prueba("v613: con la caché acotada el Refugio sigue pintando sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); igual(await ev("refugioVivo.motor().raf"), true, "bucle vivo"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
