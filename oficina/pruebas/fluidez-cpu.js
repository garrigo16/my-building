// fluidez-cpu.js - v623 (tarea #59): el Refugio con CPU lenta. Con TRAMO_P=-1 (v622) cada capa de una sala se guardaba dos veces en la
// caché (una para el reposo y otra «de cámara», con el mismo dibujo): la caché (46 Mpx) se llenaba con la mitad de salas y, al arrastrar,
// ~85 % de las salas no tenían mapa de cámara y se pintaban capa a capa con sus animaciones en vivo (unas 33 por fotograma). Y cada capa
// que la caché tiraba y rehacía volvía a leer sus píxeles (getImageData espera a la GPU: tirones al hacer zoom con el móvil).
// Se cuenta el trabajo por fotograma envolviendo las animaciones de cada tipo de sala y getImageData: vale igual antes y después.
// Antes: rojo. Después: verde. Edge headless por CDP, perfil temporal y datos inventados; sin Edge ni Chrome, avisa y no cuenta.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PROY = ["Salesforce", "Oficina", "Relevo", "Ventas", "Datos"], IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"], ESTS = ["marcha", "marcha", "humano", "parado", "espera_ia", "pausa"];
function estado() {
  const t = FechaReal.now(), n = 24;
  const hilos = Array.from({ length: n }, (_, i) => { const est = ESTS[(i * 5) % ESTS.length], ia = IAS[i % IAS.length];
    return { ts: "100." + i, titulo: "Tema " + i, tema: "Tema " + i, proyecto: PROY[(i * 3) % PROY.length], url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: est === "espera_ia" ? [ia] : [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 622, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v623: el Refugio trabaja menos por fotograma al arrastrar y no vuelve a leer píxeles de capas ya medidas");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba la fluidez del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "fluidez-cpu-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", ...(process.env.REFUGIO_SIN_GPU ? ["--disable-gpu"] : []), "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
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
    await manda("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 2, mobile: false }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
    await ev("verTodo(true);document.getElementById('det-torre').open=true;document.getElementById('rv-vista').scrollIntoView({block:'center'})");
    await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");
    await ev("document.getElementById('rv-vista').scrollIntoView({block:'start'})"); await espera(500);
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev); await fija();   // v626: tiempos en fotogramas (equipos sin GPU)
    // cuenta cada vez que se pinta una animación de sala (en vivo o para fotografiarla en el modo cámara)
    await ev(`(()=>{ window.__vivas=0; const A=window.RefugioArte; for(const t of A.tipos()){ const v=A.de(t).vivas; if(!v) continue;
      for(const k of Object.keys(v)){ const d=Object.getOwnPropertyDescriptor(v,k), envuelve=f=>f&&(f.__c||(f.__c=function(...a){ window.__vivas++; return f.apply(this,a); }));
        if(d.get) Object.defineProperty(v,k,{enumerable:true,configurable:true,get:()=>envuelve(d.get())}); else v[k]=envuelve(d.value); } } })()`);
    const V = await ev("(()=>{const r=document.getElementById('rv-vista').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:Math.min(r.height,innerHeight-r.top)}})()");
    const pulsa = (type, x, y) => manda("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }, S);
    const arrastra = async (dx, dy, pasos = 30) => { const x0 = V.l + V.w / 2 - dx / 2, y0 = V.t + V.h / 2 - dy / 2; await pulsa("mousePressed", x0, y0);
      for (let i = 1; i <= pasos; i++) { await pulsa("mouseMoved", x0 + (dx * i) / pasos, y0 + (dy * i) / pasos); await esperaF(16); } await pulsa("mouseReleased", x0 + dx, y0 + dy); };
    await prueba("v623: al arrastrar, las salas se pintan con su mapa de cámara (sin repintar capa a capa) y sus animaciones siguen vivas", async () => {
      await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(c.cam.x,c.cam.y,1.4)})()"); await esperaF(3500);   // reposo: la caché se llena
      const d0 = await ev("refugioVivo.motor().dibujos"), v0 = await ev("__vivas"), t0 = await ev("refugioVivo.motor().trabajo");
      await arrastra(-300, 0); await arrastra(550, 0); await arrastra(-300, 0);
      const fotos = (await ev("refugioVivo.motor().dibujos")) - d0, vivas = (await ev("__vivas")) - v0, t1 = await ev("refugioVivo.motor().trabajo");
      const si = t1.camSi - t0.camSi, no = t1.camNo - t0.camNo, parte = si / Math.max(1, si + no);
      // v623 (unión con animaciones-vivas): las animaciones se pintan en vivo en marcha (Humano: «joder ahora sí»), así que lo que se
      // ahorra es el casco: casi todas las salas salen de su mapa de cámara y no se rehacen capa a capa (antes ~15 %)
      igual(fotos > 30 && parte >= 0.9 && vivas > fotos ? "ok" : `${fotos} fotogramas, ${si}/${si + no} salas con mapa de cámara, ${vivas} animaciones`, "ok", "trabajo por fotograma al arrastrar");
    });
    await prueba("v623: una capa que la caché tira y rehace no vuelve a leer sus píxeles (getImageData espera a la GPU)", async () => {
      const r = await ev(`(()=>{ const P=CanvasRenderingContext2D.prototype, gi=P.getImageData; let n=0; P.getImageData=function(...a){ n++; return gi.apply(this,a); };
        try{ const c=RefugioCapas.creaCache({maxPx:6000}), pinta=q=>{ q.fillStyle="#c33"; q.fillRect(20,10,40,20); };
          const a1=c.pide("a",1,100,50,pinta,false); c.trabaja(3); c.trabaja(3); const n1=n, bb1=JSON.stringify(a1._bb);
          c.pide("b",1,100,50,pinta,false); c.trabaja(3); c.trabaja(3); const tiradaA=c.info().capas===1;   // la caché solo cabe una
          const n2=n, a2=c.pide("a",1,100,50,pinta,false); c.trabaja(3); c.trabaja(3);
          return {n1,tiradaA,lecturasRehacer:n-n2,igualCaja:JSON.stringify(a2._bb)===bb1}; } finally { P.getImageData=gi; } })()`);
      igual(r, { n1: 1, tiradaA: true, lecturasRehacer: 0, igualCaja: true }, "lecturas de píxeles al rehacer una capa");
    });
    await prueba("v623: el Refugio pinta sin errores tras arrastrar", async () => {
      await espera(600); igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores");
    });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};

