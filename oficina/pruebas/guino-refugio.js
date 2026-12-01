// guino-refugio.js - v617: «cada ~2 s, sin tocar nada, la sala se ve pixelada y vuelve nítida» y «un guiño negro al hacer scroll o al moverme».
// Causa del borroso: en reposo el Refugio deja hechas cada 10 fotogramas las capas de TODAS las salas a la escala del zoom actual; de cerca y
// con pantalla de alta densidad pasan del tope de la caché (46 Mpx) y la caché tiraba las capas de la sala que se está viendo (solo protegía
// lo usado en el fotograma en curso, y trabaja() sube el contador antes de pintar). El fotograma siguiente la pintaba con otra escala hasta
// rehacerla: cientos de lienzos por segundo hechos y tirados sin parar. Ahora las salas que no se ven se preparan a escala de vista general y
// nunca se tira lo pintado en el fotograma anterior. Aquí: de cerca y a dpr 2, en reposo, la caché deja de rehacer capas.
// El guiño negro NO se ha reproducido en Edge headless (ni con GPU): las otras dos pruebas son de guarda (ningún fotograma liso u oscuro al
// arrastrar ni con la rueda, a dpr 2) y pasan antes y después.
// Edge headless por CDP, perfil temporal y datos inventados; sin Edge ni Chrome, avisa y no cuenta.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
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
  console.log("v617: el Refugio no se emborrona en reposo ni da fotogramas lisos u oscuros al moverse");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el borroso ni el guiño del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "guino-refugio-"));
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
    // pantalla de alta densidad (Windows al 200 %): de cerca, la escala de las capas sube a 5
    await manda("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 2, mobile: false }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
    await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView()");
    await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");
    await ev("document.getElementById('rv-vista').scrollIntoView({block:'center'})"); await espera(400);
    const r = await ev("(()=>{const v=document.getElementById('rv-vista'),r=v.getBoundingClientRect(),x=r.left+r.width/2,y=Math.min(r.top+r.height/2,innerHeight-20),e=document.elementFromPoint(x,y);return {x,y,dentro:!!e&&v.contains(e)}})()");
    // una miniatura del lienzo por fotograma: luz media, parte casi negra (luz < 10) y nitidez (diferencia entre píxeles vecinos)
    await ev(`(()=>{ const W=240,H=150,sc=document.createElement('canvas'); sc.width=W; sc.height=H; const q=sc.getContext('2d',{willReadFrequently:true}), L=document.getElementById('rv-lienzo');
      window.__fr={on:false,f:[]}; const tick=()=>{ if(__fr.on){ q.drawImage(L,0,0,W,H); const d=q.getImageData(0,0,W,H).data; let s=0,os=0,gx=0,p=-1; for(let i=0,j=0;i<d.length;i+=4,j++){ const v=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8; s+=v; if(v<10) os++; if(j%W) gx+=Math.abs(v-p); p=v; }
        __fr.f.push({luz:s/(W*H),negro:os/(W*H),nitidez:gx/(W*H)}); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
    const graba = async (fn) => { await ev("__fr.f=[];__fr.on=true"); await espera(100); await fn(); return ev("__fr.on=false,__fr.f"); };
    const sinGuino = (f, q) => {
      if (f.length < 20) throw new Error(q + ": pocos fotogramas (" + f.length + ")");
      const peor = f.reduce((m, x, i) => (x.nitidez < f[m].nitidez ? i : m), 0), negro = f.reduce((m, x, i) => (x.negro > f[m].negro ? i : m), 0);
      if (!(f[peor].nitidez >= 1)) throw new Error(`${q}: fotograma ${peor} de ${f.length} casi liso (nitidez ${f[peor].nitidez.toFixed(2)}, luz ${f[peor].luz.toFixed(1)})`);
      if (f[negro].negro > 0.05) throw new Error(`${q}: fotograma ${negro} de ${f.length} con ${(f[negro].negro * 100).toFixed(1)} % casi negro (luz ${f[negro].luz.toFixed(1)})`);
    };

    await prueba("v617: de cerca y en reposo (dpr 2) el Refugio no rehace sin parar las capas de la sala que se ve (se veía borrosa cada ~2 s)", async () => {
      const id = await ev("(()=>{const s=refugioVivo.salas().find(s=>/comedor/i.test(s.tipo+' '+s.id))||refugioVivo.salas()[0]; refugioVivo.enfoca(s.id); return s.id})()");
      igual(await ev("refugioVivo.motor().lienzo[0]>2000"), true, "lienzo a dpr 2");
      // guino-estable: esperas en FOTOGRAMAS con el reloj fijo (refugio-reloj.js), no en ms. Antes se daba por asentada la caché tras
      // 1,5 s sin hacer capas aunque el zoom siguiera en marcha (en modo cámara no se hacen capas): al parar el zoom se hacían por
      // primera vez las capas de todas las salas a escala 3 dentro de los 3 s medidos (76 hechas, 0 rehechas, 95,5 de 120 Mpx) y,
      // con la máquina cargada, fallaba a ratos. Ahora: primero el zoom quieto (sin modo cámara), luego 90 fotogramas seguidos sin
      // hacer capas ni dejar pendientes (9 rondas de preparación en reposo), y se miden 3 s (180 fotogramas): ≤ 5 hechas y 0 rehechas.
      const { esperaF, hastaF, fija } = require("./refugio-reloj.js").reloj(ev);
      await fija();
      try {
        await hastaF("(()=>{const c=refugioVivo.camara();return !refugioVivo.motor().camara&&c.cam.z>2&&Math.abs(c.cam.z-c.obj.z)<c.obj.z*1e-3})()", "de cerca y quieto", 10000);
        let antes = -1, quietas = 0; for (let i = 0; i < 40 && quietas < 3; i++) { await esperaF(500); const k = await ev("refugioVivo.motor().capas"); quietas = k.hechas === antes && !k.pendientes && !(await ev("refugioVivo.motor().camara")) ? quietas + 1 : 0; antes = k.hechas; }
        const z = await ev("refugioVivo.camara().cam.z"), c0 = await ev("refugioVivo.motor().capas");
        if (quietas < 3) throw new Error(`en «${id}» (z ${z.toFixed(2)}) la caché no se asienta en 20 s a 60 Hz: ${c0.hechas} capas hechas (${c0.rehechas} rehechas, ${c0.capas} capas, ${c0.mpx} Mpx, ${c0.pendientes} pendientes)`);
        const f = await graba(() => esperaF(3000)), c = await ev("refugioVivo.motor().capas");
        const n = f.map((x) => x.nitidez);
        if (process.env.GUINO_DIAG) console.log("DIAG", JSON.stringify({ z: +z.toFixed(2), hechas: c.hechas - c0.hechas, rehechas: c.rehechas - c0.rehechas, capas: c.capas, mpx: c.mpx, pend: c.pendientes, fr: f.length, rep: await ev("refugioVivo.capas().reparto()") }));
        if (c.hechas - c0.hechas > 5 || c.rehechas > c0.rehechas) throw new Error(`en 3 s quieto en «${id}» (z ${z.toFixed(2)}) la caché ha hecho ${c.hechas - c0.hechas} capas (${c.rehechas - c0.rehechas} rehechas; ${c.capas} capas, ${c.mpx} Mpx, ${c.pendientes} pendientes); nitidez ${Math.min(...n).toFixed(2)}-${Math.max(...n).toFixed(2)}`);
      } finally { await fija(false); }
    });
    await prueba("v617: al arrastrar (dpr 2) ningún fotograma sale liso ni casi negro", async () => {
      await ev("(()=>{const s=refugioVivo.salas()[3]||refugioVivo.salas()[0]; refugioVivo.enfoca(s.id);})()"); await espera(1500);
      const f = await graba(async () => { for (let k = 0; k < 3; k++) { await manda("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", clickCount: 1 }, S);
        for (let i = 0; i < 50; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x + Math.sin(i / 9) * 400, y: r.y + Math.cos(i / 13) * 200, button: "left", buttons: 1 }, S); await espera(16); }
        await manda("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", clickCount: 1 }, S); await espera(700); } });
      sinGuino(f, "arrastre");
    });
    await prueba("v617: con la rueda, rápida y lenta, hacia dentro y hacia fuera (dpr 2), ningún fotograma sale liso ni casi negro", async () => {
      if (!r.dentro) throw new Error("el centro de la vista no está en la ventana (" + JSON.stringify(r) + ")");
      await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true)"); await espera(1200);
      const f = await graba(async () => { for (const [dy, n, ms, p] of [[-120, 10, 35, 1200], [120, 10, 35, 1200], [-100, 24, 8, 300], [100, 24, 8, 300], [-120, 5, 200, 900], [120, 5, 200, 900]]) {
        for (let i = 0; i < n; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x, y: r.y, deltaX: 0, deltaY: dy }, S); await espera(ms); } await espera(p); } });
      sinGuino(f, "rueda");
    });
    await prueba("v617: el Refugio pinta sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
