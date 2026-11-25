// zoom-suave-refugio.js - v620: Humano (24/11, con vídeo): «cuando aumento y disminuyo el zoom el cambio no es fluido, es hyper radical».
// En el vídeo (60 fps) el lienzo cambia a saltos de dos fotogramas y la sala cambia de dibujo a media rueda. En el código:
//  1) x, y y z se acercaban al destino cada una por su lado: el punto bajo el cursor se iba de lado y volvía;
//  2) el nivel de detalle (z 0,62 / 1,1 / 1,75) y la escala de las capas cambiaban a media rueda, sin fundido;
//  3) con el equipo justo (coste medio > 14 ms, que viene del reposo) se pintaba un fotograma de cada dos también durante el zoom.
// Se registra por fotograma pintado la cámara, el nivel de detalle y si va en modo cámara durante varias muescas de rueda.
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
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 620, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v620: el zoom del Refugio es continuo: anclado al cursor, sin saltos de detalle ni fotogramas saltados");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el zoom suave del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "zoom-suave-refugio-"));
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
    // de partida, z 1 en el centro del edificio; el cursor, fuera del centro (ahí es donde se ve si el punto se va de lado)
    await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(c.cam.x,c.cam.y,1)})()"); await espera(1500);
    const r = await ev("(()=>{const v=document.getElementById('rv-vista'),r=v.getBoundingClientRect(),x=r.left+r.width*.18,y=Math.min(r.top+r.height*.32,innerHeight-20),e=document.elementFromPoint(x,y);return {x,y,sx:x-r.left,sy:y-r.top,dentro:!!e&&v.contains(e)}})()");
    if (!r.dentro) throw new Error("el cursor no cae dentro de la vista (" + JSON.stringify(r) + ")");
    // por fotograma PINTADO: z, el punto de mundo bajo el cursor, nivel de detalle usado (main no lo expone: el que usaba, nivel(z)) y modo cámara.
    // Por fotograma del navegador con la cámara en marcha y sin pintar: saltado.
    await ev(`(()=>{ const Cp=window.RefugioCapas; window.__z={on:false,f:[],salt:0}; let d0=refugioVivo.motor().dibujos;
      const tick=(t)=>{ const m=refugioVivo.motor(); if(__z.on){ const c=refugioVivo.camara();
        if(m.dibujos===d0){ if(Math.abs(c.cam.z-c.obj.z)>.004) __z.salt++; }
        else __z.f.push({t,z:c.cam.z,wx:(${r.sx}-c.vw/2)/c.cam.z+c.cam.x,wy:(${r.sy}-c.vh/2)/c.cam.z+c.cam.y,lod:m.lod!==undefined?m.lod:Cp.nivel(c.cam.z),cam:m.camara}); }
        d0=m.dibujos; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
    const gesto = async (dir, n = 7) => {
      await ev("__z.on=true;__z.f=[];__z.salt=0"); await espera(120);
      for (let i = 0; i < n; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x, y: r.y, deltaX: 0, deltaY: 100 * dir }, S); await espera(60); }
      await espera(1400); const f = await ev("__z.on=false,__z.f"); f.salt = await ev("__z.salt"); return f;
    };
    const mide = (f) => { let deriva = 0, paso = 0, lodMedio = 0; const zs = f.map((x) => x.z);
      for (let i = 1; i < f.length; i++) { deriva = Math.max(deriva, Math.hypot(f[i].wx - f[0].wx, f[i].wy - f[0].wy) * f[i].z); paso = Math.max(paso, Math.abs(Math.log(f[i].z / f[i - 1].z)));
        if (f[i].lod !== f[i - 1].lod && f[i].cam && f[i - 1].cam) lodMedio++; }
      return { n: f.length, z0: zs[0], z1: zs[zs.length - 1], rango: Math.max(...zs) / Math.min(...zs), deriva, pasoPct: 100 * (Math.exp(paso) - 1), lodMedio, camara: f.some((x) => x.cam), salt: f.salt }; };

    await prueba("v620: con la rueda (dpr 2) lo que está bajo el cursor se queda bajo el cursor y la sala no cambia de detalle a media rueda", async () => {
      const malos = [];
      for (const dir of [-1, 1, -1, 1]) { const m = mide(await gesto(dir)), q = (dir < 0 ? "acercar" : "alejar") + ` z ${m.z0.toFixed(2)}→${m.z1.toFixed(2)}`;
        if (m.rango < 1.5 || !m.camara) throw new Error(`${q}: la rueda no llega a hacer zoom (rango ×${m.rango.toFixed(2)}, ${m.n} fotogramas, modo cámara ${m.camara})`);
        if (m.deriva > 2) malos.push(`${q}: el punto bajo el cursor se va ${m.deriva.toFixed(1)} px`);
        if (m.lodMedio) malos.push(`${q}: el nivel de detalle cambia ${m.lodMedio} vez/veces a media rueda (sin fundido)`);
        if (m.pasoPct > 5) malos.push(`${q}: un fotograma cambia el zoom un ${m.pasoPct.toFixed(1)} %`); }
      igual(malos, [], "zoom con rueda");
    });
    await prueba("v620: con el equipo justo (CPU ×6) el zoom no se salta fotogramas (el lienzo no va a saltos de dos)", async () => {
      await manda("Emulation.setCPUThrottlingRate", { rate: 6 }, S);
      try { await espera(1500); const malos = [];
        for (const dir of [-1, 1]) { const m = mide(await gesto(dir)); if (m.rango < 1.3) throw new Error(`la rueda no llega a hacer zoom (rango ×${m.rango.toFixed(2)})`); if (m.salt) malos.push(`${dir < 0 ? "acercar" : "alejar"}: ${m.salt} fotogramas sin pintar con la cámara en marcha`); }
        igual(malos, [], "fotogramas saltados");
      } finally { await manda("Emulation.setCPUThrottlingRate", { rate: 1 }, S); }
    });
    await prueba("v620: + y - del teclado acercan y alejan poco a poco, no de golpe", async () => {
      // v626: «poco a poco» es por fotograma de 60 Hz: con el reloj de fotogramas fijo, cada fotograma cuenta 16,7 ms aunque el equipo
      // (sin GPU) pinte a 6 fps; antes cada fotograma lento se llevaba 50 ms de zoom de una vez y la prueba fallaba sin que el zoom cambiase
      const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev); await fija();
      try {
      await ev("document.getElementById('rv-vista').focus({preventScroll:true})"); await espera(300);
      for (const [key, vk] of [["+", 187], ["-", 189]]) {
        await ev("__z.on=true;__z.f=[];__z.salt=0"); await esperaF(100);
        await manda("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: vk }, S); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode: vk }, S);
        await esperaF(1200); const f = await ev("__z.on=false,__z.f"); const m = mide(f), mov = f.filter((x, i) => i && Math.abs(x.z - f[i - 1].z) > 1e-4).length;
        if (m.rango < 1.15) throw new Error(`«${key}» no cambia el zoom (×${m.rango.toFixed(2)})`);
        if (mov < 8 || m.pasoPct > 5) throw new Error(`«${key}»: el zoom llega en ${mov} fotogramas, el mayor salto ${m.pasoPct.toFixed(1)} %`);
      }
      } finally { await fija(false); }
    });
    await prueba("v620: el Refugio pinta sin errores durante el zoom", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
