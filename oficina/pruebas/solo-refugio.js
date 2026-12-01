// solo-refugio.js - v659 (26/11, Humano: «todo oculto, no quiero nada visible, no quiero ruido visual, quiero mi puto refugio nada más,
// y quiero otra vez la pizarra dentro de mi despacho»). Por defecto solo se ve el Refugio, a toda la ventana, y un icono pequeño abajo a
// la izquierda que despliega lo demás (se recuerda); lo urgente de PROD solo pone un punto en él. En la pared del despacho vuelve la
// pizarra del kanban (en vez del plano azul de v604) y pulsarla abre el kanban grande.
// Antes: rojo (paneles a la vista, sin icono, plano azul). Después: verde. chrome-headless-shell por CDP, perfil temporal, datos inventados.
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
  console.log("v659: solo el Refugio por defecto (lo demás tras un icono) y la pizarra otra vez en el despacho");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba la vista solo Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "solo-refugio-"));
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
    // un punto de la pantalla donde el navegador entrega el puntero al botón de esa sala (la enfoca antes con la cámara)
    const punto = async (sid) => { await ev(`refugioVivo.enfoca(${JSON.stringify(sid)});document.getElementById('rv-vista').scrollIntoView({block:'center'})`); await esperaF(300);
      return ev(`(()=>{const i=refugioVivo.salas().findIndex(s=>s.id===${JSON.stringify(sid)}),b=document.querySelector('.rv-sala[data-i="'+i+'"]'),v=document.getElementById('rv-vista').getBoundingClientRect();if(!b)return null;const r=b.getBoundingClientRect();
        const x0=Math.max(r.left,v.left+4),x1=Math.min(r.right,v.right-70),y0=Math.max(r.top,v.top,0)+4,y1=Math.min(r.bottom,v.bottom,innerHeight)-4;
        for(let fy=.7;fy>.2;fy-=.1)for(let fx=.2;fx<.9;fx+=.1){const x=x0+(x1-x0)*fx,y=y0+(y1-y0)*fy;if(x1<=x0||y1<=y0)break;const e=document.elementFromPoint(x,y);if(e&&e.closest('.rv-sala')===b)return {x,y}}return {no:1,r:[r.left,r.top,r.width,r.height],v:[v.left,v.top,v.width,v.height],ih:innerHeight}})()`); };
    // ¿se ve algún panel/ficha del Refugio? (la ficha de antes: #rv-ficha.abierta; cualquier diálogo visible dentro del Refugio)
    const panel = () => ev("[...document.querySelectorAll('#rv [role=dialog],#rv .rv-ficha')].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')");
    const hilo = () => ev("document.body.classList.contains('abierto')?abierto:null");
    const clic = async (p) => { await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1); await raton("mouseReleased", p.x, p.y, "left", 0); await espera(350); };


    // v664: el icono #rv-ver sigue en la página (pliega o despliega) pero ya no se ve: en su lugar «Menú» (#mv-pc-menu, movil-vistas.js) con
    // solo el Refugio y «Volver al Refugio» (#mv-volver) con lo demás desplegado. boton(sel): dónde está y si recibe el puntero
    const boton = (sel) => ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b||!b.getClientRects().length)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,txt:b.textContent.trim(),arriba:!!(e&&(e===b||b.contains(e)))}})()`);
    const despliega = () => ev("document.getElementById('rv-ver').click()");
    const ver = () => ev("(()=>{const b=document.getElementById('rv-ver');if(!b||!b.getClientRects().length)return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);return {x,y,w:r.width,h:r.height,arriba:!!(e&&e.closest('#rv-ver'))}})()");
    // lo que se ve fuera del Refugio: todo elemento con caja en pantalla que no sea el Refugio ni el icono (ni lo que va dentro)
    const fuera = () => ev(`(()=>{const out=[];for(const e of document.querySelectorAll('body *')){if(/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE)$/.test(e.tagName))continue;if(e.closest('.torre-caja,#rv-ver,#mv,#pc-tocan,#pc-nuevo-tema,#pc-traer-ya'))continue;if(e.querySelector('.torre-caja,#rv-ver,#mv,#pc-tocan,#pc-nuevo-tema,#pc-traer-ya'))continue;const r=e.getBoundingClientRect();if(r.width<1||r.height<1||r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth)continue;const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)continue;const x=Math.min(Math.max(r.left+r.width/2,0),innerWidth-1),y=Math.min(Math.max(r.top+r.height/2,0),innerHeight-1),t=document.elementFromPoint(x,y);if(t&&(t===e||e.contains(t)))out.push((e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.split(' ')[0]:'')))}return out.slice(0,12)})()`);
    const visible = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return !!(e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')})()`);
    const kanban = () => ev("(()=>{const m=document.getElementById('kgr');return !!(m&&!m.hidden&&m.getClientRects().length)})()");
    // la pared del fondo del despacho, donde va la pizarra: color de sus píxeles en el lienzo (crema de la pizarra o azul del plano de v604)
    const pared = () => ev(`(()=>{const s=refugioVivo.salas().find(x=>x.tipo==='despacho'),g=window.RefugioDespacho||{pizarra:w=>{const pw=Math.min(112,w*.34);return {px:Math.round(w*.5+(w>300?w*.06:0))-pw/2,py:26,pw,ph:56}}};if(!s)return {sin:'despacho'};const c=refugioVivo.camara(),k=RefugioCapas.K(1);
      const sal=[...document.querySelectorAll('.rv-sala')].find(b=>b.dataset.id===s.id);const geo=sal?sal.getBoundingClientRect():null;const vr=document.getElementById('rv-vista').getBoundingClientRect();if(!geo||!geo.width)return {sin:'boton'};
      const sx=(geo.left-vr.left-c.vw/2)/c.cam.z+c.cam.x, sy=(geo.top-vr.top-c.vh/2)/c.cam.z+c.cam.y, sw=geo.width/c.cam.z;
      const zz=g.pizarra(sw), aP=(lx,ly)=>[((c.cam.x+(sx+lx-c.cam.x)*k)-c.cam.x)*c.cam.z+c.vw/2,((c.cam.y+(sy+ly-c.cam.y)*k)-c.cam.y)*c.cam.z+c.vh/2];
      const [x0,y0]=aP(zz.px+3,zz.py+3),[x1,y1]=aP(zz.px+zz.pw-3,zz.py+24);const cv=document.getElementById('rv-lienzo'),d=cv.width/c.vw,q=cv.getContext('2d');
      const im=q.getImageData(Math.round(x0*d),Math.round(y0*d),Math.max(1,Math.round((x1-x0)*d)),Math.max(1,Math.round((y1-y0)*d))).data;let n=0,crema=0,azul=0;
      for(let i=0;i<im.length;i+=4){n++;const r=im[i],gg=im[i+1],b=im[i+2];if(r>200&&gg>190&&b>170)crema++;if(b>r+30&&b>90&&r<90)azul++;}
      return {n,crema:+(crema/n).toFixed(3),azul:+(azul/n).toFixed(3),centro:[(x0+x1)/2+vr.left,(y0+y1)/2+vr.top],sala:[geo.left,geo.top,geo.width,geo.height]}})()`);

    await abre();
    await prueba("v659: por defecto solo se ve el Refugio (a toda la ventana) y, en la esquina, «Menú» (v664)", async () => {
      const f = await fuera(), v = await boton("#mv-pc-menu"), caja = await ev("(()=>{const r=document.querySelector('.torre-caja').getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width)===innerWidth,Math.round(r.height)===innerHeight]})()");
      igual([f, !!v && v.arriba && /Menú/.test(v.txt) && v.h <= 56, caja], [[], true, [0, 0, true, true]], "nada fuera del Refugio; «Menú» a mano; Refugio a toda la ventana: " + JSON.stringify(v));
      igual(await Promise.all(["header", "#deti", "#equipo", "#temas", "#hoy", "#entreias", "#update", ".rv-barra", "#inf-abrir"].map(visible)), [false, false, false, false, false, false, true, false, false], "paneles ocultos (v809d: la línea #update sí, suelta arriba a la derecha)");
    });
    await prueba("v659: el icono despliega lo demás, se recuerda al recargar y vuelve a ocultarlo («Volver al Refugio», v664)", async () => {
      await despliega(); await espera(350);
      let v = await boton("#mv-volver");
      igual([await ev("document.body.classList.contains('rv-solo')"), await visible("header"), await visible("#equipo"), !!(v && v.arriba)], [false, true, true, true], "desplegado (la página de antes) y «Volver al Refugio» a mano");
      await abre();
      igual(await ev("document.body.classList.contains('rv-solo')"), false, "tras recargar sigue desplegado");
      await espera(500); v = await boton("#mv-volver"); if (!v || !v.arriba) throw new Error("«Volver al Refugio» no está a mano desplegado: " + JSON.stringify(v)); await clic(v);
      igual([await ev("document.body.classList.contains('rv-solo')"), (await fuera()).length], [true, 0], "oculto otra vez");
      await abre(); igual(await ev("document.body.classList.contains('rv-solo')"), true, "tras recargar, oculto");
    });
    await prueba("v659: lo urgente de PROD pone un punto en «Menú» (v664), y nada más", async () => {
      await ev("document.body.classList.contains('rv-solo')||document.getElementById('rv-ver').click()"); await esperaF(200);
      const punto = () => ev("(()=>{const i=document.querySelector('#mv-pc-menu .mv-pc-urge');return !!(i&&i.getClientRects().length)})()");
      const antes = await punto();
      await ev("refugioVivo.pinta({...J,hilos:J.hilos.map((h,i)=>i?h:{...h,urgenteProd:true,caja:'toca'})})"); await hasta("document.querySelector('#rv-ver.urge')&&document.querySelector('#mv-pc-menu .mv-pc-urge:not([hidden])')", "el punto");
      igual([antes, await punto(), (await fuera()).length], [false, true, 0], "punto sí, paneles no");
      await ev("refugioVivo.pinta(J)"); await hasta("!document.querySelector('#rv-ver.urge')", "sin punto");
    });
    await prueba("v659: la pizarra del kanban vuelve a la pared del despacho (no el plano azul) con sus columnas", async () => {
      await ev("document.body.classList.contains('rv-solo')||document.getElementById('rv-ver').click()"); await esperaF(200);
      const s = await ev("refugioVivo.salas().find(x=>x.tipo==='despacho')"); if (!s) throw new Error("sin despacho");
      await ev(`refugioVivo.enfoca(${JSON.stringify(s.id)})`); await esperaF(900);
      const p = await pared();
      igual([s.kan, p.crema > 0.3, p.azul < 0.05], [[4, 2, 0], true, true], "kan y color de la pared: " + JSON.stringify(p));
    });
    await prueba("v659: pulsar la pizarra abre el kanban (desplegado) y, con solo el Refugio, pulsar el despacho también", async () => {
      await ev("document.body.classList.contains('rv-solo')||document.getElementById('rv-ver').click()"); await esperaF(200);
      const p = await pared(); if (!p.centro) throw new Error("sin pizarra: " + JSON.stringify(p)); await clic({ x: p.centro[0], y: p.centro[1] });
      igual(await kanban(), true, "solo Refugio: clic en el despacho"); await ev("document.getElementById('kgr').hidden=true");
      await despliega(); await ev("verTodo(true);document.getElementById('det-torre').open=true;document.getElementById('rv-vista').scrollIntoView({block:'start'})"); await espera(500);
      const s = await ev("refugioVivo.salas().find(x=>x.tipo==='despacho')"); await ev(`refugioVivo.enfoca(${JSON.stringify(s.id)})`); await esperaF(900);
      const q = await pared(); if (!q.centro) throw new Error("sin pizarra desplegado: " + JSON.stringify(q)); await clic({ x: q.centro[0], y: q.centro[1] });
      igual(await kanban(), true, "desplegado: clic en la pizarra"); await ev("document.getElementById('kgr').hidden=true");
      await ev("document.body.classList.contains('rv-solo')||document.getElementById('rv-ver').click()");
    });
    await prueba("v659: sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
