// clic-hilo-refugio.js - v619 (Humano, con captura: «quítame el cacharro este y ábreme directamente el hilo cuando le dé»).
// En el Refugio nuevo, pulsar un tema abría una ficha lateral alta (título, «Planta N del subsuelo», una línea y casi todo vacío)
// con «Abrir el tema» abajo. Ahora un clic (o toque) sin arrastre en un tema abre su hilo directamente y no sale ningún panel;
// arrastrar no abre nada; Esc cierra el hilo; las salas sin hilo (comedor, servidores…) no abren nada.
// Antes: rojo. Después: verde. Edge headless por CDP con ratón y toques reales, perfil temporal y datos inventados.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now(), ESTS = ["humano", "marcha", "parado", "espera_ia", "humano", "pausa"], IAS = ["Claude", "Cursor", "Coo"];
  const hilos = Array.from({ length: 6 }, (_, i) => { const est = ESTS[i], ia = IAS[i % 3];
    return { ts: "200." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v619: pulsar un tema del Refugio abre su hilo, sin ficha lateral");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el clic en las salas del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "clic-hilo-refugio-"));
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
    const raton = (type, x, y, button = "none", buttons = 0) => manda("Input.dispatchMouseEvent", { type, x, y, button, buttons, clickCount: type === "mouseMoved" ? 0 : 1 }, S);
    const toque = (type, x, y) => manda("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0 }] }, S);
    const tecla = async (key, code, vk) => { await manda("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }, S); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }, S); await espera(200); };
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    const abre = async () => {
      await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
      await ev("verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView({block:'start'})");
      await hasta("refugioVivo.motor().raf&&refugioVivo.camara().vw>0&&refugioVivo.salas().some(s=>s.id==='t:200.0')&&document.querySelector('.rv-sala')", "el motor en marcha"); await fija(); await esperaF(300);   // v626: tiempos en fotogramas (equipos sin GPU)
    };
    // un punto de la pantalla donde el navegador entrega el puntero al botón de esa sala (la enfoca antes con la cámara)
    const punto = async (sid) => { await ev(`refugioVivo.enfoca(${JSON.stringify(sid)});document.getElementById('rv-vista').scrollIntoView({block:'center'})`); await esperaF(300);
      return ev(`(()=>{const i=refugioVivo.salas().findIndex(s=>s.id===${JSON.stringify(sid)}),b=document.querySelector('.rv-sala[data-i="'+i+'"]'),v=document.getElementById('rv-vista').getBoundingClientRect();if(!b)return null;const r=b.getBoundingClientRect();
        const x0=Math.max(r.left,v.left+4),x1=Math.min(r.right,v.right-70),y0=Math.max(r.top,v.top,0)+4,y1=Math.min(r.bottom,v.bottom,innerHeight)-4;
        for(let fy=.7;fy>.2;fy-=.1)for(let fx=.2;fx<.9;fx+=.1){const x=x0+(x1-x0)*fx,y=y0+(y1-y0)*fy;if(x1<=x0||y1<=y0)break;const e=document.elementFromPoint(x,y);if(e&&e.closest('.rv-sala')===b)return {x,y}}return {no:1,r:[r.left,r.top,r.width,r.height],v:[v.left,v.top,v.width,v.height],ih:innerHeight}})()`); };
    // ¿se ve algún panel/ficha del Refugio? (la ficha de antes: #rv-ficha.abierta; cualquier diálogo visible dentro del Refugio)
    const panel = () => ev("[...document.querySelectorAll('#rv [role=dialog],#rv .rv-ficha')].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')");
    const hilo = () => ev("document.body.classList.contains('abierto')?abierto:null");
    const clic = async (p) => { await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1); await raton("mouseReleased", p.x, p.y, "left", 0); await espera(350); };

    await abre();
    await prueba("v619: un clic en un tema del Refugio abre su hilo y no sale ningún panel lateral", async () => {
      const p = await punto("t:200.0"); if (!p||p.no) throw new Error("sin punto visible del tema "+JSON.stringify(p));
      igual([await hilo(), await panel()], [null, false], "antes del clic");
      await clic(p);
      igual([await hilo(), await panel()], ["200.0", false], "tras el clic: hilo abierto, sin panel");
    });
    await prueba("v619: Esc cierra el hilo abierto desde el Refugio", async () => {
      if (!(await hilo())) { await ev("abrir('200.0')"); await hasta("document.body.classList.contains('abierto')", "el hilo"); }
      await tecla("Escape", "Escape", 27); igual([await hilo(), await panel()], [null, false], "tras Esc");
    });
    await prueba("v619: arrastrar desde un tema mueve la cámara y no abre nada", async () => {
      await abre(); const p = await punto("t:200.1"); if (!p||p.no) throw new Error("sin punto visible del tema "+JSON.stringify(p)); const x0 = await ev("refugioVivo.camara().obj.x");
      await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1);
      for (let i = 1; i <= 8; i++) { await raton("mouseMoved", p.x - i * 12, p.y, "left", 1); await espera(16); }
      await raton("mouseReleased", p.x - 96, p.y, "left", 0); await espera(350);
      if ((await ev("refugioVivo.camara().obj.x")) === x0) throw new Error("la cámara no se movió: el arrastre no llegó");
      igual([await hilo(), await panel()], [null, false], "tras arrastrar");
    });
    await prueba("v619: una sala sin hilo (comedor) no abre nada ni deja un panel vacío", async () => {
      const p = await punto("comedor"); if (!p||p.no) throw new Error("sin punto visible del comedor "+JSON.stringify(p));
      await clic(p); igual([await hilo(), await panel()], [null, false], "tras el clic en el comedor");
    });
    await prueba("v619: a pantalla completa, el clic en un tema también abre el hilo, a la vista", async () => {
      await ev("document.getElementById('rv-lleno').click()"); await hasta("refugioVivo.motor().lleno", "pantalla completa"); await espera(300);
      const p = await punto("t:200.2"); if (!p||p.no) throw new Error("sin punto visible del tema "+JSON.stringify(p));
      await clic(p); igual([await hilo(), await panel()], ["200.2", false], "tras el clic");
      await hasta("(()=>{const r=document.getElementById('panel').getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!(e&&e.closest('#panel'))})()", "el hilo se ve por encima");   // v626: el panel entra con una transición; sin GPU acaba después de 350 ms
      await tecla("Escape", "Escape", 27); igual(await hilo(), null, "Esc cierra el hilo");
      await ev("refugioVivo.motor().lleno&&document.getElementById('rv-lleno').click()");
    });
    await prueba("v619: en el móvil, un toque en un tema abre su hilo; deslizar no abre nada", async () => {
      await manda("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, S); await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S);
      try {
        await abre(); let p = await punto("t:200.3"); if (!p||p.no) throw new Error("sin punto visible del tema "+JSON.stringify(p));
        await toque("touchStart", p.x, p.y); await espera(60); await toque("touchEnd"); await espera(400);
        igual([await hilo(), await panel()], ["200.3", false], "tras el toque");
        await ev("cerrar()"); await espera(200);
        p = await punto("t:200.4"); if (!p||p.no) throw new Error("sin punto visible del tema "+JSON.stringify(p));
        await toque("touchStart", p.x, p.y); for (let i = 1; i <= 8; i++) { await toque("touchMove", p.x - i * 12, p.y); await espera(16); } await toque("touchEnd"); await espera(400);
        igual([await hilo(), await panel()], [null, false], "tras deslizar");
      } finally { await manda("Emulation.setTouchEmulationEnabled", { enabled: false }, S); await manda("Emulation.clearDeviceMetricsOverride", {}, S); }
    });
    await prueba("v619: el Refugio funciona sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
