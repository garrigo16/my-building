// atras-movil.js - ATRÁS en el móvil (24/11, Humano, con la oficina instalada como app en Android: dentro del chat de un tema, el
// gesto o el botón ATRÁS cerraba la app entera en vez de volver a la lista). Ahora cada vista encima (tema, buscador, ficha…)
// deja una entrada en el historial: ATRÁS cierra la de arriba y la página sigue; cerrarla con × o Esc quita su entrada (abrir y
// cerrar no acumula historial); las anidadas se cierran de una en una. Antes: rojo (ATRÁS se iba de la página). Después: verde.
// Edge/Chrome headless por CDP con la pantalla de un móvil (375×812), perfil temporal y datos inventados; no toca el 4317.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now();
  const hilos = Array.from({ length: 3 }, (_, i) => ({ ts: "300." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: "humano", caja: "tuya", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Coo"], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Coo", texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }));
  return { listo: true, t, hilos, monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 622, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("ATRÁS en el móvil: cierra el tema (y lo que haya encima) en vez de salir de la app");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba ATRÁS"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "atras-movil-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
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
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S);
    await manda("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, S); await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S);
    // como un toque de verdad (userGesture): Chrome se salta al ir ATRÁS las entradas puestas sin gesto del usuario
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr).catch(() => false)) return; await espera(100); } throw new Error("no llega: " + q); };
    const tecla = async (key, code, vk) => { await manda("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }, S); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }, S); await espera(250); };
    // ATRÁS de Android / del navegador: el mismo «atrás» del historial que da el sistema (no el history.back() de la página)
    const atras = async () => { const h = await manda("Page.getNavigationHistory", {}, S); if (h.currentIndex < 1) throw new Error("no hay a dónde ir atrás"); await manda("Page.navigateToHistoryEntry", { entryId: h.entries[h.currentIndex - 1].id }, S); await espera(400); };
    const url = `http://127.0.0.1:${web.address().port}/`;
    const abre = async () => { await manda("Page.navigate", { url }, S); await hasta("!!(typeof J!=='undefined'&&J&&J.hilos&&J.hilos.length)", "la página"); await ev("window.__marca=1"); await espera(300); };
    // en la oficina y sin recargar (la marca sigue), qué tema hay abierto (null: la lista) y qué más hay encima
    const donde = () => ev("({pagina:location.href===" + JSON.stringify(url) + "&&window.__marca===1,tema:document.body.classList.contains('abierto')?abierto:null,buscador:!!(document.getElementById('buscador')&&!document.getElementById('buscador').hidden)})");
    const pasos = async () => (await manda("Page.getNavigationHistory", {}, S)).entries.length;

    // v633: el móvil sale ya en la A; esto prueba ATRÁS en la oficina clásica del móvil (sigue con ?movil=clasico; la A, en movil-vistas.js)
    await manda("Page.navigate", { url: url + "?movil=clasico" }, S); await hasta("localStorage.getItem('oficina-movil')==='clasico'", "la clásica elegida");
    await abre();
    await prueba("ATRÁS: con un tema abierto en el móvil, ATRÁS vuelve a la lista y la app sigue", async () => {
      await ev("abrir('300.0')"); await hasta("document.body.classList.contains('abierto')", "el tema abierto");
      igual(await donde(), { pagina: true, tema: "300.0", buscador: false }, "con el tema abierto");
      await atras();
      igual(await donde(), { pagina: true, tema: null, buscador: false }, "tras ATRÁS: en la lista, sin salir ni recargar");
    });
    await prueba("ATRÁS: abrir y cerrar un tema con × o Esc muchas veces no acumula historial", async () => {
      await abre(); const n0 = await pasos();
      for (let i = 0; i < 4; i++) {
        await ev("abrir('300.1')"); await hasta("document.body.classList.contains('abierto')", "abierto " + i); await espera(150);
        if (i % 2) await tecla("Escape", "Escape", 27); else { await ev("document.getElementById('p-cerrar').click()"); await espera(250); }
        igual((await donde()).tema, null, "cerrado " + i);
      }
      const n1 = await pasos(); if (n1 > n0 + 1) throw new Error(`el historial crece: ${n0} → ${n1}`);
      igual(await ev("history.state&&history.state.oficinaCapa||0"), 0, "de vuelta en la entrada de la lista");
    });
    await prueba("ATRÁS: cambiar de conversación dentro del tema no añade otra entrada; un ATRÁS cierra el tema", async () => {
      await ev("abrir('300.0')"); await hasta("document.body.classList.contains('abierto')", "el tema"); await espera(150);
      const h0 = await manda("Page.getNavigationHistory", {}, S);
      await ev("abrir('300.2')"); await espera(250); await ev("abrir('300.1')"); await espera(250);
      igual((await manda("Page.getNavigationHistory", {}, S)).currentIndex, h0.currentIndex, "misma entrada");
      await atras(); igual(await donde(), { pagina: true, tema: null, buscador: false }, "en la lista");
    });
    await prueba("ATRÁS: vistas anidadas (buscador encima del tema) se cierran de una en una", async () => {
      await ev("abrir('300.0')"); await hasta("document.body.classList.contains('abierto')", "el tema"); await espera(150);
      await ev("abreBuscador()"); await espera(250);
      igual(await donde(), { pagina: true, tema: "300.0", buscador: true }, "tema y buscador");
      await atras(); igual(await donde(), { pagina: true, tema: "300.0", buscador: false }, "primer ATRÁS: solo el buscador");
      await atras(); igual(await donde(), { pagina: true, tema: null, buscador: false }, "segundo ATRÁS: el tema");
    });
    await prueba("ATRÁS: sin errores en la página", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
