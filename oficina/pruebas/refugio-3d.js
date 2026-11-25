// refugio-3d.js - v622: Humano (24/11, con un vídeo de un juego de gestión de refugios): quiere el edificio visto con UNA cámara en
// perspectiva para todo: cada sala es una caja abierta por delante y, según dónde esté la cámara, se ve más una pared lateral, el techo o
// el suelo; al acercar, la cámara se acerca de verdad (la sala se hace honda y llega a llenar la pantalla). Hasta v620 cada sala tenía su
// propio punto de fuga, con tope, cerca de su centro, y la misma hondura con cualquier zoom (v621, que lo movía un poco, se rechazó).
// Se mira la geometría que pinta el motor (RefugioCapas.fuga/proy, la que usa el casco de cada sala) y el tope de acercar.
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
  console.log("v622: el Refugio se ve con una cámara en perspectiva real para todo el edificio");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba la cámara 3D del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "refugio-3d-"));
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
    await manda("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 2, mobile: false }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
    await ev("verTodo(true);document.getElementById('det-torre').open=true;document.getElementById('rv-vista').scrollIntoView({block:'center'})");
    await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");
    const { esperaF, hastaF, fija } = require("./refugio-reloj.js").reloj(ev); await fija();   // v626: tiempos en fotogramas (equipos sin GPU)
    // geometría de cada sala tal como la pinta el motor en este momento: boca (p=0) y fondo (p=1) en píxeles de pantalla
    const GEO = `(()=>{ const Cp=window.RefugioCapas, c=refugioVivo.camara(), cam=c.cam, n=refugioVivo.nav(), sx=x=>(x-cam.x)*cam.z+c.vw/2, sy=y=>(y-cam.y)*cam.z+c.vh/2, o=[];
      for(const fila of n.filas) for(const s of fila||[]){ const v=Cp.fuga(s,cam), a=Cp.proy(s,v,0,0,1), b=Cp.proy(s,v,s.w,s.h-5,1);
        o.push({id:s.id,x0:sx(s.x),y0:sy(s.y),x1:sx(s.x+s.w),y1:sy(s.y+s.h-5),bx0:sx(a[0]),by0:sy(a[1]),bx1:sx(b[0]),by1:sy(b[1])}); }
      return {salas:o,z:cam.z,zMax:c.zMax,vw:c.vw,vh:c.vh}; })()`;
    const pinta = () => esperaF(400);   // el motor pinta solo mientras algo se mueve; la geometría es la de la cámara ya parada
    // de partida, el edificio entero
    await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(600,-1e5,c.zMin)})()"); await esperaF(1200); await pinta();
    await prueba("v622: una sola cámara: las aristas de todas las salas van al mismo punto (el centro de la pantalla) y cada sala enseña la pared, el techo o el suelo que le toca", async () => {
      const g = await ev(GEO), cx = g.vw / 2, cy = g.vh / 2, mal = [];
      for (const s of g.salas) {
        // la recta de la esquina de la boca a la del fondo pasa por el ojo: dos esquinas opuestas
        for (const [fx, fy, bx, by, q] of [[s.x0, s.y0, s.bx0, s.by0, "arriba-izq"], [s.x1, s.y1, s.bx1, s.by1, "abajo-der"]]) {
          const dx = bx - fx, dy = by - fy, L = Math.hypot(dx, dy); if (L < .05) { mal.push(`${s.id} ${q}: sin hondura`); continue; }
          const dist = Math.abs(dx * (cy - fy) - dy * (cx - fx)) / L; if (dist > 1.5) mal.push(`${s.id} ${q}: la arista pasa a ${dist.toFixed(1)} px del ojo`);
        }
        // a la izquierda del ojo se ve la pared izquierda (más ancha que la derecha), a la derecha al revés; arriba, el techo; abajo, el suelo
        const izq = s.bx0 - s.x0, der = s.x1 - s.bx1, techo = s.by0 - s.y0, suelo = s.y1 - s.by1, mx = (s.x0 + s.x1) / 2, my = (s.y0 + s.y1) / 2;
        if (mx < cx - 40 && !(izq > der + 1)) mal.push(`${s.id} (a la izquierda del ojo): pared izq ${izq.toFixed(1)} px, der ${der.toFixed(1)} px`);
        if (mx > cx + 40 && !(der > izq + 1)) mal.push(`${s.id} (a la derecha del ojo): pared izq ${izq.toFixed(1)} px, der ${der.toFixed(1)} px`);
        if (my < cy - 40 && !(techo > suelo + 1)) mal.push(`${s.id} (encima del ojo): techo ${techo.toFixed(1)} px, suelo ${suelo.toFixed(1)} px`);
        if (my > cy + 40 && !(suelo > techo + 1)) mal.push(`${s.id} (debajo del ojo): techo ${techo.toFixed(1)} px, suelo ${suelo.toFixed(1)} px`);
      }
      igual(mal.slice(0, 6), [], "perspectiva con una cámara");
    });
    let lejos = null;
    { const g = await ev(GEO); lejos = Math.min(...g.salas.map((s) => (s.by1 - s.by0) / (s.y1 - s.y0))); }
    await prueba("v622: al acercar, la cámara se acerca de verdad: la sala se hace honda y llega a llenar la pantalla", async () => {
      const salas = (await ev(GEO)).salas, id = salas.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[salas.length - 1].id;   // la más estrecha
      await ev(`refugioVivo.enfoca(${JSON.stringify(id)})`); await hastaF("(()=>{const c=refugioVivo.camara();return Math.abs(c.cam.z-c.obj.z)<.002})()", "el zoom de cerca"); await esperaF(400); await pinta();
      const g = await ev(GEO), s = g.salas.find((x) => x.id === id), cerca = (s.by1 - s.by0) / (s.y1 - s.y0), lleno = Math.max((s.x1 - s.x0) / g.vw, (s.y1 - s.y0) / g.vh), mal = [];
      if (!(lejos > .8)) mal.push(`de lejos el fondo mide ${(lejos * 100).toFixed(0)} % de la boca (poco hondo: >80 %)`);
      if (!(cerca < .62)) mal.push(`de cerca el fondo mide ${(cerca * 100).toFixed(0)} % de la boca (debe abrirse: <62 %)`);
      if (!(lleno > .85)) mal.push(`de cerca la sala ocupa ${(lleno * 100).toFixed(0)} % de la pantalla (z ${g.z.toFixed(2)}, tope ${g.zMax.toFixed(2)})`);
      igual(mal, [], "zoom de cámara");
    });
    await prueba("v622: el Refugio pinta sin errores con la cámara de cerca y al volver al edificio entero", async () => {
      await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(600,-1e5,c.zMin)})()"); await esperaF(1500); await pinta();
      igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores");
    });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};

