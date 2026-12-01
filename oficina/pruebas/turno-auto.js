// turno-auto.js - v634 (25/11: el portátil tenía el turno y dejó de latir a las 18:00; Humano, en casa, se quedó en solo lectura en
// el móvil con «haz doble clic en Atender desde aquí.cmd» y sin poder contestar). Dos cosas: (1) el equipo sin turno lo coge SOLO si
// el que lo tiene lleva más de 15 min sin latir, en horario laboral de Madrid (L-J 8:30-18:00, V 8:30-15:30) y con su propia escucha
// viva; (2) «Atender desde aquí» en la página (POST /api/turno) lo coge a cualquier hora. Contra un repo bare temporal con dos
// «equipos» (casa y portátil, cada uno con su HOME temporal y su clon), git de verdad; y clic real por CDP en la vista A del móvil.
// Nada sale del equipo: ni GitHub ni Slack.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync, execFileSync } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const { NAVS, sinVentana } = require("./navegadores.js");   // v648: nunca Edge (sale en Alt+Tab aunque vaya headless)
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
const gitT = (cwd, ...a) => execFileSync("git", ["-C", cwd, "-c", "gc.auto=0", ...a], { windowsHide: true, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
// hora de Madrid → ms (noviembre: UTC+1)
const MAD = (s) => Real.parse(s + "+01:00");
const MIER_12 = MAD("2026-11-25T12:00:00"), MIER_20 = MAD("2026-11-25T20:00:00"), VIER_16 = MAD("2026-11-27T16:00:00"), VIER_15 = MAD("2026-11-27T15:00:00");

function estadoPagina(turno, k) {
  const t = Real.now(), ESTS = ["humano", "marcha", "parado", "espera_ia"], IAS = ["Claude", "Cursor", "Coo"];
  const hilos = Array.from({ length: 4 }, (_, i) => { const est = ESTS[i], ia = IAS[i % 3];
    return { ts: "400." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: est, caja: est === "humano" ? "toca" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t: Real.now(), hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: { k }, turno, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 634, update: {}, rendimiento: {} };
}
function pide(port, { method = "POST", ruta = "/api/turno", cabeceras = {}, cuerpo } = {}) {
  return new Promise((ok, ko) => {
    const q = http.request({ host: "127.0.0.1", port, method, path: ruta, headers: cabeceras }, (r) => { let t = ""; r.setEncoding("utf8"); r.on("data", (d) => (t += d)); r.on("end", () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ code: r.statusCode, j }); }); });
    q.on("error", ko); if (cuerpo !== undefined) q.write(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)); q.end();
  });
}

