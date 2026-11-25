// solape-estado.js - informe del 23/11, bug 13 (arreglado en v581, 1e225e9, sin prueba hasta ahora).
// En «Tus temas», un estado largo («Claude y Cursor y Coo trabajando») no cabía en la columna de 170 px y se pintaba encima
// del nombre del tema. v581 lo parte en dos líneas. Esto lo mide de verdad en Edge headless a 1400 px con la página real y un
// estado inventado: el chip del estado acaba antes de donde empieza el tema, en todas las filas.
// Antes (index.html de 1e225e9^): rojo. Después: verde. Perfil temporal, sin red, nada fuera de carpetas temporales.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
const IAS = ["Claude", "Cursor", "Coo"];
function estado() {
  const t = Real.now();
  const hilo = (i, quien) => ({ ts: "300." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: "marcha", caja: "trabajando", motivo: "", espera: [], enMarcha: quien, trabajan: quien.map((ia) => ({ ia, desde: t - 6e4 })), sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: quien, msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: quien[0], texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} });
  const hilos = [hilo(0, IAS), hilo(1, ["Claude"]), hilo(2, ["Cursor", "Coo"])];
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "trabajando", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 625, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("informe 23/11, bug 13: el estado largo no se monta sobre el tema en «Tus temas»");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se mide el solape de «Tus temas»"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "solape-estado-"));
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
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S);
    await manda("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 100; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S);
    await hasta("document.querySelectorAll('#temas .tl-fila').length>=3", "las filas de «Tus temas»");
    await ev("verTodo(true)");   // «Tus temas» vive en «ver todo» (v-portada lo esconde)
    await hasta("!!document.querySelector('#temas').offsetParent", "«Tus temas» a la vista");
    await espera(300);
    await prueba("informe 23/11 bug 13 (v581): a 1400 px, el chip de «Claude y Cursor y Coo trabajando» acaba antes de que empiece el tema", async () => {
      const m = await ev(`[...document.querySelectorAll('#temas .tl-fila')].filter(f=>f.offsetParent).map(f=>{const c=f.querySelector('.chip'),t=f.querySelector('.tl-tema');if(!c||!t)return null;const a=c.getBoundingClientRect(),b=t.getBoundingClientRect();return {txt:c.textContent.trim(),fin:Math.round(a.right),tema:Math.round(b.left),cabe:a.right<=b.left+0.5}}).filter(Boolean)`);
      const largo = m.find((x) => /Claude/.test(x.txt) && /Cursor/.test(x.txt) && /Coo/.test(x.txt));
      const diag = largo ? "" : await ev(`(()=>{const o=[];let e=document.querySelector('#temas .tl-fila');while(e&&e!==document.body){const s=getComputedStyle(e);o.push((e.id||e.className||e.tagName)+':'+s.display+'/'+s.visibility+(e.open===false?'/cerrado':''));e=e.parentElement}return o.join(' < ')+' | '+document.body.className+' | '+document.querySelectorAll('#temas .tl-fila .chip').length})()`);
      igual(!!largo, true, "hay una fila con el estado de las tres IAs (" + JSON.stringify(m.map((x) => x.txt)) + ") " + diag);
      igual(m.filter((x) => !x.cabe), [], "filas con el chip encima del tema");
    });
  } finally {
    await cierraNav(); await espera(700);
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
