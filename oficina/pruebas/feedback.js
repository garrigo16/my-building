// feedback.js - v631 (25/11, pedido: «mete un botón de feedback arriba para que puedan poner cosillas ellos también»). Quien usa
// la oficina desde otra instalación deja errores, sugerencias y cosas raras con «💬 Feedback» (barra del Refugio, junto a la
// pizarra); se guardan en ~/.oficina/feedback/ y, al pulsar «Enviar», suben SOLO esa carpeta a la rama feedback/<autor> del
// remoto origin del repo de la instalación, con git de fontanería (sin tocar el árbol de trabajo ni otras ramas).
// Tres partes: (1) la ruta del servidor con una carpeta temporal (guarda autor, fecha y versión; sin clave u origen, 403);
// (2) la subida contra un repo bare temporal; (3) clic real de ratón con Edge headless por CDP (abrir, rellenar, guardar, listado).
// Datos inventados; nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync, execFileSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
// un PNG de 1x1 de verdad
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const gitT = (cwd, ...a) => execFileSync("git", ["-C", cwd, "-c", "gc.auto=0", ...a], { windowsHide: true, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();

function estado(turno) {
  const t = Real.now(), ESTS = ["humano", "marcha", "parado", "espera_ia", "humano", "pausa"], IAS = ["Claude", "Cursor", "Coo"];
  const hilos = Array.from({ length: 6 }, (_, i) => { const est = ESTS[i], ia = IAS[i % 3];
    return { ts: "200." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: { k: "clave-de-prueba" }, turno, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}

// petición a un servidor local: { code, j }
function pide(port, { method = "GET", ruta = "/api/feedback", cabeceras = {}, cuerpo } = {}) {
  return new Promise((ok, ko) => {
    const q = http.request({ host: "127.0.0.1", port, method, path: ruta, headers: cabeceras }, (r) => { let t = ""; r.setEncoding("utf8"); r.on("data", (d) => (t += d)); r.on("end", () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ code: r.statusCode, j }); }); });
    q.on("error", ko); if (cuerpo !== undefined) q.write(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)); q.end();
  });
}

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v631: «💬 Feedback» (guardar en ~/.oficina/feedback y subir a la rama feedback/<autor>)");
  const S = require("../server.js");
  let FB = null; try { FB = require("../feedback.js"); } catch (e) {}
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "feedback-"));
  try {
    // ---------- 1. la ruta del servidor, con su HOME de pruebas ----------
    const casa0 = path.join(tmp, "casa"), dir = path.join(casa0, ".oficina", "feedback"), leeme = path.join(tmp, "LEEME.md");
    fs.mkdirSync(casa0, { recursive: true }); fs.writeFileSync(leeme, "# Oficina\n\n## v997 · algo\n- x\n\n## v998 · lo último\n- y\n");
    let cfg = { nombre: "Persona Prueba" };
    const turno0 = typeof S.verTurno === "function" ? { ...S.verTurno() } : null;
    const srv = http.createServer((q, r) => { if (typeof S.feedbackRuta !== "function") { r.writeHead(404); return r.end("{}"); } S.feedbackRuta(q, r, { dir, leeme, cfg: () => cfg, repo: path.join(tmp, "no-hay-repo") }); });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const port = srv.address().port, host = `127.0.0.1:${S.puertoOficina}`;
    const buenas = { Host: host, Origin: "http://" + host, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" };
    try {
      await prueba("v631: POST /api/feedback guarda en ~/.oficina/feedback con autor, fecha ISO, versión, tipo, texto y captura", async () => {
        const r = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "error", texto: "  El botón X no hace nada  ", captura: { tipo: "image/png", datos: PNG } } });
        igual([r.code, r.j && r.j.ok], [200, true], "respuesta");
        const ls = fs.readFileSync(path.join(dir, "feedback.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
        igual(ls.length, 1, "una línea");
        const n = ls[0];
        igual([n.autor, n.version, n.tipo, n.texto], ["Persona Prueba", "v998", "error", "El botón X no hace nada"], "campos");
        casa(n.fecha, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/, "fecha ISO"); casa(n.id, /^fb-/, "id");
        casa(n.captura, /^capturas\/fb-[\w-]+\.png$/, "captura");
        igual(fs.readFileSync(path.join(dir, n.captura)).slice(0, 4).toString("hex"), "89504e47", "la captura es el PNG");
      });
      await prueba("v631: sin clave, sin origen, con origen de fuera o sin JSON, no se guarda nada", async () => {
        const antes = fs.readFileSync(path.join(dir, "feedback.jsonl"), "utf8");
        const sinClave = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: "mala", tipo: "error", texto: "x" } });
        const { Origin, ...sinOrigenC } = buenas;
        const sinOrigen = await pide(port, { method: "POST", cabeceras: sinOrigenC, cuerpo: { k: S.CLAVE, tipo: "error", texto: "x" } });
        const fuera = await pide(port, { method: "POST", cabeceras: { ...buenas, Origin: "https://malo.example", "Sec-Fetch-Site": "cross-site" }, cuerpo: { k: S.CLAVE, tipo: "error", texto: "x" } });
        const noJson = await pide(port, { method: "POST", cabeceras: { ...buenas, "Content-Type": "text/plain" }, cuerpo: JSON.stringify({ k: S.CLAVE, tipo: "error", texto: "x" }) });
        const vacio = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "error", texto: "   " } });
        const noImg = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "error", texto: "x", captura: { tipo: "image/png", datos: Buffer.from("<svg/>").toString("base64") } } });
        const grande = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "error", texto: "x", captura: { tipo: "image/png", datos: Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(2.1 * 1024 * 1024)]).toString("base64") } } });
        const otroHost = await pide(port, { method: "POST", cabeceras: { ...buenas, Host: "malo.example" }, cuerpo: { k: S.CLAVE, tipo: "error", texto: "x" } });
        igual([sinClave.code, sinOrigen.code, fuera.code, noJson.code, vacio.code, noImg.code, grande.code >= 400, otroHost.code], [403, 403, 403, 415, 400, 400, true, 403], "códigos");
        igual(fs.readFileSync(path.join(dir, "feedback.jsonl"), "utf8"), antes, "el fichero no cambia");
      });
      await prueba("v631: el feedback no depende del turno (sin turno, en solo lectura, también se guarda)", async () => {
        if (typeof S.setTurno === "function") S.setTurno({ equipo: "este", de: "otro", mio: false, sabido: true });
        const r = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "sugerencia", texto: "Una idea sin turno" } });
        igual([r.code, r.j && r.j.ok], [200, true], "sin turno");
      });
      await prueba("v631: sin nombre configurado, vale el que se escribe en el formulario; sin ninguno, se pide", async () => {
        cfg = {};
        const sin = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "rara", texto: "Algo raro" } });
        const con = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, tipo: "rara", texto: "Algo raro", autor: "  Otra  Persona " } });
        igual([sin.code, con.code, con.j.nota.autor], [400, 200, "Otra Persona"], "autor");
        cfg = { nombre: "Persona Prueba" };
      });
      await prueba("v631: GET /api/feedback lista lo guardado (lo último primero) y dice quién eres", async () => {
        const r = await pide(port, { cabeceras: { Host: host } });
        igual([r.code, r.j.n, r.j.autor, r.j.notas[0].texto, r.j.notas[2].tipo], [200, 3, "Persona Prueba", "Algo raro", "error"], "lista");
        const fuera = await pide(port, { cabeceras: { Host: "malo.example" } });
        igual(fuera.code, 403, "Host de fuera");
      });
      await prueba("v631: «Enviar» sin repo ni remoto: se queda en local y lo dice en una línea", async () => {
        const r = await pide(port, { method: "POST", cabeceras: buenas, cuerpo: { k: S.CLAVE, enviar: true } });
        igual([r.code, r.j.ok, r.j.subido], [200, false, false], "respuesta");
        casa(r.j.linea, /local/i, "línea");
        igual(fs.readFileSync(path.join(dir, "feedback.jsonl"), "utf8").trim().split("\n").length, 3, "lo guardado sigue ahí");
      });
    } finally { srv.close(); if (turno0 && typeof S.setTurno === "function") S.setTurno(turno0); }

    // ---------- 2. la subida a feedback/<autor>, contra un repo bare temporal ----------
    await prueba("v631: «Enviar» sube SOLO la carpeta de feedback a feedback/<autor>, sin tocar otras ramas ni el árbol", async () => {
      if (!FB || typeof FB.sube !== "function") throw new Error("no hay oficina/feedback.js con sube()");
      const bare = path.join(tmp, "remoto.git"), repo = path.join(tmp, "instalacion");
      gitT(tmp, "init", "-q", "--bare", bare); gitT(tmp, "clone", "-q", bare, repo);
      gitT(repo, "config", "user.name", "Prueba"); gitT(repo, "config", "user.email", "prueba@example.invalid");
      fs.writeFileSync(path.join(repo, "a.txt"), "uno\n"); gitT(repo, "add", "a.txt"); gitT(repo, "commit", "-q", "-m", "base");
      gitT(repo, "push", "-q", "origin", "HEAD:refs/heads/main"); gitT(repo, "push", "-q", "origin", "HEAD:refs/heads/otra");
      fs.writeFileSync(path.join(repo, "a.txt"), "cambio sin commit\n"); fs.writeFileSync(path.join(repo, "nuevo.txt"), "suelto\n");
      const ramasRemoto = () => gitT(bare, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads").split("\n").filter((l) => !/feedback\//.test(l));
      const antes = { remoto: ramasRemoto(), locales: gitT(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads"), head: gitT(repo, "rev-parse", "HEAD"), status: gitT(repo, "status", "--porcelain"), idx: gitT(repo, "diff", "--cached", "--name-status") };
      const r = await FB.sube({ repo, dir, autor: "Persona Prueba" });
      igual([r.ok, r.subido, r.rama], [true, true, "feedback/personaprueba"], "subido: " + r.linea);
      const enRama = gitT(bare, "ls-tree", "-r", "--name-only", "refs/heads/feedback/personaprueba").split("\n");
      igual(enRama.includes("feedback.jsonl") && enRama.some((f) => /^capturas\/fb-.*\.png$/.test(f)) && enRama.every((f) => f === "feedback.jsonl" || f.startsWith("capturas/")), true, "solo la carpeta de feedback: " + enRama.join(", "));
      igual(gitT(bare, "show", "refs/heads/feedback/personaprueba:feedback.jsonl").trim().split("\n").length, 3, "las tres notas");
      igual({ remoto: ramasRemoto(), locales: gitT(repo, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads"), head: gitT(repo, "rev-parse", "HEAD"), status: gitT(repo, "status", "--porcelain"), idx: gitT(repo, "diff", "--cached", "--name-status") }, antes, "otras ramas, HEAD, índice y árbol iguales");
      igual(fs.readFileSync(path.join(repo, "a.txt"), "utf8"), "cambio sin commit\n", "el cambio sin commit sigue");
      // una nota más: va encima (con padre), y sin cambios no sube otra vez
      fs.appendFileSync(path.join(dir, "feedback.jsonl"), JSON.stringify({ id: "fb-x", autor: "Persona Prueba", fecha: new Date(Real.now()).toISOString(), version: "v998", tipo: "error", texto: "otra", captura: null }) + "\n");
      const r2 = await FB.sube({ repo, dir, autor: "Persona Prueba" });
      igual([r2.ok, gitT(bare, "rev-list", "--count", "refs/heads/feedback/personaprueba")], [true, "2"], "segunda subida encima");
      const r3 = await FB.sube({ repo, dir, autor: "Persona Prueba" });
      igual([r3.ok, gitT(bare, "rev-list", "--count", "refs/heads/feedback/personaprueba")], [true, "2"], "sin cambios, no hay commit nuevo");
      // sin remoto: se queda en local, una línea, nada roto
      const solo = path.join(tmp, "sin-remoto"); gitT(tmp, "init", "-q", solo);
      const r4 = await FB.sube({ repo: solo, dir, autor: "Persona Prueba" });
      igual([r4.ok, r4.subido], [false, false], "sin remoto"); casa(r4.linea, /local/i, "línea sin remoto");
      // remoto que no contesta (push que falla)
      gitT(solo, "remote", "add", "origin", path.join(tmp, "no-existe.git"));
      const r5 = await FB.sube({ repo: solo, dir, autor: "Persona Prueba" });
      igual([r5.ok, r5.subido], [false, false], "push que falla"); casa(r5.linea, /local/i, "línea push fallido");
      igual(FB.ramaDe("  Eva Ruiz "), "feedback/evaruiz", "rama en minúsculas y sin espacios");
    });

    // ---------- 3. clic real en el navegador ----------
    const nav = NAVS.find((f) => fs.existsSync(f));
    if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el botón de feedback"); return; }
    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "feedback-nav-"));
    const notas = [], posts = [];
    const web = http.createServer((q, r) => {
      const u = new URL(q.url, "http://127.0.0.1");
      if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado({ equipo: "este", de: "otro", mio: false, sabido: true }))); }
      if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
      if (u.pathname === "/api/feedback") {
        const fin = (o) => { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); r.end(JSON.stringify(o)); };
        if (q.method === "GET") return fin({ ok: true, autor: "", auto: false, destino: "", n: notas.length, notas: notas.slice().reverse() });
        let t = ""; q.on("data", (d) => (t += d)); return void q.on("end", () => { const j = JSON.parse(t); posts.push(j);
          if (j.enviar) return fin({ ok: false, subido: false, linea: "Guardado en local: sin remoto." });
          const n = { id: "fb-" + notas.length, autor: j.autor, fecha: new Date(Real.now()).toISOString(), version: "v998", tipo: j.tipo, texto: j.texto, captura: j.captura ? "capturas/x.png" : null }; notas.push(n); fin({ ok: true, nota: n, n: notas.length }); });
      }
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
      const [pport, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${pport}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
      let id = 0; const pend = new Map(), errores = [];
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
      const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
      cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
      const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S2 } = await manda("Target.attachToTarget", { targetId, flatten: true });
      await manda("Page.enable", {}, S2); await manda("Runtime.enable", {}, S2); await manda("Emulation.setFocusEmulationEnabled", { enabled: true }, S2);
      const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S2); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
      const hasta = async (expr, q) => { for (let i = 0; i < 80; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
      const raton = (type, x, y, button = "none", buttons = 0) => manda("Input.dispatchMouseEvent", { type, x, y, button, buttons, clickCount: type === "mouseMoved" ? 0 : 1 }, S2);
      const tecla = async (key, code, vk) => { await manda("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }, S2); await manda("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }, S2); await espera(200); };
      const clic = async (p) => { await raton("mouseMoved", p.x, p.y); await raton("mousePressed", p.x, p.y, "left", 1); await raton("mouseReleased", p.x, p.y, "left", 0); await espera(350); };
      // el centro de un elemento, si el navegador le entrega ahí el puntero
      const centro = (sel) => ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);return e&&(e===b||b.contains(e))?{x,y}:{no:1,r:[r.left,r.top,r.width,r.height]}})()`);
      const visible = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return !!(e&&!e.hidden&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')})()`);
      await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S2); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
      await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click();verTodo(true);document.getElementById('det-torre').open=true;document.querySelector('.torre-caja')&&document.querySelector('.torre-caja').scrollIntoView({block:'start'})");
      await hasta("!!document.querySelector('#rv .rv-barra')&&refugioVivo.camara().vw>0", "el Refugio");

      await prueba("v631: la barra del Refugio tiene «💬 Feedback» junto a la pizarra y un clic real abre el formulario (en solo lectura)", async () => {
        igual(await ev("soloLectura()"), true, "la página está en solo lectura");
        igual(await ev("(()=>{const b=document.getElementById('rv-fb');return !!b&&b.previousElementSibling&&b.previousElementSibling.id==='rv-pizarra'})()"), true, "junto a «Pizarra»");
        const p = await centro("#rv-fb");
        if (!p || p.no) throw new Error("no hay botón «Feedback» visible en la barra del Refugio: " + JSON.stringify(p));
        await clic(p); await hasta("(()=>{const h=document.getElementById('fb-hoja');return !!(h&&!h.hidden)})()", "el formulario");
        igual([await visible("#fb-hoja"), await ev("document.activeElement&&document.activeElement.name"), await ev("document.getElementById('fb-hoja').getAttribute('role')")], [true, "texto", "dialog"], "abierto, con el texto enfocado");
        igual(await visible("#fb-autor-l"), true, "sin nombre configurado, se pide");
      });
      await prueba("v631: rellenar (tipo, nombre, texto y captura pegada) y «Guardar»: «Guardado ✔» a la vista y en la lista", async () => {
        await ev("localStorage.removeItem('oficina-feedback-autor')");
        const pS = await centro("#fb-hoja input[name=tipo][value=sugerencia]"); await clic(pS);
        const pN = await centro("#fb-hoja input[name=autor]"); await clic(pN); await manda("Input.insertText", { text: "Persona Prueba" }, S2);
        const pT = await centro("#fb-hoja textarea[name=texto]"); await clic(pT); await manda("Input.insertText", { text: "Estaría bien poder filtrar por proyecto" }, S2);
        // pegar una imagen con Ctrl+V (un ClipboardEvent con el fichero, como el del navegador)
        await ev(`(()=>{const b=atob(${JSON.stringify(PNG)}),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],'pegada.png',{type:'image/png'}));document.querySelector('#fb-hoja textarea').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));})()`);
        await hasta("(()=>{const i=document.getElementById('fb-cap-ver');return !!(i&&!i.hidden&&i.src.startsWith('data:image/png'))})()", "la vista previa de la captura");
        const pG = await centro("#fb-hoja .fb-guardar"); if (!pG || pG.no) throw new Error("sin botón Guardar a la vista"); await clic(pG);
        await hasta("/Guardado ✔/.test(document.getElementById('fb-estado').textContent)", "«Guardado ✔»");
        igual(await visible("#fb-estado"), true, "«Guardado ✔» a la vista");
        const p0 = posts.find((x) => !x.enviar);
        igual([p0 && p0.k, p0 && p0.tipo, p0 && p0.texto, p0 && p0.autor, !!(p0 && p0.captura && p0.captura.tipo === "image/png" && p0.captura.datos === PNG)], ["clave-de-prueba", "sugerencia", "Estaría bien poder filtrar por proyecto", "Persona Prueba", true], "lo que se envía al servidor");
        await hasta("/Tus notas de feedback \\(1\\)/.test(document.getElementById('fb-lista').textContent)", "la lista");
        casa(await ev("document.getElementById('fb-lista').textContent"), /filtrar por proyecto/, "la nota en la lista");
        igual([await ev("document.querySelector('#fb-hoja textarea').value"), await ev("localStorage.getItem('oficina-feedback-autor')")], ["", "Persona Prueba"], "texto limpio y nombre recordado");
      });
      await prueba("v631: «Enviar» dice en una línea si se queda en local; Esc cierra y el foco vuelve al botón", async () => {
        const pE = await centro("#fb-enviar"); await clic(pE);
        await hasta("/local/i.test(document.getElementById('fb-estado').textContent)", "la línea de enviar");
        await tecla("Escape", "Escape", 27);
        igual([await ev("document.getElementById('fb-hoja').hidden"), await ev("document.activeElement&&document.activeElement.id")], [true, "rv-fb"], "cerrado y foco al botón");
      });
      await prueba("v631: sin texto no se guarda (y lo dice); en el móvil, los botones miden 44 px", async () => {
        await ev("document.getElementById('rv-fb').click()"); await hasta("!document.getElementById('fb-hoja').hidden", "abierto");
        const n0 = posts.length; await ev("document.querySelector('#fb-hoja .fb-guardar').click()"); await espera(300);
        igual(posts.length, n0, "nada enviado"); casa(await ev("document.getElementById('fb-estado').textContent"), /escribe/i, "aviso");
        await manda("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true }, S2); await espera(300);
        const alto = await ev("[...document.querySelectorAll('#rv-fb,#fb-hoja button,#fb-hoja .fb-tipos label,#fb-hoja .fb-adjunta')].filter(e=>e.getClientRects().length).map(e=>Math.round(e.getBoundingClientRect().height))");
        igual(alto.length > 4 && alto.every((h) => h >= 44), true, "alturas " + JSON.stringify(alto));
        await manda("Emulation.clearDeviceMetricsOverride", {}, S2);
      });
      await prueba("v631: el botón de feedback funciona sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
    } finally {
      await cierraNav(); await espera(700);
      try { if (ws) ws.close(); } catch (e) {}
      web.closeAllConnections(); web.close();
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
      for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
    }
  } finally { for (let i = 0; i < 8; i++) { try { fs.rmSync(tmp, { recursive: true, force: true }); break; } catch (e) { await espera(250); } } }
};