module.exports = async ({ prueba, igual, casa: casaRe }) => {
  console.log("v634: el turno solo (otro equipo sin latir) y «Atender desde aquí» en la página");
  const S = require("../server.js");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "turno-auto-"));
  const turno0 = typeof S.verTurno === "function" ? { ...S.verTurno() } : null;
  const hay = (f) => { if (typeof S[f] !== "function") throw new Error(`no hay ${f}() en server.js (v634)`); };
  try {
    // ---------- el «GitHub» temporal y los dos equipos ----------
    const bare = path.join(tmp, "Edificio-de-IAs.git"), semilla = path.join(tmp, "semilla");
    gitT(tmp, "init", "-q", semilla); gitT(semilla, "-c", "user.name=p", "-c", "user.email=p@example.invalid", "commit", "-q", "--allow-empty", "-m", "base");
    gitT(tmp, "clone", "-q", "--bare", semilla, bare); gitT(semilla, "remote", "add", "origin", bare);
    const equipo = (nombre) => { const home = path.join(tmp, "home-" + nombre), dir = path.join(home, "relevo");
      fs.mkdirSync(path.join(home, ".config"), { recursive: true }); fs.mkdirSync(path.join(home, ".canal-logs"), { recursive: true });
      fs.writeFileSync(path.join(home, ".config", "oficina-equipo.txt"), nombre + "\r\n"); gitT(tmp, "clone", "-q", bare, dir);
      const log = path.join(home, ".canal-logs", "escucha-slack.log");
      return { nombre, home, dir, log, anotados: [], escucha: (pid, ultima) => fs.writeFileSync(log, `${new Real(MIER_12 - 3600e3).toISOString()} arranco (pid ${pid})\n${new Real(MIER_12 - 60e3).toISOString()} ${ultima}\n`) }; };
    const casa = equipo("casa"), portatil = equipo("portatil"), oficina = equipo("oficina");
    // el estado del remoto: el turno de «de» y su latido (segundos), sin nada más
    const ponRemoto = (de, latMs) => {
      for (const r of gitT(bare, "for-each-ref", "--format=%(refname)").split("\n").filter((x) => /^refs\/(tags\/turno-|latido\/)/.test(x))) gitT(bare, "update-ref", "-d", r);
      const sha = gitT(semilla, "rev-parse", "HEAD"); gitT(bare, "update-ref", "refs/tags/turno-" + de, sha);
      if (latMs) gitT(bare, "update-ref", `refs/latido/${de}-${Math.floor(latMs / 1000)}`, sha);
    };
    const turnos = () => gitT(bare, "for-each-ref", "--format=%(refname:short)", "refs/tags").split("\n").filter((x) => /^turno-/.test(x));
    const ls = (e) => gitT(e.dir, "ls-remote", "origin", "refs/tags/turno-*", "refs/latido/*");
    const vivaSi = (e) => () => S.escuchaVivaAqui(e.log, undefined, MIER_12);
    const auto = (e, ahora, o = {}) => S.turnoAuto({ equipo: e.nombre, dir: e.dir, ejecuta: S.run, anotar: (l) => e.anotados.push(l), out: ls(e), ahora, vistoDesde: ahora - 60 * 60e3, escuchaViva: vivaSi(e), cerrojo: { enCurso: false, t: 0 }, horario: S.HORARIO_AUTO, ...o });
    casa.escucha(process.pid, "turno de «portatil», no de «casa»: no escucho; lo vuelvo a mirar en 60 s");
    oficina.escucha(process.pid, "turno de «portatil», no de «oficina»: no escucho; lo vuelvo a mirar en 60 s");

    await prueba("v634: la franja del turno automático: L-J 8:30-18:00 y V 8:30-15:30, hora de Madrid", async () => {
      hay("enFranjaAuto");
      const f = (s) => S.enFranjaAuto(MAD(s), S.HORARIO_AUTO);
      igual([f("2026-11-25T08:29:00"), f("2026-11-25T08:30:00"), f("2026-11-25T17:59:00"), f("2026-11-25T18:00:00"), f("2026-11-25T20:00:00")], [false, true, true, false, false], "miércoles");
      igual([f("2026-11-27T15:29:00"), f("2026-11-27T15:30:00"), f("2026-11-27T16:00:00"), f("2026-11-28T12:00:00"), f("2026-11-29T12:00:00")], [true, false, false, false, false], "viernes, sábado y domingo");
      igual(S.enFranjaAuto(Real.parse("2026-11-25T07:45:00Z"), S.HORARIO_AUTO), true, "07:45 UTC son las 08:45 en Madrid");
      igual(S.enFranjaAuto(MAD("2026-11-28T10:00:00"), { 6: ["09:00", "13:00"] }), true, "configurable (sábado de 9 a 13)");
    });
    await prueba("v634: latido fresco del que tiene el turno → no se coge (y el remoto no cambia)", async () => {
      hay("turnoAuto"); ponRemoto("portatil", MIER_12 - 5 * 60e3);
      const r = await auto(casa, MIER_12);
      igual([r.coge, turnos()], [false, ["turno-portatil"]], "no lo coge: " + r.por);
    });
    await prueba("v634: latido viejo fuera de horario (miércoles 20:00, viernes 16:00) → no se coge", async () => {
      hay("turnoAuto");
      ponRemoto("portatil", MIER_20 - 40 * 60e3); const a = await auto(casa, MIER_20);
      ponRemoto("portatil", VIER_16 - 40 * 60e3); const b = await auto(casa, VIER_16);
      igual([a.coge, a.por, b.coge, b.por, turnos()], [false, "fuera de horario", false, "fuera de horario", ["turno-portatil"]], "fuera de horario");
    });
    await prueba("v634: latido viejo pero la escucha de AQUÍ no está viva (muerta o caída) → no se coge", async () => {
      hay("turnoAuto"); ponRemoto("portatil", VIER_15 - 40 * 60e3);
      const muerto = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { windowsHide: true, encoding: "utf8" }).stdout;
      casa.escucha(+muerto, "turno de «portatil», no de «casa»: no escucho; lo vuelvo a mirar en 60 s");
      const a = await auto(casa, VIER_15, { escuchaViva: () => S.escuchaVivaAqui(casa.log, undefined, VIER_15) });
      casa.escucha(process.pid, "cerrado (1006); reconecto en 5 s");
      fs.appendFileSync(casa.log, `${new Real(MIER_12 - 50e3).toISOString()} no abre la conexión: fetch failed; reintento en 30 s\n`);
      const b = await auto(casa, VIER_15, { escuchaViva: () => S.escuchaVivaAqui(casa.log, undefined, MIER_12) });
      casa.escucha(process.pid, "turno de «portatil», no de «casa»: no escucho; lo vuelvo a mirar en 60 s");
      igual([a.coge, a.por, b.coge, b.por, turnos()], [false, "la escucha de aquí no está viva", false, "la escucha de aquí no está viva", ["turno-portatil"]], "sin escucha viva");
    });
    await prueba("v634: el turno acaba de cambiar (este equipo lo ve hace menos de 15 min) → margen, no se coge", async () => {
      hay("turnoAuto"); ponRemoto("portatil", MIER_12 - 40 * 60e3);
      const r = await auto(casa, MIER_12, { vistoDesde: MIER_12 - 5 * 60e3 });
      igual([r.coge, turnos()], [false, ["turno-portatil"]], "margen: " + r.por);
    });
    await prueba("v634: latido viejo en horario y escucha viva → lo coge solo, como turno.sh, y lo apunta en el diario", async () => {
      hay("turnoAuto"); ponRemoto("portatil", MIER_12 - 40 * 60e3); casa.anotados.length = 0;
      const r = await auto(casa, MIER_12);
      igual([r.coge, turnos()], [true, ["turno-casa"]], "coge el turno: " + r.por);
      igual(gitT(bare, "rev-parse", "refs/tags/turno-casa"), gitT(casa.dir, "rev-parse", "HEAD"), "la etiqueta, en el HEAD de casa (como turno.sh)");
      igual(gitT(casa.dir, "tag", "-l", "turno-*"), "turno-casa", "y la etiqueta local");
      const hm = new Real(MIER_12 - 40 * 60e3).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
      igual(casa.anotados, [`turno cogido solo: «portatil» sin latir desde ${hm}`], "log de la oficina");
      const D = require("../diario.js"), d = D.nuevo("casa");   // y en el diario que viaja con el turno (v563), como aviso del día
      igual([D.apuntaLinea(d, casa.anotados[0], MIER_12), (d.dias[D.diaDe(MIER_12)].avisos || []).map((a) => a.texto)], [true, casa.anotados], "diario");
    });
    await prueba("v634: al leer el turno ganado se baja el estado del otro (como turno.sh) y se late ya", async () => {
      hay("leerTurno"); let bajas = 0; S.setTurno({ equipo: "casa", de: "portatil", mio: false, sabido: true });
      await S.leerTurno({ equipo: "casa", dir: casa.dir, ejecuta: S.run, baja: async () => { bajas++; }, anotar: () => {}, marcaTurno: null, auto: false });
      igual([S.verTurno().mio, S.verTurno().de, bajas], [true, "casa", 1], "turno de casa y estado bajado una vez");
    });
    await prueba("v634: el portátil vuelve: NO le quita el turno a casa (casa late) y se queda en solo lectura", async () => {
      hay("turnoAuto"); ponRemoto("casa", MIER_12 - 2 * 60e3);
      portatil.escucha(process.pid, "conectado");
      const r = await auto(portatil, MIER_12);
      igual([r.coge, turnos()], [false, ["turno-casa"]], "no lo coge: " + r.por);
      const r2 = await auto(portatil, MIER_12 + 60e3, { vistoDesde: MIER_12 });   // y recién visto el cambio, tampoco (margen)
      igual([r2.coge, turnos()], [false, ["turno-casa"]], "recién vuelto: " + r2.por);
    });
    await prueba("v634: nunca dos turnos: dos equipos a la vez → uno gana; y con lo leído viejo, el lease no toca nada", async () => {
      hay("turnoAuto"); hay("pasaTurno"); ponRemoto("portatil", MIER_12 - 40 * 60e3);
      const [a, b] = await Promise.all([auto(casa, MIER_12), auto(oficina, MIER_12)]);
      igual([[a.coge, b.coge].filter(Boolean).length, turnos().length], [1, 1], `uno solo (casa: ${a.por}; oficina: ${b.por}) → ${turnos()}`);
      // casa leyó con el turno del portátil; entre medias el portátil lo vuelve a coger con otro commit: el push de casa no hace nada
      ponRemoto("portatil", MIER_12 - 40 * 60e3); const viejo = ls(casa);
      gitT(semilla, "-c", "user.name=p", "-c", "user.email=p@example.invalid", "commit", "-q", "--allow-empty", "-m", "otro"); gitT(semilla, "push", "-q", "-f", "origin", "HEAD:refs/tags/turno-portatil");
      const p = await S.pasaTurno({ equipo: "casa", dir: casa.dir, ejecuta: S.run, out: viejo });
      igual([p.ok, turnos()], [false, ["turno-portatil"]], "lease: no se toca nada");
      // y el cerrojo: dos llamadas seguidas con el mismo cerrojo → un intento
      const cerrojo = { enCurso: false, t: 0 }; let pushes = 0; const ej = (c, a, o) => { if (a.includes("push")) pushes++; return S.run(c, a, o); };
      ponRemoto("portatil", MIER_12 - 40 * 60e3);
      const [c1, c2] = await Promise.all([auto(casa, MIER_12, { cerrojo, ejecuta: ej }), auto(casa, MIER_12, { cerrojo, ejecuta: ej })]);
      const t1 = turnos(); ponRemoto("portatil", MIER_12 - 40 * 60e3);
      const c3 = await auto(oficina, MIER_12 + 60e3, { cerrojo });   // a los 10 min del intento anterior, no se repite
      igual([[c1.coge, c2.coge].filter(Boolean).length, pushes, t1, c3.por, turnos()], [1, 1, ["turno-casa"], "cerrojo", ["turno-portatil"]], "cerrojo");
    });

    // ---------- POST /api/turno ----------
    const hostAntes = new Set(S.HOSTS);
    const srv = http.createServer((q, r) => { if (typeof S.turnoRuta !== "function") { r.writeHead(404); return r.end("{}"); } S.turnoRuta(q, r, { equipo: "casa", dir: casa.dir, anotar: () => {}, leer: () => S.leerTurno({ equipo: "casa", dir: casa.dir, ejecuta: S.run, baja: async () => {}, anotar: () => {}, marcaTurno: null, auto: false }) }); });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    try {
      const host = `127.0.0.1:${S.puertoOficina}`, buenas = { Host: host, Origin: "http://" + host, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" };
      await prueba("v634: POST /api/turno sin clave, con otro origen o sin JSON → 403/415 y el turno no se mueve", async () => {
        ponRemoto("portatil", MIER_12 - 2 * 60e3);
        const sin = await pide(srv.address().port, { cabeceras: buenas, cuerpo: {} });
        const mala = await pide(srv.address().port, { cabeceras: buenas, cuerpo: { k: "mala" } });
        const fuera = await pide(srv.address().port, { cabeceras: { ...buenas, Origin: "https://malo.example", "Sec-Fetch-Site": "cross-site" }, cuerpo: { k: S.CLAVE } });
        const otroHost = await pide(srv.address().port, { cabeceras: { ...buenas, Host: "malo.example" }, cuerpo: { k: S.CLAVE } });
        const noJson = await pide(srv.address().port, { cabeceras: { ...buenas, "Content-Type": "text/plain" }, cuerpo: JSON.stringify({ k: S.CLAVE }) });
        igual([sin.code, mala.code, fuera.code, otroHost.code, noJson.code, turnos()], [403, 403, 403, 403, 415, ["turno-portatil"]], "defensas");
      });
      await prueba("v634: POST /api/turno con clave → «Hecho: el turno es de casa» en una línea (a cualquier hora, aunque el otro lata)", async () => {
        ponRemoto("portatil", MIER_12 - 2 * 60e3);
        const r = await pide(srv.address().port, { cabeceras: buenas, cuerpo: { k: S.CLAVE } });
        igual([r.code, r.j && r.j.ok, r.j && r.j.linea, turnos(), S.verTurno().mio], [200, true, "Hecho: el turno es de casa", ["turno-casa"], true], "cogido");
      });
    } finally { srv.close(); }

    // ---------- el botón, con clic real en la vista A del móvil ----------
    const nav = NAVS.find((f) => fs.existsSync(f));
    if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el botón «Atender desde aquí»"); return; }
    ponRemoto("portatil", MIER_12 - 2 * 60e3);
    if (typeof S.setTurno === "function") S.setTurno({ equipo: "casa", de: "portatil", mio: false, sabido: true });
    const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "turno-auto-nav-"));
    let posts = 0;
    const web = http.createServer((q, r) => {
      const u = new URL(q.url, "http://127.0.0.1");
      if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estadoPagina({ ...S.verTurno() }, S.CLAVE))); }
      if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
      if (u.pathname === "/api/turno") { posts++; if (typeof S.turnoRuta !== "function") { r.writeHead(404, { "Content-Type": "application/json" }); return r.end(JSON.stringify({ ok: false, linea: "no hay /api/turno" })); }
        return S.turnoRuta(q, r, { equipo: "casa", dir: casa.dir, anotar: () => {}, leer: () => S.leerTurno({ equipo: "casa", dir: casa.dir, ejecuta: S.run, baja: async () => {}, anotar: () => {}, marcaTurno: null, auto: false }) }); }
      if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
      const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
      fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : f.endsWith(".png") ? "image/png" : "application/octet-stream" }); r.end(b); });
    });
    await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
    S.HOSTS.add(`127.0.0.1:${web.address().port}`);   // la página la sirve este puerto: para la ruta, es la oficina local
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
      await manda("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true }, S2); await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S2);
      const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S2); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
      const hasta = async (expr, q, n = 120) => { for (let i = 0; i < n; i++) { if (await ev(expr).catch(() => false)) return; await espera(100); } throw new Error("no llega: " + q); };
      const centro = (sel) => ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b||b.hidden||!b.getClientRects().length)return null;const r=b.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);return e&&(e===b||b.contains(e))?{x,y}:{no:1,r:[r.left,r.top,r.width,r.height],tapa:e&&(e.id||e.className)}})()`);
      const toque = async (p) => { await manda("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] }, S2); await espera(60); await manda("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, S2); await espera(300); };
      await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/?movil=a` }, S2);
      await hasta("!!(typeof J!=='undefined'&&J&&window.mvVistas&&mvVistas.modo==='a'&&mvVistas.listo())", "la vista A del móvil con el Refugio", 200);

      await prueba("v634: en solo lectura, la vista A del móvil enseña «Atender desde aquí» (a la vista y tocable); la franja también lo lleva", async () => {
        igual(await ev("soloLectura()"), true, "la página está en solo lectura");
        await hasta("!!document.getElementById('mv-turno')&&!document.getElementById('mv-turno').hidden", "el botón del móvil");
        const p = await centro("#mv-turno"); if (!p || p.no) throw new Error("«Atender desde aquí» no está a la vista en la vista A: " + JSON.stringify(p));
        igual(await ev("document.getElementById('mv-turno').textContent.trim()"), "Atender desde aquí", "texto");
        igual(await ev("!!document.querySelector('#solo-lectura [data-atender-aqui]')"), true, "en la franja de solo lectura");
      });
      await prueba("v634: un toque real en «Atender desde aquí» coge el turno: «Hecho: el turno es de casa» y el botón desaparece", async () => {
        const p = await centro("#mv-turno"); if (!p || p.no) throw new Error("sin botón a la vista");
        await toque(p);
        await hasta("window.__turnoLinea!==undefined", "la respuesta del servidor", 200);
        igual([posts, await ev("window.__turnoLinea"), turnos()], [1, "Hecho: el turno es de casa", ["turno-casa"]], "cogido");
        await hasta("!soloLectura()&&document.getElementById('mv-turno').hidden", "el botón fuera", 100);
        igual([await ev("soloLectura()"), await ev("document.getElementById('mv-turno').hidden"), await ev("!!document.getElementById('solo-lectura')")], [false, true, false], "sin solo lectura ni botón");
      });
      await prueba("v634: sin errores en la página", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
    } finally {
      await cierraNav(); await espera(700);
      try { if (ws) ws.close(); } catch (e) {}
      web.closeAllConnections(); web.close();
      S.HOSTS.clear(); for (const h of hostAntes) S.HOSTS.add(h);
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
      for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
    }
  } finally {
    if (turno0 && typeof S.setTurno === "function") S.setTurno(turno0);
    if (typeof S.sinLatido === "function") S.sinLatido();
    for (let i = 0; i < 8; i++) { try { fs.rmSync(tmp, { recursive: true, force: true }); break; } catch (e) { await espera(250); } }
  }
};
