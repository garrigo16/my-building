// refugio-diseno.js - v593c: el ajuste «Diseño del Refugio» (Nuevo / Clásico) en un navegador de verdad, con perfil temporal y datos inventados.
// Con Nuevo, el corte clásico no existe en la página; con Clásico, el motor nuevo está parado; al ir y volver no se duplica el bucle.
// Sin Edge ni Chrome en el equipo, avisa y no cuenta. Solo escucha en 127.0.0.1 y solo cierra el navegador que lanza.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function estado() {
  const t = FechaReal.now();
  const hilo = (n, x) => ({ ts: "100." + n, titulo: "Tema de prueba " + n, tema: "Tema de prueba " + n, proyecto: "Pruebas", url: "", estado: "marcha", caja: "trabajando", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "hola", t: t - 6e4 }, sf: {}, dueno: {}, ...x });
  return { listo: true, t, hilos: [hilo(1, { trabajan: [{ ia: "Claude", desde: t - 6e4 }], enMarcha: ["Claude"] }), hilo(2, { estado: "humano", caja: "tuya" })], monis: [{ id: "m1", nombre: "Cursor", rol: "", ia: "Cursor", estado: "libre", tarea: "", ult: t, url: null }], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 593, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v593c: Diseño del Refugio (Nuevo / Clásico) y pantalla completa");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el cambio de diseño"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "refugio-diseno-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const pr = spawn(nav, [...sinVentana(nav), "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1280,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null, cierraNav = async () => {};
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map(), errores = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    // Edge reparte sus procesos: se le pide cerrar por el protocolo (matar el PID lanzado no basta y dejaría hijos vivos)
    cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    const abre = async () => { await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página"); await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;document.getElementById('rv-vista')&&document.querySelector('.torre-caja').scrollIntoView()"); };
    const elige = (v) => ev(`(()=>{document.getElementById('rv-ajustes-btn').click();document.querySelector('#rv-ajustes input[value=${v}]').click();document.querySelector('#rv-ajustes [data-cerrar]').click()})()`);
    const motor = () => ev("window.refugioVivo.motor()");
    // dibujos por fotograma: con un solo bucle no pasa de 1
    const porFotograma = () => ev(`new Promise(ok=>{const a=refugioVivo.motor().dibujos;let n=0;const f=()=>{if(++n<40)requestAnimationFrame(f);else ok((refugioVivo.motor().dibujos-a)/n)};requestAnimationFrame(f)})`);

    await abre();
    await prueba("v593c: con Nuevo (por defecto) el corte clásico no está en la página y el motor corre", async () => {
      await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");
      const m = await motor(); igual(m.vivo, true, "Nuevo por defecto"); igual(m.nodosTorre, 0, "nodos del corte");
      igual(await ev("document.querySelectorAll('.corte').length"), 0, "SVG en la página");
    });
    await prueba("v593c: con Clásico se ve el corte y el motor nuevo se para del todo", async () => {
      await ev("window.__abiertoAntes=1"); await elige("clasico"); await hasta("document.querySelectorAll('#torre .corte').length===1", "el corte clásico");
      const a = await motor(); igual(a.raf, false, "sin bucle"); igual(a.lienzo, [1, 1], "lienzo liberado"); await espera(400); igual((await motor()).dibujos, a.dibujos, "no dibuja");
      igual(await ev("getComputedStyle(document.getElementById('rv')).display"), "none", "capa nueva oculta"); igual(await ev("getComputedStyle(document.getElementById('torre')).visibility"), "visible", "corte visible");
      igual(await ev("window.__abiertoAntes"), 1, "sin recargar");
    });
    await prueba("v593c: la elección se recuerda al recargar", async () => {
      await abre(); await hasta("document.querySelectorAll('#torre .corte').length===1", "el corte tras recargar"); igual((await motor()).vivo, false, "sigue Clásico");
    });
    await prueba("v593c: ir y volver varias veces no duplica el bucle ni deja el corte montado", async () => {
      for (let i = 0; i < 4; i++) { await elige("nuevo"); await hasta("refugioVivo.motor().raf&&refugioVivo.motor().nodosTorre===0", "vuelta a Nuevo"); await elige("clasico"); await hasta("document.querySelectorAll('#torre .corte').length===1&&!refugioVivo.motor().raf", "vuelta a Clásico"); }
      await elige("nuevo"); await hasta("refugioVivo.motor().raf&&refugioVivo.motor().lienzo[0]>1", "Nuevo al final"); await espera(300);
      const r = await porFotograma(); if (!(r > 0 && r <= 1.05)) throw new Error("dibujos por fotograma: " + r); igual((await motor()).nodosTorre, 0, "nodos del corte");
    });
    await prueba("v593c: pantalla completa ocupa la ventana, abre el hilo del tema (v619, sin ficha) y sale con Esc", async () => {
      await ev("refugioVivo.lleno(true)"); await hasta("refugioVivo.motor().lleno", "pantalla completa"); await espera(150);   // v726: sin botón #rv-lleno
      const c = await ev("(()=>{const r=document.querySelector('.torre-caja').getBoundingClientRect();return [r.left,r.top,r.width===innerWidth,r.height===innerHeight]})()"); igual(c, [0, 0, true, true], "ocupa la ventana");
      const up = await ev("(()=>{pintaLineaUpdate(null,{interruptor:'auto',actual:{version:'809'}});const e=document.getElementById('update'),r=e.getBoundingClientRect(),b=document.querySelector('.rv-barra').getBoundingClientRect();return [e.hidden,r.width>0&&r.height>0,r.top>=b.top&&r.bottom<=b.bottom+1,/Al día · v809/.test(e.textContent),!!e.querySelector('[data-up-auto]')]})()");
      igual(up, [false, true, true, true, true], "v809b: «✔ Al día · v809» y la casilla, a la vista en la franja de arriba del Edificio");
      await ev("[...document.querySelectorAll('.rv-sala')].find(b=>b.dataset.id.startsWith('t:')).click()"); await hasta("document.body.classList.contains('abierto')", "el hilo");
      const esc = () => ev("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))");
      await esc(); await hasta("!document.body.classList.contains('abierto')", "Esc cierra el hilo"); igual((await motor()).lleno, true, "sigue a pantalla completa");
      await esc(); await hasta("!refugioVivo.motor().lleno", "Esc sale"); igual(await ev("document.body.classList.contains('rv-lleno')"), false, "sin clase");
      igual(await ev("(()=>{const e=document.getElementById('update');return [e.parentElement.tagName,e.nextElementSibling&&e.nextElementSibling.id,e.getBoundingClientRect().width>0]})()"), ["MAIN", "deti-tit", true], "v809b: al salir, #update vuelve a su sitio (vista clásica) y se ve");
    });
    await prueba("v593c: cambiar de diseño no cierra el tema abierto", async () => {
      await ev("abrir('100.1')"); await hasta("document.body.classList.contains('abierto')", "el tema abierto");
      await elige("clasico"); await hasta("document.querySelectorAll('#torre .corte').length===1", "Clásico"); igual(await ev("document.body.classList.contains('abierto')&&abierto==='100.1'"), true, "sigue abierto");
      await elige("nuevo"); await hasta("refugioVivo.motor().raf", "Nuevo"); igual(await ev("document.body.classList.contains('abierto')&&abierto==='100.1'"), true, "sigue abierto"); await ev("cerrar()");
    });
    // v620 (regla de Humano): con el diseño Nuevo, el modo TV es la pantalla completa del Refugio nuevo; el corte clásico solo con
    // el diseño Clásico (lo mira zoom-f-refugio.js). Antes: «el modo TV sigue usando el corte clásico».
    await prueba("v620: con el diseño Nuevo el modo TV abre la pantalla completa del Refugio nuevo y al salir vuelve como estaba", async () => {
      await ev("modoTV(true)"); await hasta("document.body.classList.contains('rv-lleno')&&!document.body.classList.contains('tv')&&!document.querySelector('#torre .corte')&&refugioVivo.motor().raf", "TV con el Refugio nuevo");
      await ev("modoTV(false)"); await hasta("!document.body.classList.contains('rv-lleno')", "sale de la pantalla completa"); await hasta("document.getElementById('rv-vista').getBoundingClientRect().height>0", "la vista de vuelta"); await ev("document.getElementById('rv-vista').scrollIntoView({block:'center'})"); await hasta("refugioVivo.motor().raf&&refugioVivo.motor().nodosTorre===0", "vuelta a Nuevo");
    });
    await prueba("v601: en el motor real, nadie pisa un muro sin su puerta abierta", async () => {
      const r = await ev("(()=>{const ss=refugioVivo.salas().map(s=>s.id),ias=refugioVivo.censo().map(c=>c.ia);let mal=0,viajes=0;for(let v=0;v<60;v++){for(const ia of ias) if(refugioVivo.manda_a(ia,ss[v%ss.length])) viajes++;mal+=refugioVivo.simula(4).mal;}return {mal,viajes}})()");
      igual(r.mal, 0, "pisadas en muro"); if (!r.viajes) throw new Error("sin viajes");
    });
    await prueba("v602: quien empieza a trabajar entra desde fuera por la puerta; al abrir ya está en su sala; al acabar sale", async () => {
      await abre(); await hasta("refugioVivo.motor().raf&&refugioVivo.censo().length>0", "el motor"); await espera(300);
      igual(await ev("refugioVivo.censo().filter(c=>c.ia==='Claude').map(c=>[c.enRuta,c.fila===c.filaSala])"), [[false, true]], "al abrir, sin desfile");
      const r = await ev(`(()=>{const a=JSON.parse(JSON.stringify(J)),h=a.hilos[1];h.estado="marcha";h.caja="trabajando";h.trabajan=[{ia:"Visita",desde:Date.now()}];h.enMarcha=["Visita"];J=a;refugioVivo.pinta(J);return 1})()`); igual(r, 1, "estado nuevo");
      await hasta("refugioVivo.llegada('Visita')", "la visita en el censo"); const ini = await ev("refugioVivo.llegada('Visita')"); igual([ini.r, ini.enRuta], [-1, true], "empieza en el exterior"); if (ini.x > -300) throw new Error("no sale del sendero: " + ini.x);
      const v = await ev("(()=>{let puerta=false,mal=0;for(let i=0;i<1500;i++){const s=refugioVivo.simula(.06);mal+=s.mal;if(refugioVivo.transito().some(t=>t.puerta==='pX'))puerta=true;const l=refugioVivo.llegada('Visita');if(l&&!l.enRuta&&l.r>=0)return {puerta,mal,l};}return {puerta,mal,l:refugioVivo.llegada('Visita')}})()");
      igual([v.puerta, v.mal, v.l.enRuta, v.l.sala], [true, 0, false, "t:100.2"], "llega a su sala por la puerta");
      await ev(`(()=>{const a=JSON.parse(JSON.stringify(J)),h=a.hilos[1];h.trabajan=[];h.enMarcha=[];h.estado="humano";h.caja="tuya";J=a;refugioVivo.pinta(J)})()`); await hasta("refugioVivo.transito().some(t=>t.ia==='Visita'&&t.yendo)", "la visita se va");
      igual(await ev("(()=>{for(let i=0;i<1500;i++){refugioVivo.simula(.06);if(!refugioVivo.transito().some(t=>t.ia==='Visita'))break;}return refugioVivo.transito().filter(t=>t.ia==='Visita').length})()"), 0, "acaba fuera");
    });
    // v610: QA adversarial, con eventos reales del navegador
    const raton = (type, x, y, button = "none", buttons = 0) => manda("Input.dispatchMouseEvent", { type, x, y, button, buttons, clickCount: type === "mouseMoved" ? 0 : 1 }, S);
    const reabre = async () => { await abre(); await hasta("refugioVivo.motor().raf&&refugioVivo.camara().vw>0&&document.querySelector('.rv-sala')", "el motor"); await ev("document.getElementById('rv-vista').scrollIntoView({block:'center'})"); await espera(350); };
    const cambiaEstado = async () => { const a = await ev("document.querySelector('.rv-sala').outerHTML.length+refugioVivo.salas().map(s=>s.chip).join()"); await ev(`(()=>{const c=JSON.parse(JSON.stringify(J)),h=c.hilos[0],si=!h.trabajan.length;h.trabajan=si?[{ia:"Claude",desde:Date.now()-6e4}]:[];h.enMarcha=si?["Claude"]:[];h.estado=si?"marcha":"espera_ia";h.caja=si?"trabajando":"esperando";J=c;refugioVivo.pinta(J)})()`); await hasta(`document.querySelector('.rv-sala').outerHTML.length+refugioVivo.salas().map(s=>s.chip).join()!==${JSON.stringify(a)}`, "el repintado"); };
    const puntoSala = () => ev(`(()=>{const v=document.getElementById('rv-vista').getBoundingClientRect();for(const b of document.querySelectorAll('.rv-sala[data-id^="t:"]')){const r=b.getBoundingClientRect();for(let f=.2;f<.9;f+=.1){const x=r.left+r.width*f,y=r.top+r.height*.6;if(x<v.left+4||x>v.right-60||y<Math.max(0,v.top)+4||y>Math.min(innerHeight,v.bottom)-4)continue;const e=document.elementFromPoint(x,y);if(e&&e.closest('.rv-sala')===b)return {x,y}}}return null})()`);
    await prueba("v610: la barra cambia aunque solo cambie el título de lo que te toca", async () => {
      await reabre();
      await ev(`(()=>{const c=JSON.parse(JSON.stringify(J));c.deTi=[{tipo:"correo",titulo:"Asunto A",texto:"a"}];J=c;refugioVivo.pinta(J)})()`); await hasta("document.getElementById('rv-txt').textContent.includes('Asunto A')", "el primer título");
      await ev(`(()=>{const c=JSON.parse(JSON.stringify(J));c.deTi=[{tipo:"correo",titulo:"Asunto B",texto:"b"}];J=c;refugioVivo.pinta(J)})()`); await espera(250);
      igual(await ev("document.getElementById('rv-txt').textContent"), "Te toca: Asunto B", "texto de la barra");
    });
    await prueba("v610: un cambio de estado no quita el foco de la sala", async () => {
      await reabre();
      const id = await ev("(()=>{const b=document.querySelector('.rv-sala');b.focus({preventScroll:true});return refugioVivo.salas()[+b.dataset.i].id})()"); await cambiaEstado();
      igual(await ev("(()=>{const a=document.activeElement;return a.classList.contains('rv-sala')?refugioVivo.salas()[+a.dataset.i].id:a.tagName})()"), id, "foco en la sala");
    });
    await prueba("v610: el clic en una sala no se pierde si el estado la repinta entre pulsar y soltar", async () => {
      await reabre(); const p = await puntoSala(); if (!p) throw new Error("sin sala visible");
      await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1); await cambiaEstado(); await raton("mouseReleased", p.x, p.y, "left", 0); await espera(150);
      igual(await ev("document.body.classList.contains('abierto')"), true, "hilo abierto (v619: sin ficha)"); await ev("cerrar()");
    });
    await prueba("v610: el botón derecho no arrastra la cámara", async () => {
      await reabre(); const c = await ev("(()=>{const r=document.getElementById('rv-vista').getBoundingClientRect();const m=refugioVivo.camara();refugioVivo.mira(m.obj.x,m.obj.y,m.zMax);return {x:r.left+r.width/2,y:Math.min(innerHeight-40,r.top+r.height/2)}})()"); const a = await ev("refugioVivo.camara().obj.x");
      await raton("mouseMoved", c.x, c.y); await raton("mousePressed", c.x, c.y, "right", 2); for (let i = 1; i < 7; i++) await raton("mouseMoved", c.x + i * 15, c.y, "right", 2); await raton("mouseReleased", c.x + 90, c.y, "right", 0);
      igual(await ev("refugioVivo.camara().obj.x"), a, "cámara quieta");
    });
    await prueba("v610: en móvil, deslizar sobre el Refugio acaba moviendo la página", async () => {
      await manda("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, S); await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S);
      try {
        await ev("localStorage.setItem('oficina-movil','clasico')");   // v633: el móvil sale ya en la A (el Refugio es la pantalla); esto es el Refugio dentro de la oficina clásica
        await reabre(); await ev("(()=>{const d=document.createElement('div');d.style.height='2600px';document.body.appendChild(d);document.getElementById('rv-vista').scrollIntoView({block:'center'})})()"); await espera(250); const a = await ev("scrollY");
        const toque = (type, y) => manda("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 187, y, id: 0 }] }, S);
        for (let v = 0; v < 4; v++) { await toque("touchStart", 620); for (let i = 1; i <= 12; i++) { await toque("touchMove", 620 - i * 36); await espera(16); } await toque("touchEnd"); await espera(120); }
        const b = await ev("scrollY"); if (!(b > a + 100)) throw new Error(`la página no se mueve: ${a} -> ${b}`);
        igual(await ev("document.documentElement.scrollWidth<=innerWidth"), true, "sin scroll horizontal");
      } finally { await ev("localStorage.removeItem('oficina-movil')").catch(() => {}); await manda("Emulation.setTouchEmulationEnabled", { enabled: false }, S); await manda("Emulation.clearDeviceMetricsOverride", {}, S); }
    });
    await prueba("v593c: el cambio de diseño no deja errores de JavaScript", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
