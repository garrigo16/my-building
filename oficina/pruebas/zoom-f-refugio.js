// zoom-f-refugio.js - v616: dos fallos que veía Humano en el Refugio nuevo.
// 1) «Parpadeos raros cada vez que me aproximo o me encojo»: al acabar cada zoom (rueda o pellizco) el modo cámara (v609) fotografiaba
//    el lienzo para el fundido DESPUÉS de pintarlo de color roca liso; el primer fotograma tras el gesto salía casi vacío y se fundía.
//    Se graba una miniatura del lienzo por fotograma durante un zoom de entrada y salida y se mira que ninguna salga lisa.
// 2) «La pantalla completa con F se ve el antiguo»: F abría el modo TV de index.html, que pasa al Refugio Clásico.
//    Con el diseño Nuevo, F (y «Modo TV» del buscador) abren la pantalla completa del Refugio nuevo; con Clásico, como antes.
// Antes: rojo. Después: verde. Edge headless por CDP, perfil temporal y datos inventados; sin Edge ni Chrome, avisa y no cuenta.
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
  console.log("v616: el Refugio no parpadea al acabar el zoom y F abre su pantalla completa");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el zoom ni la tecla F del Refugio"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "zoom-f-refugio-"));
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
    const tecla = async (key, code, vk) => { await manda("Input.dispatchKeyEvent", { type: "keyDown", key, code, text: key.length === 1 ? key : undefined, windowsVirtualKeyCode: vk }, S); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }, S); await espera(300); };
    const abre = async () => {
      await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
      await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView()");
    };
    const modo = "({tv:document.body.classList.contains('tv'),lleno:document.body.classList.contains('rv-lleno'),vivo:refugioVivo.motor().vivo,clasico:!!document.querySelector('#torre .corte')})";
    await abre(); await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha");
    const { esperaF } = require("./refugio-reloj.js").reloj(ev);   // v626: el zoom de v616 se mide en fotogramas (equipos sin GPU)

    await prueba("v616: al acabar un zoom con la rueda el Refugio no da ningún fotograma vacío (el fundido parte del último fotograma)", async () => {
      // una miniatura del lienzo por fotograma, después del dibujo: lo que se ve
      await ev(`(()=>{ const W=160,H=100,sc=document.createElement('canvas'); sc.width=W; sc.height=H; const q=sc.getContext('2d',{willReadFrequently:true}), L=document.getElementById('rv-lienzo');
        window.__fr={on:false,f:[]}; const tick=()=>{ if(__fr.on){ q.drawImage(L,0,0,W,H); const d=q.getImageData(0,0,W,H).data; let s=0,gx=0,p=-1; for(let i=0,j=0;i<d.length;i+=4,j++){ const v=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8; s+=v; if(j%W) gx+=Math.abs(v-p); p=v; }
          __fr.f.push({luz:s/(W*H),nitidez:gx/(W*H),cam:refugioVivo.motor().camara}); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
      // la rueda tiene que caer DENTRO de la vista: se centra en la ventana y se mira que el punto sea suyo (si no, la rueda mueve la página)
      await ev("document.getElementById('rv-vista').scrollIntoView({block:'center'})"); await espera(400); await ev("refugioVivo.relojFijo(1000/60)");
      const r = await ev("(()=>{const v=document.getElementById('rv-vista'),r=v.getBoundingClientRect(),x=r.left+r.width/2,y=Math.min(r.top+r.height/2,innerHeight-20),e=document.elementFromPoint(x,y);return {x,y,dentro:!!e&&v.contains(e)}})()");
      if (!r.dentro) throw new Error("el centro de la vista no está en la ventana (" + JSON.stringify(r) + ")");
      await esperaF(800); await ev("__fr.on=true"); await esperaF(200);
      for (const dy of [-120, 120]) { for (let i = 0; i < 10; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x, y: r.y, deltaX: 0, deltaY: dy }, S); await esperaF(35); } await esperaF(1800); }
      const f = await ev("__fr.on=false,refugioVivo.relojFijo(0),__fr.f");
      const salidas = f.map((x, i) => i && f[i - 1].cam && !x.cam ? i : -1).filter((i) => i > 0);
      if (!salidas.length) throw new Error("el zoom no llega a pasar por el modo cámara (" + f.length + " fotogramas)");
      const peor = f.reduce((m, x, i) => (x.nitidez < f[m].nitidez ? i : m), 0);
      if (!(f[peor].nitidez >= 1)) throw new Error(`fotograma ${peor} de ${f.length} casi liso (nitidez ${f[peor].nitidez.toFixed(2)}, luz ${f[peor - 1] ? f[peor - 1].luz.toFixed(1) : "?"}→${f[peor].luz.toFixed(1)}); salidas del modo cámara en ${salidas.join(", ")}`);
      for (const i of salidas) { const caida = f[i - 1].luz - f[i].luz; if (caida > 6) throw new Error(`al salir del modo cámara (fotograma ${i}) la luz cae de golpe ${caida.toFixed(1)}`); }
    });
    await prueba("v616: con el diseño Nuevo, F abre y cierra la pantalla completa del Refugio nuevo, no el modo TV clásico", async () => {
      await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()");
      await tecla("f", "KeyF", 70); igual(await ev(modo), { tv: false, lleno: true, vivo: true, clasico: false }, "tras F");
      await tecla("f", "KeyF", 70); igual(await ev(modo), { tv: false, lleno: false, vivo: true, clasico: false }, "tras otra F");
      await ev("ACCIONES.find(a=>/^Modo TV/.test(a.t)).f()"); await espera(300); igual(await ev(modo), { tv: false, lleno: true, vivo: true, clasico: false }, "buscador: Modo TV");
      await tecla("Escape", "Escape", 27); igual(await ev(modo), { tv: false, lleno: false, vivo: true, clasico: false }, "Esc sale");
    });
    await prueba("v616: con el diseño Clásico, F sigue abriendo el modo TV de siempre", async () => {
      await ev("localStorage.setItem('oficina-refugio-clasico','1')"); await abre(); await hasta("!!document.querySelector('#torre .corte')", "el corte clásico");
      await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()");
      await tecla("f", "KeyF", 70); const m = await ev(modo); igual([m.tv, m.lleno, m.vivo], [true, false, false], "tras F en Clásico");
      await ev("modoTV(false);localStorage.removeItem('oficina-refugio-clasico')");
    });
    // v620 (Humano, con v619 en su pantalla: «la pantalla completa dándole a F sigue saliendo oficina antigua»): v616 solo valía con el
    // Refugio a la vista. Desde la portada (que lo esconde sin «Ver todo lo demás») F dejaba la pantalla en negro; plegado, solo su
    // cabecera; con ?tv=1 en la dirección se cargaba el modo TV de index.html, que es el Clásico.
    await prueba("v620: con el diseño Nuevo, F y «Modo TV» abren el Refugio nuevo desde cualquier vista (portada, plegado, hilo abierto, ?tv=1)", async () => {
      const ir = async (q = "") => { await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/${q}` }, S); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página"); await espera(400); };
      const ve = "(()=>{ const v=document.getElementById('rv-vista'), r=v.getBoundingClientRect(); return {tv:document.body.classList.contains('tv'),lleno:document.body.classList.contains('rv-lleno'),clasico:!!document.querySelector('#torre .corte'),ve:r.width>innerWidth*.9&&r.height>innerHeight*.6&&!!document.elementFromPoint(innerWidth/2,innerHeight/2)&&v.contains(document.elementFromPoint(innerWidth/2,innerHeight/2))}; })()";
      const NUEVO = { tv: false, lleno: true, clasico: false, ve: true }, sin = async () => { await ev("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()"); };
      const malos = [], mira = async (q, esp) => { const m = await ev(ve); if (JSON.stringify(m) !== JSON.stringify(esp)) malos.push(`${q}: ${JSON.stringify(m)}`); };
      await ir(); await ev("verTodo(false)"); await sin(); await tecla("f", "KeyF", 70); await mira("portada, F", NUEVO);
      await tecla("f", "KeyF", 70); igual((await ev(ve)).lleno, false, "portada, otra F sale");
      await ir(); await ev("verTodo(false)"); await ev("ACCIONES.find(a=>/^Modo TV/.test(a.t)).f()"); await espera(400); await mira("portada, buscador «Modo TV»", NUEVO);
      await ir(); await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=false"); await sin(); await tecla("f", "KeyF", 70); await mira("Refugio plegado, F", NUEVO);
      await tecla("f", "KeyF", 70); igual(await ev("document.getElementById('det-torre').open"), false, "al salir vuelve a quedar plegado");
      await ir(); await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;abrir('100.1')"); await hasta("document.activeElement&&document.activeElement.id==='p-txt'", "el foco en el cuadro de escribir del hilo");   // v626: abrir() lo enfoca a los 250 ms; sin GPU tardaba más de 500
      await tecla("f", "KeyF", 70); igual((await ev(ve)).lleno, false, "hilo abierto escribiendo: F es una letra");
      await sin(); await tecla("f", "KeyF", 70); const h = await ev(ve); if (!h.lleno || h.tv || h.clasico) malos.push("hilo abierto sin escribir, F: " + JSON.stringify(h));
      await ir("?tv=1"); await espera(900); await mira("dirección con ?tv=1", NUEVO);
      igual(malos, [], "F / Modo TV con el diseño Nuevo");
    });
    await prueba("v616: el Refugio pinta sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally {
    await cierraNav(); await espera(700);
    try { if (ws) ws.close(); } catch (e) {}
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
