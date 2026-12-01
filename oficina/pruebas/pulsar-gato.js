// pulsar-gato.js - v673 (Humano: «en el Edificio había un easter egg: el gato reaccionaba al pulsarlo. Ya no lo hace»).
// El egg v60 (index.html: pulsar al gato = salta, maúlla y suelta un corazón) escucha «.corte .gato», el gato del dibujo SVG antiguo;
// desde v593 ese SVG está oculto y sin puntero (v593c: fuera del documento) y el gato se pinta en el lienzo del Refugio (comedor).
// Ahora un clic sobre el gato del lienzo maúlla (miau()), le hace saltar (refugioVivo.gato().mimo) y no abre nada; un clic en otro
// punto del comedor no maúlla. Sin refugioVivo.gato() (main) se barre el comedor entero a clics: ningún punto hace reaccionar al gato.
// Antes: rojo. Después: verde. Navegador headless por CDP con ratón real, perfil temporal y datos inventados (estado de clic-hilo-refugio).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now(), ESTS = ["humano", "marcha", "parado", "espera_ia", "humano", "pausa"], IAS = ["Claude", "Cursor", "Coo"];
  const hilos = Array.from({ length: 6 }, (_, i) => { const est = ESTS[i], ia = IAS[i % 3];
    return { ts: "200." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v673: pulsar al gato del Refugio le hace reaccionar (maúlla, salta, corazón)");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el gato del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "pulsar-gato-"));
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
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    const raton = (type, x, y, button = "none", buttons = 0) => manda("Input.dispatchMouseEvent", { type, x, y, button, buttons, clickCount: type === "mouseMoved" ? 0 : 1 }, S);
    const toque = (type, x, y) => manda("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 0 }] }, S);
    const tecla = async (key, code, vk) => { await manda("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }, S); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }, S); await espera(200); };
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    const abre = async () => {
      await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
      await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView({block:'start'})");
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

    // cuenta los maullidos (miau() de index.html, la reacción del egg v60) sin hacer sonar nada
    const cuenta = () => ev("window.__miaus=0;if(!window.__miauV673){window.__miauV673=1;const m=window.miau;window.miau=function(){window.__miaus++;try{return m&&m.apply(this,arguments)}catch(e){}}};0");
    const miaus = () => ev("window.__miaus||0");
    const comedor = () => ev("(refugioVivo.salas().find(s=>/^Comedor/.test(s.titulo))||{}).id||null");
    const gato = () => ev("refugioVivo.gato?refugioVivo.gato():null");

    await abre();
    const cid = await comedor();
    await prueba("v673: hay comedor en el Refugio (donde vive el gato)", async () => { if (!cid) throw new Error("sin comedor"); });
    await prueba("v673: un clic sobre el gato le hace reaccionar (maúlla y salta) y no abre ningún hilo", async () => {
      await ev(`refugioVivo.enfoca(${JSON.stringify(cid)});document.getElementById('rv-vista').scrollIntoView({block:'center'})`); await esperaF(400);
      await cuenta(); let g = await gato();
      // la cámara, quieta y centrada en el gato (mira() la deja ya en su sitio); con el reloj fijo (fija) el gato anda 0,3 px de mundo
      // por fotograma: no se escapa entre medir y pulsar
      if (g) { await ev(`refugioVivo.mira(${g.wx},${g.wy - 20},refugioVivo.camara().zMax)`); await esperaF(100); g = await gato(); }
      if (g) { await clic({ x: g.x, y: g.y }); }
      else {   // main: sin forma de preguntar dónde está, se barre el comedor entero
        const r = await ev(`(()=>{const i=refugioVivo.salas().findIndex(s=>s.id===${JSON.stringify(cid)}),b=document.querySelector('.rv-sala[data-i="'+i+'"]'),v=document.getElementById('rv-vista').getBoundingClientRect();if(!b)return null;const q=b.getBoundingClientRect();return [Math.max(q.left,v.left+4),Math.max(q.top,v.top+4),Math.min(q.right,v.right-70),Math.min(q.bottom,v.bottom-4)]})()`);
        if (!r) throw new Error("sin botón del comedor");
        for (let y = r[1] + (r[3] - r[1]) * .55; y < r[3] && !(await miaus()); y += 10) for (let x = r[0]; x < r[2] && !(await miaus()); x += 14) { await raton("mouseMoved", x, y); await raton("mousePressed", x, y, "left", 1); await raton("mouseReleased", x, y, "left", 0); }
        await espera(300);
      }
      const g2 = await gato();
      igual([await miaus(), !!(g2 && g2.mimo > 0), await hilo()], [1, true, null], "maullidos, salto, hilo abierto");
    });
    await prueba("v673: un clic en el comedor lejos del gato no le hace reaccionar", async () => {
      const g = await gato(); if (!g) throw new Error("sin refugioVivo.gato()");
      await cuenta();
      const r = await ev(`(()=>{const i=refugioVivo.salas().findIndex(s=>s.id===${JSON.stringify(cid)}),b=document.querySelector('.rv-sala[data-i="'+i+'"]');const q=b.getBoundingClientRect();return [q.left,q.top,q.right,q.bottom]})()`);
      const x = g.x - r[0] > r[2] - g.x ? Math.max(r[0] + 10, g.x - 160) : Math.min(r[2] - 80, g.x + 160);
      await clic({ x, y: g.y });
      igual([await miaus(), await hilo()], [0, null], "maullidos, hilo abierto");
    });
    await prueba("v673: el Refugio funciona sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
