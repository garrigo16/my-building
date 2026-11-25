// navegador-cdp.js - v625: lo común de las pruebas de la página en un navegador de verdad (Edge/Chrome headless por CDP), sacado de
// atras-movil.js: una oficina FALSA (sirve public/ y un /api/estado inventado; apunta los POST sin mandar nada a nadie) y un
// navegador con perfil temporal y la pantalla que se pida (móvil táctil o PC). No toca el 4317 ni ~/.oficina. No es un fichero de
// casos (no exporta una función): lo usan actualizar-app.js, apaisado.js y movil-vistas.js.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
const navegador = () => NAVS.find((f) => fs.existsSync(f));

// un tema inventado (lo mínimo que pinta la página); o: lo que cambia
function hilo(ts, titulo, o = {}) {
  const t = Real.now();
  return { ts, titulo, tema: titulo, proyecto: "Pruebas", url: "https://example.invalid/" + ts, estado: "humano", caja: "toca", motivo: "falta tu visto bueno", teToca: "falta tu visto bueno", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [],
    participan: ["Coo"], msgs: [{ quien: "Coo", texto: "Mensaje inventado de " + titulo, t: t - 6e4 }], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Coo", texto: "hola", t: t - 6e4 }, sf: {}, dueno: {}, ...o };
}
function estadoBase(o = {}) {
  const t = Real.now();
  return { listo: true, t, hilos: [], monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false,
    envio: { directo: true, k: "clave-de-prueba" }, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 625, update: {}, rendimiento: {}, ...o };
}

// la oficina falsa: estado() da el /api/estado de cada momento; posts = [{ruta, cuerpo}] (responde con respuesta(ruta, cuerpo) o {ok:true})
async function oficinaFalsa(estado, respuesta = () => ({ ok: true })) {
  const posts = [];
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (q.method === "POST") { let b = ""; q.on("data", (d) => b += d); q.on("end", () => { let j = null; try { j = JSON.parse(b); } catch (e) {} posts.push({ ruta: u.pathname, cuerpo: j });
      const x = respuesta(u.pathname, j) || { ok: true }; r.writeHead(x.status || 200, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); }); return; }
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : u.pathname === "/movil-propuestas" ? "movil-propuestas.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream", "Cache-Control": "no-store" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${web.address().port}/`, posts, cierra: () => { web.closeAllConnections(); web.close(); } };
}

// el navegador. pantalla: {ancho, alto, movil}. Devuelve ev (con gesto de usuario), hasta, pantalla (cambia el tamaño), atras, cierra
async function abreNavegador({ ancho = 375, alto = 812, movil = true } = {}) {
  const nav = navegador(); if (!nav) return null;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "nav-cdp-"));
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null, manda = null;
  const cierra = async () => {
    if (manda) await Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  };
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map(), errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
    manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S);
    const pantalla = async (w, h, m = movil, sw = w, sh = h) => {
      await manda("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: m, screenWidth: sw, screenHeight: sh, screenOrientation: sw > sh ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } }, S);
      await manda("Emulation.setTouchEmulationEnabled", { enabled: m, maxTouchPoints: m ? 5 : 1 }, S);
    };
    await pantalla(ancho, alto, movil);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q, n = 80) => { for (let i = 0; i < n; i++) { if (await ev(expr).catch(() => false)) return; await espera(100); } throw new Error("no llega: " + q); };
    const atras = async () => { const h = await manda("Page.getNavigationHistory", {}, S); if (h.currentIndex < 1) throw new Error("no hay a dónde ir atrás"); await manda("Page.navigateToHistoryEntry", { entryId: h.entries[h.currentIndex - 1].id }, S); await espera(400); };
    const va = async (url, listo = "!!(typeof J!=='undefined'&&J&&J.hilos)") => { await manda("Page.navigate", { url }, S); await hasta(listo, "la página", 150); await ev("window.__marca=1"); await espera(300); };
    // un toque de verdad (Input), en el centro del elemento (antes se acaban las animaciones finitas: en headless, sin fotogramas, se quedan a medias)
    const toca = async (sel) => { const r = await ev(`(()=>{document.getAnimations().forEach(a=>{ try{ if(isFinite(a.effect.getComputedTiming().endTime)) a.finish(); }catch(e){} }); const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const b=e.getBoundingClientRect(); return [b.left+b.width/2,b.top+b.height/2];})()`); if (!r) throw new Error("no está: " + sel);
      await manda("Input.dispatchMouseEvent", { type: "mousePressed", x: r[0], y: r[1], button: "left", clickCount: 1 }, S); await manda("Input.dispatchMouseEvent", { type: "mouseReleased", x: r[0], y: r[1], button: "left", clickCount: 1 }, S); await espera(250); };
    const historial = async () => (await manda("Page.getNavigationHistory", {}, S));
    const foto = async (f) => { const s = await manda("Page.captureScreenshot", { format: "png" }, S); fs.writeFileSync(f, Buffer.from(s.data, "base64")); };
    return { ev, hasta, atras, va, toca, pantalla, historial, foto, manda, S, errores, cierra };
  } catch (e) { await cierra(); throw e; }
}

module.exports = { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera, PUB };
