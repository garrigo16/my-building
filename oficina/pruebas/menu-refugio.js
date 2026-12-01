// menu-refugio.js - v664 (26/11, Humano: «yo lo que quería era solo el refugio y luego un menú funcional, con el resto de cosas que
// pudiera mirarlo como la versión móvil, pero en pc»). Con v659 lo demás estaba tras un icono pequeño que desplegaba la página de antes.
// Ahora, por defecto solo el Refugio y un botón «Menú» con texto que abre «Lo demás» de la vista del móvil (movil-vistas.js) en un
// panel a la izquierda, con el Refugio a la vista y sin desplegar la página de antes; se cierra con «Cerrar», Esc o F; F lo abre; se
// recuerda; lo urgente de PROD pone el punto en «Menú» con el menú cerrado; un tema del menú abre su hilo.
// Antes (main 06f325a): rojo. Después: verde. chrome-headless-shell por CDP, perfil temporal, datos inventados.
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
  console.log("v664: solo el Refugio y un «Menú» con lo demás de la vista del móvil");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el menú del PC"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "menu-refugio-"));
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
      // sin «solo el Refugio» (antes de v659) el Refugio está tras «Ver todo»: se abre como hacían las pruebas de antes
      await ev("document.body.classList.contains('rv-solo')||(verTodo(true),document.getElementById('det-torre').open=true,document.querySelector('.torre-caja').scrollIntoView({block:'start'}))");
      
      await hasta("refugioVivo.motor().raf&&refugioVivo.camara().vw>0&&refugioVivo.salas().some(s=>s.id==='t:200.0')&&document.querySelector('.rv-sala')", "el motor en marcha"); await fija(); await esperaF(300);   // v626: tiempos en fotogramas (equipos sin GPU)
    };
    const clic = async (p) => { await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1); await raton("mouseReleased", p.x, p.y, "left", 0); await espera(350); };
    const visible = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return !!(e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')})()`);
    // el botón «Menú»: dónde está, su texto y si el puntero le llega
    const menu = () => ev("(()=>{const b=document.getElementById('mv-pc-menu');if(!b||!b.getClientRects().length)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,txt:b.textContent.trim(),arriba:!!(e&&e.closest('#mv-pc-menu'))}})()");
    const panel = () => ev("(()=>{const p=document.getElementById('mv-demas');if(!p||p.hidden||!p.getClientRects().length)return null;const r=p.getBoundingClientRect();return {izq:Math.round(r.left),ancho:Math.round(r.width),grupos:[...p.querySelectorAll('.mv-grupo h3 span:first-child')].map(s=>s.textContent),cerrar:!!p.querySelector('[data-mv-cierra]')&&/Cerrar/.test(p.querySelector('[data-mv-cierra]').textContent)}})()");
    // ¿se ve el Refugio a la derecha del menú? (el punto a 3/4 del ancho cae dentro del Refugio)
    const refugioALaVista = () => ev("(()=>{const e=document.elementFromPoint(innerWidth*.75,innerHeight/2);return !!(e&&e.closest('.torre-caja'))})()");
    const solo = () => ev("document.body.classList.contains('rv-solo')");
    await abre();
    await prueba("v664: por defecto solo el Refugio y un botón «Menú» con texto, a la vista (no el icono pequeño de v659)", async () => {
      const m = await menu();
      igual([await solo(), !!m && m.arriba && /Menú/.test(m.txt) && m.w >= 70, await visible("#rv-ver"), await panel(), await refugioALaVista()], [true, true, false, null, true], "«Menú»: " + JSON.stringify(m));
    });
    await prueba("v664: «Menú» abre lo demás de la vista del móvil en un panel, con el Refugio a la vista y sin desplegar la página de antes", async () => {
      await clic(await menu()); const p = await panel();
      igual([!!p, p && p.izq === 0 && p.ancho <= 460, p && ["Te toca", "Trabajando", "Esperando a otros", "Cerrados hoy"].every((g) => p.grupos.includes(g)), p && p.cerrar], [true, true, true, true], "panel: " + JSON.stringify(p));
      igual([await solo(), await visible("header"), await visible("#equipo"), await refugioALaVista()], [true, false, false, true], "la página de antes sigue plegada");
    });
    await prueba("v664: se cierra con «Cerrar» y con Esc; F lo abre y lo cierra", async () => {
      await ev("document.querySelector('#mv-demas [data-mv-cierra]').click()"); await espera(200); const tras1 = await panel();
      await clic(await menu()); const tras2 = !!(await panel()); await tecla("Escape", "Escape", 27); const tras3 = await panel();
      await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()");
      await tecla("f", "KeyF", 70); const tras4 = !!(await panel()); await tecla("f", "KeyF", 70); const tras5 = await panel();
      igual([tras1, tras2, tras3, tras4, tras5, await solo(), await ev("document.body.classList.contains('rv-lleno')")], [null, true, null, true, null, true, false], "Cerrar, Esc, F, F");
    });
    await prueba("v664: se recuerda abierto o cerrado al recargar", async () => {
      await tecla("f", "KeyF", 70); await abre(); const a = !!(await panel());
      await tecla("Escape", "Escape", 27); await abre(); const b = await panel();
      igual([a, b, !!(await menu())], [true, null, true], "abierto tras recargar, cerrado tras recargar");
    });
    await prueba("v664: lo urgente de PROD pone el punto en «Menú» con el menú cerrado", async () => {
      const punto = () => ev("(()=>{const i=document.querySelector('#mv-pc-menu .mv-pc-urge');return !!(i&&i.getClientRects().length)})()");
      const antes = await punto();
      await ev("refugioVivo.pinta({...J,hilos:J.hilos.map((h,i)=>i?h:{...h,urgenteProd:true,caja:'toca'})})"); await hasta("document.querySelector('#rv-ver.urge')", "lo urgente");
      await espera(500); igual([antes, await punto(), await panel()], [false, true, null], "punto con el menú cerrado");
      await ev("refugioVivo.pinta(J)"); await hasta("!document.querySelector('#rv-ver.urge')", "sin urgente"); await espera(500);
      igual(await punto(), false, "sin punto");
    });
    await prueba("v664: un tema del menú abre su hilo; «La oficina entera» despliega la página de antes y «Volver al Refugio» la pliega", async () => {
      await clic(await menu()); await ev("J.hilos=J.hilos.map(h=>h.ts==='200.0'?{...h,caja:'toca'}:h);mvMenuPC.cierra();mvMenuPC.abre()"); await espera(300);
      const f = await ev("(()=>{const b=document.querySelector('#mv-demas [data-mv-hilo]');if(!b)return null;const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,ts:b.dataset.mvHilo}})()");
      if (!f) throw new Error("sin temas en el menú"); await clic(f); await hasta("document.body.classList.contains('abierto')", "el hilo");
      igual(await ev("abierto"), f.ts, "el hilo del tema"); await ev("cerrar()"); await espera(300);
      await ev("document.getElementById('mv-entera').click()"); await espera(500);
      const vo = await ev("(()=>{const b=document.getElementById('mv-volver');if(!b||b.hidden)return null;const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {x:r.left+r.width/2,y:r.top+r.height/2,arriba:!!(e&&e.closest('#mv-volver')),txt:b.textContent.trim()}})()");
      igual([await solo(), await visible("header"), !!(await menu()), !!vo && vo.arriba && /Volver al Refugio/.test(vo.txt)], [false, true, false, true], "desplegado: " + JSON.stringify(vo));
      await clic(vo); igual([await solo(), !!(await menu())], [true, true], "otra vez solo el Refugio y «Menú»");
    });
    await prueba("v664: sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
