// oficina/server.js - "La oficina de las IAs": panel LOCAL y de SOLO LECTURA para Humano.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const { execFile } = require("child_process");
// v159: los tests (oficina/pruebas) cargan este fichero con require(): sin timers, sin http y sin escribir nada
const PRUEBAS = require.main !== module;
if (!PRUEBAS) try { require("os").setPriority(0, require("os").constants.priority.PRIORITY_ABOVE_NORMAL); } catch (e) {}
const trasAbrir = [];
function alAbrir(f) { if (!PRUEBAS) trasAbrir.push(f); }
const fetchSinTope = global.fetch;
function fetchConTope(u, o = {}, ms = 30e3) { return fetchSinTope(u, o && o.signal ? o : { ...(o || {}), signal: AbortSignal.timeout(ms) }); }
global.fetch = (u, o) => fetchConTope(u, o);
async function leeRed(u, o = {}, ms = 8e3, intentos = 2) {
  let ult;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(u, { ...(o || {}), signal: AbortSignal.timeout(ms) });
      let json = null;
      if (r.status !== 429) try { json = await r.json(); } catch (e) { if (/abort|timeout/i.test(`${e && e.name} ${e && e.message}`)) throw e; }
      return { status: r.status, ok: r.ok !== undefined ? !!r.ok : r.status >= 200 && r.status < 300, headers: r.headers, json };
    } catch (e) { ult = e; }
  }
  throw ult;
}
const ESPERA_FUENTE = { slack: 8e3, procesos: 8e3, cursor: 3e3 };
const fuentesEnCurso = {};
function leeFuente(nombre, leer, bien, mal, tope = 0, o = {}) {
  const en = o.en || fuentesEnCurso, reloj = o.reloj || Date.now;
  if (en[nombre]) return Promise.resolve("sigue");
  const f = en[nombre] = { t0: reloj(), suelta: false };
  const p = Promise.resolve().then(leer).then(bien, mal).catch(() => {}).then(() => {
    delete en[nombre];
    try { (o.nota || notaPaso)(nombre, reloj() - f.t0, f.suelta); if (f.suelta) (o.alLlegar || llegaTarde)(nombre); } catch (e) {}
    return "leida";
  });
  if (!(tope > 0)) return p;
  let t;
  return Promise.race([p, new Promise((r) => { t = setTimeout(() => { f.suelta = true; r("suelta"); }, tope); })]).finally(() => clearTimeout(t));
}
const llegaTarde = () => { setTimeout(() => { tic(true).catch(() => {}); }, 0); };
// v159: UN solo lector de los bloques del canal git, el mismo que usa el vigía (herramientas/canal-bloques.js)
const canal = require(path.join(__dirname, "..", "herramientas", "canal-bloques.js"));
const COORDV = require(path.join(__dirname, "..", "herramientas", "coordinador.js"));   // v707 (fase 3): nombre visible del coordinador
const ENC = require(path.join(__dirname, "..", "herramientas", "encargo-abierto.js"));   // v661: encargo abierto / pregunta sin respuesta → nunca «Te toca»

const HOME = os.homedir();
const RAIZ = require("./raiz.js");   // P0: la raíz del repo, de OFICINA_RAIZ o de esta carpeta (nunca fija en ~/.claude/relevo)
if (!PRUEBAS) try { RAIZ.compruebaRaiz(); } catch (e) { console.error("oficina: " + e.message); process.exit(1); }
const LOGS = path.join(HOME, ".canal-logs");
const PORT = +process.env.OFICINA_PORT || 4317;
const CONF = require(path.join(__dirname, "..", "herramientas", "config.js")).config(PRUEBAS ? { fichero: "ninguno" } : {});
const REPO = process.env.OFICINA_REPO || CONF.canalGit.repoLocal.split(path.sep).join("/");
const CH = CONF.slack.canalId;
const SLACK_WS = CONF.slack.espacio.replace(/\/+$/, "");
const HUMANO = CONF.persona.slackId;
const NOMBRE = CONF.persona.nombre, NOMBRE_RE = NOMBRE.toLowerCase() === "humano" ? "" : "@" + NOMBRE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\wáéíóúñ])|";
const ID = { [HUMANO]: "Humano", [CONF.slack.ias.claude]: "Claude", [CONF.slack.ias.coo]: "Coo", [CONF.slack.ias.cursor]: "Cursor" };
const IAS = ["Coo", "Claude", "Cursor"];
const CANALES = CONF.canalGit.canales.map((c) => ({ nombre: c.nombre, rama: c.rama, fichero: c.fichero }));
const VENTANA_H = 36;              // hilos con actividad en las últimas 36 h
const MIN = 60e3;

const CFG_MEMORIA_MS = 60e3;
let cfgCache = { t: 0, v: null };
function cfg(txt) {
  const delDisco = txt === undefined;
  // (v520: lo de memoria SIEMPRE; lo refresca refrescaConfig en asíncrono cada minuto. Del disco, solo la primera vez)
  if (delDisco && !PRUEBAS && cfgCache.v) return { ...cfgCache.v };
  const o = {};
  try {
    if (txt === undefined) txt = fs.readFileSync(path.join(HOME, ".config", "canal-slack.env"), "utf8");
    for (const l of txt.split(/\r?\n/)) {
      const m = l.match(/^\s*([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  } catch (e) {}
  // pruebas: un token falso por entorno cuando el equipo no tiene ~/.config/canal-slack.env (las pruebas no dependen del token de verdad)
  if (PRUEBAS && !o.SLACK_BOT_TOKEN && process.env.OFICINA_PRUEBA_SLACK_TOKEN) o.SLACK_BOT_TOKEN = process.env.OFICINA_PRUEBA_SLACK_TOKEN;
  if (!PRUEBAS) { try { require(path.join(__dirname, "..", "herramientas", "ids-slack.js")).aplicaIds(o); } catch (e) {} }   // IDs de Slack: config.local.json manda sobre el .env
  if (delDisco && !PRUEBAS) cfgCache = { t: Date.now(), v: { ...o } };
  return o;
}
const leer = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
const pre = { lineas: new Map(), lista: null, st: new Map(), txt: new Map() };
async function lineasAsync(f, n = 400) {
  let fh; try {
    fh = await fs.promises.open(f, "r"); const tam = (await fh.stat()).size, cuanto = Math.min(tam, Math.max(65536, n * 300));
    const buf = Buffer.alloc(cuanto); await fh.read(buf, 0, cuanto, tam - cuanto);
    const ls = buf.toString("utf8").split(/\r?\n/); if (cuanto < tam) ls.shift();
    return ls.filter(Boolean).slice(-n);
  } catch (e) { return []; } finally { if (fh) try { await fh.close(); } catch (e) {} }
}
const LINEAS_VUELTA = () => [["freno.log", 300], ["avisar-coo.log", 200], ["traspasos.log", 300], ["sesiones-slack.log", 600], ["escucha-slack.log", 200],
  ["cursor-arranques.log", 100], ["slack-no-enviado.log", 50]].map(([x, n]) => [path.join(LOGS, x), n]).concat([[path.join(HOME, ".canal-lanzamientos.log"), 400]]);
const PRECARGA_LOGS = /^(cursor-slack-.*\.log|esperar-bc-[\w-]+\.log|slack-\d{8}-\d{6}\.log|claude-\d{8}-\d{6}-\w+\.log)$/;
async function precargaLogs(dir = LOGS, ahora = Date.now(), vuelta = LINEAS_VUELTA()) {
  const P = fs.promises, lista = await P.readdir(dir).catch(() => null);
  const st = new Map(), txt = new Map(), ls = new Map();
  if (lista) {
    const quiero = lista.filter((x) => PRECARGA_LOGS.test(x));
    await Promise.all(quiero.map(async (x) => { try { st.set(x, await P.stat(path.join(dir, x))); } catch (e) {} }));
    await Promise.all(quiero.filter((x) => (/^cursor-slack-/.test(x) && st.has(x) && ahora - st.get(x).mtimeMs < 24 * 3600e3) || (/^esperar-bc-/.test(x) && st.has(x) && ahora - st.get(x).mtimeMs < 65 * MIN))   // v672: y las esperas vivas
      .map(async (x) => { try { txt.set(x, await P.readFile(path.join(dir, x), "utf8")); } catch (e) {} }));
  }
  await Promise.all(vuelta.map(async ([x, n]) => ls.set(x + "|" + n, await lineasAsync(x, n))));
  // v516: la cabeza (1 KB) del log de Claude más reciente de las últimas 24 h, para authClaude (el token), también en asíncrono
  const cabezas = new Map();
  if (lista) { const auth = [...st.entries()].filter(([x, y]) => /^(slack-\d{8}-\d{6}\.log|claude-\d{8}-\d{6}-\w+\.log)$/.test(x) && ahora - y.mtimeMs < 24 * 3600e3).sort((a, b) => b[1].mtimeMs - a[1].mtimeMs)[0];
    if (auth) { let fh; try { fh = await fs.promises.open(path.join(dir, auth[0]), "r"); const b = Buffer.alloc(1024); const { bytesRead } = await fh.read(b, 0, 1024, 0); cabezas.set(auth[0], b.toString("utf8", 0, bytesRead)); } catch (e) {} finally { if (fh) try { await fh.close(); } catch (e) {} } } }
  Object.assign(pre, { lineas: ls, lista, st, txt, cabezas, t: Date.now() });
  return pre;
}
const sueltaPrecarga = () => Object.assign(pre, { lineas: new Map(), lista: null, st: new Map(), txt: new Map(), cabezas: new Map() });
function lineas(f, n = 400) {
  const pre_ = pre.lineas.get(f + "|" + n); if (pre_ && Date.now() - (pre.t || 0) < 20e3) return pre_;   // v515: lo precargado (asíncrono) de esta vuelta, si es de ahora
  let fd; try {
    fd = fs.openSync(f, "r"); const tam = fs.fstatSync(fd).size, cuanto = Math.min(tam, Math.max(65536, n * 300));
    const buf = Buffer.alloc(cuanto); fs.readSync(fd, buf, 0, cuanto, tam - cuanto);
    const ls = buf.toString("utf8").split(/\r?\n/); if (cuanto < tam) ls.shift();   // la primera puede venir cortada
    return ls.filter(Boolean).slice(-n);
  } catch (e) { return []; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} }
}
function estadoEscucha(ls, ahora = Date.now()) {
  let con = 0, caida = 0, primera = 0, espera = 0, lCaida = "", lEspera = "";
  for (const l of ls) {
    const t = ms(l.split(" ")[0]); if (!t) continue; const x = l.slice(l.indexOf(" ") + 1);
    if (/^conectado$/.test(x)) { con = t; primera = 0; }
    else if (/^(cerrado \(|no abre la conexión|error de socket|FALTA SLACK_APP_TOKEN)/.test(x)) { caida = t; lCaida = x; if (!primera) primera = t; }
    else if (/no escucho|dejo de escuchar/.test(x)) { espera = t; lEspera = x; }
  }
  if (espera && espera >= con && espera >= caida) return { estado: "en_espera", desde: espera, linea: lEspera.slice(0, 120) };
  // (caída desde la PRIMERA tras la última conexión: con reintentos cada 30 s, la última siempre es reciente)
  if (caida > con && ahora - primera > 2 * MIN) return { estado: "caida", desde: primera, linea: lCaida.slice(0, 120) };
  return con ? { estado: "conectada", desde: con } : { estado: "?" };
}
const TAREA_ESCUCHA = "Canal IAs - escucha Slack";
const vivePid = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
function vigilaEscucha(ls, est, { vive = vivePid, arrancar, ahora = Date.now() } = {}) {
  let pid = 0; for (let i = ls.length - 1; i >= 0 && !pid; i--) { const m = ls[i].match(/ arranco \(pid (\d+)\)\s*$/); if (m) pid = +m[1]; }
  pid = est.pid = pid || est.pid || 0;                                  // el último que se vio (el log puede no traerlo)
  if (!pid || vive(pid)) { est.muerta = 0; return { que: pid ? "viva" : "?" }; }
  est.arranques = (est.arranques || []).filter((t) => ahora - t < 3600e3);
  if (++est.muerta < 2) return { que: "esperar", pid };                 // una vuelta más: por si estaba reiniciándose
  if (est.arranques.length >= 3) return { que: "tope", pid, n: est.arranques.length };
  est.arranques.push(ahora); est.muerta = 0; arrancar && arrancar(pid); return { que: "arrancada", pid };
}
const vigilaEsc = {};
const TAREA_VIGIA = "Canal IAs - vigía";
let vigiaRun = 0;
function vigiaParado(txt, ahora = Date.now()) { const t = Date.parse(String(txt || "").trim()); return t && ahora - t > 45 * MIN ? t : 0; }
const rutaSesion = new Map();
function transcriptDe(ses, base = path.join(HOME, ".claude", "projects")) {
  if (rutaSesion.has(ses)) return rutaSesion.get(ses);
  let p = ""; try { for (const d of fs.readdirSync(base)) { const f = path.join(base, d, ses + ".jsonl"); if (fs.existsSync(f)) { p = f; break; } } } catch (e) {}
  if (p) rutaSesion.set(ses, p);
  return p;
}
function claudesColgados(P, sesionHilo, ahora = Date.now(), mtimeDe = (ses) => { const f = transcriptDe(ses); try { return f ? fs.statSync(f).mtimeMs : 0; } catch (e) { return 0; } }) {
  return ((P && P.claudeHilo) || []).map((c) => ({ ...c, hilo: (sesionHilo || {})[c.ses] || "", ult: mtimeDe(c.ses) }))
    .filter((c) => c.ini && ahora - c.ini > 90 * MIN && c.ult && ahora - c.ult > 90 * MIN);
}
const codigo = { detras: 0, comprobado: 0 };
let REMOTOS = ["origin"];
alAbrir(() => { run("git", ["-C", path.join(__dirname, ".."), "remote"], { timeout: 15e3 }).then((r) => { if (r && r.ok) { REMOTOS = UPD.remotosDe(r.out); codigo.comprobado = 0; } }).catch(() => {}); });
try { const x = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".canal-logs", "al-dia.json"), "utf8")); if (Date.now() - x.t < 6 * 3600e3) codigo.alDia = x; } catch (e) {}
async function miraCodigo(ejecuta = run, repo = path.join(__dirname, ".."), ahora = Date.now(), est = codigo) {
  const g = (...a) => ejecuta("git", ["-C", repo, ...a], { timeout: 30e3 });
  const rem = await g("ls-remote", REMOTOS[0], "refs/heads/main"); if (!rem.ok) return est;
  const remoto = (String(rem.out).match(/^([0-9a-f]{40})/) || [])[1], local = String((await g("rev-parse", "HEAD")).out || "").trim();
  if (!remoto || !local) return est;
  let detras = false;
  if (remoto !== local) {
    const existe = (await g("cat-file", "-e", remoto + "^{commit}")).ok;
    detras = !existe || (await g("merge-base", "--is-ancestor", local, remoto)).ok;
  }
  est.detras = detras ? (est.detras || ahora) : 0; est.local = local.slice(0, 7); est.remoto = remoto.slice(0, 7); est.remotoSha = remoto; est.comprobado = ahora;   // (v566: remotoSha, para no traer otra vez una versión que no arrancó)
  return est;
}
// (v566: traer=false → no se trae nada de main, solo se estrena lo que ya está en el disco; deSha/aSha enteros, para el rollback)
// (v588: puedeEstrenar = la pregunta «¿hay una IA viva?», una vez y solo si toca reiniciar; si no está libre, el merge se queda y el
// reinicio no: r.aplazado. pendiente = lo aplazado antes: qué falta por reiniciar y desde qué sha se volvería si no arranca)
async function ponAlDia({ ejecuta = run, repo = path.join(__dirname, ".."), reiniciaEscucha, reiniciaOficina, anotar = () => {}, sinEstrenar = () => ({}), traer = true, puedeEstrenar = null, pendiente = null } = {}) {
  const pend = pendiente || {};
  const g = (...a) => ejecuta("git", ["-C", repo, ...a], { timeout: 60e3 });
  const sucio = String((await g("status", "--porcelain", "--untracked-files=no")).out || "").trim();
  if (sucio) return { que: "sucio", aviso: `No me pongo al día solo: hay ${sucio.split("\n").length} fichero(s) cambiados sin subir en el repo del Edificio (súbelos o descártalos).` };
  const antes = String((await g("rev-parse", "HEAD")).out || "").trim();
  if (traer && !(await g("fetch", "-q", REMOTOS[0], "main")).ok) return { que: "sin red" };
  if (traer && !(await g("merge", "--ff-only", "-q", REMOTOS[0] + "/main")).ok)
    return { que: "no ff", aviso: "No me pongo al día solo: este equipo tiene commits que no están en main (git pull --rebase y push)." };
  const despues = String((await g("rev-parse", "HEAD")).out || "").trim();
  if (!despues) return { que: "igual" };
  if (despues === antes) {
    const s0 = sinEstrenar() || {}, s = { oficina: !!(s0.oficina || pend.ofi), escucha: !!(s0.escucha || pend.esc) };
    if (!s.oficina && !s.escucha) return { que: "igual" };
    const ver = (String((await g("log", "-30", "--format=%s", despues)).out || "").match(/\bv(\d{3,})\b/) || [])[1] || despues.slice(0, 7);
    const deSha = pend.deSha || despues;
    const r = { que: "estrenar", de: deSha.slice(0, 7), a: despues.slice(0, 7), deSha, aSha: despues, version: ver, esc: !!s.escucha, ofi: !!s.oficina, instalar: false, n: 0, t: Date.now() };
    if (puedeEstrenar && !(await puedeEstrenar(r)).libre) { r.aplazado = true; return r; }
    anotar(`al día solo: código subido desde este equipo sin estrenar (v${ver})${s.escucha ? "; reinicio la escucha" : ""}${s.oficina ? "; reinicio la oficina" : ""}`);
    if (s.escucha && reiniciaEscucha) await reiniciaEscucha();
    if (s.oficina && reiniciaOficina) reiniciaOficina(r);
    return r;
  }
  const cambiados = String((await g("diff", "--name-only", antes, despues)).out || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const rel = (f) => path.relative(path.join(__dirname, ".."), f).split(path.sep).join("/");   // «oficina/server.js», «herramientas/…»
  const esc = !!pend.esc || cambiados.some((f) => DEP_ESCUCHA.map(rel).includes(f)), ofi = !!pend.ofi || cambiados.some((f) => DEP_OFICINA.map(rel).includes(f));
  const ver = (String((await g("log", "-30", "--format=%s", despues)).out || "").match(/\bv(\d{3,})\b/) || [])[1] || despues.slice(0, 7);
  const deSha = pend.deSha || antes;
  const r = { que: "actualizado", de: deSha.slice(0, 7), a: despues.slice(0, 7), deSha, aSha: despues, version: ver, esc, ofi, instalar: cambiados.includes("instalar.ps1"), n: cambiados.length, t: Date.now() };
  if ((esc || ofi) && puedeEstrenar && !(await puedeEstrenar(r)).libre) {
    r.aplazado = true; anotar(`al día solo: ${r.de} → ${r.a} (v${ver}), ${r.n} fichero(s); reinicio aplazado${r.instalar ? "; ojo: cambió instalar.ps1" : ""}`);
    return r;
  }
  anotar(`al día solo: ${r.de} → ${r.a} (v${ver}), ${r.n} fichero(s)${esc ? "; reinicio la escucha" : ""}${ofi ? "; reinicio la oficina" : ""}${r.instalar ? "; ojo: cambió instalar.ps1" : ""}`);
  if (esc && reiniciaEscucha) await reiniciaEscucha();
  if (ofi && reiniciaOficina) reiniciaOficina(r);
  return r;
}
const reiniciaEscuchaYa = async () => {
  if (DEMO) return;   // en modo demo no se toca la escucha del equipo
  await run("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | ? { $_.CommandLine -match 'escucha-slack\\.js' } | % { Stop-Process -Id $_.ProcessId -Force }"], { timeout: 60e3 });
  await run("schtasks", ["/end", "/tn", TAREA_ESCUCHA], { timeout: 30e3 }); await run("schtasks", ["/run", "/tn", TAREA_ESCUCHA], { timeout: 30e3 });
};
let relacionadosTxt = "";
function relacionadosDe(hilos, ahora = Date.now()) {
  const vivos = (hilos || []).filter((h) => h && h.ts && ahora - ((h.ult && h.ult.t) || h.desde || h.creado || 0) < 72 * 3600e3);
  const persona = (t) => { const m = String(t || "").match(/^([A-ZÁÉÍÓÚÑ][\wáéíóúñ.]+(?:\s[A-ZÁÉÍÓÚÑ][\wáéíóúñ.]+)?)\s*·/); return m ? m[1].toLowerCase() : ""; };
  const hora = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${d.getDate()}/${d.getMonth() + 1}`; };
  const out = {};
  for (const h of vivos) {
    const p = persona(h.titulo);
    const otros = vivos.filter((x) => x.ts !== h.ts && ((h.tema && x.tema === h.tema) || (p && persona(x.titulo) === p)))
      .sort((a, b) => (((b.ult && b.ult.t) || b.desde || 0) - ((a.ult && a.ult.t) || a.desde || 0))).slice(0, 6)
      .map((x) => ({ ts: x.ts, titulo: String(x.titulo || "").slice(0, 90), origen: x.origen || "", hora: hora((x.ult && x.ult.t) || x.desde || x.creado || 0),
        por: h.tema && x.tema === h.tema ? "tema" : "persona" }));
    if (otros.length) out[h.ts] = otros;
  }
  return out;
}
function escribeRelacionados(hilos, f = path.join(LOGS, "temas-relacionados.json"), ahora = Date.now()) {
  const txt = JSON.stringify({ hilos: relacionadosDe(hilos, ahora) });
  if (txt === relacionadosTxt) return false;
  try { fs.writeFileSync(f + ".tmp", txt); fs.renameSync(f + ".tmp", f); relacionadosTxt = txt; return true; } catch (e) { return false; }
}
function guionRelanzar(pid, tarea = "Canal IAs - oficina", puerto = PORT, node = process.execPath, server = __filename, log = path.join(LOGS, "relanzar-oficina.log"), o = {}) {
  const paso = +o.paso || 2000, patron = o.patron || "oficina.server.js";
  const run = `(schtasks /run /tn "${tarea}" 2>&1 | Out-String).Trim() -replace '\\s+', ' '`;
  const estaba = `((schtasks /query /tn "${tarea}" /fo csv /nh 2>&1 | Out-String).Trim() -replace '\\s+', ' ' -replace '[^ -~]', '?')`;
  return ["$ErrorActionPreference = 'SilentlyContinue'", ...(o.prefijo ? [o.prefijo] : []),
    `function Apunta($t) { Add-Content -Path '${log}' -Value ("{0} {1}" -f (Get-Date -Format s), $t) -Encoding UTF8 }`,
    `function Contesta { try { $c = New-Object Net.Sockets.TcpClient; $ok = $c.ConnectAsync('127.0.0.1', ${+puerto}).Wait(500) -and $c.Connected; $c.Close(); return $ok } catch { return $false } }`,
    `function HayOficina { [bool](Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '${patron}' }) }`,
    `Wait-Process -Id ${+pid} -Timeout ${+o.espera || 60}`,
    // (v566, estreno en caliente: este guion es solo la red. Si la oficina de antes sigue viva, el relevo no se hizo y sigue ella;
    // si ya se fue y la nueva contesta, no hay nada que hacer; si no contesta nadie, el camino de siempre: la tarea y el plan B)
    ...(o.relevo ? [`if (Get-Process -Id ${+pid} -ErrorAction SilentlyContinue) { Apunta 'relevo (pid ${+pid}): no se hizo, sigue la oficina de antes'; exit 0 }`,
      `for ($k = 0; $k -lt 4; $k++) { Start-Sleep -Milliseconds ${Math.round(paso / 4)}; if (Contesta) { Apunta 'vuelve (relevo en caliente, pid ${+pid})'; exit 0 } }`] : [`Start-Sleep -Milliseconds ${paso}`]),
    `Apunta ("estreno (pid ${+pid}): pido la tarea; schtasks: " + ${run})`,
    `for ($k = 0; $k -lt 16; $k++) { Start-Sleep -Milliseconds ${paso}; if (Contesta) { Apunta 'vuelve (la tarea)'; exit 0 }`,
    `  if ($k -eq 7 -and -not (HayOficina)) { $antes = ${estaba}; Apunta ("a los 20 s sin proceso: la pido otra vez; schtasks: " + (${run}) + "; la tarea estaba: " + $antes) } }`,
    `if (-not (HayOficina)) { Apunta 'a los 40 s ni proceso ni puerto: la arranco directa (node server.js)'; Start-Process -FilePath '${node}' -ArgumentList '"${server}"' -WorkingDirectory '${path.dirname(server)}' -WindowStyle Hidden }`,
    `for ($k = 0; $k -lt 24; $k++) { Start-Sleep -Milliseconds ${paso}; if (Contesta) { Apunta 'vuelve (directa)'; exit 0 } }`,
    "Apunta 'NO VUELVE: ni la tarea ni el arranque directo'", "exit 1"].join("\r\n");
}
let saliendo = false;
function relanzaOficina() {
  if (DEMO) { anota("modo demo: no relanzo la oficina por la tarea del equipo"); return; }
  if (saliendo) return; saliendo = true;
  const ps1 = path.join(LOGS, "relanzar-oficina.ps1");
  try { fs.writeFileSync(ps1, "﻿" + guionRelanzar(process.pid)); } catch (e) {}   // (v547: con BOM: PowerShell 5.1 lee como ANSI un .ps1 sin él)
  execFile("powershell", ["-NoProfile", "-Command", wmiOculto("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1])],
    { windowsHide: true, timeout: 30e3 }, () => setTimeout(() => process.exit(0), 500));
}
// v798 (cero ventanas en los estrenos en caliente de una oficina de prueba).
// Lo que crea WMI nace sin consola: si es de consola (cmd, powershell, node), Windows le abre una NUEVA y, con Windows Terminal
// por defecto, sale como ventana (ni ShowWindow=0 ni -WindowStyle Hidden lo evitan). Ahora WMI crea node SIN consola
// (Detached_Process, CreateFlags=8) con herramientas/oculto.js, que lanza la orden con windowsHide: consola sin ventana que heredan sus
// hijos (git, node). Toda creación por WMI pasa por aquí (lo vigila sin-ventanas-spawn.js). (res: variable de PowerShell del resultado)
const OCULTO_JS = path.join(__dirname, "..", "herramientas", "oculto.js");
function wmiOculto(prog, args = [], { log = "", soloErr = false, envF = "", cwd = __dirname, res = "$r", oculto = OCULTO_JS, node = process.execPath } = {}) {
  const q = (x) => String(x).replace(/'/g, "''"), c = (x) => `"${x}"`;
  const orden = [c(node), c(oculto), "--vigila", c(log), ...(envF ? ["--env", c(envF)] : []), ...(soloErr ? ["--solo-err"] : []), "--", c(prog), ...args.map(c)].join(" ");
  return [`$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0; CreateFlags = [uint32]8 }`,
    `${res} = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${q(orden)}'; CurrentDirectory = '${q(cwd)}'; ProcessStartupInformation = $si }`].join("; ");
}
const UPD = require("./update.js");
const FICH_UPDATE = path.join(LOGS, "update.json");
const upd = { cfg: UPD.leeConfig(PRUEBAS ? { env: { EDIFICIO_CONFIG: "ninguno" } } : {}), mem: PRUEBAS ? {} : UPD.leeMemoria(FICH_UPDATE), lista: null, cocina: [], estrenando: null, memo: {}, enCurso: false, manual: false, arrEsc: 0 };
const relevo = { enCurso: false, token: "", t: 0, r: null, pid: 0, reloj: null, err: "" };
const RELEVO = !PRUEBAS && process.argv.includes("--relevo");   // esta oficina es la nueva de un estreno en caliente
let postsVivos = 0;
const huellaDisco = () => DEP_OFICINA.map(hashDe).join(",");
function motivoArranque(txt) {
  const ls = String(txt || "").replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const err = ls.find((l) => /^(\w+Error|Error)\b/.test(l)) || ls.find((l) => /\b\w*Error\b/.test(l)) || "";
  const donde = (ls.map((l) => l.match(/([\w.-]+\.js):(\d+)/)).find(Boolean) || []);
  return limpiaErr(err ? err + (donde[1] ? ` (${donde[1]}:${donde[2]})` : "") : "").slice(0, 160);
}
// arranca la oficina nueva FUERA de la tarea (un hijo normal moriría con ella: v385) y devuelve su pid (0 si no se pudo).
// (OFICINA_RELEVO_LANZA=directo, para las pruebas: un hijo desligado, sin WMI ni relanzador de red)
function lanzaNueva(errLog) {
  return new Promise((res) => {
    if (process.env.OFICINA_RELEVO_LANZA === "directo" || DEMO) {   // (en modo demo, sin relanzador de red: no toca las tareas del equipo)
      try { const fd = fs.openSync(errLog, "w");
        const p = require("child_process").spawn(process.execPath, [__filename, "--relevo"], { cwd: __dirname, detached: true, windowsHide: true, stdio: ["ignore", "ignore", fd] });
        p.on("error", () => {}); p.unref(); fs.closeSync(fd); res(p.pid || 0); } catch (e) { res(0); }
      return;
    }
    const ps1 = path.join(LOGS, "relanzar-oficina.ps1");
    try { fs.writeFileSync(ps1, "\uFEFF" + guionRelanzar(process.pid, undefined, undefined, undefined, undefined, undefined, { relevo: true })); } catch (e) {}
    // (un proceso creado por WMI nace con el entorno limpio del usuario: lo que distingue a ESTA oficina —su puerto, su carpeta— va en la orden)
    const ent = Object.keys(process.env).filter((k) => /^(OFICINA_|EDIFICIO_|CANAL_|HOME$|USERPROFILE$)/i.test(k)).map((k) => [k, process.env[k]]);
    // (v798: ya no «cmd /d /c set …» por WMI, que abría Windows Terminal: el entorno va en un fichero que oculto.js lee y borra)
    const envF = path.join(LOGS, `relevo-entorno-${process.pid}.json`);
    try { fs.writeFileSync(envF, JSON.stringify(Object.fromEntries(ent))); fs.writeFileSync(errLog, ""); } catch (e) {}
    const guion = [wmiOculto(process.execPath, [__filename, "--relevo"], { log: errLog, soloErr: true, envF }),
      wmiOculto("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1], { res: "$red" }),
      "[int]$r.ProcessId"].join("; ");
    execFile("powershell", ["-NoProfile", "-Command", guion], { windowsHide: true, timeout: 30e3 }, (e, out) => res(+String(out || "").trim().split(/\s+/).pop() || 0));
  });
}
function estadoUpdate(ahora = Date.now()) {
  const ad = codigo.alDia, m = upd.mem.malo, maloVale = !!(m && upd.lista && m.sha && m.sha === upd.lista.sha);
  const u = { modo: upd.cfg.actualizar, interruptor: upd.cfg.interruptor || upd.cfg.actualizar, aplicada: upd.aplicada || null, actual: upd.actual || null, lista: upd.lista, cocina: upd.cocina, pospuesto: upd.mem.pospuesto > ahora ? upd.mem.pospuesto : 0, estrenando: upd.estrenando,
    reciente: ad && ad.t && ad.version && ahora - ad.t < 3 * MIN ? { version: ad.version, t: ad.t } : null, bloqueado: !!(errores.alDia || maloVale) };
  return { ...u, linea: UPD.lineaUpdate(u, ahora) };
}
function refrescaUpdate() { if (!estado.listo) return; estado.update = estadoUpdate(); estado.errores = { ...errores }; estado.t = Date.now(); avisaOyentes(estado.t); }
function estrena(r) {
  if (saliendo || relevo.enCurso) return;
  if (!(process.platform === "win32" && process.env.OFICINA_RELEVO !== "0" && puertoAbierto)) {
    if (r.que !== "reiniciar") try { fs.writeFileSync(path.join(LOGS, "al-dia.json"), JSON.stringify(r)); } catch (e) {}
    anota("me reinicio para estrenar el código nuevo (relanzador por WMI: espera a que me cierre y comprueba que vuelvo)");
    return relanzaOficina();
  }
  Object.assign(relevo, { enCurso: true, r, t: Date.now(), token: require("crypto").randomBytes(16).toString("hex"), pid: 0, err: path.join(LOGS, `relevo-error-${process.pid}.log`) });
  upd.estrenando = { version: r.version || "", t: relevo.t }; refrescaUpdate();
  try { fs.mkdirSync(LOGS, { recursive: true }); fs.writeFileSync(path.join(LOGS, "relevo.json"), JSON.stringify({ token: relevo.token, pid: process.pid, puerto: PORT, t: relevo.t })); } catch (e) {}
  anota(`estreno en caliente${r.version ? ` (v${r.version})` : ""}: arranco la oficina nueva al lado; esta sigue atendiendo hasta que la nueva pida el relevo`);
  lanzaNueva(relevo.err).then((pid) => {
    if (!relevo.enCurso) return;
    if (pid) { relevo.pid = pid; return; }
    // no se ha podido ni lanzar (WMI): no es culpa de la versión → el estreno de siempre
    clearInterval(relevo.reloj); relevo.enCurso = false;
    if (r.que !== "reiniciar") try { fs.writeFileSync(path.join(LOGS, "al-dia.json"), JSON.stringify(r)); } catch (e) {}
    anota("estreno en caliente: no he podido arrancar la nueva al lado; me reinicio por el camino de siempre (relanzador por WMI)");
    relanzaOficina();
  });
  relevo.reloj = setInterval(() => {
    const seg = (Date.now() - relevo.t) / 1000;
    if (relevo.pid && seg > 2 && !vivePid(relevo.pid)) { let t = ""; try { t = fs.readFileSync(relevo.err, "utf8"); } catch (e) {} return fallaRelevo("se cierra al arrancar" + (motivoArranque(t) ? ": " + motivoArranque(t) : "")); }
    if (seg > 45) fallaRelevo("no ha pedido el relevo en 45 s");
  }, 500);
}
async function fallaRelevo(motivo) {
  if (!relevo.enCurso || saliendo) return;
  clearInterval(relevo.reloj); relevo.enCurso = false; relevo.token = "";
  const r = relevo.r || {}, pid = relevo.pid, repo = path.join(__dirname, "..");
  if (pid && vivePid(pid)) execFile("taskkill", ["/pid", String(pid), "/t", "/f"], { windowsHide: true }, () => {});
  try { fs.unlinkSync(path.join(LOGS, "relevo.json")); } catch (e) {}
  const huella = huellaDisco();   // (antes de deshacer: si el código malo es de este equipo y no de main, se reconoce por su contenido)
  try {
    const antes = r.deSha && r.deSha !== r.aSha ? UPD.versionDe(String((await run("git", ["-C", repo, "log", "-30", "--format=%s", r.deSha], { timeout: 30e3 })).out || "").split("\n")) : "";
    const x = await UPD.rollback({ ejecuta: run, repo, r, motivo, antes });
    upd.mem.malo = { sha: r.deSha !== r.aSha ? r.aSha || "" : "", huella, version: r.version || "", aviso: x.aviso, t: Date.now() }; UPD.guardaMemoria(FICH_UPDATE, upd.mem);
    errores.update = x.aviso; anota(`estreno en caliente FALLIDO: ${x.aviso}`);
  } catch (e) { errores.update = `La versión nueva no arranca (${motivo}) y no he podido deshacerla: ${limpiaErr(e && e.message)}`; anota("estreno en caliente FALLIDO: " + errores.update); }
  if (codigo.alDia === r) codigo.alDia = null;
  upd.estrenando = null; refrescaUpdate();
}
// POST /api/relevo { token, pid }: la oficina nueva pide el puerto. Solo vale con el relevo en marcha y su clave de un solo uso.
function relevoRuta(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!HOSTS.has(req.headers.host || "")) return fin(403, { ok: false, error: "origen no permitido" });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!relevo.enCurso || saliendo || !j || !relevo.token || j.token !== relevo.token) return fin(409, { ok: false, error: "no hay relevo en marcha" });
    clearInterval(relevo.reloj); saliendo = true; relevo.token = "";
    const t0 = Date.now(), r = { ...relevo.r, t: Date.now() };
    const cede = () => {
      if (r.que !== "reiniciar") try { fs.writeFileSync(path.join(LOGS, "al-dia.json"), JSON.stringify(r)); } catch (e) {}
      if (upd.mem.malo) { delete upd.mem.malo; UPD.guardaMemoria(FICH_UPDATE, upd.mem); }
      try { fs.unlinkSync(path.join(LOGS, "relevo.json")); } catch (e) {}
      anota(`estreno en caliente: la oficina nueva (pid ${+j.pid || "?"}) pide el relevo a los ${((Date.now() - relevo.t) / 1000).toFixed(1)} s: le paso lo último leído y suelto el puerto`);
      for (const o of oyentes) { try { o.write(`event: estreno\ndata: ${JSON.stringify({ version: r.version || "" })}\n\n`); } catch (e) {} }
      let fuera = false; const sal = () => { if (fuera) return; fuera = true; try { servidor.close(); if (servidor.closeAllConnections) servidor.closeAllConnections(); } catch (e) {} process.exit(0); };
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(cuerpoRelevo(r)), () => setTimeout(sal, 20));
      setTimeout(sal, 1500);
    };
    const espera = () => (postsVivos <= 0 || Date.now() - t0 > 5000 ? cede() : setTimeout(espera, 50));   // (un envío a medias acaba antes)
    espera();
  });
}
function cuerpoRelevo(r, est = estado) {
  const alDia = r && r.que !== "reiniciar" ? r : null;
  return { ok: true, alDia, estado: est.listo && !est.heredado ? { ...est, update: estadoUpdate(), ...(alDia ? { alDia } : {}) } : null };
}
// …y lo que la nueva hace con ello. Devuelve el estado que enseña hasta su primera vuelta (null si no le pasaron ninguno)
function heredaRelevo(j, clave = CLAVE) {
  if (j.alDia && j.alDia.t) codigo.alDia = j.alDia;
  // (lo que había en cocina también se hereda: la línea no parpadea hasta el primer repaso)
  const u = j.estado && j.estado.update; if (u) { upd.lista = u.lista || null; upd.cocina = Array.isArray(u.cocina) ? u.cocina : []; }
  if (!(j.estado && j.estado.listo)) return null;
  return { ...j.estado, ...(j.alDia ? { alDia: j.alDia } : {}), envio: { ...(j.estado.envio || {}), k: clave }, heredado: true };
}
function pideRelevo() {
  return new Promise((res) => {
    let x = null; try { x = JSON.parse(fs.readFileSync(path.join(LOGS, "relevo.json"), "utf8")); } catch (e) {}
    if (!x || !x.token || +x.puerto !== PORT || Date.now() - x.t > 90e3) return res(false);
    const cuerpo = JSON.stringify({ token: x.token, pid: process.pid });
    const rq = http.request({ host: "127.0.0.1", port: PORT, path: "/api/relevo", method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(cuerpo) }, timeout: 15e3 }, (r) => {
      let t = ""; r.setEncoding("utf8"); r.on("data", (d) => { t += d; });
      r.on("end", () => { let j = null; try { j = JSON.parse(t); } catch (e) {}
        if (!j || !j.ok) return res(false);
        const h = heredaRelevo(j); if (h) estado = h;
        res(true); });
      r.on("error", () => res(false));
    });
    rq.on("timeout", () => rq.destroy()); rq.on("error", () => res(false)); rq.end(cuerpo);
  });
}
// v588: no está medido si cerrar el Job de la tarea mata a las IAs hijas: mientras no se mida, un estreno AUTOMÁTICO espera a que no
// quede ningún `claude -p` de la oficina (v588b, ver clasificaIA; normal o restringido; el restringido no lleva sesión). Los del escritorio, sin -p, no cuentan.
// Si no se puede saber (lista rota, o un claude.exe sin línea de comandos), se aplaza: un estreno tarde no cuesta nada, cortar a una
// IA sí. A las 2 h NO se reinicia igualmente: un solo aviso en `errores` con la causa, y decide Humano.
const TOPE_APLAZO = 2 * 3600e3, aplazoEstreno = {};
function trozosCmd(linea) {   // argumentos de una línea de comandos de Windows («-p» dentro de un texto entre comillas no es «-p»)
  const out = []; let t = "", hay = false, dentro = false; const s = String(linea || "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === '"') { t += '"'; hay = true; i++; }
    else if (c === '"') { dentro = !dentro; hay = true; }
    else if (/\s/.test(c) && !dentro) { if (hay) out.push(t); t = ""; hay = false; }
    else { t += c; hay = true; }
  }
  if (hay) out.push(t); return out;
}
// v588b: en el equipo puede haber un `claude -p` permanente de OTRO proyecto: solo aplazan los de la oficina. Solo hay dos sitios que
// lanzan `claude -p` (lanzar-claude.sh, normal y restringido, y atender-slack.sh); medido en Windows: claude < bash (fork) < bash del
// lanzador, cuyo pid es el del fichero de claude-pids. Oficina = un bash de esa cadena es el lanzador, o sus argumentos propios llevan
// la firma de los dos (por si murió su bash). Dudoso (cuenta) = no se puede ver quién lo lanzó. Ajeno = se ve, y no es ninguno de ellos.
const FIRMA_OFICINA = ["--strict-mcp-config", "--disable-slash-commands", "--max-budget-usd", "--tools"];
const fechaProc = (d) => { const m = /Date\((\d+)/.exec(String(d || "")); return m ? +m[1] : (Date.parse(d) || 0); };
function esLanzadorOficina(c) {
  if (/\bPIDF\b/.test(c) && /\bCANAL_GUARDIAN_DIR\b/.test(c)) return true;   // (el envoltorio `bash -c` de lanzar-claude.sh)
  const guion = trozosCmd(c).slice(1).find((x) => !x.startsWith("-"));
  return !!guion && /^(atender-slack|lanzar-claude)\.sh$/.test(guion.split(/[\\/]/).pop());
}
function clasificaIA(p, porPid) {
  if (FIRMA_OFICINA.every((x) => trozosCmd(p.CommandLine).includes(x))) return "oficina";
  let q = p, primero = true;
  for (let i = 0; i < 12; i++) {
    const padre = q.ParentProcessId ? porPid.get(q.ParentProcessId) : null;
    const vivo = padre && padre !== q && !(fechaProc(padre.CreationDate) && fechaProc(q.CreationDate) && fechaProc(padre.CreationDate) > fechaProc(q.CreationDate));   // (un pid reutilizado no es su padre)
    if (!vivo) return primero ? "dudosa" : "ajena";
    const bash = String(padre.Name || "").toLowerCase() === "bash.exe";
    if (!padre.CommandLine) { if (primero || bash) return "dudosa"; }
    else if (bash && esLanzadorOficina(padre.CommandLine)) return "oficina";
    q = padre; primero = false;
  }
  return "dudosa";
}
function cuentaIAs(lista) {
  const r = { n: 0, dudosas: 0, pids: [] }, porPid = new Map((lista || []).filter(Boolean).map((p) => [p.ProcessId, p]));
  for (const p of lista || []) {
    if (p && /\b(sube|actualizar-ahora)\.sh\b/.test(String(p.CommandLine || ""))) r.subidas = (r.subidas || 0) + 1;   // v780b: otra subida viva
    if (String((p && p.Name) || "").toLowerCase() !== "claude.exe") continue;
    if (!p.CommandLine) { r.dudosas++; continue; }
    const a = trozosCmd(p.CommandLine).slice(1);
    if ((a.includes("-p") || a.includes("--print")) && clasificaIA(p, porPid) !== "ajena") { r.n++; r.pids.push(p.ProcessId); }
  }
  return r;
}
async function iasVivas(ejecuta = run) {
  if (process.platform !== "win32" && ejecuta === run) return { ok: true, n: 0, dudosas: 0, pids: [] };
  // (-InputObject: sin procesos sale «[]»; así una salida vacía es siempre un fallo, nunca «no hay nadie». Sin comillas dobles: v244)
  const ps = UTF8_PS + "$ErrorActionPreference='Stop'; ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CreationDate,CommandLine)";
  const r = await ejecuta("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { timeout: 20e3 });
  if (!r.ok) return { ok: false, motivo: limpiaErr(r.err).slice(0, 120) };
  if (!String(r.out || "").trim()) return { ok: false, motivo: "salida vacía" };
  try { return { ok: true, ...cuentaIAs(parseProcesos(r.out)) }; } catch (e) { return { ok: false, motivo: "salida ilegible" }; }
}
const ganchosEstreno = { listaIAs: PRUEBAS ? async () => ({ ok: true, n: 0, dudosas: 0, pids: [] }) : () => iasVivas(), estrena: (r) => estrena(r) };   // (las pruebas nunca miran procesos reales)
const leeIAs = () => Promise.resolve().then(() => ganchosEstreno.listaIAs()).catch((e) => ({ ok: false, motivo: limpiaErr(e && e.message).slice(0, 120) }));
function causaAplazo(x) {
  if (!x || !x.ok) return `no he podido leer la lista de procesos (${(x && x.motivo) || "sin detalle"})`;
  return x.n ? `${x.n} «claude -p» vivo(s) (pid ${x.pids.join(", ")})` : `${x.dudosas} claude.exe sin línea de comandos legible`;
}
function decideEstreno(x, ahora = Date.now(), est = aplazoEstreno) {
  if (x && x.ok && !x.n && !x.dudosas) { delete errores.estrenoAplazado; return { libre: true }; }
  const causa = causaAplazo(x);
  if (!est.desde) { est.desde = ahora; anota(`estreno aplazado: ${causa}; el código ya en disco se estrena solo al quedar libre`); }
  if (ahora - est.desde >= TOPE_APLAZO && !est.avisado) {
    est.avisado = true; errores.estrenoAplazado = `Hay código sin estrenar desde las ${hhmm(est.desde)}: no reinicio la oficina porque hay ${causa}. Si esa IA está colgada, ciérrala; si no, se estrenará sola al acabar.`;
    anota("estreno aplazado más de 2 h: " + causa);
  }
  return { libre: false, causa };
}
const sueltaAplazo = () => { for (const k of Object.keys(aplazoEstreno)) delete aplazoEstreno[k]; delete errores.estrenoAplazado; };
// (para la respuesta de los botones: el reinicio lo decide Humano, pero sabiendo si hay una IA trabajando)
function avisoIA(x) {
  if (!x || !x.ok) return "No he podido comprobar si hay una IA trabajando en este equipo.";
  if (x.n) return `Había ${x.n === 1 ? "una IA trabajando" : x.n + " IAs trabajando"} en este equipo (claude -p): mira que no se haya cortado.`;
  return x.dudosas ? "No he podido comprobar si hay una IA trabajando en este equipo." : undefined;
}
// (repo, reinicia, reiniciaEsc y ahora: para las pruebas)
async function repasaCodigo({ ahoraMismo = false, repo = path.join(__dirname, ".."), reinicia = estrena, reiniciaEsc = async () => { estrenaEscT = Date.now(); await reiniciaEscuchaYa(); }, ahora = Date.now() } = {}) {
  const apagado = process.env.OFICINA_SIN_AL_DIA === "1";
  if (!PRUEBAS) upd.cfg = UPD.leeConfig();   // (se lee cada vez: cambiar el modo no pide reiniciar)
  if (!PRUEBAS && upd.mem.autoAplicada && !upd.cfg.preparada && !upd.lanzado) aplicadaAlArrancar();   // v780b: soy la oficina nueva
  if (!ahoraMismo && !PRUEBAS && process.env.OFICINA_SIN_AL_DIA !== "1") await autoActualiza({ ahora });   // v780b
  const m = upd.mem.malo;
  if (!ahoraMismo && upd.cfg.actualizar === "manual") { delete errores.alDia; delete errores.estrenoAplazado; }   // (en manual, ese aviso es el del último «Actualizar ahora»: no se queda; v588: y sin estreno automático no hay nada que esperar)
  const sin = ahoraMismo ? { oficina: cambioOficina(arranque) > 0, escucha: !!upd.arrEsc && Math.max(...DEP_ESCUCHA.map(mtimeDe)) > upd.arrEsc } : sinEstrenarAhora(arranque, upd.arrEsc);   // v504
  if (!ahoraMismo && m && sin.oficina && m.huella === huellaDisco()) sin.oficina = false;   // ese código ya se probó y no arranca
  const est = await miraCodigo(run, repo);
  let r = null;
  const pendiente = aplazoEstreno.desde ? aplazoEstreno : null;   // v588
  if (est && (est.detras || sin.oficina || sin.escucha || pendiente) && !apagado && !relevo.enCurso && !saliendo && (ahoraMismo || upd.cfg.actualizar === "auto")) {
    const traer = ahoraMismo || !(m && m.sha && m.sha === est.remotoSha);   // la versión que no arrancó no se trae otra vez sola
    if (traer || sin.oficina || sin.escucha || pendiente) {
      const puedeEstrenar = ahoraMismo ? null : async () => decideEstreno(await leeIAs(), ahora);   // (el botón lo decide Humano)
      r = await ponAlDia({ repo, reiniciaEscucha: reiniciaEsc, reiniciaOficina: reinicia, anotar: anota, sinEstrenar: () => sin, traer, puedeEstrenar, pendiente });
      if (r.aplazado) { aplazoEstreno.deSha = aplazoEstreno.deSha || r.deSha; aplazoEstreno.ofi = !!(aplazoEstreno.ofi || r.ofi); aplazoEstreno.esc = !!(aplazoEstreno.esc || r.esc); codigo.detras = 0; delete errores.alDia; }
      else if (r.que === "actualizado" || r.que === "estrenar") { sueltaAplazo(); codigo.alDia = r; codigo.detras = 0; delete errores.alDia; }
      else if (r.aviso && est.detras) errores.alDia = r.aviso;   // (v504: si solo era estrenar y hay cambios a medias, ya avisa «sin estrenar»)
    }
  }
  if (!apagado && !saliendo) await repasaCocina(sin, repo);
  return r;
}
// v780b: herramientas/actualizar-ahora.sh (reinicio, humo, f2, f3 y vuelta atrás), desde el botón o desde el interruptor
// v785 (#309): con Git Bash; antes lanzaba «bash» a secas, que en Windows suele ser WindowsApps\bash.exe (WSL): no hacía nada. Sin Git Bash, se anota y no se lanza.
function lanzaActualizarAhora(motivo, { spawn = require("child_process").spawn, bash = () => bashDeGit("actualizar-ahora.sh") } = {}) {
  const BASH = bash(); if (!BASH) { errores.update = "No encuentro Git Bash en este equipo: no puedo actualizar (instala Git for Windows)."; return false; }
  anota(`update: ${motivo} → herramientas/actualizar-ahora.sh (${BASH})`); upd.lanzado = Date.now();
  // v796 (cero ventanas): por herramientas/oculto.js; bash suelto (detached) iría sin consola y sus git/curl/node pedirían una nueva (Windows Terminal)
  const sh = spawn(process.execPath, [path.join(__dirname, "..", "herramientas", "oculto.js"), "--vigila", "", "--", BASH, path.join(__dirname, "..", "herramientas", "actualizar-ahora.sh")], { cwd: path.join(__dirname, ".."), detached: true, stdio: "ignore", windowsHide: true });
  sh.on("error", (e) => anota(`update: actualizar-ahora.sh no se pudo lanzar (${limpiaErr(e.message)})`)); sh.unref(); return true;
}
// v785: el bash para lanzar los .sh de herramientas/: el de Git (git-bash.js). En Windows, sin Git Bash, "" y se anota: nunca el «bash» del PATH (WSL)
function bashDeGit(para, o = {}) {
  const b = require("../herramientas/git-bash.js").bashParaLanzar(o);
  if (!b && Date.now() - (bashDeGit.avisado || 0) > 3600e3) { bashDeGit.avisado = Date.now(); anota(`!! no encuentro Git Bash: no lanzo ${para} (el «bash» de Windows es el de WSL y ahí no funciona)`); }
  return b;
}
// v780b: interruptor «Actualizaciones automáticas» encendido + versión preparada → se aplica sola, pero solo si no hay una IA a mitad
// de turno (claude -p vivo) ni otra subida viva (sube.sh / actualizar-ahora.sh, o la que esta oficina ya lanzó). Si no, espera a la
// vuelta siguiente (cada 3 min) y lo anota una vez. Apagado: solo con el clic. (marca, lanza y leer: para las pruebas)
async function autoActualiza({ ahora = Date.now(), marca = UPD.marcaPreparada(__dirname), lanza = lanzaActualizarAhora, leer = (f) => fs.readFileSync(f, "utf8") } = {}) {
  const c = upd.cfg || {};
  if (!c.preparada || c.interruptor !== "auto") { delete upd.esperaAuto; return { aplica: false, por: "apagado" }; }
  if (relevo.enCurso || saliendo || upd.manual) return { aplica: false, por: "ya se está actualizando" };
  const x = await leeIAs();
  const causa = upd.lanzado && ahora - upd.lanzado < 30 * MIN ? "ya hay una actualización en marcha"
    : !x || !x.ok || x.n || x.dudosas ? causaAplazo(x) : x.subidas ? `${x.subidas} subida(s) en marcha (sube.sh / actualizar-ahora.sh)` : "";
  if (causa) { if (upd.esperaAuto !== causa) { upd.esperaAuto = causa; anota(`update automática: espera: ${causa}`); } return { aplica: false, espera: causa }; }
  let version = ""; try { version = String(JSON.parse(String(leer(marca))).version || "").replace(/^v/i, ""); } catch (e) {}
  delete upd.esperaAuto; upd.mem.autoAplicada = { version, t: ahora }; UPD.guardaMemoria(FICH_UPDATE, upd.mem);
  if (lanza(`actualización automática (interruptor encendido)${version ? " a v" + version : ""}`) === false) {   // v785: sin Git Bash no se lanza
    delete upd.mem.autoAplicada; UPD.guardaMemoria(FICH_UPDATE, upd.mem); return { aplica: false, por: "sin Git Bash" };
  }
  return { aplica: true, version };
}
// v780b: al arrancar tras una actualización automática: «✔ Actualizada a vXXX» (3 min) y se olvida
function aplicadaAlArrancar(mem = upd.mem, ahora = Date.now()) {
  const a = mem && mem.autoAplicada; if (!a) return null;
  delete mem.autoAplicada; if (mem === upd.mem && !PRUEBAS) UPD.guardaMemoria(FICH_UPDATE, mem);
  upd.aplicada = { version: a.version || "", t: ahora }; return upd.aplicada;
}
async function repasaCocina(sin, repo = path.join(__dirname, "..")) {
  if (upd.enCurso) return; upd.enCurso = true;
  try { const k = await UPD.miraCocina({ ejecuta: run, repo, remotos: REMOTOS, cfg: upd.cfg.cocina, memo: upd.memo, sinEstrenar: !!(sin && (sin.oficina || sin.escucha)) });
    upd.lista = k.lista; upd.cocina = k.cocina; if (k.actual) upd.actual = k.actual; refrescaUpdate(); }   // v809: actual, para «✔ Al día · vNNN»
  catch (e) {} finally { upd.enCurso = false; }
}
function actualizarRuta(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const que = String(j.que || "");
    if (que === "posponer") {
      upd.mem.pospuesto = Date.now() + Math.min(24, Math.max(1, +j.horas || 3)) * 3600e3; UPD.guardaMemoria(FICH_UPDATE, upd.mem);
      anota(`update: pospuesto hasta las ${hhmm(upd.mem.pospuesto)}`); refrescaUpdate(); return fin(200, { ok: true, pospuesto: upd.mem.pospuesto });
    }
    if (que === "interruptor") {   // v780b: «Actualizaciones automáticas» sí/no → `actualizar` en config.local.json de esta copia
      const w = UPD.escribeInterruptor({ valor: j.valor });
      if (!w.ok) return fin(400, { ok: false, error: w.error });
      upd.cfg = UPD.leeConfig(); anota(`update: interruptor «Actualizaciones automáticas» → ${w.valor}`); refrescaUpdate(); return fin(200, { ok: true, interruptor: w.valor });
    }
    if (que === "reanudar") { delete upd.mem.pospuesto; UPD.guardaMemoria(FICH_UPDATE, upd.mem); refrescaUpdate(); return fin(200, { ok: true }); }
    if (que !== "ahora" && que !== "reiniciar") return fin(400, { ok: false, error: "no sé qué es eso" });
    if (relevo.enCurso || saliendo || upd.manual) return fin(409, { ok: false, error: "Ya se está actualizando." });
    upd.manual = true;
    try {
      // v588: se mira ANTES de reiniciar (después puede no quedar quien conteste). No frena nada: solo se dice
      const ia = await leeIAs(), iaViva = ia && ia.ok && !ia.dudosas ? ia.n : (ia && ia.ok && ia.n) || null, aviso = avisoIA(ia);
      if (que === "reiniciar") { anota("update: reinicio pedido desde la página (mismo código, sin corte)" + (aviso ? ` · ${causaAplazo(ia)}` : "")); ganchosEstreno.estrena({ que: "reiniciar", version: "" }); return fin(200, { ok: true, que, iaViva, avisoIA: aviso }); }
      for (let k = 0; codigo.enCurso && k < 120; k++) await new Promise((r) => setTimeout(r, 250));   // de uno en uno (v371)
      codigo.enCurso = true; codigo.comprobado = Date.now();
      delete upd.mem.pospuesto; delete upd.mem.malo; delete errores.update; UPD.guardaMemoria(FICH_UPDATE, upd.mem);
      if (fs.existsSync(UPD.marcaPreparada(__dirname))) {   // v780: versión preparada por sube.sh: el botón lanza herramientas/actualizar-ahora.sh (reinicio, humo, f2, f3 y vuelta atrás)
        codigo.enCurso = false;
        if (!lanzaActualizarAhora("«Actualizar ahora» desde la página")) return fin(500, { ok: false, error: errores.update || "No he podido lanzar la actualización." });   // v785
        return fin(200, { ok: true, que: "actualizado", script: "actualizar-ahora.sh", iaViva, avisoIA: aviso });
      }
      anota("update: «Actualizar ahora» desde la página");
      let r = null; try { r = await repasaCodigo({ ahoraMismo: true }); } finally { codigo.enCurso = false; }
      refrescaUpdate();
      if (r && r.aviso) return fin(409, { ok: false, error: r.aviso });
      if (r && r.que === "sin red") return fin(502, { ok: false, error: "No llego al repositorio: prueba en un momento." });
      return fin(200, { ok: true, que: r ? r.que : "igual", version: (r && r.version) || "", ofi: !!(r && r.ofi), iaViva, avisoIA: r && (r.ofi || r.esc) ? aviso : undefined });
    } catch (e) { return fin(500, { ok: false, error: limpiaErr(e && e.message) }); }
    finally { upd.manual = false; }
  });
}
const caidas = { ts: [], vistos: {} };
function trasExcepcion(e, tipo, est = caidas, ahora = Date.now()) {
  est.ts = (est.ts || []).filter((t) => ahora - t < 10 * MIN); est.ts.push(ahora);
  const txt = limpiaErr(String((e && (e.stack || e.message)) || e).split("\n").slice(0, 3).map((l) => l.trim()).join(" ← "));
  const h = txt.slice(0, 80);
  for (const k of Object.keys(est.vistos)) if (ahora - est.vistos[k] > 10 * MIN) delete est.vistos[k];
  const apunta = est.vistos[h] ? null : `error no capturado (${tipo}; la oficina sigue en marcha): ${txt}`;
  if (apunta) est.vistos[h] = ahora;
  return { apunta, reinicia: est.ts.length >= 20 };
}
let puertoAbierto = false;
if (!PRUEBAS) for (const [ev, tipo] of [["uncaughtException", "excepción"], ["unhandledRejection", "promesa sin recoger"]]) process.on(ev, (e) => {
  try {
    const r = trasExcepcion(e, tipo);
    if (!puertoAbierto) { anota(`error no capturado al arrancar (${tipo}): ${limpiaErr(String((e && (e.stack || e.message)) || e).split("\n").slice(0, 3).join(" ← "))}; salgo con 1`); process.exit(1); }
    if (r.apunta) anota(r.apunta);
    if (r.reinicia && !saliendo) { anota("error: 20 errores no capturados en 10 min: me reinicio (relanzador por WMI: espera a que me cierre y comprueba que vuelvo)"); relanzaOficina(); }
  } catch (x) { if (!puertoAbierto) process.exit(1); }
});
function avisoCodigo(est, ahora = Date.now(), cambios = []) {
  if (est.detras && ahora - est.detras > 30 * MIN)
    return `Este equipo no tiene el código de main desde las ${hhmm(est.detras)} (aquí ${est.local}, en GitHub ${est.remoto}): git pull y reinicia la oficina y la escucha (SETUP.md, paso 4b)`;
  const sin = cambios.filter((c) => c.cambio && c.arranque && c.cambio > c.arranque && ahora - c.cambio > 10 * MIN).map((c) => c.que);
  return sin.length ? `Hay código nuevo sin estrenar: ${sin.join(" y ")} ${sin.length > 1 ? "han" : "ha"} cambiado después de arrancar. Reinícialas (SETUP.md, paso 4b)` : null;
}
const DEP_OFICINA = [__filename, path.join(__dirname, "calendario.js"), path.join(__dirname, "privados.js"), path.join(__dirname, "..", "herramientas", "git-bash.js"),
  path.join(__dirname, "..", "herramientas", "canal-bloques.js"), path.join(__dirname, "..", "herramientas", "regla-ok.js"), path.join(__dirname, "..", "herramientas", "llano.js"),   // v390: también los que carga con require
  path.join(__dirname, "diario.js"), path.join(__dirname, "update.js"), path.join(__dirname, "adjuntos.js"), path.join(__dirname, "..", "herramientas", "tapar-secretos.js"), path.join(__dirname, "..", "herramientas", "humano-activo.js"), path.join(__dirname, "..", "herramientas", "cursor-motivo.js"), path.join(__dirname, "..", "herramientas", "lleva-hilo.js"), path.join(__dirname, "relevo-auto.js"), path.join(__dirname, "public", "correo-respuesta.js")];   // v563, v566, v572, v592, v599, v632, v639, v787
const CORREO_R = require("./public/correo-respuesta.js");   // v787: el correo de respuesta entero (vista = envío)
const DEP_ESCUCHA = ["escucha-slack.js", "git-bash.js", "regla-ok.js", "humano-activo.js", "lleva-hilo.js"].map((f) => path.join(__dirname, "..", "herramientas", f));
const mtimeDe = (f) => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } };
const hashDe = (f) => { try { return require("crypto").createHash("sha1").update(fs.readFileSync(f)).digest("hex"); } catch (e) { return ""; } };
const huellaArranque = Object.fromEntries(DEP_OFICINA.map((f) => [f, hashDe(f)]));
// la fecha del cambio más reciente que de verdad cambió algo desde que arrancó (0 si nada)
function cambioOficina(desde, deps = DEP_OFICINA, huellas = huellaArranque, mt = mtimeDe, hash = hashDe) {
  let c = 0; for (const f of deps) { const m = mt(f); if (m > desde && hash(f) !== huellas[f]) c = Math.max(c, m); } return c;
}
// v635: fuera del horario de Humano (horario-laboral.js; config.local.json «horarioLaboral» u OFICINA_HORARIO) lo que se le pide va en
// cola en la COPIA que sale a la página (Te toca, título, campanita, OK); solo lo urgente de PROD pasa. El estado de la vuelta no cambia.
const HORARIO = require("./horario-laboral.js");
// v804 (caja única): una sola decisión de la caja de cada hilo (caja-hilo.js); de ella salen caja, «Te toca», botones y la sala
const CAJA = require("./caja-hilo.js");
let horarioCfg = { t: 0, c: HORARIO.POR_DEFECTO };
const horarioAhora = () => { if (PRUEBAS) return HORARIO.POR_DEFECTO; if (Date.now() - horarioCfg.t > 60e3) horarioCfg = { t: Date.now(), c: HORARIO.leeConfig() }; return horarioCfg.c; };
// v659b (26/11, coordinador: «PRUEBA-relevo automático B — parte 2» salía en «Te toca»): las pruebas nunca te tocan. Es prueba el
// título (o tema) que empieza por «PRUEBA» (también «PRUEBA-… parte N» del relevo automático) o por «Prueba v»; fuera de deTi sale
// cualquier entrada con ese título o cuyo hilo lo sea (los sinDueno de un hilo de prueba incluidos). La página aplica la misma regla.
const ES_PRUEBA = /^\s*(?:PRUEBA|Prueba v)/;
const esPrueba = (t) => ES_PRUEBA.test(String(t || ""));
function sinPruebas(est) {
  if (!est || !Array.isArray(est.deTi)) return est;
  const pr = new Set((est.hilos || []).filter((h) => esPrueba(h.titulo) || esPrueba(h.tema)).map((h) => h.ts));
  const deTi = est.deTi.filter((d) => !(esPrueba(d.titulo) || esPrueba(d.tema) || (d.hilo && pr.has(d.hilo))));
  return deTi.length === est.deTi.length ? est : { ...est, deTi };
}
function cuerpoEstado(est, ver, acepta, zlib = require("zlib"), ahora = Date.now()) {
  if (est.listo) { try { est = sinPruebas(est); } catch (e) {} }
  if (est.listo) { try { est = HORARIO.aplica(est, ahora, horarioAhora()); } catch (e) {} }
  if (est.listo) { try { est = { ...est, relevosAuto: RELEVO_AUTO.paraPagina(relevoReg, ahora) }; } catch (e) {} }   // v639: la línea «relevado → enlace»
  const txt = JSON.stringify(est.listo ? { ...est, version: ver } : est);
  // v717: ETag = hash del cuerpo SIN la hora de la vuelta («t» cambia en cada vuelta): con If-None-Match igual, el handler da 304.
  const gz = !!est.listo && /\bgzip\b/i.test(acepta || "");
  const etag = est.listo ? '"' + require("crypto").createHash("md5").update(est.t != null ? txt.replace('"t":' + est.t + ",", "") : txt).digest("hex") + (gz ? "-g" : "") + '"' : "";
  if (!gz) return { buf: Buffer.from(txt), gzip: false, etag };
  return { buf: zlib.gzipSync(txt, { level: 1 }), gzip: true, etag };
}
// v504: ¿hay código que esta oficina o la escucha no han estrenado? Solo si el cambio tiene más de 2 min (alguien puede estar subiendo
// varias cosas seguidas) y, la escucha, como mucho una vez cada 30 min (si no arrancara, no se reinicia en bucle).
let estrenaEscT = 0;
function sinEstrenarAhora(arrOfi, arrEsc, ahora = Date.now(), cOfi = cambioOficina(arrOfi), cEsc = Math.max(...DEP_ESCUCHA.map(mtimeDe)), ultEsc = estrenaEscT) {
  return { oficina: cOfi > 0 && ahora - cOfi > 2 * MIN, escucha: !!arrEsc && cEsc > arrEsc && ahora - cEsc > 2 * MIN && ahora - ultEsc > 30 * MIN };
}
function noEnviadas(ls, ahora = Date.now()) {
  return ls.map((l) => { const m = l.match(/^(\S+) NO SALIÓ hilo (\S+) canal (\S+): (.*?) · texto en (.+)$/); return m ? { t: ms(m[1]), hilo: m[2], err: m[4].slice(0, 80), f: m[5].trim() } : null; })
    .filter((x) => x && ahora - x.t < 3 * 3600e3);
}
const WORKTREES = Object.fromEntries(CONF.canalGit.canales.map((c) => [c.nombre, c.worktree]));
const sucios = {}; let suciosT = 0;
async function miraWorktrees(ejecuta = run, ahora = Date.now(), home = HOME, est = sucios) {
  for (const [can, d] of Object.entries(WORKTREES)) {
    const wt = path.join(home, d); if (!fs.existsSync(wt)) { delete est[can]; continue; }
    const r = await ejecuta("git", ["-C", wt, "status", "--porcelain", "--untracked-files=no"], { timeout: 30e3 });
    if (!r.ok) continue;
    if (String(r.out || "").trim()) est[can] = est[can] || ahora; else delete est[can];
  }
  return est;
}
function avisoSucio(est, ahora = Date.now()) {
  const c = Object.entries(est).filter(([, t]) => ahora - t > 10 * MIN).map(([can]) => can);
  if (!c.length) return null;
  const d = WORKTREES[c[0]];
  return `El canal git «${c.join("» y «")}» tiene cambios a medias en ~/${d}${c.length > 1 ? " (y el otro)" : ""} desde las ${hhmm(est[c[0]])}: ninguna IA puede publicar ahí hasta que se limpie. Mira qué hay (git -C ~/${d} status) y, si sobra, git -C ~/${d} checkout -- .`;
}
// v701: canal a medias. Un worktree del canal sucio más de 10 min sin publicar-canal.sh en marcha (su cerrojo
// ~/.canal-logs/publicar-canal-<canal>.cerrojo, de menos de 30 min) bloqueaba el canal hasta que alguien lo limpiara a mano.
// Ahora se guarda el diff (con los ficheros nuevos) en ~/.canal-logs/canal-a-medias/AAAAMMDD-HHMMSS.diff y, SOLO si se escribió,
// se limpia ese worktree (reset --hard y clean -fd). Nunca otro: la ruta sale de WORKTREES y nunca puede ser el repo de la oficina.
// Si git falla, el diff guardado se queda y se devuelve el motivo; quien llama no reintenta en el mismo episodio.
const CERROJO_VIVO = 30 * MIN;
const dosD = (n) => String(n).padStart(2, "0");
async function rescataSucio(can, desde, ejecuta = run, ahora = Date.now(), home = HOME) {
  const d = WORKTREES[can]; if (!d) return { ok: false, motivo: `canal desconocido: ${can}` };
  const wt = path.join(home, d);
  if (path.resolve(wt) === path.resolve(__dirname, "..") || path.resolve(wt) === path.resolve(home)) return { ok: false, motivo: `ruta no permitida: ${wt}` };
  if (!fs.existsSync(wt)) return null;
  try { const st = fs.statSync(path.join(home, ".canal-logs", `publicar-canal-${can}.cerrojo`)); if (ahora - st.mtimeMs < CERROJO_VIVO) return null; } catch {}
  const g = (...a) => ejecuta("git", ["-C", wt, ...a], { timeout: 60e3 });
  const mal = (r, q) => `git ${q} falló: ${String(limpiaErr(r.err || r.out || "")).trim().slice(0, 160) || "sin detalle"}`;
  const df = await g("diff", "HEAD", "--binary"); if (!df.ok) return { ok: false, motivo: mal(df, "diff") };
  const nu = await g("ls-files", "--others", "--exclude-standard"); if (!nu.ok) return { ok: false, motivo: mal(nu, "ls-files") };
  let txt = String(df.out || "");
  for (const f of String(nu.out || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    let c; try { c = fs.readFileSync(path.join(wt, f), "utf8"); } catch (e) { c = `(no se pudo leer: ${e.message})`; }
    txt += `\n### fichero nuevo (sin seguimiento): ${f}\n${c}${c.endsWith("\n") ? "" : "\n"}`;
  }
  const t = new Date(ahora), dir = path.join(home, ".canal-logs", "canal-a-medias");
  const ruta = path.join(dir, `${t.getFullYear()}${dosD(t.getMonth() + 1)}${dosD(t.getDate())}-${dosD(t.getHours())}${dosD(t.getMinutes())}${dosD(t.getSeconds())}-${can}.diff`);
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, txt); if (fs.readFileSync(ruta, "utf8") !== txt) throw new Error("el fichero guardado no coincide"); }
  catch (e) { return { ok: false, motivo: `no pude guardar el diff: ${e.message}` }; }
  const rs = await g("reset", "--hard", "-q"); if (!rs.ok) return { ok: false, ruta, motivo: mal(rs, "reset") };
  const cl = await g("clean", "-fdq"); if (!cl.ok) return { ok: false, ruta, motivo: mal(cl, "clean") };
  return { ok: true, ruta, desde };
}
// en la vuelta: los que llevan >10 min sucios; un intento por episodio (hechos[can] = desde del episodio ya intentado)
const rescates = {}, canalMal = {}; let canalGuardadoT = 0;
async function rescataSucios(est = sucios, ejecuta = run, ahora = Date.now(), home = HOME, hechos = rescates) {
  const res = [];
  for (const [can, t] of Object.entries(est)) {
    if (ahora - t <= 10 * MIN || hechos[can] === t) continue;
    const r = await rescataSucio(can, t, ejecuta, ahora, home); if (!r) continue;   // cerrojo vivo o sin worktree: se mira en la próxima
    hechos[can] = t; if (r.ok) delete est[can];
    res.push({ can, ...r });
  }
  return res;
}
function avisoRescate(r) {
  const d = WORKTREES[r.can] || r.can;
  if (r.ok) return `Canal: había un bloque a medias desde las ${hhmm(r.desde)}, guardado en ${r.ruta}. El worktree ~/${d} ya está limpio y las IAs pueden volver a publicar.`;
  return `El canal git «${r.can}» tenía cambios a medias en ~/${d} y no pude guardarlos y limpiar: ${r.motivo}.${r.ruta ? ` El diff está guardado en ${r.ruta}.` : ""} No lo vuelvo a intentar: mira git -C ~/${d} status.`;
}
const AUTH_MAL = /^\s*(Failed to authenticate|.*OAuth access token is invalid|Invalid API key|Please run \/login|.*authentication_error)/im;
function authClaude(dir = LOGS, ahora = Date.now()) {
  let ult = null;
  const usaPre = dir === LOGS && pre.lista;   // v515
  try { for (const f of (usaPre ? pre.lista : fs.readdirSync(dir))) {
    if (!/^(slack-\d{8}-\d{6}\.log|claude-\d{8}-\d{6}-\w+\.log)$/.test(f)) continue;
    const t = ((usaPre && pre.st.get(f)) || fs.statSync(path.join(dir, f))).mtimeMs; if (ahora - t < 24 * 3600e3 && (!ult || t > ult.t)) ult = { f, t };
  } } catch (e) { return null; }
  if (!ult) return null;
  if (usaPre && pre.cabezas && pre.cabezas.has(ult.f)) return AUTH_MAL.test(pre.cabezas.get(ult.f)) ? ult : null;
  let cabeza = ""; try { const fd = fs.openSync(path.join(dir, ult.f), "r"); const b = Buffer.alloc(1024); const n = fs.readSync(fd, b, 0, 1024, 0); fs.closeSync(fd); cabeza = b.toString("utf8", 0, n); } catch (e) {}
  return AUTH_MAL.test(cabeza) ? ult : null;
}
// v186: rotación de ~/.canal-logs (antes no había ninguna): una vez al día, fuera los logs de cada lanzamiento de más de
// 14 días y los cerrojos de hilo huérfanos; los logs que solo crecen, si pasan de 5 MB, se quedan con su último 1 MB
const POR_LANZAMIENTO = /^(slack-\d{8}-\d{6}\.log|slack-respuesta-[\d.]+\.txt|claude-\d{8}-\d{6}-\w+\.log|cursor-slack-\d{8}-\d{6}\.log|esperar-bc-[\w-]+\.log|freno-avisado-[\d.]+)$/;
const QUE_CRECEN = ["escucha-slack.log", "slack-no-enviado.log", "oficina-envios.log", "avisar-coo.log", "sesiones-slack.log", "freno.log", "cursor-arranques.log", "traspasos.log",
  "notas-sin-publicar.log", "timbre.log", "vigia-canal.log", "sesiones-slack-rotas.log"];
const cacheSes = { dir: "", m: -1, mapa: {} };
function sesionesPorHilo(dir) {
  let m; try { m = fs.statSync(dir).mtimeMs; } catch (e) { return {}; }
  if (cacheSes.dir === dir && cacheSes.m === m) return cacheSes.mapa;
  const mapa = {};
  try { for (const f of fs.readdirSync(dir)) { if (f.endsWith(".reglas")) continue; const u = leer(path.join(dir, f)).trim(); if (u) mapa[u] = f.replace(/^C[A-Z0-9]+-/, ""); } } catch (e) {}
  Object.assign(cacheSes, { dir, m, mapa }); return mapa;
}
function rotaLogs(dir = LOGS, extra = [path.join(HOME, ".canal-lanzamientos.log")], ahora = Date.now(), proy = path.join(HOME, ".claude", "projects")) {
  const hecho = { borrados: 0, recortados: [] };
  let fs_ = []; try { fs_ = fs.readdirSync(dir); } catch (e) { return hecho; }
  for (const f of fs_) {
    const p = path.join(dir, f); let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (POR_LANZAMIENTO.test(f) && st.isFile() && ahora - st.mtimeMs > 14 * 86400e3) { try { fs.unlinkSync(p); hecho.borrados++; } catch (e) {} }
  }
  const SD = path.join(dir, "sesiones-slack");
  try {
    const fsd = fs.readdirSync(SD), vivo = {}, edad = (p) => ahora - fs.statSync(p).mtimeMs;
    let dirs = null; const transcr = (id) => { if (dirs === null) { try { dirs = fs.readdirSync(proy); } catch (e) { dirs = []; } }
      for (const d of dirs) { const t = path.join(proy, d, id + ".jsonl"); if (fs.existsSync(t)) return t; } return ""; };
    for (const f of fsd) { if (f.endsWith(".reglas")) continue; const p = path.join(SD, f);
      try { const id = leer(p).trim(), t = /^[\w-]+$/.test(id) ? transcr(id) : ""; vivo[f] = Math.min(edad(p), t ? edad(t) : Infinity) <= 30 * 86400e3; } catch (e) {} }
    for (const f of fsd) { const p = path.join(SD, f), base = f.replace(/\.reglas$/, "");
      try { if (base in vivo ? !vivo[base] : edad(p) > 30 * 86400e3) { fs.unlinkSync(p); hecho.borrados++; } } catch (e) {} }
  } catch (e) {}
  for (const p of [...QUE_CRECEN.map((f) => path.join(dir, f)), ...extra]) {
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.size <= 5 * 1024 * 1024) continue;
    try { const ultimas = lineas(p, 4000).join("\n") + "\n"; fs.writeFileSync(p + ".tmp", ultimas); fs.renameSync(p + ".tmp", p); hecho.recortados.push(path.basename(p)); } catch (e) {}
  }
  return hecho;
}
const ms = (s) => { const t = Date.parse(s); return isNaN(t) ? 0 : t; };
const tsMs = (ts) => Math.round(parseFloat(ts) * 1000);
// v252: ¿se despertó a esta IA para este hilo después de t? (Claude: lanzamiento; Cursor: arranque por API bueno; Coo: aviso
// por webhook aceptado). Antes, la misma expresión copiada en tres sitios de analizar.
const despertada = (L, hilo, ia, t) => (ia === "Claude" && ((L.lanzHilo || {})[hilo] || 0) > t)
  || (ia === "Cursor" && (L.arranquesCursor || []).some((a) => a.ok && a.hilo === hilo && a.t > t))
  || (ia === "Coo" && (L.avisosCoo || []).some((a) => a.hilo === hilo && a.t > t));
// v390: cuándo se despertó por última vez a esta IA para este hilo (0 si nunca)
const despertadaEn = (L, hilo, ia) => ia === "Claude" ? ((L.lanzHilo || {})[hilo] || 0)
  : Math.max(0, ...(ia === "Cursor" ? (L.arranquesCursor || []).filter((a) => a.ok && a.hilo === hilo) : ia === "Coo" ? (L.avisosCoo || []).filter((a) => a.hilo === hilo) : []).map((a) => a.t));
const relanzadoEn = (L, clave) => (L.traspasos || []).filter((x) => x.clave === clave && x.tipo === "RELANZO").map((x) => x.t).pop() || 0;
const claveJira = (tit) => (String(tit || "").match(/\b([A-Z][A-Z0-9]+-\d+)\b/) || [])[1] || "";
const hhmm = (t) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
// v786: «HH:MM» de una marca en ms, en segundos o como texto numérico;
// "" si no es una hora (sin marca, «comp:…», texto): quien la usa no la inventa
const hhmmSi = (v) => { const s = String(v == null ? "" : v).trim(), n = typeof v === "number" ? v : (/^\d+(?:\.\d+)?$/.test(s) ? +s : NaN);
  if (!(n > 0) || !isFinite(n)) return ""; const ms = n < 1e11 ? n * 1000 : n; return isNaN(new Date(ms).getTime()) ? "" : hhmm(ms); };
// v642: { quien: "reunión de credenciales 15:00", t } → «Ya pasó «…»: <qué>» si esa reunión (o llamada, meet, daily, comité) acabó
// hace rato (su hora + 1 h; el día de la espera, o el siguiente si la hora ya había pasado al esperar). A una persona, o sin hora: «».
function reunionPasada(e, ahora = Date.now()) {
  if (!e || e.proceso || !e.t || !/\b(?:reuni[oó]n|llamada|videollamada|meet|daily|comit[eé])\b/i.test(e.quien || "")) return "";
  const x = String(e.quien).match(/\b(?:(\d{1,2})\/(\d{1,2})\s+)?(?:a\s+las\s+)?(\d{1,2}):(\d{2})\b/);
  if (!x || +x[3] > 23 || +x[4] > 59) return "";
  const b = new Date(e.t);
  let d = new Date(b.getFullYear(), x[1] ? +x[2] - 1 : b.getMonth(), x[1] ? +x[1] : b.getDate(), +x[3], +x[4]).getTime();
  if (!x[1] && d < e.t - 3600e3) d += 86400e3;
  return ahora >= d + 3600e3 ? `Ya pasó «${e.quien}»${e.que ? `: ${e.que}` : ""}` : "";
}
function esperaDeFrase(t) {
  const r0 = esperaDeFraseP(protegeHoras(t));   // v638 (punto 5): «… a las 15:00» ya no se corta en «15»
  return r0 && { ...r0, quien: sueltaHoras(r0.quien), que: sueltaHoras(r0.que) };
}
function esperaDeFraseP(t) {
  const s = String(t || "").replace(/\s+/g, " "), sinCitas = s.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, "");
  if (/\?/.test(sinCitas)) return null;
  const NO = /^(?:tu|tus|ti|vuestr[oa]s?|humano|jj|que (?:me|nos|le) (?:digas|confirmes|des|contestes|respondas|pases|mandes)|claude|cursor|coo|grok)\b/i;
  const VERBO = "(?:contest|respond|confirm)(?:e|en|a|an)|diga(?:n)?\\s+algo|lo\\s+confirme(?:n)?";
  const NOMBRES = "([A-ZÁÉÍÓÚÑ][\\wáéíóúñü]+(?:\\s*(?:,|y|o|e)\\s*[A-ZÁÉÍÓÚÑ][\\wáéíóúñü]+)*)";
  const aviso = sinCitas.match(new RegExp(`\\b(?:[Tt]e|[Oo]s)\\s+(?:aviso|avisar[eé]|digo|dir[eé]|traigo|traer[eé])\\s+(?:en\\s+cuanto|cuando)\\s+(?:${VERBO})\\s+${NOMBRES}`))
    || sinCitas.match(new RegExp(`\\b(?:[Ee]n\\s+cuanto|[Cc]uando)\\s+(?:${VERBO})\\s+${NOMBRES}[^.;:!\\n]{0,20}?\\b(?:te|os)\\s+(?:aviso|avisar[eé]|lo\\s+traigo)`))
    || sinCitas.match(new RegExp(`\\b(?:[Ff]altan?|[Qq]ueda|[Qq]uedamos\\s+pendientes\\s+de|[Pp]endiente\\s+de)\\s+que\\s+(?:${VERBO})\\s+${NOMBRES}`));
  if (aviso && !NO.test(aviso[1]) && !NO_PERSONA.test(aviso[1].split(/[\s,]+/)[0])) {
    const quien = aviso[1].replace(/\s+(?:o|e)\s+/g, " y ").replace(/\s*,\s*/g, ", ").slice(0, 60);
    const frase = (s.match(new RegExp(`[^.!\\n]*${aviso[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^.!\\n]*`)) || [aviso[0]])[0].trim();
    return { quien, que: `«${frase.slice(0, 160)}»` };
  }
  let x = sinCitas.match(/\b(?:qued(?:o|amos|a|an)|estoy|estamos|est[aá]n?|seguimos|sigo)\s+a\s+la\s+espera\s+de\s+(?:que\s+)?([^.;:!\n]{3,100})/i);
  if (!x) x = sinCitas.match(/\b(?:sigo|seguimos|estoy|estamos|quedo|quedamos)\s+esperando\s+(?:a\s+(?:que\s+)?|que\s+)([^.;:!\n]{3,100})/i);
  if (!x) return null;
  const r = x[1].trim().replace(/,\s*(?:y\s+)?(?:luego|despu[eé]s|entonces)\b.*$/i, "");
  if (NO.test(r)) return null;
  const n = r.match(/^([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?)(?:[\s,]+(?:que\s+)?(.*))?$/);
  if (n && !/^(?:La|El|Los|Las|Que)$/.test(n[1].split(" ")[0])) return { quien: n[1].slice(0, 60), que: (n[2] || "").slice(0, 200) };
  return { quien: r.slice(0, 60), que: "" };
}
const desdeCuando = (t, ahora = Date.now()) => {
  const d = new Date(t), h = new Date(ahora), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dif = Math.round((dia(h) - dia(d)) / 86400e3);
  return dif <= 0 ? `las ${hhmm(t)}` : dif === 1 ? `ayer a las ${hhmm(t)}`
    : `el ${d.toLocaleDateString("es-ES", { weekday: "long" })} ${d.getDate()}/${d.getMonth() + 1} a las ${hhmm(t)}`;
};
// v618: «⏸ Lo pausaste tú hasta las 08:00» a las 10:20 parecía caducada (era hasta MAÑANA). Una
// fecha futura dice el día si no es hoy: «las 08:00», «mañana a las 08:00», «el miércoles 25/11 a las 08:00»
const hastaCuando = (t, ahora = Date.now()) => {
  const d = new Date(t), h = new Date(ahora), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dif = Math.round((dia(d) - dia(h)) / 86400e3);
  return dif === 0 ? `las ${hhmm(t)}` : dif === 1 ? `mañana a las ${hhmm(t)}`
    : `el ${d.toLocaleDateString("es-ES", { weekday: "long" })} ${d.getDate()}/${d.getMonth() + 1} a las ${hhmm(t)}`;
};
const GIT_RED = new Set(["fetch", "ls-remote", "push", "pull", "clone"]);
const esGit = (cmd) => /(^|[\\/])git(\.exe)?$/i.test(String(cmd || ""));
const esGitRed = (cmd, args) => esGit(cmd) && (args || []).some((a) => GIT_RED.has(a));
const ENV_GIT = { GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };
const GIT_RED_MAX = 2, gitRed = { activos: 0, cola: [], max: 0 };
function mataArbol(p) {
  if (!p || !p.pid) return;
  if (process.platform === "win32") execFile("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true }, () => {});
  else { try { p.kill("SIGKILL"); } catch (e) {} }
}
function run1(cmd, args, opts = {}) {
  return new Promise((res) => {
    const { timeout = 60e3, ...resto } = opts;
    const env = esGit(cmd) ? { ...process.env, ...ENV_GIT, ...(resto.env || {}) } : resto.env;
    let tarde = false, t = null;
    const t0 = Date.now();   // v517: arrancar un proceso en Windows bloquea mientras dura (con el equipo a tope, segundos)
    const p = execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...resto, ...(env ? { env } : {}) }, (err, out, errOut) => {
      clearTimeout(t);
      res({ ok: !err && !tarde, out: out || "", err: tarde ? `sin respuesta en ${Math.round(timeout / 1000)} s: cortado (con lo que había abierto)` : (errOut || (err && err.message) || "") });
    });
    notaLento(`arrancar «${path.basename(String(cmd))} ${String((args || [])[0] === "-C" ? (args || [])[2] : (args || [])[0] || "").slice(0, 30)}»`, Date.now() - t0);
    if (timeout > 0) t = setTimeout(() => { tarde = true; mataArbol(p); }, timeout);
  });
}
// OFICINA_DEMO=1: para mirar la oficina sin instalar nada. No toca las tareas programadas del equipo ni la escucha.
const DEMO = process.env.OFICINA_DEMO === "1";
const run = (cmd, args, opts = {}) => {
  if (DEMO && cmd === "schtasks") return Promise.resolve({ ok: false, out: "", err: "modo demo: no se tocan las tareas" });
  if (!esGitRed(cmd, args)) return run1(cmd, args, opts);
  return new Promise((res) => {
    const va = () => {
      gitRed.activos++; gitRed.max = Math.max(gitRed.max, gitRed.activos);
      run1(cmd, args, opts).then((r) => { gitRed.activos--; const sig = gitRed.cola.shift(); if (sig) sig(); res(r); });
    };
    if (gitRed.activos < GIT_RED_MAX) va(); else gitRed.cola.push(va);
  });
};
const errores = {};
let DIARIO = null;
// redacción común, sin tapar las ristras largas sueltas (en un error de git son los hash de los commits)
const limpiaErr = (s) => require(path.join(__dirname, "..", "herramientas", "tapar-secretos.js")).tapaSecretos(String(s || ""), { largos: false }).slice(0, 200);

// ---------- Slack (solo lectura) ----------
const cacheReplies = new Map();   // ts -> { latest, msgs }
async function slack(metodo, params, intento = 0) {
  const tok = cfg().SLACK_BOT_TOKEN;
  if (!tok) throw new Error("falta SLACK_BOT_TOKEN");
  // (v565: cada llamada, 10 s como mucho y un reintento si no llega; antes 30 s, y la vuelta entera esperando)
  const r = await leeRed(`https://slack.com/api/${metodo}?` + new URLSearchParams(params), { headers: { Authorization: "Bearer " + tok } }, 10e3);
  // v63: si Slack frena (429), se espera lo que diga y se reintenta una vez
  if (r.status === 429 && intento < 1) { const s = Math.min(30, +(r.headers.get("retry-after") || 3)); await new Promise((ok) => setTimeout(ok, s * 1000)); return slack(metodo, params, intento + 1); }
  const j = r.json;
  if (!j) throw new Error(`${metodo}: Slack contestó algo que no se puede leer (http ${r.status})`);
  if (!j.ok) throw new Error(`${metodo}: ${j.error}`);
  return j;
}
// v322: lo único que PUBLICA en Slack desde la oficina (contestar en un hilo, tema nuevo, tema de Jira, privado y su copia).
// Antes, cuatro copias del mismo fetch.
const slackPost = async (payload, tok) => (await fetch("https://slack.com/api/chat.postMessage", { method: "POST",
  headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(payload) })).json();
// v141: un hilo entero, por páginas (conversations.replies va del más viejo al más nuevo: con limit=200, en un hilo de más
// de 200 mensajes se perdían justo los últimos)
async function repliesTodas(ts) {
  const todas = []; let cur = "";
  for (let p = 0; p < 5; p++) {
    const rep = await slack("conversations.replies", { channel: CH, ts, limit: 200, ...(cur ? { cursor: cur } : {}) });
    todas.push(...(rep.messages || [])); cur = rep.response_metadata && rep.response_metadata.next_cursor; if (!cur) break;
  }
  return { messages: todas };
}
// v632 (P1): ¿a qué IA va tu respuesta en un hilo que no nombra a ninguna? (lleva-hilo.js, la misma regla que la escucha). Un mensaje
// nuevo (la raíz del hilo), uno que nombra o menciona a una IA, o un hilo sin IA clara: a ninguna (null).
function iaP1(h, ult, plano) {
  if (!h || !ult || ult.ts === h.ts || (ult.menc || []).some((x) => x !== "Humano")) return null;
  try {
    const LH = require("../herramientas/lleva-hilo.js");
    return LH.despiertaP1({ texto: plano, enHilo: true, msgs: h.msgs.filter((m) => tsMs(m.ts) < tsMs(ult.ts)) });
  } catch (e) { return null; }
}
const APP_OFICINA = process.env.OFICINA_APP_ID || CONF.oficina.appId || "AOFICINA001";
function quien(m) {
  if (ENC.RE_PREFIJO.test(m.text || "")) return "la oficina";   // v661: lo que publica la oficina sola lleva «🤖 Oficina:»; no es de Humano ni de Claude
  if (/^\s*\*?Cursor \(v[ií]a API\)/.test(m.text || "")) return "Cursor";
  // v704: el bot/app propios de Coo (config.local.json → slack.cooBotId / cooAppId) son Coo; la regla vieja queda de respaldo.
  // En pruebas cfg() no aplica config.local.json: los IDs se leen de ahí directamente
  if ((m.bot_id || m.app_id) && m.app_id !== APP_OFICINA) { try { const IDS = require("../herramientas/ids-slack.js"); if (IDS.esCooBot(m, PRUEBAS ? IDS.leeIds().ids : cfg())) return "Coo"; } catch (e) {} }
  if (m.user === HUMANO && (m.app_id || m.bot_id) && m.app_id !== APP_OFICINA) {
    const t = m.text || "";
    if (/^\s*(?:💬|:speech_balloon:)?\s*\*?Charla\*?\s*:/i.test(t) || /Origen:\s*\*?Chat\b/i.test(t)) return "Charla";
    if (/^\s*(?:✉️?|:email:|:envelope:)?\s*\*?Gus\*?\s*:/i.test(t) || /Origen:\s*\*?(Correo|Email|Mail)\b/i.test(t)) return "Gus";
  }
  if (m.user === HUMANO && m.app_id === APP_OFICINA) return "Humano";
  if (m.user === HUMANO) return (m.app_id || m.bot_id) ? "Coo" : "Humano";
  if (ID[m.user]) return ID[m.user];
  if (m.bot_id) return "Sistema";
  return m.user || "?";
}
const menciones = (t) => [...new Set([...(t || "").replace(/[*_]*Enviado usando[*_]*\s*<@U[A-Z0-9]+>/gi, "").matchAll(/<@(U[A-Z0-9]+)>/g)].map((x) => ID[x[1]]).filter(Boolean))];
const EMOJI = { bell: "🔔", rocket: "🚀", warning: "⚠️", fire: "🔥", white_check_mark: "✅", heavy_check_mark: "✔️", x: "❌", eyes: "👀", memo: "📝",
  bug: "🐛", tada: "🎉", pushpin: "📌", red_circle: "🔴", large_green_circle: "🟢", zap: "⚡", table_tennis_paddle_and_ball: "🏓", ping_pong: "🏓",
  thumbsup: "👍", "+1": "👍", thumbsdown: "👎", "-1": "👎", ok_hand: "👌", pray: "🙏", clap: "👏", muscle: "💪", raised_hands: "🙌", wave: "👋",
  smile: "😄", joy: "😂", sweat_smile: "😅", wink: "😉", thinking_face: "🤔", heart: "❤️", no_entry_sign: "🚫", no_entry: "⛔",
  hourglass_flowing_sand: "⏳", hourglass: "⌛", rotating_light: "🚨", sos: "🆘", point_right: "👉", point_up: "☝️", bulb: "💡", lock: "🔒",
  key: "🔑", calendar: "📅", speech_balloon: "💬", leftwards_arrow_with_hook: "↩️", inbox_tray: "📥", closed_lock_with_key: "🔐", email: "📧", envelope: "✉️", link: "🔗", robot_face: "🤖", coffee: "☕", sparkles: "✨", star: "⭐", boom: "💥",
  construction: "🚧", wrench: "🔧", hammer_and_wrench: "🛠️", gear: "⚙️", package: "📦", chart_with_upwards_trend: "📈", question: "❓",
  exclamation: "❗", slightly_smiling_face: "🙂", grinning: "😀", sob: "😭", scream: "😱", see_no_evil: "🙈", face_palm: "🤦", shrug: "🤷",
  zzz: "💤", checkered_flag: "🏁", dart: "🎯", mag: "🔍", clipboard: "📋", inbox_tray: "📥", outbox_tray: "📤", arrows_counterclockwise: "🔄",
  // v670: los que la vista enseñaba crudos («:heavy_minus_sign:», «:double_vertical_bar:») y otros habituales; un shortcode que no está aquí se queda como viene
  heavy_minus_sign: "➖", heavy_plus_sign: "➕", double_vertical_bar: "⏸️", arrow_forward: "▶️", black_square_for_stop: "⏹️", fast_forward: "⏩", rewind: "⏪",
  arrow_right: "➡️", arrow_left: "⬅️", arrow_up: "⬆️", arrow_down: "⬇️", arrow_right_hook: "↪️", heavy_multiplication_x: "✖️", negative_squared_cross_mark: "❎",
  ballot_box_with_check: "☑️", information_source: "ℹ️", interrobang: "⁉️", bangbang: "‼️", grey_question: "❔", grey_exclamation: "❕",
  red_square: "🟥", large_green_square: "🟩", large_yellow_square: "🟨", large_orange_square: "🟧", large_blue_square: "🟦", green_circle: "🟢", yellow_circle: "🟡",
  orange_circle: "🟠", blue_circle: "🔵", purple_circle: "🟣", large_purple_circle: "🟣", large_red_circle: "🔴", heavy_dollar_sign: "💲", money_with_wings: "💸",
  white_large_square: "⬜", black_large_square: "⬛", small_red_triangle: "🔺", small_red_triangle_down: "🔻", repeat: "🔁", repeat_one: "🔂", hourglass_done: "⌛",
  bar_chart: "📊", chart_with_downwards_trend: "📉", page_facing_up: "📄", file_folder: "📁", open_file_folder: "📂", paperclip: "📎", scroll: "📜", books: "📚",
  mailbox: "📫", incoming_envelope: "📨", phone: "☎️", telephone_receiver: "📞", computer: "💻", desktop_computer: "🖥️", floppy_disk: "💾", cloud: "☁️", sunny: "☀️",
  unlock: "🔓", shield: "🛡️", cop: "👮", skull: "💀", ghost: "👻", thinking: "🤔", slightly_frowning_face: "🙁", neutral_face: "😐", upside_down_face: "🙃", relaxed: "☺️",
  blush: "😊", grin: "😁", laughing: "😆", smiley: "😃", heart_eyes: "😍", cry: "😢", confused: "😕", worried: "😟", angry: "😠", sunglasses: "😎", hugging_face: "🤗",
  raised_hand: "✋", point_left: "👈", point_down: "👇", v: "✌️", fist: "✊", handshake: "🤝", crossed_fingers: "🤞", writing_hand: "✍️", brain: "🧠", tools: "🛠️",
  hammer: "🔨", nut_and_bolt: "🔩", mag_right: "🔎", pencil2: "✏️", black_nib: "✒️", label: "🏷️", bookmark: "🔖", trophy: "🏆", medal: "🏅", 100: "💯", new: "🆕", up: "🆙", cool: "🆒",
  free: "🆓", ok: "🆗", sparkle: "❇️", collision: "💥", dizzy: "💫", sweat_drops: "💦", dash: "💨", tm: "™️", copyright: "©️", registered: "®️",
  large_orange_circle: "🟠", large_yellow_circle: "🟡", large_blue_circle: "🔵", white_circle: "⚪", black_circle: "⚫", stopwatch: "⏱️" };
const emojiSlack = (t) => String(t || "").split(/(```[\s\S]*?```)/).map((p, i) => i % 2 ? p : p.replace(/:([a-z0-9_+-]+)(?:::skin-tone-\d)?:/g, (m, k) => EMOJI[k] || m)).join("");
function textoPlano(t) {
  const bloques = [];
  t = String(t || "").replace(/```[a-z]*\n?([\s\S]*?)```/gi, (_, c) => { bloques.push(c.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&").replace(/\n+$/, "")); return `\u0000${bloques.length - 1}\u0000`; });
  return textoPlanoSin(t).replace(/\u0000(\d+)\u0000/g, (_, i) => "\n```\n" + bloques[+i] + "\n```\n");
}
function textoPlanoSin(t) {
  return (t || "").replace(/<@(U[A-Z0-9]+)>/g, (_, u) => "@" + (ID[u] || "alguien"))
    .replace(/<mailto:([^|>]+)\|([^>]+)>/g, "$2").replace(/<mailto:([^>]+)>/g, "$1")
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, "$2").replace(/<(https?:[^>]+)>/g, "$1")
    .replace(/[*`]/g, "").replace(/(^|[^\p{L}\p{N}_])_+(?=\S)/gu, "$1").replace(/(\S)_+(?=$|[^\p{L}\p{N}_])/gu, "$1")
    .replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
}
const enlace = (ts, raiz) => `${SLACK_WS}/archives/${CH}/p${ts.replace(".", "")}` + (raiz && raiz !== ts ? `?thread_ts=${raiz}&cid=${CH}` : "");
function objetivoDe(t) { const m = textoPlano(t || "").match(/(?:🎯\s*)?Objetivo:\s*([^\n]+)/i); return m ? m[1].trim().slice(0, 220) : ""; }
function cuerpoPrivado(t) { return String(t || "").replace(/^\s*💬[^\n]*\n?/, "").split("\n").map((l) => l.replace(/^\s*>\s?/, "").trim()).filter(Boolean).join(" · "); }
function esAcuse(t) {
  const c = cuerpoPrivado(t), p = sinTildes(c);
  if (!p || c.length > 240 || /\?/.test(c)) return false;
  if (/\b(ya (esta|lo tienes|lo he|he|se)|listo|hecho|subid[oa]|terminad[oa]|mergead[oa]|arreglad[oa]|funciona|desplegad[oa]|no puedo|no se puede|error|falla|fallo|problema|bloquead[oa]|pero)\b/.test(p)) return false;
  return /\b(ok|oki|okis|okey|okay|vale|sip|si|dale|perfecto|genial|de acuerdo|entendido|guay|oido|recibido)\b|👍/.test(p)
    || /\b(manana|manna|luego|ahora|esta tarde|en la tarde|en un rato|en breve|despues|el (lunes|martes|miercoles|jueves|viernes)|lo (miro|hago|reviso|actualizo|subo|preparo|paso|mando)|me pongo)\b/.test(p);
}
// (la gente de tu equipo, de la config: oficina.visitantes; sus nombres se reconocen en los títulos)
const GENTE_TIT = ["humano", ...(CONF.oficina.visitantes || []).flatMap((v) => String(v).toLowerCase().split("|")).filter(Boolean)];
function limpiaTitulo(t) {
  const o = String(t || "").trim(); let s = o;
  const m = s.match(/^(?:(?:vale|hola|oye|buenas|chic[oa]s|a ver)[\s,]+)*(?:@(?:claude|cursor|coo|grok|charla|gus|alguien|todos|ias)\b[\s,:]*)+/i);
  if (m && s.slice(m[0].length).trim().split(/\s+/).length >= 2) {
    s = s.slice(m[0].length).trim();
    const f = s.match(/^(?:hola|vale|oye|buenas)[\s,]+/i);
    if (f && s.slice(f[0].length).trim().split(/\s+/).length >= 2) s = s.slice(f[0].length).trim();
  }
  s = s.replace(/\s+([?!,;:])(?=\s|$)/g, "$1");
  s = s.replace(new RegExp("(^|[\\s(«¿¡])(" + GENTE_TIT.join("|") + ")(?=$|[\\s,.;:?!)»])", "g"),(x, a, n) => a + n.charAt(0).toUpperCase() + n.slice(1));
  const q = s.indexOf("?");
  if (q > 0 && !/^@/.test(s) && !/[¿.!…·|(]/.test(s.slice(0, q))) s = "¿" + s.replace(/^(que|como|cuando|donde|quien|cual|cuanto)\b/i, (w) => ({ que: "qué", como: "cómo", cuando: "cuándo", donde: "dónde", quien: "quién", cual: "cuál", cuanto: "cuánto" })[w.toLowerCase()]);
  if (!/^\S+\s·/.test(s) || s !== o) s = s.replace(/^([¿¡«(]*)([a-zñáéíóú])/, (x, a, c) => a + c.toUpperCase());
  return s || o;
}
// los apuntes con sus claves pasadas por limpiaTitulo (fijados, resueltos, quitados, pausas, pendientes, objetivos y notas)
function apuntesLimpios(a) {
  if (!a || typeof a !== "object") return a;
  const mapa = (o) => { if (!o || typeof o !== "object" || Array.isArray(o)) return o; const r = {};
    for (const [k, v] of Object.entries(o)) { const n = limpiaTitulo(k); r[n] = n in r && typeof v === "number" && typeof r[n] === "number" ? Math.max(r[n], v) : n in r && n !== k ? r[n] : v; } return r; };
  const x = { ...a }; if (x.notas) x.notas = mapa(x.notas);
  if (x.ajustes && typeof x.ajustes === "object") { x.ajustes = { ...x.ajustes };
    if (Array.isArray(x.ajustes.fijados)) x.ajustes.fijados = [...new Set(x.ajustes.fijados.map((k) => limpiaTitulo(k)))];
    for (const k of ["cerrados", "quitados", "pausas", "pendientes", "objetivos"]) if (x.ajustes[k]) x.ajustes[k] = mapa(x.ajustes[k]); }
  return x;
}
function tituloHilo(t) {
  const b = (t || "").match(/\*Hilo:\s*([^*\n]+)\*/);   // "*Hilo: tema*" en negrita: solo lo de dentro
  if (b) return cortaTitulo(textoPlano(b[1]).trim());
  const p = textoPlano(t);
  const m = p.match(/Hilo:\s*([^\n]+)/);
  let s = (m ? m[1] : p.split("\n")[0]).replace(/^Coo:\s*/, "").trim();
  if (!m) { const e = s.match(/^(.{12,}?[.:!?)»])\s+1[.)]\s+\S/); if (e) s = e[1].replace(/[.:]$/, ""); }
  return cortaTitulo(s);
}
// v734: un título de más de 90 no se corta a media frase. Si lo
// que sobra es un paréntesis, acaba antes de él (sin «…»); si no, en la última palabra entera que cabe, con «…».
function cortaTitulo(s) {
  if (s.length <= 90) return s;
  const p = s.lastIndexOf(" (", 89), cierra = p < 0 ? -1 : s.indexOf(")", p);
  if (p >= 30 && (cierra < 0 || cierra > 88)) return s.slice(0, p).replace(/[\s,;:·—-]+$/, "");
  const e = s.slice(0, 89).replace(/\s+\S*$/, "").replace(/[\s,;:·—-]+$/, "");
  return (e.length >= 30 ? e : s.slice(0, 88)) + "…";
}
const PROMETE = /\b(te aviso|te avisar[eé]|te lo (paso|traigo|confirmo)|te (paso|traigo|confirmo)|ajustamos|ajusto|lo ajusto|lo preparo|preparo (el|la|los|las)|lo dejo (listo|hecho)|en cuanto (tenga|est[eé]|conteste|salga)|lo confirmo|vuelvo con|me pongo con|lo actualizo|actualizamos|lo cruzamos|lo cruzo|me encargo|nos encargamos|lo reviso|lo revisamos|estamos (revisando|mirando|cruzando)|primero hay que revisar\w*|a[uú]n no tengo)\b/i;
const A_LA_ESPERA = /\bcuando (entre|salga|est[eé]|llegue|conteste|contesten|termine|responda|se (suba|despliegue|haga))\b[^.]{0,120}\b(dime|av[ií]same|me dices|te pido|te aviso|seguimos|lo retomo|pongo aqu[ií]|lo pongo|te cuento|te lo (paso|traigo|cuento)|lo traigo)\b/i;
// v133: la IA deja algo pendiente de una respuesta tuya sin signo de interrogación
const ESPERA_TU = /\b(hasta que me digas|cuando me digas|dime si|me dices si|esperan? tu (ok|respuesta|decisi[oó]n)|pendientes? de tu (ok|respuesta|decisi[oó]n))\b/i;
const OFRECE = /\b(si quieres|si prefieres|si te parece|¿quieres|¿prefieres|¿te parece)/i;
const sinFut = (x) => String(x || "").replace(/\b(para|a por)\s+tu\s+(ok|visto bueno|decisi[oó]n|respuesta)\b/gi, "");
const PIDE_HUMANO = /((necesito|falta|espero|esperando|pendiente de|dame|me das|a la espera de|sin)\s+(el\s+|tu\s+)?ok\b|\bok\b[^.\n]{0,40}\?|decisi[oó]n tuya|necesito (tu|una) (ok|decisi[oó]n|respuesta)|que humano (elija|decida|d[eé] (el )?ok|confirme)|humano,? (elige|decide|confirma)|elige (entre|la|el|una)|opci[oó]n a\b[\s\S]*opci[oó]n b\b|¿(lo |la |los )?(subo|hago|mando|env[ií]o|lanzo|despliego|aplico|publico|mergeo)\b|¿(te parece|vale|seguimos|adelante)\b)/i;
function reglasDe(lista) {
  if (!Array.isArray(lista)) return [];
  const o = [];
  for (const r of lista) { try { if (Array.isArray(r) && r[0] && r[1]) o.push([String(r[0]), new RegExp(String(r[1]), r[2] === undefined ? "i" : String(r[2]))]); } catch (e) {} }
  return o;
}
const PROYECTOS = reglasDe(CONF.oficina.proyectos);
const proyectoDe = (t) => {  // primero el título (1.ª línea); si no encaja nada, el resto del texto
  const [tit, ...resto] = t.split("\n");
  for (const s of [tit, resto.join("\n")]) for (const [n, re] of PROYECTOS) if (re.test(s)) return n;
  return "General";
};
const TEMAS = reglasDe(CONF.oficina.temas);
const temaDe = (titulo, texto) => {
  for (const s of [titulo, texto]) for (const [n, re] of TEMAS) if (re.test(s)) return n;
  return limpiaTitulo(titulo);
};
function opciones(t) {
  const o = [];
  const letras = [...new Set([...t.matchAll(/opci[oó]n ([A-D])\b/gi)].map((m) => m[1].toUpperCase()))];
  const ult = letras.length ? Math.max(...letras.map((l) => l.charCodeAt(0))) : 0;
  for (let c = 65; c <= ult; c++) o.push("Opción " + String.fromCharCode(c));
  const hayOk = /tu ok|\bok\b/i.test(t);
  if (hayOk) o.push("OK, adelante");
  if (!letras.length && !hayOk && /\?/.test(t)) o.push("Sí, adelante");
  o.push("No, espera");
  return [...new Set(o)].slice(0, 5);
}

// v141: copia en el hilo de lo que Humano contestó por privado (oficina: /api/privado; Claude: responder-privado.sh)
const PRIV_J = /^\s*(?:↩️?|:leftwards_arrow_with_hook:)\s*\*?Humano\*?\s+a\s+\*?([^*\n]+?)\*?\s+por privado\b/;
const RELEVO_PERSONA = /^(?:💬|📧)\s*(?:Charla|Gus):\s*([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?(?:\s*\([^)]{0,60}\))?\s+(?:ha\s+vuelto\s+a\s+(?:escribir|contestar|responder|preguntar)|ha\s+(?:escrito|contestado|respondido|preguntado)|te\s+(?:escribe|pregunta|contesta|responde|menciona|pide)|(?:dice|escribe|pregunta|contesta|responde|pide)\b|(?:dijo|escribió|preguntó|contestó|respondió|pidió)(?![\wáéíóúñü]))/;
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// v778: un tema que pidió OTRA persona no se cierra con [hecho] sin respuesta a quien lo
// pidió. Quién lo pidió: la línea «Origen: <canal> · <persona>» del primer mensaje o, si no la trae, el título «Nombre Apellido · …»
// (no «PRJX · Jira», «Proyecto · parte 3», «2FA de admins»); lo de Humano («Origen: Me he dado cuenta yo», un relevo) no cuenta.
const NO_SOLIC = /^(me he dado cuenta|relevo|yo\b|humano|la oficina|oficina|sistema|coo|claude|cursor|grok|charla|gus)\b/i;
const PERSONAS_SOL = ["marta", "lucia", "pablo", "ana", "luis", "laura", "pedro", "elena"];
// v797b #25 («¿Le contesto a canal git?» o «¿Le contesto a Roadmap …?»): solo se le contesta a una persona de verdad. Un canal, un
// bot, un equipo o un tema no lo son (palabras de NO_PERSONA_SOL, o en minúscula); si el origen es de Humano («Oficina · Humano»), no hay a
// quién contestar. Sin persona, el [hecho] cierra como antes de v778.
const NO_PERSONA_SOL = /\b(canal(es)?|git|github|bitbucket|roadmap|salesforce|jira|release(s)?|urgencia|urgente|critica|whats ?app|equipo|grupo|bot|slack|prod|uat|qa|dev|deploy|tests?|pipeline|oficina|sistema|general|soporte|todos|varios|cliente|proyecto|reunion|evaluacion|certificados|mejoras|edificio|accesos|permisos?)\b/;
function esPersonaSol(nombre) {
  const s = String(nombre || "").replace(/\([^)]*\)/g, " ").replace(/[*_]/g, " ").trim();
  const pal = s.split(/\s+/).filter(Boolean);
  if (!pal.length || pal.length > 5 || NO_PERSONA_SOL.test(sinTildes(s)) || NO_SOLIC.test(s)) return false;
  return pal.every((p, i) => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+$/.test(p) || (i > 0 && /^(y|de|del|la)$/.test(p)));
}
function solicitanteDe(textoRaiz, titulo) {
  const r = textoPlano(textoRaiz || "");
  const o = r.match(/(?:📥|:inbox_tray:)?\s*Origen:\**\s*([^\n·*]+)(?:·\s*([^\n*]+))?/);
  let canal = "", quien = "";
  if (o) {
    canal = String(o[1] || "").trim(); quien = String(o[2] || "").replace(/^\s*(?:privado de|de)\s+/i, "").trim();
    if (/^(me he dado cuenta|relevo|yo\b)/i.test(canal)) return null;
    if (/^(humano|yo|la oficina|oficina)\b/i.test(quien)) return null;   // v797b: lo pidió Humano: no hay a quién contestar
  }
  if (quien && !NO_SOLIC.test(quien)) return esPersonaSol(quien) ? { a: quien, canal } : null;   // v797b: «canal git» no es nadie
  const t = (String(titulo || "").match(/^\s*([^·]{2,60}?)\s*·/) || [])[1] || "";
  const pal = t.split(/\s+/).filter(Boolean);
  const esPersona = pal.length >= 1 && pal.length <= 4 && pal.every((p) => /^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+$/.test(p))
    && esPersonaSol(t) && (pal.length >= 2 || PERSONAS_SOL.includes(sinTildes(pal[0])));
  return esPersona ? { a: t, canal: /^(jira|correo|chat|slack|reuni)/i.test(canal) ? canal : "" } : null;
}
// ¿consta que ya se le contestó? Una frase con su nombre y «enviado/contestado/respondido/avisado…» sin «no/falta/aún no».
function respondidoA(msgs, sol) {
  const noms = String(sol.a || "").split(/\s+/).map(sinTildes).filter((n) => n.length >= 3);
  const VERBO = /\b(enviad[oa]s?|mandad[oa]s?|contestad[oa]|respondid[oa]|avisad[oa]|le he (?:contestado|respondido|escrito|mandado|enviado|avisado)|le hemos (?:contestado|respondido|escrito)|ya (?:lo )?sabe|hablo con|ha hablado con|hablamos con)\b/;   // (v810: «Humano ya habló con Marta»)
  return (msgs || []).some((m) => textoPlano(m.texto).split(/(?<=[.!?\n])\s+/).some((fr) => { const x = sinTildes(fr);
    return VERBO.test(x) && noms.some((n) => new RegExp("\\b" + n + "\\b").test(x)) && !/\b(no|falta|aun no|pendiente|sigue esperando)\b/.test(x); }));
}
// v797 #24 (salían de golpe muchos «¿Le contesto a…?», con [hecho] de hace casi dos semanas y la misma persona en varias entradas):
// - antigüedad: solo se pregunta por cierres de las últimas SOL_MAX_H (36 h, relativa: una fecha fija rompe los casos de tests viejos); un
//   [hecho] más viejo cierra como antes de v778 (36 h a las 8:30 deja lo del día anterior; 72 h cubriría el fin de semana)
// - una persona, una entrada: lo que se le debe a la misma persona («¿Le contesto a…?», «¿OK a enviar esto a…?», «¿envío a…?»)
//   va junto en «Te toca» («Lu: 3 temas (¿le contesto?)», teTocaGrupo con los hilos); los demás hilos del grupo esperan detrás
// - tope: como mucho SOL_TOPE personas con «¿Le contesto a…?» a la vez; las demás, en cola hasta que contestes las de arriba.
//   Sin estado en disco. Un OK que pidió una IA («¿OK a enviar esto a…?») no entra en el tope: nunca se esconde.
const SOL_MAX_H = 36, SOL_TOPE = 3;
const ALIAS_SOL = { lu: "lucia" };
function personaRespuesta(P) {
  if (!P) return null;
  let n = "";
  if (P.solicitante) n = String(P.para || "");
  else { const r = String(P.pregunta || "").match(/¿\s*(?:OK a (?:enviar|mandar)(?: esto| este texto| el mensaje)?|Le contesto|Le respondo|env[ií]o(?: [^?]{0,40}?)?)\s+a\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+(?:\s+y\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)?)/); n = r ? r[1] : ""; }
  const pal = n.trim().split(/\s+/).filter(Boolean); if (!pal.length) return null;
  const k = sinTildes(pal[0]);
  return { clave: ALIAS_SOL[k] || k, nombre: /\sy\s/.test(n) ? n.trim() : pal[0] };
}
// lo agrupa sobre los hilos de analizar() antes de construir deTi; `enDeTi(h)` = el filtro de deTi (lo resuelto por Humano no cuenta)
function agrupaRespuestas(hilos, enDeTi) {
  const grupos = new Map();
  for (const h of hilos) {
    if (h.estado !== "humano" || h.retenido || !h.pideOk || !enDeTi(h)) continue;
    const p = personaRespuesta(h.pideOk); if (!p) continue;
    if (!grupos.has(p.clave)) grupos.set(p.clave, { ...p, hs: [] });
    grupos.get(p.clave).hs.push(h);
  }
  const aparta = (h, motivo, cola) => {
    h.estadoReal = h.estado; h.cajaReal = h.caja; h.colaSol = { ...cola, pideOk: h.pideOk, texto: motivo };
    h.estado = "pausa"; h.caja = "esperando"; h.cajaPor = h.motivo = motivo; h.pideOk = null; h.opciones = []; delete h.teToca;
  };
  // por antigüedad: primero la persona que lleva más esperando
  const lista = [...grupos.values()].map((g) => ({ ...g, hs: g.hs.sort((a, b) => ((a.pideOk.t || a.desde || 0) - (b.pideOk.t || b.desde || 0))) }))
    .sort((a, b) => ((a.hs[0].pideOk.t || 0) - (b.hs[0].pideOk.t || 0)));
  let nSol = 0;
  for (const g of lista) {
    g.nombre = personaRespuesta(g.hs[0].pideOk).nombre;   // como lo llama el primero («Lu», «Lucía»…)
    const soloSol = g.hs.every((h) => h.pideOk.solicitante);
    if (soloSol && nSol >= SOL_TOPE) { for (const h of g.hs) aparta(h, `📨 En cola: «¿Le contesto a ${g.nombre}?» sale cuando contestes las de arriba`, { persona: g.nombre, cola: true }); continue; }
    if (soloSol) nSol++;
    const [rep, ...resto] = g.hs;
    if (!resto.length) continue;
    rep.teToca = `${g.nombre}: ${g.hs.length} temas (${soloSol ? "¿le contesto?" : "¿OK a contestarle?"})`;
    rep.teTocaGrupo = { persona: g.nombre, hilos: g.hs.map((h) => ({ ts: h.ts, titulo: h.titulo })) };
    for (const h of resto) aparta(h, `📨 Va junto con «${String(rep.titulo || "").slice(0, 80)}» en «Te toca» (${rep.teToca})`, { persona: g.nombre, grupo: rep.ts });
  }
}
// el borrador exacto que se le mandaría (nada se envía sin tu OK): «Hola <nombre>, ya está: <resumen del [hecho]>»
function borradorSolicitante(sol, textoHecho, hecho) {
  const nombre = String(sol.a || "").split(/\s+/).find((p) => PERSONAS_SOL.includes(sinTildes(p))) || String(sol.a || "").split(/\s+/)[0];
  // el resumen del [hecho: …] va primero (dice qué se hizo); si no lo hay, el texto del mensaje sin etiquetas
  let res = typeof hecho === "string" ? hecho.replace(/\s+/g, " ").trim() : "";
  if (!res) res = textoPlano(textoHecho || "").replace(/\[[^\]]*\]/g, " ").replace(/^\s*(Coo|Claude|Cursor|Grok)\s*:\s*/i, "").replace(/\s+/g, " ").trim();
  return "Hola " + nombre + ", ya está: " + res.slice(0, 600);
}
// v810 P1: si el
// cierre lo decidió Humano (lo dice el [hecho] o lo pide su último mensaje antes del [hecho]), no hay «¿Le contesto a X?": cierra.
const CIERRE_J = /\b(cierra(?:lo)?|cierralo|cerramos|cerrarlo|cerrar el tema|da(?:lo)? por cerrado|ya (?:lo )?he hecho|mas que cerrado|ya esta cerrado)\b/;
const CIERRE_J_IA = /\b(cerrado por humano|lo diste por (?:cerrado|resuelto)|humano ya (?:hablo|ha hablado|le dijo|le contesto|le escribio)|hechos? por ti)\b/;
function cierreDeHumano(conv, mEtq, hecho) {
  if (CIERRE_J_IA.test(sinTildes(textoPlano(mEtq.texto || "") + " " + (typeof hecho === "string" ? hecho : "")))) return true;
  const i = (conv || []).findIndex((m) => m.ts === mEtq.ts);
  for (let j = i - 1; j >= 0 && j >= i - 3; j--) if (conv[j].quien === "Humano") return CIERRE_J.test(sinTildes(textoPlano(conv[j].texto || "")));
  return false;
}
// v810 P1c: un borrador con ids, correos, nombres
// de IAs o de Humano, o que habla de la propia persona en tercera, no se le puede enseñar: no es «Te toca»; lo redacta el coordinador.
function borradorInterno(texto, sol) {
  const cuerpo = String(texto || "").replace(/^Hola [^,]*, ya está:\s*/, ""), x = sinTildes(cuerpo);
  const noms = String((sol && sol.a) || "").split(/\s+/).map(sinTildes).filter((n) => n.length >= 3);
  return /\b00[0-9A-Za-z]{13}(?:[0-9A-Za-z]{3})?\b/.test(cuerpo) || /[\w.-]+@[\w-]+\.[a-z]/i.test(cuerpo)
    || /\b(humano|claude|coo|cursor|grok|otro ok|te toca|no he escrito)\b/.test(x) || noms.some((n) => new RegExp("\\b" + n + "\\b").test(x));
}
// v810 P3: tema de la propia Oficina: el título habla del Edificio, de la Oficina, de sus beta testers o de cómo trabajamos (no la planta
// «Canal e IAs» entera: «prueba» o «canal» salen también en temas de clientes)
const temaDeLaOficina = (titulo) => /\b(edificio|oficina)\b|beta[- ]?testers?|c[oó]mo trabajamos/i.test(String(titulo || ""));
// v806: el informe posterior de la IA que preguntó o de la que lo iba a
// hacer, sin etiqueta y sin preguntar nada, que da por hecho lo que se preguntaba (hecho/rebasada/actualizada… del mismo asunto: el mismo
// ticket o PR y una palabra más, o tres palabras si no hay ticket), deja la pregunta vieja fuera de «Te toca». Una pregunta viva se queda:
// si el informe dice que falta algo o que espera el OK («sin tocar nada hasta tu OK»), pregunta otra cosa o habla de otro asunto.
const IAS_INF = ["Coo", "Claude", "Cursor", "Grok"];
const HECHO_INF = /\b(hech[oa]s?|list[oa]s?|terminad[oa]s?|completad[oa]s?|aplicad[oa]s?|rebasad[oa]s?|actualizad[oa]s?|alinead[oa]s?|enviad[oa]s?|mergead[oa]s?|integrad[oa]s?|subid[oa]s?|desplegad[oa]s?|publicad[oa]s?|cread[oa]s?|corregid[oa]s?|arreglad[oa]s?|asignad[oa]s?|resuelt[oa]s?|ya esta(?:n)? (?:hech|list|aplicad|subid|en qa|en prod))/;
const FALTA_INF = /\b(list[oa]s? para|tienes que|falta|faltan|pendiente|pendientes|aun no|todavia no|sin tocar|sin hacer|no (?:he|hemos|ha) (?:tocado|hecho|empezado)|no (?:esta|estan|queda|quedan) (?:hech|list|aplicad|termin|actualiz|rebasad)|(?:hasta|espero|esperando|necesito|pendiente de) (?:tu|el) (?:ok|si)\b|cuando (?:me )?(?:des|digas)|tras (?:tu|el) ok)/;
const STOP_INF = /^(como|para|sobre|desde|hasta|cuando|antes|despues|tras|este|esta|esto|estos|estas|todo|toda|todos|todas|mismo|misma|claude|cursor|grok|humano|que|pero|porque|solo|tambien|ahora|luego|hace|hacer|tiene|tienen|puede|queda|quedan|sigue|siguen)$/;
const clavesInf = (t) => {
  const x = sinTildes(String(t || "").replace(/«[^»]*»/g, " ")), ID = /\b[a-z]{2,8}-\d{2,6}\b|#\d{3,5}\b/g;
  return { ids: new Set(x.match(ID) || []), pal: new Set((x.replace(ID, " ").match(/[a-zñ0-9]{4,}/g) || []).filter((w) => !STOP_INF.test(w)).map((w) => w.slice(0, 5))) };
};
function informeCierraPregunta(conv, mEtq, etq) {
  if (!mEtq || !etq || !etq.toca || !IAS_INF.includes(mEtq.quien)) return null;
  const tras = (conv || []).filter((m) => tsMs(m.ts) > tsMs(mEtq.ts));
  const mI = tras.filter((m) => !m.ofi && !/^\s*(?:🤖|:robot_face:)\s*[*_]*\s*Oficina\b/u.test(textoPlano(m.texto || ""))).pop();
  if (!mI || !IAS_INF.includes(mI.quien) || etiquetaDe(mI) || tras.some((m) => m.quien === "Humano")) return null;
  const hace = (etq.hace && (etq.hace.ias || [etq.hace.ia])) || [];
  const suyos = new Set([mEtq.quien, ...hace, ...IAS_INF.filter((ia) => new RegExp("\\b" + ia + "\\b").test(etq.toca))]);
  if (!suyos.has(mI.quien)) return null;
  const txt = textoPlano(mI.texto || ""), x = sinTildes(txt).replace(/\s+/g, " ");
  if (/¿[^?¿]{3,}\?/.test(txt.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, "")) || FALTA_INF.test(x) || !HECHO_INF.test(x)) return null;
  const q = clavesInf(etq.toca), r = clavesInf(txt);
  const idsC = [...q.ids].filter((i) => r.ids.has(i)).length, palC = [...q.pal].filter((w) => r.pal.has(w)).length;
  return (idsC ? palC >= 1 : (!q.ids.size || !r.ids.size) && palC >= 3) ? mI : null;
}
const esRaiz = (m) => (!m.subtype || m.subtype === "bot_message") && (!m.thread_ts || m.thread_ts === m.ts);
const DIAS_SLACK = 14, VIEJOS_POR_VUELTA = 6;
let slackViejos = [];
// v683: latidos de trabajo (herramientas/trabajando.js): los de este equipo en ~/.canal-logs/latidos.json; los del otro, de la rama
// «latidos» del repo del Edificio, traídos cada 2 min sin bloquear la vuelta
const TRABAJANDO = require(path.join(__dirname, "..", "herramientas", "trabajando.js"));
let latidosOtro = [], latidosOtroEnCurso = false;
async function traeLatidosOtro(raiz = path.join(__dirname, "..")) {
  if (latidosOtroEnCurso || PRUEBAS) return; latidosOtroEnCurso = true;
  try {
    await run("git", ["-C", raiz, "fetch", "-q", "origin", `+refs/heads/${TRABAJANDO.RAMA}:refs/remotes/origin/${TRABAJANDO.RAMA}`], { timeout: 60e3 });
    const ls = await run("git", ["-C", raiz, "ls-tree", "--name-only", `origin/${TRABAJANDO.RAMA}`], { timeout: 30e3 });
    const fich = String(ls.out || "").split(/\r?\n/).map((x) => x.trim()).filter((f) => /^latidos--.+\.json$/.test(f) && f !== `latidos--${EQUIPO}.json`);
    const todo = [];
    for (const f of fich) { const r = await run("git", ["-C", raiz, "show", `origin/${TRABAJANDO.RAMA}:${f}`], { timeout: 30e3 }); try { const x = JSON.parse(r.out || "[]"); if (Array.isArray(x)) todo.push(...x); } catch (e) {} }
    latidosOtro = todo;
  } catch (e) {} finally { latidosOtroEnCurso = false; }
}
const leeLatidos = () => [].concat(LECTOR_VUELTA(path.join(LOGS, "latidos.json"), (t) => { try { const x = JSON.parse(t || "[]"); return Array.isArray(x) ? x : []; } catch (e) { return []; } }) || [], latidosOtro);
// v779: Coo publicó dos veces el mismo texto con su conector, con 24 s de diferencia, tras un solo aviso. Si la misma app (o bot) publica el mismo texto
// en el mismo hilo con menos de 2 min de diferencia, se queda el primero, en la sala y en lo que se cuenta. Con 2 min o más, o si lo
// escribe una persona, se quedan todos.
const REPETIDO_SEG = 120;
function quitaRepetidos(msgs, seg = REPETIDO_SEG) {
  const vistos = [];
  return (msgs || []).filter((m) => {
    const app = m && (m.app_id || m.bot_id), texto = String((m && m.text) || "").replace(/\s+/g, " ").trim();
    if (!app || !texto) return true;
    const clave = app + "|" + (m.user || "") + "|" + texto, t = parseFloat(m.ts) || 0;
    if (vistos.some((v) => v.clave === clave && Math.abs(t - v.t) < seg)) return false;
    vistos.push({ clave, t }); return true;
  });
}
// v779: el envío de la oficina (POST /api/enviar, sale tal cual) es idempotente: el mismo texto al mismo hilo antes de 2 min no sale
// otra vez (doble clic, reintento); se contesta ok con el enlace del primero. Si Slack lo rechaza, se suelta y se puede reintentar.
const enviadosHilo = new Map();
function reservaEnvio(hilo, texto, ahora = Date.now(), mapa = enviadosHilo, seg = REPETIDO_SEG) {
  for (const [k, v] of mapa) if (ahora - v.t >= seg * 1000) mapa.delete(k);
  const clave = String(hilo) + "\n" + String(texto || "").replace(/\s+/g, " ").trim(), prev = mapa.get(clave);
  if (prev) return { repetido: true, ts: prev.ts, hace: Math.max(0, Math.round((ahora - prev.t) / 1000)) };
  const e = { t: ahora, ts: "" }; mapa.set(clave, e);
  return { repetido: false, apunta: (ts) => { e.ts = String(ts || ""); }, suelta: () => { if (mapa.get(clave) === e) mapa.delete(clave); } };
}
async function leerSlack() {
  const ventana = Date.now() / 1000 - VENTANA_H * 3600;
  let cursor = "", todos = [];
  for (let pag = 0; pag < 6; pag++) {
    const h = await slack("conversations.history", { channel: CH, limit: 200, oldest: (Date.now() / 1000 - DIAS_SLACK * 86400).toFixed(6), ...(cursor ? { cursor } : {}) });
    todos.push(...(h.messages || [])); cursor = h.response_metadata && h.response_metadata.next_cursor; if (!cursor) break;
  }
  const reciente = (m) => Math.max(parseFloat(m.ts), parseFloat(m.latest_reply || 0)) >= ventana;
  const raices = todos.filter(esRaiz).filter(reciente);
  // v540: los viejos, con su hilo de la caché; los que falten, unos pocos por vuelta (después de los recientes: no frenan el arranque)
  const viejos = todos.filter(esRaiz).filter((m) => !reciente(m));
  const faltan = viejos.filter((r) => { const c = r.reply_count && cacheReplies.get(r.ts); return r.reply_count && !(c && c.latest === r.latest_reply); }).slice(0, VIEJOS_POR_VUELTA);
  // v350: los hilos que hay que (re)leer, de 4 en 4 (antes, uno detrás de otro: al arrancar, ≈ 36 llamadas seguidas, 5,5 s).
  // Lejos del límite de Slack para conversations.replies; y si frena, slack() espera lo que diga y reintenta.
  const pend = raices.filter((r) => { const c = r.reply_count && cacheReplies.get(r.ts); return r.reply_count && !(c && c.latest === r.latest_reply); });
  const traidos = new Map();
  for (let i = 0; i < pend.length; i += 4) {
    const lote = pend.slice(i, i + 4), res = await Promise.all(lote.map((r) => repliesTodas(r.ts)));
    lote.forEach((r, k) => traidos.set(r.ts, res[k]));
  }
  const hiloDe = (r, msgs) => ({ ts: r.ts, msgs: msgs.map((m) => {
      const q = quien(m), texto = emojiSlack(String(m.text || "").replace(/\s*[*_]*Enviado usando[*_]*\s*<@U[A-Z0-9]+>\s*$/i, ""));
      const pj = q === "Claude" && (texto.match(PRIV_J) || [])[1];
      return { ts: m.ts, quien: pj ? "Humano" : q, texto, menc: menciones(m.text), ...(pj ? { privJ: pj.trim() } : {}), ...(m.app_id === APP_OFICINA ? { ofi: true } : {}) };
    }) });
  const soloMsgs = (rep) => quitaRepetidos((rep.messages || []).filter((m) => !m.subtype || m.subtype === "bot_message" || m.subtype === "thread_broadcast"));   // v779
  const hilos = [];
  for (const r of raices) {
    let msgs = [r];
    if (r.reply_count) {
      const c = cacheReplies.get(r.ts);
      if (c && c.latest === r.latest_reply) msgs = c.msgs;
      else {
        const rep = traidos.get(r.ts) || await repliesTodas(r.ts);
        msgs = soloMsgs(rep);
        cacheReplies.set(r.ts, { latest: r.latest_reply, msgs, visto: Date.now() });
      }
    }
    const c = cacheReplies.get(r.ts); if (c) c.visto = Date.now();
    hilos.push(hiloDe(r, msgs));
  }
  // v540: los viejos (de 36 h a 14 días): primero los que faltan (pocos por vuelta), luego los que ya están en la caché
  for (let i = 0; i < faltan.length; i += 3) {
    const lote = faltan.slice(i, i + 3), res = await Promise.all(lote.map((r) => repliesTodas(r.ts).catch(() => null)));
    lote.forEach((r, k) => { if (res[k]) cacheReplies.set(r.ts, { latest: r.latest_reply, msgs: soloMsgs(res[k]), visto: Date.now() }); });
  }
  const vs = [];
  for (const r of viejos) {
    const c = r.reply_count ? cacheReplies.get(r.ts) : null;
    if (r.reply_count && !(c && c.latest === r.latest_reply)) continue;   // (aún sin traer: en otra vuelta)
    if (c) c.visto = Date.now();
    vs.push(hiloDe(r, c ? c.msgs : [r]));
  }
  // v683: el hilo «🫀 Latidos de las IAs» de v681 no sale de aquí: ni sala, ni lista de temas, ni «Te toca», ni línea, ni semana,
  // ni avisos. Los latidos ya no van por Slack (herramientas/trabajando.js)
  const noLat = (h) => !TRABAJANDO.esHiloLatidos(h.ts, ((h.msgs || [])[0] || {}).texto || "");
  slackViejos = vs.filter(noLat);
  // v63: la caché no crece sin límite: fuera lo que no se ha visto en 15 días
  for (const [k, v] of cacheReplies) if (Date.now() - (v.visto || 0) > 15 * 86400e3) cacheReplies.delete(k);
  return hilos.filter(noLat);
}

// ---------- logs locales ----------
function leerLogs() {
  const ahora = Date.now();
  const frenos = lineas(path.join(LOGS, "freno.log"), 300).map((l) => {
    const m = l.match(/^(\S+) FRENO: no (?:abro|lanzo|llamo a) (\w+)?.*?hilo ([\d.]+)/);
    if (!m) return null;
    const ia = /Cursor/.test(l) ? "Cursor" : /Claude/.test(l) ? "Claude" : /Coo/.test(l) ? "Coo" : "?";
    return { t: ms(m[1]), ia, hilo: m[3] };
  }).filter((x) => x && ahora - x.t < 60 * MIN);
  const avisosCoo = lineas(path.join(LOGS, "avisar-coo.log"), 200).map((l) => {
    const m = l.match(/^(\S+) webhook de Coo \(hilo ([\d.]+).*?: http (\d+)\s*$/); if (!(m && m[3][0] === "2")) return null;
    const de = (l.match(/\(hilo [\d.]+, de (.+?)\): http \d+\s*$/) || [])[1] || "";   // v473: quién lo despertó (Humano, una IA, el canal git)
    return { t: ms(m[1]), hilo: m[2], de };
  }).filter(Boolean);
  const traspasos = lineas(path.join(LOGS, "traspasos.log"), 300).map((l) => {
    const [iso, tipo, ia, can, clave, tit] = l.split("\t"); return clave ? { t: ms(iso), tipo, ia, canal: can, clave, tit: tit || "" } : null;
  }).filter((x) => x && ahora - x.t < 24 * 3600e3);
  const frenosCoo = lineas(path.join(LOGS, "avisar-coo.log"), 200).map((l) => {
    const m = l.match(/^(\S+) FRENO: no llamo a Coo \(hilo ([\d.]+)/); return m ? { t: ms(m[1]), ia: "Coo", hilo: m[2] } : null;
  }).filter((x) => x && ahora - x.t < 60 * MIN);
  // sesiones de Claude por hilo: uuid -> hilo (v270: solo se relee si cambia la carpeta)
  const sesionHilo = sesionesPorHilo(path.join(LOGS, "sesiones-slack"));
  const lanzHilo = {}, colaHilo = {}, nadaHilo = {};
  for (const l of lineas(path.join(LOGS, "sesiones-slack.log"), 600)) {
    const m = l.match(/^(\S+) hilo ([\d.]+) quien=/); if (m) lanzHilo[m[2]] = Math.max(lanzHilo[m[2]] || 0, ms(m[1]));
    const c = l.match(/^(\S+) hilo ([\d.]+) (espera hueco|espera turno|modelo=)/);
    if (c) { const t = ms(c[1]); if (c[3] === "modelo=") { if (colaHilo[c[2]] && t >= colaHilo[c[2]].t) delete colaHilo[c[2]]; }
      else colaHilo[c[2]] = { t, por: c[3] === "espera hueco" ? "hueco" : "hilo" }; }
    const nd = l.match(/^(\S+) hilo ([\d.]+) terminó: NADA/); if (nd) nadaHilo[nd[2]] = Math.max(nadaHilo[nd[2]] || 0, ms(nd[1]));
  }
  for (const k of Object.keys(colaHilo)) if (ahora - colaHilo[k].t > 60 * MIN) delete colaHilo[k];
  // lanzamientos de Cursor por API desde Slack: log por lanzamiento, sin "estado final" = sigue
  const cursorSlack = [];
  try {
    for (const f of (pre.lista || fs.readdirSync(LOGS)).filter((f) => /^cursor-slack-.*\.log$/.test(f))) {
      const st = pre.st.get(f) || fs.statSync(path.join(LOGS, f));   // v515
      if (ahora - st.mtimeMs > 24 * 3600e3) continue;
      const t = pre.txt.has(f) ? pre.txt.get(f) : leer(path.join(LOGS, f));   // v515
      const hilo = (t.match(/hilo ([\d.]+)/) || [])[1];
      const agente = (t.match(/agente (bc-[\w-]+)/) || [])[1];
      const fin = (t.match(/estado final: (\w+)/) || [])[1];
      cursorSlack.push({ hilo, agente, fin, ini: st.birthtimeMs || st.mtimeMs, mod: st.mtimeMs, freno: /FRENO/.test(t) });
    }
  } catch (e) {}
  // agentes de Cursor lanzados por notas del canal git (esperar-bc-<id>.log)
  const esperas = [];
  try {
    for (const f of (pre.lista || fs.readdirSync(LOGS)).filter((f) => /^esperar-(bc-[\w-]+)\.log$/.test(f))) {
      const st = pre.st.get(f) || fs.statSync(path.join(LOGS, f));   // v515
      // v672: su primera línea dice de qué bloque es («canal C agente bc-… sha S [hilo H]») y al salir «estado final: X»
      const t = ahora - st.mtimeMs > 65 * MIN ? "" : pre.txt.has(f) ? pre.txt.get(f) : leer(path.join(LOGS, f));   // (las viejas ni se leen)
      const cab = (String(t || "").match(/^canal (\w+) agente \S+ sha ([0-9a-f]{7,})(?: hilo ([\d.]+))?/m) || []);
      esperas.push({ agente: f.replace(/^esperar-|\.log$/g, ""), mod: st.mtimeMs, ini: st.birthtimeMs || st.mtimeMs,
        canal: cab[1] || "", sha: cab[2] || "", hilo: cab[3] || "", fin: (String(t || "").match(/estado final: (\S+)/) || [])[1] || "" });
    }
  } catch (e) {}
  // escucha: última línea "arranco"/"conectado"
  const esc = lineas(path.join(LOGS, "escucha-slack.log"), 200);
  const ultEsc = esc.length ? ms(esc[esc.length - 1].split(" ")[0]) : 0;
  const conexion = estadoEscucha(esc, ahora);   // v204
  const lanz = lineas(path.join(HOME, ".canal-lanzamientos.log"), 400).map((l) => {
    const [e, q, h] = l.split(/\s+/); return { t: +e * 1000, quien: q, hilo: h };
  }).filter((x) => ahora - x.t < 60 * MIN);
  const arranquesCursor = lineas(path.join(LOGS, "cursor-arranques.log"), 100).map((l) => {
    const m = l.match(/^(\S+) (SI|NO) (hilo|canal) (\S+)\s*(.*)$/); return m ? { t: ms(m[1]), ok: m[2] === "SI", hilo: m[3] === "hilo" ? m[4] : null, canal: m[3] === "canal" ? m[4] : null, info: m[5].slice(0, 160) } : null;
  }).filter((x) => x && ahora - x.t < 24 * 3600e3);
  return { arranquesCursor, frenos: frenos.concat(frenosCoo), avisosCoo, sesionHilo, lanzHilo, colaHilo, nadaHilo, cursorSlack, esperas, ultEsc, lanz, conexion, escLineas: esc,
    timbreHilo: LECTOR_VUELTA(path.join(LOGS, "timbre-hilo.txt"), (t) => (t == null ? "" : t)).trim(), traspasos, latidos: leeLatidos(), delegados: leeDelegados(), retenidos: canal.leeRetenidos(LOGS), juntados: leeJuntados(), estoyEnEllo: leeEnEllo() };   // v640: timbre-hilo.txt sin bloquear (25/11: 2,5 s)
}
const TEXTO_EN_ELLO = "Lo he visto, estoy en ello 👀";
const EN_ELLO = path.join(LOGS, "estoy-en-ello.json");
function leeEnEllo(f = EN_ELLO) { try { return JSON.parse(leer(f) || "{}") || {}; } catch (e) { return {}; } }
const JUNTADOS = path.join(LOGS, "juntados.txt");
function leeJuntados(f = JUNTADOS) {
  const o = { si: [], no: [] };
  for (const l of leer(f).replace(/^﻿/, "").split(/\r?\n/)) {
    const m = l.trim().match(/^(no\s+)?(\d{9,}\.\d{6})\s+(\d{9,}\.\d{6})\b/i); if (!m) continue;
    const lista = m[1] ? o.no : o.si;
    if (!lista.some((x) => x[0] === m[2] && x[1] === m[3])) lista.push([m[2], m[3]]);   // el mismo par dos veces (doble clic, dos pestañas) cuenta una
  }
  return o;
}
const DELEGADOS = path.join(LOGS, "delegados");
function leeDelegados(dir = DELEGADOS) {
  const o = {};
  let fichs = []; try { fichs = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (e) { return o; }
  for (const f of fichs) {
    const quien = f.replace(/\.txt$/i, "");
    for (const l of leer(path.join(dir, f)).replace(/^﻿/, "").split(/\r?\n/)) {
      const m = lineaDelegado(l);
      if (!m || (m[1] && m[1] !== CH)) continue;   // (otro canal: la oficina solo mira #canal-humano)
      o[m[2]] = { quien, nota: String(m[3] || "").replace(/^[-—·:|]\s*/, "").trim().slice(0, 140) };
    }
  }
  return o;
}
// una línea de delegados/<coordinador>.txt → [, canal|undefined, ts del hilo, nota] (null: vacía, comentario o no se entiende)
function lineaDelegado(l) {
  const s = String(l || "").trim(); if (!s || s.startsWith("#")) return null;
  const enl = s.match(/\/archives\/(C[A-Z0-9]+)\/p(\d{10})(\d{6})\b\S*\s*(.*)$/);
  return enl ? [null, enl[1], `${enl[2]}.${enl[3]}`, enl[4]] : s.match(/^(?:(C[A-Z0-9]{6,})\s+)?(\d{9,}\.\d{6})\b\s*(.*)$/);
}
const COORDINADORES = Array.isArray(CONF.coordinadores) ? CONF.coordinadores.map((c) => String((c && c.id) || "").toLowerCase()).filter((x) => x && x !== "jefe")
  : [], ES_COORD = /^coord-[a-z0-9][a-z0-9-]{1,30}$/;
function coordinadores(dir = DELEGADOS) {
  let fichs = []; try { fichs = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)).map((f) => f.replace(/\.txt$/i, "").toLowerCase()); } catch (e) {}
  return [...new Set(COORDINADORES.concat(fichs.filter((f) => ES_COORD.test(f)).sort()))];
}
function apuntaDelegado(quien, hilo, nota, si, dir = DELEGADOS) {
  const guarda = (f, lineas) => { const t = lineas.join("\n").replace(/\n+$/, "") + "\n"; fs.writeFileSync(f + ".tmp", t); fs.renameSync(f + ".tmp", f); };
  let fichs = []; try { fichs = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (e) {}
  let quitados = 0;
  for (const f of fichs) {
    if (si && f.toLowerCase() === quien + ".txt") continue;
    const ls = leer(path.join(dir, f)).replace(/^﻿/, "").split(/\r?\n/), sin = ls.filter((l) => { const m = lineaDelegado(l); return !(m && m[2] === hilo && (!m[1] || m[1] === CH)); });
    if (sin.length !== ls.length) { quitados += ls.length - sin.length; guarda(path.join(dir, f), sin); }
  }
  if (!si) return { quitados };
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, quien + ".txt"), limpia = String(nota || "").replace(/\s+/g, " ").replace(/^[-—·:|#\s]+/, "").trim().slice(0, 140);
  const ls = (leer(f).replace(/^﻿/, "") || `# hilos que lleva ${quien} (una línea por hilo: «${CH} <ts del hilo> — nota»; ver COMO-FUNCIONA.md, v549 y v555)\n`).split(/\r?\n/);
  const ya = ls.some((l) => { const m = lineaDelegado(l); return m && m[2] === hilo && (!m[1] || m[1] === CH); });
  if (!ya) guarda(f, ls.filter((l, i) => l.trim() || i < ls.length - 1).concat(`${CH} ${hilo}${limpia ? " — " + limpia : ""}`));
  return { quitados, ya };
}

// v562 [profunda]: el estado de los coordinadores y lo de Salesforce que pasa solo a coord-salesforce (coordinadores.js)
const COORD = require("./coordinadores.js");
if (!PRUEBAS) COORD.configura(CONF.coordinadores, CONF.edificio.proyectoClaude);
// v585: justo antes de publicar el estado, TODO tema queda en
const BOTONES = require("./botones.js");   // v716
// uno de estos h.dueno.tipo: "humano" | "cerrado" | "otro" (persona o proceso con nombre) | "ia" (con señal, o de paso y con plazo).
// Añade el campo y, si hace falta, la caja y «Te toca»; NO reescribe h.estado ni h.motivo. No lanza nada: lo que nadie lleva se apunta en
// ~/.canal-logs/temas-sin-dueno.json y lo recoge el guardián (Claude restringido, una vez por respuesta). Sin guardián activo, a Humano.
// v592: «despiertos» o «en reposo», de la misma función que usan guardián y vigía (herramientas/humano-activo.js)
// v628: con `sinBloqueo`, la señal (humano-activo.json) sale de LECTOR_VUELTA (lo último leído; la nueva, en asíncrono) en vez de
// leerla síncrona tres veces por vuelta. Sin él, como antes (pruebas y quien lo llame fuera de la vuelta).
const lecturaJA = (txt, err) => txt != null ? { txt } : { error: (err && err.code) || "ENOENT" };
function vigilanciaAhora(logs = LOGS, ahora = Date.now(), sinBloqueo = false) {
  try { const A = require("../herramientas/humano-activo.js");
    return A.vigilancia({ logs, ahora, ...(sinBloqueo ? { lectura: LECTOR_VUELTA(path.join(logs, A.FICH), lecturaJA) } : {}) }); } catch (e) { return { despiertos: false, causa: "sin-modulo", texto: "En reposo: no puedo leer la actividad de Humano", ultima: 0 }; }
}
// v627: con el disco atascado, una lectura síncrona en cada vuelta deja a la oficina sin contestar (medido: hasta 10 s en
// guardian-marca.json, apuntes.json y temas-despertados.json). Una
// lectura síncrona deja a la oficina sin contestar. lectorSinBloqueo(f, parse) devuelve lo último leído y, si tiene más de `edad` ms,
// pide la lectura nueva en asíncrono (fs.promises: no para la oficina); la vuelta siguiente ya la ve. Solo la PRIMERA vez se lee
// síncrono (al arrancar, como antes). pon(f, txt) deja lo que acaba de escribir la propia oficina, para no enseñar lo de antes.
// La edad va con el reloj del proceso (performance.now), no con Date, que las pruebas congelan.
function lectorSinBloqueo({ edad = 2000, reloj = () => performance.now(), leeAsync = (f) => fs.promises.readFile(f, "utf8"),
  leeSync = (f) => fs.readFileSync(f, "utf8") } = {}) {
  const c = new Map();
  // (v628: parse recibe también el error de la lectura, para distinguir «no existe» de «ilegible»)
  const texto = (fn, f) => { try { return [fn(f), null]; } catch (e) { return [null, e]; } };
  function lee(f, parse) {
    let e = c.get(f);
    if (!e) { e = { parse, v: parse(...texto(leeSync, f)), t: reloj(), enCurso: false, gen: 0 }; c.set(f, e); return e.v; }
    if (!e.enCurso && reloj() - e.t >= edad) {
      e.enCurso = true; const gen = e.gen;
      Promise.resolve().then(() => leeAsync(f)).then((txt) => [txt, null], (err) => [null, err])
        .then(([txt, err]) => { if (e.gen === gen) e.v = e.parse(txt, err); }).catch(() => {})
        .finally(() => { e.t = reloj(); e.enCurso = false; });
    }
    return e.v;
  }
  // (v640: con `parse`, pon también lo que aún no se había leído nunca: el gesto de Humano antes de la primera vuelta)
  lee.pon = (f, txt, parse) => { const e = c.get(f); if (e) { e.gen++; e.v = e.parse(txt); e.t = reloj(); } else if (parse) c.set(f, { parse, v: parse(txt), t: reloj(), enCurso: false, gen: 0 }); };
  return lee;
}
const jsonONull = (txt) => { try { return txt == null ? null : JSON.parse(txt); } catch (e) { return null; } };
// v627: la señal para el guardián, escrita sin parar la oficina (entera o nada, como antes). Con una escritura en curso, no se pide
// otra: devuelve false y la vuelta siguiente lo vuelve a intentar.
const escribiendoSB = new Set();
// v640: la escritura en sí (entera o nada, por un .tmp), para quien quiera esperarla (leerConsumo); true si quedó escrita
const escribeEntero = (f, txt) => { const tmp = `${f}.${process.pid}.tmp`;
  return fs.promises.mkdir(path.dirname(f), { recursive: true }).then(() => fs.promises.writeFile(tmp, txt)).then(() => fs.promises.rename(tmp, f)).then(() => true)
    .catch(() => fs.promises.unlink(tmp).catch(() => {}).then(() => false)); };
function escribeSinBloquear(f, txt) {
  if (escribiendoSB.has(f)) return false;
  escribiendoSB.add(f);
  escribeEntero(f, txt).finally(() => escribiendoSB.delete(f));
  return true;
}
const LECTOR_VUELTA = lectorSinBloqueo();
// v640 (lo que v628 dejó síncrono en cada vuelta y en cada /api/estado): la fecha de index.html (la versión de la página) y si
// existen los interruptores cursor-apagado/grok-apagado, con la misma regla: lo último mirado y, si tiene más de 2 s, se mira otra
// vez en asíncrono (la primera vez, síncrono, al arrancar). Son stat, no lecturas, pero con el disco atascado paran igual (19/11
// 12:16: «statSync index.html tardó 9.6 s»).
const FECHA_VUELTA = lectorSinBloqueo({ leeSync: (f) => fs.statSync(f).mtimeMs, leeAsync: (f) => fs.promises.stat(f).then((s) => s.mtimeMs) });
const fechaSinBloqueo = (f) => FECHA_VUELTA(f, (m) => (typeof m === "number" ? m : 0));
const EXISTE_VUELTA = lectorSinBloqueo({ leeSync: (f) => fs.existsSync(f), leeAsync: (f) => fs.promises.access(f).then(() => true, () => false) });
const existeSinBloqueo = (f) => EXISTE_VUELTA(f, (v) => v === true);
const INDEX_HTML = path.join(__dirname, "public", "index.html");
// v660 (Humano, 26/11 19:22: «me temo que no se ha corregido»): la versión de la página (si cambia, la pestaña abierta se recarga sola,
// v106) era solo la fecha de index.html. v654 tocó solo refugio-*.js: la oficina se reinició con el código nuevo pero la pestaña abierta
// no se enteraba y seguía con el Refugio viejo hasta darle a F5. Ahora es la fecha más nueva de TODO lo que sirve public/ (sin bloquear:
// la lista de ficheros se relee en segundo plano cada 30 s y cada fecha con fechaSinBloqueo).
const listasPag = new Map();
// v743: versión de la app de escritorio que hay ahora en app-pc (la misma cuenta que construir.ps1: sha256 de las 4 fuentes
// seguidas sin retornos de carro, 12 primeras). Dentro de la app, si no coincide con la del exe, la hoja ↻ ofrece actualizarla. Se calcula una vez:
// las fuentes solo cambian con un estreno, y cada estreno es un proceso nuevo.
let verAppPc;
function versionAppPc() {
  if (verAppPc === undefined) {
    try {
      const h = require("crypto").createHash("sha256"), d = path.join(__dirname, "app-pc");
      for (const f of ["OficinaApp.cs", "OficinaVentana.cs", "espera.html", "construir.ps1"]) h.update(fs.readFileSync(path.join(d, f)).filter((b) => b !== 13));
      verAppPc = h.digest("hex").slice(0, 12);
    } catch (e) { verAppPc = null; }
  }
  return verAppPc;
}
function versionPagina(dir = path.dirname(INDEX_HTML)) {
  let l = listasPag.get(dir);
  if (!l) { let fs0 = []; try { fs0 = fs.readdirSync(dir).filter((f) => /\.(html|js|css|webmanifest)$/i.test(f)); } catch (e) {} l = { fs: fs0, t: Date.now(), leyendo: false }; listasPag.set(dir, l); }
  else if (Date.now() - l.t > 30e3 && !l.leyendo) { l.leyendo = true; fs.promises.readdir(dir).then((xs) => { l.fs = xs.filter((f) => /\.(html|js|css|webmanifest)$/i.test(f)); }, () => {}).finally(() => { l.t = Date.now(); l.leyendo = false; }); }
  let v = 0; for (const f of l.fs) v = Math.max(v, fechaSinBloqueo(path.join(dir, f)));
  return v;
}
// v628: un gesto de Humano en la página: se marca (como siempre, humano-activo.js) y entra ya en lo que lee la vuelta (LECTOR_VUELTA.pon)
// v640: sin leer ni escribir en síncrono (antes, A.marca en cada POST humano: lee y escribe humano-activo.json). Lo de antes sale de
// LECTOR_VUELTA (que ya tiene lo último que se marcó, con pon) y se escribe con escribeSinBloquear; con otra escritura en curso, se
// reintenta al terminar con la marca más nueva (guardián y vigía la leen del disco). Las mismas reglas que A.marca: nunca retrocede
// ni apunta al futuro.
const marcaPend = new Map();
function escribeMarca(f) {
  const t = marcaPend.get(f); if (t == null) return;
  if (escribeSinBloquear(f, JSON.stringify({ t }))) { marcaPend.delete(f); return; }
  setTimeout(() => escribeMarca(f), 50).unref();
}
function marcaHumano(logs = LOGS, t = Date.now()) {
  const A = require("../herramientas/humano-activo.js"), f = path.join(logs, A.FICH);
  const nueva = t; if (!Number.isFinite(nueva) || nueva <= 0 || nueva <= A.lee(logs, t, LECTOR_VUELTA(f, lecturaJA)).t) return false;
  LECTOR_VUELTA.pon(f, JSON.stringify({ t: nueva }), lecturaJA);
  marcaPend.set(f, nueva); escribeMarca(f); return true;
}
const vueltaSinBloqueo = { lee: (f) => LECTOR_VUELTA(f, jsonONull), escribe: escribeSinBloquear, vigila: (logs, ahora) => vigilanciaAhora(logs, ahora, true) };   // v628: y vigila
const DUENOS = (() => {
const MIN = 60e3, MARGEN = 10 * MIN, GUARDIAN_VIVO = 5 * MIN, LANZADO_MAX = 15 * MIN, SIN_RECOGER = 30 * MIN;
const ANTIGUA_MAX = 12 * 3600e3;   // v591: una espera que se quedó sin despertar, hasta aquí la revisa Claude restringido; después, a Humano
// v591: un tema que toca un entorno u org: Claude solo lo lee y el resultado es siempre «le toca a Humano», nunca permiso para actuar
const ENTORNO = /\b(QA|UAT|prod|producci[oó]n|preproducci[oó]n|sandbox|orgs?|entornos?|staging|full\s*copy|despliegue|deploy)\b/i;
const tocaEntorno = (h) => ENTORNO.test(`${h.titulo || ""} ${h.motivo || ""} ${(h.ult && h.ult.texto) || ""}`);
const AUDITOR = () => require(path.join(__dirname, "..", "herramientas", "auditor-toca.js"));   // v801: la regla del auditor de «Te toca»
const conOk = (h, c) => tocaEntorno(h) ? { ...aHumano(`toca un entorno y necesita tu OK; Claude solo lo ha leído. ${c}`), entorno: true } : aHumano(c);
const IAS = ["Coo", "Claude", "Cursor", "Grok"], MARGEN_PERSONA = MIN, NO_PERSONA = ["Humano", "Sistema", "Charla", "Gus", "canal", "la oficina"];
const enHorario = (t) => { const d = new Date(t); return d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 20; };
const claveDe = (h) => `${h.ts}|${(h.ult && h.ult.t) || h.desde || 0}`;
function proximaRevision(t) {
  const d = new Date(t); d.setHours(8, 5, 0, 0); if (d.getTime() <= t) d.setDate(d.getDate() + 1);
  while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("es-ES", { weekday: "long" });
}
// v715: la revisión que se enseña fuera de horario nunca es anterior al inicio de horario-laboral.js: si las 08:05
// caen antes de que abra la franja, «Se revisa mañana 8:30» (abreTxt); si no, «Se revisa a las 08:05» como siempre.
function revisionFuera(ahora) {
  const rev = new Date(ahora); rev.setHours(8, 5, 0, 0); if (rev.getTime() <= ahora) rev.setDate(rev.getDate() + 1);
  while ([0, 6].includes(rev.getDay())) rev.setDate(rev.getDate() + 1);
  let hl = {}; try { hl = HORARIO.estadoHorario(ahora, horarioAhora()); } catch (e) {}
  if (hl.fuera && hl.abre > rev.getTime()) return { ...aOtro(`la revisión de ${hl.abreTxt}`, `Se revisa ${hl.abreTxt}`), texto: `fuera de horario no se despierta a nadie: se revisa ${hl.abreTxt}` };
  return { ...aOtro("la revisión de las 08:05", "Se revisa a las 08:05"), texto: `fuera de horario no se despierta a nadie: se revisa el ${proximaRevision(ahora)} a las 08:05` };
}
const aHumano = (causa) => ({ tipo: "humano", etiqueta: "Te toca revisarlo", causa, texto: causa });
const aOtro = (quien, etiqueta) => ({ tipo: "otro", quien, ...(etiqueta ? { etiqueta } : {}) });
// v774: el estado real de un tema que no es de Humano, dicho como lo diría él (para el rótulo de la sala)
// v786 («No te toca: b) encargo abierto a Claude» y el chip
// «Nada que hacer»): «causa» es la del auditor; si sacó el tema por un encargo abierto a una IA (b), con un encargo vivo nunca «Nada que
// hacer»: «En marcha: IA» con latido (arriba) y si no «Esperando a IA»
function estadoClaro(h, causa) {
  const tr =[...new Set([...(h.trabajan || []).filter((x) => !(x && x.soloLuz)).map((x) => x && x.ia), ...(h.enMarcha || []).map((x) => x && (x.quien || x))].filter((x) => typeof x === "string" && x))];
  if (tr.length) return `En marcha: ${tr.join(" y ")}`;
  if (h.latido && h.latido.quien) return `En marcha: ${h.latido.quien}`;
  if (h.escalado && h.escalado.ia) return `Esperando a ${h.escalado.ia} (escalado)`;
  const fc = h.comprobacion && (h.comprobacion.falta || []).length ? h.comprobacion.falta : null;
  if (fc) return `Esperando a ${fc.join(" y ")}`;
  if (h.esperaA && (h.esperaA.quien || h.esperaA.proceso)) return `Esperando a ${h.esperaA.proceso ? "un proceso" : h.esperaA.quien}`;
  let bl = null; try { bl = ENC.bloqueaTeToca(h); } catch (e) {}
  if (bl && bl.ia) return `Esperando a ${bl.ia}`;
  const es = (h.espera || []).filter((x) => typeof x === "string" && x);
  if (es.length) return `Esperando a ${es.join(" y ")}`;
  const cb = String(causa || "").match(/(?:^|;\s*)b\) encargo abierto a ([^;]+?)\s*(?:;|$)/);
  if (cb) return `Esperando a ${cb[1]}`;
  return "Nada que hacer";
}

function duenoDe(h, ctx) {
  const { ahora, sinRespuesta = {} } = ctx;
  const base = duenoBase(h, ctx);
  if (base.tipo === "cerrado" || (h.delegado && h.delegado.quien) || h.caja === "pausa" || h.marcaHumano === "pausa") return base;
  // v669 (PRJB-1483, 26/11 21:51-22:20): Coo despertado (webhook bien) y más de 3 min callado: casi seguro espera una aprobación de
  // permiso en la app de Claude. Eso SÍ es de Humano, y concreto: «apruébalo allí» (heurística: la oficina no ve el permiso)
  const pe = ENC.esperaPermiso(h, ahora, undefined, !!ctx.cooEnGrok);   // v677: con Grok Bot, sin «app de Claude»
  if (pe) return { tipo: "humano", etiqueta: COORDV.visible(pe.grok ? "Mira si Coo contestó" : "Aprueba el permiso de Coo"), causa: pe.texto, texto: pe.texto, permiso: pe };   // v677: con Grok no hay permiso en Claude
  // v661 (PRJB-1483, 26/11 19:19-19:39: «¿por qué me toca si no me toca realmente?»): con un encargo abierto a una IA («[lo hace: Coo — …]»,
  // «Encargado a Coo: …») o la última pregunta o respuesta de Humano a una IA sin contestar (v669: «@Coo respuesta: OK, adelante»), el
  // siguiente paso es de esa IA: nunca «Te toca», aunque el revisor de temas sin dueño haya dejado antes su «siguiente paso».
  // v669: solo corrige lo que iba a «Te toca»; el resto de dueños (trabajando, guardián, retenido, auditor…) se queda como estaba.
  // v591/v618: lo que es expresamente de Humano tampoco se toca: el OK a un entorno (Claude solo lo ha leído) y la retención que dice «es tuyo»
  if (base.tipo !== "humano" || base.entorno || (h.retenido && h.retenido.tuyo)) return base;
  const bl = ENC.bloqueaTeToca(h); if (!bl) return base;
  // v585b (caso 3) iba a «Te toca» cuando el último encargo era a Claude y Claude ya dijo que lo suyo está hecho. v801 (el auditor sacó
  // de PROD un plan B, «b) encargo abierto a Claude»): un encargo abierto a una IA no es de Humano;
  // si la IA del encargo dice que no le queda nada, lo decide el coordinador (⏫ escalado en fijaDuenos), como v772/v774
  if (bl.encargo && bl.encargo.ia === "Claude" && /^Claude ya dijo que lo suyo está hecho/.test(base.causa || "")) return { tipo: "ia", quien: "Claude", senal: true, etiqueta: "Escalado al coordinador", texto: bl.texto, encargo: bl, nadaEncargo: bl.encargo };
  const trab0 = [...new Set([...(h.trabajan || []).filter((x) => !(x && x.soloLuz)).map((x) => x && x.ia), ...(h.enMarcha || []).map((x) => x && (x.quien || x))].filter((x) => typeof x === "string" && x))];
  if (trab0.length) return { tipo: "ia", quien: trab0.join(" y "), senal: true, encargo: bl };
  return { tipo: "ia", quien: bl.ia, senal: true, etiqueta: `Esperando a ${bl.ia}`, texto: bl.texto, encargo: bl, ...(sinRespuesta[h.ts] ? { cooNoContesta: sinRespuesta[h.ts] } : {}) };
}
function duenoBase(h, { ahora, guardianActivo = false, despertados = {}, humanoActivo = false, fuera = {} }) {
  if (["cerrado", "olvidado"].includes(h.estado) || ["resuelto", "quitado"].includes(h.marcaHumano)) return { tipo: "cerrado" };
  if (h.delegado && h.delegado.quien) return aOtro("Delegado");   // v579c: sin el nombre del coordinador
  if (h.colaSol) return { ...aOtro("tu cola de respuestas", h.colaSol.cola ? "En cola" : "Va junto con otro"), texto: h.colaSol.texto };   // v797 #24
  if (h.caja === "pausa" || h.marcaHumano === "pausa") return aOtro("tu pausa", "En pausa");
  // v661 (auditor de «Te toca»): lo que el auditor sacó de «Te toca» no vuelve hasta que el hilo se mueva
  // v774: el rótulo dice el estado real, como lo
  // diría él («En marcha: Claude», «Esperando a Claude», «Nada que hacer»), no la jerga del auditor; «fuera» marca que no es suyo
  const fu = fuera[h.ts]; if (fu && ((h.ult && h.ult.t) || 0) <= (+fu.ultT || 0)) return { ...aOtro("el auditor de «Te toca»", estadoClaro(h, fu.causa)), fuera: true, texto: `No te toca: ${fu.causa}` };
  if (h.estado === "humano") return { tipo: "humano" };
  // v618 (punto 4): retenido por una IA o por el jefe (sin decir que es tuyo): lo tiene la retención, ni Humano ni el guardián
  if (h.retenido && !h.retenido.tuyo) return { ...aOtro("la retención", "Retenido"), texto: String(h.motivo || "retenido") };
  // v618 (punto 3): la lectura está hecha en el canal git y falta traerla al hilo: es de la IA que la hizo
  if (h.porEntregar) return { tipo: "ia", quien: h.porEntregar.de, etiqueta: "Pendiente de entregar", texto: `${h.porEntregar.de} tiene que traer al hilo la lectura que dejó en el canal git` };
  const trabajan = [...new Set([...(h.trabajan || []).filter((x) => !(x && x.soloLuz)).map((x) => x && x.ia), ...(h.enMarcha || []).map((x) => x && (x.quien || x))].filter((x) => typeof x === "string" && x))];
  if (trabajan.length) return { tipo: "ia", quien: trabajan.join(" y "), senal: true };
  if (h.enCola && !h.enCola.estado && !h.aparcado) return { tipo: "ia", quien: "Claude", senal: true };   // v713: solo la cola real de Claude (no el aparcado del horario)
  if (h.mismoAsunto || h.sigueEn) return aOtro("otro tema", "Sigue en otro tema");
  if (h.estado === "espera_otro" && h.esperaA && (h.esperaA.quien || h.esperaA.proceso)) return aOtro(h.esperaA.quien || "un proceso");
  if (h.estado === "frenado") return aOtro("el freno anti ping-pong");
  const mot = String(h.motivo || "");
  if (h.caja === "radar" || /^📌/.test(mot)) return aOtro("el radar");
  if (/^⏳/.test(mot)) return aOtro("una fecha prevista", "Esperando a la fecha");
  if (/^↩/.test(mot)) return aOtro("la respuesta que pediste", "Esperando respuesta");
  if (/^🙂/.test(mot)) return { tipo: "cerrado" };   // le diste las gracias: no hay siguiente paso que buscar
  if (/^✔ Claude dice que lo suyo/.test(mot)) return aHumano("Claude ya dijo que lo suyo está hecho y nadie tiene el siguiente paso: ciérralo o di qué sigue");
  // v801 (#305/#347): lo escalado al coordinador (IA parada, v772/v795) es suyo: no vuelve a «Te toca» por «el guardián no lo ha recogido»
  if (h.escalado && h.escalado.a && /⏫/.test(mot)) return { ...aOtro(`el coordinador (${h.escalado.a})`, "Escalado al coordinador"), texto: mot };

  // Nadie lo tiene, o le toca a una IA sin señal real
  const ias = (h.espera || []).filter((x) => IAS.includes(x)), t = (h.ult && h.ult.t) || h.desde || 0, q = h.ult && h.ult.quien;
  if (h.despertando) return { tipo: "ia", quien: ias[0] || "Claude", enCurso: true };   // ya lo está despertando la oficina, con sus límites
  if (!enHorario(ahora) && !humanoActivo) return { ...revisionFuera(ahora), noUrgente: true };
  const r = despertados[claveDe(h)];
  if (r) {
    if (r.fase === "lanzado" && ahora - r.t < LANZADO_MAX) return { tipo: "ia", quien: "Claude", senal: true, restringido: true, etiqueta: "Claude revisándolo", texto: "Claude (solo lectura) lo está revisando" };
    if (r.fase === "paso") return conOk(h, `Claude ha dejado el siguiente paso en ${r.ruta}`);
    return conOk(h, `Claude no ha podido sacar el siguiente paso: ${r.causa || "la entrada no dejó resultado"}`);
  }
  // v585b: una persona contestó y nadie la cogía en 11 min. Lo último
  // de una persona no lleva los 10 min de una IA. 1 min + la vuelta de la oficina + la pasada del guardián (1 min) = menos de 3 min.
  const humana = !!q && q !== "?" && !IAS.includes(q) && !NO_PERSONA.includes(q);
  if (ahora - t < (humana ? MARGEN_PERSONA : MARGEN)) {
    const etiqueta = ias.length ? `Le toca a ${ias.join(" y ")}` : `${IAS.includes(q) ? q : "Alguien"} acaba de contestar`;
    return { tipo: "ia", quien: ias[0] || (IAS.includes(q) ? q : "Claude"), transitorio: true, etiqueta, texto: etiqueta };
  }
  if (h.viejo) return aHumano("lleva días quieto y nadie tiene el siguiente paso");   // (v540: a los viejos no se les despierta)
  if (!guardianActivo) return aHumano(ias.length ? `le tocaba a ${ias.join(" y ")}, no da señal y el guardián no está activo` : "nadie tiene el siguiente paso y el guardián no está activo");
  // v591: la espera anterior a este arranque no la va a lanzar la oficina: una entrada restringida, con los topes del guardián, y si es muy vieja, a Humano
  if (h.esperaPerdida && ahora - t > ANTIGUA_MAX) return conOk(h, `se quedó sin despertar ${h.esperaFuera ? "fuera de horario" : "antes de este arranque"} y ya tiene más de 12 h`);
  if (!h.esperaPerdida && ahora - t > SIN_RECOGER) return aHumano("nadie tiene el siguiente paso y el guardián no lo ha recogido");
  return { tipo: "ia", quien: "Claude", pendiente: true, etiqueta: "Claude va a revisarlo", texto: "nadie tiene el siguiente paso: Claude (solo lectura) va a revisarlo" };
}

// v715: lo que ve Humano sigue al estado real.
// - (la hora de revisión fuera de horario se calcula en su origen: revisionFuera(), en duenoBase)
// - un proceso largo vivo (procesos-largos.json, < 2 h) que casa con el tema es su dueño: «Refresco UAT en curso: 56 % (hace 4 min)»
// - el título «X · …» de un tema que ahora espera a X (esperaA.quien, otro preguntó después) pasa a «X · esperando su respuesta[ por DM]»
const PROCESOS_LARGOS = process.env.OFICINA_PROCESOS_LARGOS || path.join(os.homedir(), ".claude", "handoffs", "salesforce", "procesos-largos.json");
const PROCESO_VIEJO = 2 * 3600e3;
function procesosVivos(ahora, lista) {
  if (!lista) { if (PRUEBAS && !process.env.OFICINA_PROCESOS_LARGOS) return []; try { lista = JSON.parse(fs.readFileSync(process.env.OFICINA_PROCESOS_LARGOS || PROCESOS_LARGOS, "utf8")); } catch (e) { return []; } }
  return (Array.isArray(lista) ? lista : []).filter((p) => p && p.nombre && (p.patron || p.tema) && Number.isFinite(+p.t) && ahora - +p.t >= -60e3 && ahora - +p.t < PROCESO_VIEJO && !(+p.pct >= 100));
}
function duenoVisible(h, d, ctx) {
  const ahora = ctx.ahora || Date.now();
  if (!d || d.tipo === "cerrado") return d;
  const texto = [h.titulo, h.tema].filter(Boolean).join(" · ");   // v725: nunca el proyecto («UAT y releases» cogía temas ajenos)
  const p = procesosVivos(ahora, ctx.procesos).find((x) => { try { return new RegExp(x.patron || String(x.tema).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(texto); } catch (e) { return false; } });
  if (p && !["humano"].includes(d.tipo === "humano" && d.permiso ? "humano" : "")) {
    const min = Math.max(0, Math.round((ahora - +p.t) / 60e3)), pct = Number.isFinite(+p.pct) ? ` ${Math.round(+p.pct)} %` : "";
    const et = `${p.nombre} en curso:${pct} (hace ${min} min)`;
    h.esperaA = { proceso: p.nombre, quien: p.nombre, pct: +p.pct, t: +p.t, ...(p.id ? { id: p.id } : {}) };
    h.estadoReal = h.estadoReal || h.estado; h.estado = "espera_otro"; h.caja = "esperando"; h.cajaPor = h.motivo = et; delete h.teToca;
    if (ctx.a && ctx.a.deTi) ctx.a.deTi = ctx.a.deTi.filter((x) => x.hilo !== h.ts);
    return { tipo: "otro", quien: p.nombre, proceso: true, etiqueta: et, texto: et, noUrgente: true };
  }
  const q = h.esperaA && h.esperaA.quien;
  if (h.estado === "espera_otro" && q && h.esperaA.de && h.esperaA.de !== q && typeof h.titulo === "string" && h.titulo.startsWith(`${q} · `) && !/esperando/i.test(h.titulo)) {
    h.tituloOriginal = h.titulo; h.titulo = `${q} · esperando su respuesta${/(^|[^\p{L}])DM([^\p{L}]|$)/u.test(h.titulo) ? " por DM" : ""}`;
  }
  return d;
}

// Aplica el invariante sobre el resultado de analizar(). Devuelve lo que debe recoger el guardián.
function fijaDuenos(a, ctx) {
  ctx = { ...ctx, a };
  const lista = [];
  for (const h of a.hilos || []) {
    const d = h.dueno = duenoVisible(h, duenoDe(h, ctx), ctx);
    if (d.nadaEncargo) {   // v801: la IA del encargo dice que no le queda nada → ⏫ escalado al coordinador, fuera de «Te toca»
      const sf = h.sf || COORD.detectaSF(h, (h.msgs && h.msgs[0] && h.msgs[0].texto) || ""), aQ = sf ? COORD.SF : "el jefe", k = `${h.ts}:nada:${d.nadaEncargo.t || 0}`;
      const tE = escaladosT.get(k) || ctx.ahora || Date.now(); escaladosT.set(k, tE);
      const que = (/\[\s*lo hace\s*:?\s*[*_]*\w+\s*[—–-]+\s*([^\]]+)\]/i.exec(d.nadaEncargo.texto || "") || [])[1], ia = d.nadaEncargo.ia;
      h.estadoReal = h.estadoReal || h.estado; h.estado = "espera_ia"; h.caja = "esperando"; h.teToca = "";
      h.cajaPor = h.motivo = d.texto = `⏫ ${ia} dice que no le queda nada${que ? ` de «${que.trim().slice(0, 80)}»` : " del encargo"} · escalado al coordinador (${aQ}) ${hhmm(tE)}`;
      h.escalado = { ia, a: aQ, t: tE, desde: `nada:${d.nadaEncargo.t || 0}`, n: 1, tema: h.titulo, texto: `${ia} dice que no le queda nada del encargo en «${h.titulo}»; no se le pregunta a Humano` };
      anotaEscalado(h);
    }
    if ((d.encargo || d.fuera) && (h.estado === "humano" || h.caja === "toca")) {   // v661: ni estado ni caja de «Te toca»
      h.estadoReal = h.estado; h.cajaReal = h.caja; h.estado = "espera_ia"; h.caja = d.texto ? "esperando" : "trabajando"; h.cajaPor = d.texto || h.cajaPor; h.motivo = d.texto || h.motivo;
    }
    if (d.cooNoContesta) h.cooNoContesta = d.cooNoContesta;   // v661 b): para las IAs (estado y temas-sin-dueno.json); la página no lo enseña
    if (d.permiso) {   // v669: «aprueba el permiso de Coo» en «Te toca», con esa acción (aunque analizar() ya lo tuviera ahí con otra frase)
      h.caja = "toca"; h.cajaPor = h.teToca = h.motivo = d.causa; h.permisoCoo = d.permiso;
      const x = (a.deTi = a.deTi || []).find((y) => y.hilo === h.ts);
      if (x) Object.assign(x, { texto: d.causa, teToca: d.causa, opciones: [], pideOk: null, permisoCoo: true });
      else a.deTi.push({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, quien: "Coo", texto: d.causa, teToca: d.causa, url: h.url, t: d.permiso.t, cruzado: h.cruzado || [], opciones: [], pideOk: null, permisoCoo: true });
    } else if (d.tipo === "humano" && h.estado !== "humano" && !h.latido && !h.encargo) {   // v682b: ni con latido o encargo vivo
      h.caja = "toca"; h.cajaPor = d.causa;
      h.teToca = d.causa;   // v618: qué se te pide, en una frase
      if (!(a.deTi || []).some((x) => x.hilo === h.ts)) (a.deTi = a.deTi || []).push({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, quien: (h.ult && h.ult.quien) || "", texto: d.causa, teToca: d.causa, url: h.url, t: h.desde, cruzado: h.cruzado || [], opciones: [], pideOk: null, sinDueno: true });
    } else if (d.restringido) { h.caja = "trabajando"; h.cajaPor = d.texto; }
    else if ((d.tipo === "ia" || d.tipo === "otro") && d.texto && !h.delegado && !h.latido && !h.encargo) {   // v682b: un latido o un encargo vivo sigue en «Trabajando»
      if (h.caja === "cerrado" || (h.caja === "trabajando" && !d.senal && !d.enCurso) || h.caja === "esperando") { h.caja = "esperando"; h.cajaPor = d.texto; }
    }
    if (d.pendiente) lista.push({ clave: claveDe(h), ts: h.ts, titulo: String(h.titulo || "").slice(0, 200), motivo: String(h.motivo || "").slice(0, 300),
      ultimo: String((h.ult && h.ult.texto) || "").slice(0, 500), de: (h.ult && h.ult.quien) || "", ids: (h.git || []).map((b) => b.id).filter(Boolean), ...(tocaEntorno(h) ? { entorno: true } : {}) });
  }
  // v703 (30/11 17:03): un OK con botones no sale con una comprobación (conjunta prometida o [lo hace: Claude/Cursor]) sin llegar;
  // antes de la hora, el hilo espera a la IA; pasada la hora, «⚠ comprobación sin llegar» sin botones
  for (const x of a.deTi || []) {
    const h = x.tipo === "hilo" && (a.hilos || []).find((y) => y.ts === x.hilo);
    if (!h || !(x.pideOk || (x.opciones && x.opciones.length)) || x.permisoCoo) continue;
    const c = ENC.comprobacionPendiente(h, { ahora: ctx.ahora, conj: ctx.conj || {} }); if (!c) continue;
    const falta = c.falta.join(" y ");
    // v797b #26 (OKs para contestar a personas salían de «Te toca» por la comprobación de Cursor):
    // un OK para contestar a una persona («¿OK a enviar esto a…?», «¿Le contesto a…?», «¿envío…?») no lo tapa la comprobación ni el
    // escalado: sigue en «Te toca» con sus botones y, si venció, también escalado («⏫ …» en el motivo). Así el grupo de #24 no se queda
    // sin entrada (su primer hilo es siempre uno de estos). Los OK técnicos, como v774.
    const pOk = x.pideOk || h.pideOk;
    if (pOk && (personaRespuesta(pOk) || /¿\s*env[ií]o\b/i.test(String(pOk.pregunta || "")))) {
      h.comprobacion = c;
      if (c.vencida) {
        const sf = h.sf || COORD.detectaSF(h, (h.msgs && h.msgs[0] && h.msgs[0].texto) || ""), aQ = sf ? COORD.SF : "el jefe", tE = escaladosT.get(`${h.ts}:comp:${c.hora || 0}`) || ctx.ahora || Date.now();
        escaladosT.set(`${h.ts}:comp:${c.hora || 0}`, tE);
        h.escalado = { ia: falta || "las IAs", a: aQ, t: tE, desde: `comp:${c.hora || 0}`, n: 1, tema: h.titulo };
        const esc = `⏫ La comprobación de ${falta || "las IAs"} no ha llegado${c.hora ? ` (era para las ${hhmm(c.hora)})` : ""} · escalado al coordinador (${aQ}) ${hhmm(tE)}`;
        h.motivo = [String(h.motivo || "").split(" · ⏫ ")[0], esc].filter(Boolean).join(" · ");
        anotaEscalado(h);
      }
      continue;
    }
    // v774 («🙋 te esperan» contaba «⚠ comprobación sin llegar: falta Cursor»): que una IA no entregue su comprobación es
    // una IA parada, no una decisión de Humano (v772): sale de «Te toca» y se escala al coordinador como en v772
    if (c.vencida) {
      const sf = h.sf || COORD.detectaSF(h, (h.msgs && h.msgs[0] && h.msgs[0].texto) || ""), aQ = sf ? COORD.SF : "el jefe", tE = escaladosT.get(`${h.ts}:comp:${c.hora || 0}`) || ctx.ahora || Date.now();
      escaladosT.set(`${h.ts}:comp:${c.hora || 0}`, tE);
      x.fuera = true; h.estadoReal = h.estado; h.estado = "espera_ia"; h.caja = "esperando"; h.comprobacion = c; h.teToca = "";
      h.cajaPor = h.motivo = `⏫ La comprobación de ${falta || "las IAs"} no ha llegado${c.hora ? ` (era para las ${hhmm(c.hora)})` : ""} · escalado al coordinador (${aQ}) ${hhmm(tE)}`;
      h.escalado = { ia: falta || "las IAs", a: aQ, t: tE, desde: `comp:${c.hora || 0}`, n: 1, tema: h.titulo };
      if (h.dueno && h.dueno.tipo !== "humano") h.dueno.etiqueta = estadoClaro(h);
      anotaEscalado(h);
    }
    else { x.fuera = true; h.estadoReal = h.estado; h.estado = "espera_ia"; h.caja = "esperando"; h.cajaPor = h.motivo = `Esperando la comprobación de ${falta}`; h.comprobacion = c; }
  }
  if (a.deTi) a.deTi = a.deTi.filter((x) => !x.fuera);
  // v661: lo que no es de Humano sale de «Te toca» aunque lo metiera analizar() (estado «humano»)
  const noTuyo = new Set((a.hilos || []).filter((h) => h.dueno && h.dueno.tipo !== "humano" && h.dueno.tipo !== "cerrado" && (h.dueno.encargo || h.dueno.fuera)).map((h) => h.ts));
  if (noTuyo.size && a.deTi) a.deTi = a.deTi.filter((x) => x.comprobacion || !(x.tipo === "hilo" && noTuyo.has(x.hilo)));   // v703: el «⚠ comprobación sin llegar» sobrevive al encargo abierto
  // v801 (el auditor sacó de PROD lo que el servidor había metido: credenciales, Google Chat, plan B):
  // la MISMA regla del auditor (auditor-toca.js audita), aquí: un encargo abierto a una IA, la pregunta de Humano sin
  // respuesta o lo publicado por la oficina con su nombre no son «Te toca». El permiso de Coo (v669) sí es suyo.
  if (a.deTi && a.deTi.length) {
    const aud = new Map(AUDITOR().audita({ hilos: a.hilos || [], deTi: a.deTi.filter((x) => !x.permisoCoo) }).map((x) => [x.hilo, x]));
    for (const h of aud.size ? a.hilos || [] : []) {
      const x = aud.get(h.ts); if (!x) continue;
      const causa = x.causas.join("; ");
      if (!h.dueno || h.dueno.tipo === "humano") h.dueno = { ...aOtro("el auditor de «Te toca»", estadoClaro(h, causa)), fuera: true, texto: `No te toca: ${causa}` };
      if (h.estado === "humano" || h.caja === "toca") { h.estadoReal = h.estado; h.estado = "espera_ia"; h.caja = "esperando"; h.teToca = ""; h.cajaPor = h.motivo = h.dueno.texto || h.motivo; }
    }
    if (aud.size) a.deTi = a.deTi.filter((x) => x.permisoCoo || (x.tipo && x.tipo !== "hilo") || !aud.has(x.hilo));
  }
  return lista;
}

// lo último escrito, POR FICHERO (antes uno solo para todo el proceso: otra carpeta logs con los mismos temas dentro de MIN dejaba
// sin escribir temas-sin-dueno.json en esta; en la suite, coo-permiso/deti-encargo antes de vuelta-sin-bloqueo daban ENOENT)
const ultimosEscritos = new Map();
const leeJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } };
const escribeSync = (f, txt) => { const tmp = `${f}.${process.pid}.tmp`; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmp, txt); fs.renameSync(tmp, f); return true; };
// v627: la vuelta pasa lee/escribe sin bloquear (lectorSinBloqueo, escribeSinBloquear); sin ellos (las pruebas), síncrono como antes
// v661 b): un encargo a Coo de más de 15 min sin cerrar se le vuelve a despertar UNA vez (avisar-coo.sh con el hilo, como la escucha, pero
// diciendo que es la oficina por un encargo de Humano sin cerrar: contesta en Slack, no en el canal git)
function despiertaCooEncargo(h) {
  const BASH = bashDeGit("avisar-coo.sh"), e = (h.dueno && h.dueno.encargo && h.dueno.encargo.encargo) || {};   // v785: sin Git Bash, no se lanza
  if (!BASH) return e;
  const ts = (h.dueno.encargo.pregunta && h.dueno.encargo.pregunta.t ? (h.dueno.encargo.pregunta.t / 1000).toFixed(6) : h.ts);
  require("child_process").spawn(BASH, [path.join(__dirname, "..", "herramientas", "avisar-coo.sh"), CH, h.ts, "la oficina (encargo sin cerrar)", ts], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  return e;
}
function vigilaEncargosCoo(a, { logs, ahora, lee, escribe, despierta }) {
  const f = path.join(logs, "encargos-coo.json"), mem = lee(f) || {};
  const r = ENC.vigilaEncargos((a.hilos || []).filter((h) => h.dueno && h.dueno.encargo), { ahora, mem });
  for (const h of r.despertar) { try { despierta(h); anota(`v661: encargo a Coo sin cerrar en «${String(h.titulo || h.ts).slice(0, 80)}» (${h.ts}): lo vuelvo a despertar una vez`); } catch (e) {} }
  const sinRespuesta = {};
  for (const h of r.marcar) sinRespuesta[h.ts] = { desde: r.mem[Object.keys(r.mem).find((k) => k.startsWith(h.ts + "|"))].t, texto: COORDV.visible("Coo no ha contestado") };
  if (JSON.stringify(r.mem) !== JSON.stringify(mem)) escribe(f, JSON.stringify(r.mem));
  return sinRespuesta;
}
// v669: «Coo puede estar esperando tu permiso»: una línea de prioridad alta en ~/.claude/avisos/pendientes.jsonl (Voz lo dice por voz),
// UNA vez por espera (hilo + hora del aviso a Coo), apuntado en avisos-permiso.json para que ni la vuelta siguiente ni un reinicio lo repitan.
const AVISOS_JSONL = process.env.OFICINA_AVISOS_JSONL || path.join(os.homedir(), ".claude", "avisos", "pendientes.jsonl");
function avisoPermisoJsonl(h, f = AVISOS_JSONL) {
  if (PRUEBAS && !process.env.OFICINA_AVISOS_JSONL && f === AVISOS_JSONL) return false;   // las pruebas nunca tocan el fichero de verdad
  const t = h.permisoCoo.t, d = new Date(), off = -d.getTimezoneOffset(), p2 = (n) => String(Math.abs(n)).padStart(2, "0");
  const iso = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}${off >= 0 ? "+" : "-"}${p2(Math.trunc(off / 60))}:${p2(off % 60)}`;
  const tit = String(h.titulo || h.ts).replace(/\s+/g, " ").slice(0, 80);
  const linea = { ts: iso, id: `oficina-permiso-coo-${h.ts}-${t}`, de: "oficina", prioridad: "alta", texto: h.permisoCoo.grok ? `${COORDV.visible("Coo")} (Grok) no ha contestado en «${tit}»: mira si te pide permiso en Grok o si contestó fuera del hilo.` : `${COORDV.visible("Coo")} puede estar esperando tu permiso en la app de Claude para seguir con «${tit}»: apruébalo allí.` };   // v677; v707b: nombre visible
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, JSON.stringify(linea) + "\n"); return true;
}
function avisaPermisos(a, { logs, lee, escribe, avisa }) {
  const f = path.join(logs, "avisos-permiso.json"), mem = lee(f) || {}, nuevo = {};
  for (const h of a.hilos || []) {
    if (!h.permisoCoo) continue; const k = `${h.ts}|${h.permisoCoo.t}`;
    nuevo[k] = mem[k] || 0;
    if (!nuevo[k]) { if (avisa(h) !== false) nuevo[k] = Date.now(); }
  }
  for (const [k, v] of Object.entries(mem)) if (!(k in nuevo) && Date.now() - v < 24 * 3600e3) nuevo[k] = v;   // lo ya avisado se recuerda 24 h
  if (JSON.stringify(nuevo) !== JSON.stringify(mem)) escribe(f, JSON.stringify(nuevo));
}
function publica(a, { logs, ahora = Date.now(), lee = leeJson, escribe = escribeSync, vigila = vigilanciaAhora, despierta = despiertaCooEncargo, avisa = avisoPermisoJsonl }) {
  const marca = lee(path.join(logs, "guardian-marca.json")), guardianActivo = !!(marca && ahora - (+marca.t || 0) < GUARDIAN_VIVO && ahora >= (+marca.t || 0));
  const despertados = lee(path.join(logs, "temas-despertados.json")) || {};
  const humanoActivo = vigila(logs, ahora).causa === "humano-activo";   // v592 (v628: en la vuelta, sin bloquear)
  const fuera = lee(path.join(logs, "fuera-de-ti.json")) || {};   // v661: lo que sacó el auditor de «Te toca»
  // v661 b): primero los dueños (para saber qué encargos hay), luego la vigilancia de Coo, y otra vez con «Coo no ha contestado»
  const pre = { hilos: (a.hilos || []).map((h) => ({ ...h, dueno: duenoDe({ ...h }, { ahora, guardianActivo, despertados, humanoActivo, fuera }) })) };
  // v687: solo el equipo con el turno despierta a Coo (el que no tiene el turno lo despertaba también)
  let mio = true; try { mio = conTurno(); } catch (e) {}   // (conTurno se define más abajo: antes de existir, como siempre)
  let sinRespuesta = {}; if (mio) try { sinRespuesta = vigilaEncargosCoo(pre, { logs, ahora, lee, escribe, despierta }); } catch (e) {}
  const temas = fijaDuenos(a, { ahora, guardianActivo, despertados, humanoActivo, fuera, sinRespuesta, cooEnGrok: !grokApagado(true), conj: lee(path.join(logs, "conjunta.json")) || {} });   // v703: conj   // v677
  try { avisaPermisos(a, { logs, lee, escribe, avisa }); } catch (e) {}
  // v591: lo que lleva un coordinador (también lo pasado solo), para que el guardián no despierte a ninguna IA ahí
  const dels = (a.hilos || []).filter((h) => h.delegado), delegados = dels.map((h) => h.ts), delegadosIds = dels.flatMap((h) => (h.git || []).map((b) => b.id).filter(Boolean));
  const retenidosIds = (a.hilos || []).filter((h) => h.retenido).flatMap((h) => (h.git || []).map((b) => b.id).filter(Boolean));   // v591: para el vigía y el guardián
  const cooNo = Object.keys(sinRespuesta).length ? { cooNoContesta: sinRespuesta } : {};   // v661 b): «Coo no ha contestado», para las IAs
  const txt = JSON.stringify([temas, delegados, delegadosIds, retenidosIds, cooNo]);
  const f = path.join(logs, "temas-sin-dueno.json"), ultimoEscrito = ultimosEscritos.get(f) || { txt: "", t: 0 };
  if (txt !== ultimoEscrito.txt || ahora - ultimoEscrito.t > MIN) {
    if (escribe(f, JSON.stringify({ t: ahora, temas, delegados, delegadosIds, retenidosIds, ...cooNo })) !== false) ultimosEscritos.set(f, { txt, t: ahora });
  }
  return temas;
}
return { duenoDe, fijaDuenos, publica, claveDe, MARGEN, GUARDIAN_VIVO, avisoPermisoJsonl };
})();
// v591: lo mismo que decide si la vuelta lanza un relanzo: lo escrito antes de este turno no se lanza (salvo el vigilante de un proceso)
// v696 (RFO 30/11, 5 h sin moverse): el relanzo de un encargo parado más de 30 min (r.parado) se lanza aunque sea de antes del turno
const relanzable = (r, desde) => !!r.proceso || !desde || tsMs(r.ts) > desde;   // v696b: un parado anterior al turno NO entra: va al guardián (v591)
const paraCoord = { huella: null, temas: null, enCurso: false };   // v564 (antes huellaParaCoord)
alAbrir(() => { COORD.refresca().catch(() => {}); setInterval(() => { COORD.refresca().catch(() => {}); }, MIN).unref(); });

const FALLOS_CURSOR = 2; let fallosCursor = 0;
function trasCursor(x, e, u = ultimo, errs = errores) {
  if (!e) { fallosCursor = 0; u.cursor = x; delete errs.cursor; return 0; }
  if (++fallosCursor < FALLOS_CURSOR) return fallosCursor;
  errs.cursor = limpiaErr(e.message); u.cursor = null; return fallosCursor;
}

// ---------- procesos vivos ----------
const cpuAnterior = new Map();
let fallosEscucha = 0;
let psW = null;
function psConsulta(cmd, ms = 20e3) {
  return new Promise((res, rej) => {
    if (!psW) {
      const p = require("child_process").spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "-"], { windowsHide: true });
      const w = psW = { p, buf: "", pend: null };
      const cierra = (e) => { if (psW === w) psW = null; const q = w.pend; w.pend = null; if (q) { clearTimeout(q.to); q.rej(e); } };
      p.stdout.setEncoding("utf8");
      p.stdout.on("data", (d) => {
        w.buf += d; const q = w.pend; if (!q) { w.buf = ""; return; }
        const i = w.buf.indexOf(q.m); if (i < 0) return;   // marca aleatoria de cada consulta: no sale en ninguna línea de comandos
        const out = w.buf.slice(0, i); w.buf = ""; w.pend = null; clearTimeout(q.to); q.res(out);
      });
      p.stderr.on("data", () => {});
      p.on("exit", () => cierra(new Error("powershell se cerró")));
      p.on("error", (e) => cierra(e));
    }
    const w = psW; if (w.pend) return rej(new Error("powershell ocupado"));
    const m = "FIN" + require("crypto").randomBytes(8).toString("hex");
    const to = setTimeout(() => { if (psW === w) psW = null; w.pend = null; try { w.p.kill(); } catch (e) {} rej(new Error("powershell no contesta")); }, ms);
    w.pend = { m, res, rej, to };
    try { w.p.stdin.write(`${cmd}; Write-Output '${m}'\n`); } catch (e) { clearTimeout(to); w.pend = null; rej(e); }
  });
}
const UTF8_PS = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; ";
function parseProcesos(sale) {
  const t = String(sale || "").replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/g, " ").trim();
  if (!t) return [];
  const a = JSON.parse(t);
  return Array.isArray(a) ? a : [a];
}
let procesosT = 0;
function hacenFaltaProcesos(mirando, turnoMio, hayQueRelanzar, edad) {
  if (mirando) return true;
  if (!turnoMio) return false;
  return hayQueRelanzar || edad > 3 * MIN;
}
async function leerProcesos() {
  const ps = UTF8_PS + `Get-CimInstance Win32_Process -Filter "Name='claude.exe' OR Name='node.exe' OR Name='bash.exe'" | ` +
    `Select-Object ProcessId,Name,CreationDate,KernelModeTime,UserModeTime,CommandLine | ConvertTo-Json -Compress`;
  // (el PowerShell abierto ocupa ~120 MB: solo mientras alguien mira la oficina; si no, se cierra y se usa uno suelto, que con
  // el ritmo lento de 45 s - 2 min sale más barato que tenerlo abierto)
  const mirando = Date.now() - ultimaVista < 3 * MIN;
  if (!mirando && psW) { try { psW.p.stdin.end(); } catch (e) {} psW = null; }
  const sale = await (mirando ? psConsulta(ps) : Promise.reject(new Error("sin nadie mirando"))).catch(async () => {
    const viejo = UTF8_PS + `Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('claude.exe','node.exe','bash.exe') } | ` +
      `Select-Object ProcessId,Name,CreationDate,KernelModeTime,UserModeTime,CommandLine | ConvertTo-Json -Compress`;   // sin comillas dobles en la línea de comandos
    const r = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", viejo]);
    if (!r.ok) throw new Error("procesos: " + limpiaErr(r.err)); return r.out;
  });
  let arr; try { arr = parseProcesos(sale); } catch (e) { throw new Error("procesos: no se puede leer la lista de Windows (" + e.message.slice(0, 80) + ")"); }
  { const vivos = new Set(arr.map((p) => p.ProcessId)); for (const k of cpuAnterior.keys()) if (!vivos.has(k)) cpuAnterior.delete(k); }   // v63: sin crecer sin límite
  const out = { claudeHilo: [], escritorio: [], escucha: false, bashCursor: 0 };
  for (const p of arr) {
    const c = p.CommandLine || "";
    const cpu = ((+p.KernelModeTime || 0) + (+p.UserModeTime || 0)) / 1e7; // segundos
    const prev = cpuAnterior.get(p.ProcessId); cpuAnterior.set(p.ProcessId, cpu);
    const activo = prev === undefined ? null : cpu - prev > 0.5;
    const ini = p.CreationDate ? ms(String(p.CreationDate).replace(/^\/Date\((\d+)\)\/$/, (_, n) => new Date(+n).toISOString())) : 0;
    if (p.Name === "claude.exe" && /claude-code/i.test(c)) {
      const ses = (c.match(/--(?:resume|session-id)\s+"?([0-9a-f-]{36})/) || [])[1];
      if (/\s-p(\s|$)/.test(c) && ses) out.claudeHilo.push({ pid: p.ProcessId, ses, ini, activo });
      else out.escritorio.push({ pid: p.ProcessId, ini, activo });   // sesiones del Code tab (como esta)
    } else if (p.Name === "node.exe" && /escucha-slack\.js/.test(c)) out.escucha = true;
    else if (p.Name === "bash.exe" && /(atender-cursor-slack|esperar-cursor)\.sh/.test(c)) out.bashCursor++;
  }
  fallosEscucha = out.escucha ? 0 : fallosEscucha + 1;
  if (!out.escucha && fallosEscucha < 2) out.escucha = true;
  return out;
}

// ---------- Cursor ----------
const cacheRuns = new Map();
// El mismo interruptor que miran los scripts (herramientas/cursor-apagado). Se mira en cada vuelta, sin guardar nada: al borrar el
// fichero, la lectura vuelve sola. Con él puesto NO se llama a api.cursor.com (ni se cuenta como lectura o fallo).
const cursorApagadoRuta = () => process.env.OFICINA_CURSOR_APAGADO || path.join(__dirname, "..", "herramientas", "cursor-apagado");
// v580: con CURSOR_API_KEY_PERSONAL en canal-slack.env de ESTE equipo, el
// interruptor no cuenta aquí y se lee (y se lanza, herramientas/cursor-cuenta.sh) con esa clave. En pruebas, solo la config que
// se le pase (nunca la del equipo).
const cursorPersonal = (c) => !!((c || (PRUEBAS ? {} : cfg())).CURSOR_API_KEY_PERSONAL);
// v640: `sinBloqueo` (la vuelta): si existe, de EXISTE_VUELTA (mirado hace 2 s como mucho, sin parar la oficina); sin él, en el momento
// v768: cursor-apagado solo significa «Team agotada → usa la personal». Cursor NO está
// disponible solo con las DOS cuentas agotadas: Team (cursor-apagado) y personal (sin clave en este equipo, o herramientas/cursor-personal-apagado).
const cursorPersonalApagadoRuta = () => process.env.OFICINA_CURSOR_PERSONAL_APAGADO || path.join(__dirname, "..", "herramientas", "cursor-personal-apagado");
const existeMarca = (ruta, sinBloqueo) => (sinBloqueo ? existeSinBloqueo(ruta) : fs.existsSync(ruta));
const cursorTeamAgotada = (sinBloqueo = false) => { try { return !!existeMarca(cursorApagadoRuta(), sinBloqueo); } catch (e) { return false; } };
const cursorPersonalAgotada = (c, sinBloqueo = false) => { try { return !cursorPersonal(c) || !!existeMarca(cursorPersonalApagadoRuta(), sinBloqueo); } catch (e) { return true; } };
const cursorApagado = (c, sinBloqueo = false) => cursorTeamAgotada(sinBloqueo) && cursorPersonalAgotada(c, sinBloqueo);
// v580: Grok Bot (Coo y Grok) va con la cuenta de curro y tiene su propio interruptor (herramientas/grok-apagado)
const grokApagadoRuta = () => process.env.OFICINA_GROK_APAGADO || path.join(__dirname, "..", "herramientas", "grok-apagado");
const grokApagado = (sinBloqueo = false) => { try { return sinBloqueo ? existeSinBloqueo(grokApagadoRuta()) : fs.existsSync(grokApagadoRuta()); } catch (e) { return false; } };
async function leerCursor(o = {}) {
  if (cursorApagado(o.cfg)) return ultimo.cursor;   // (la vuelta ni llega aquí: lo último conocido, sin tocar nada)
  const c = o.cfg || cfg(), k = o.clave || c.CURSOR_API_KEY_PERSONAL || c.CURSOR_API_KEY;
  if (!k) throw new Error("falta CURSOR_API_KEY");
  const auth = { Authorization: "Basic " + Buffer.from(k + ":").toString("base64") };
  // v565: 8 s y un reintento (1 de cada 12 llamadas a su API no contesta: antes eran 30 s de vuelta parada)
  const r = await leeRed("https://api.cursor.com/v1/agents?limit=25", { headers: auth });
  if (!r.ok) throw new Error("cursor agents http " + r.status);
  const j = r.json || {};
  const agentes = [];
  for (const a of j.items || []) {
    let run = null;
    if (a.status !== "IDLE" && Date.now() - ms(a.updatedAt) < 6 * 3600e3) {
      const c = cacheRuns.get(a.id);
      if (c && c.upd === a.updatedAt && Date.now() - c.t < 60e3) run = c.run;
      else {
        try {
          const rr = await leeRed(`https://api.cursor.com/v1/agents/${a.id}/runs`, { headers: auth });
          const jj = rr.json || {}; const x = (jj.items || jj.runs || jj.data || [])[0] || {};
          run = x.status || null;
        } catch (e) {}
        cacheRuns.set(a.id, { upd: a.updatedAt, t: Date.now(), run });
      }
    }
    agentes.push({ id: a.id, nombre: a.name, estado: a.status, run, creado: ms(a.createdAt), upd: ms(a.updatedAt), url: a.url });
  }
  return agentes;
}

// ---------- canal git ----------
let gitCache = { sha: {}, bloques: {}, idT: {}, idS: {} };
async function leerGit() {
  const out = [];
  const fetches = await Promise.all(CANALES.map((c) => run("git", ["-C", REPO, "-c", "gc.auto=0", "-c", "maintenance.auto=false", "fetch", "-q",
    "--no-write-fetch-head", "origin", `+refs/heads/${c.rama}:refs/remotes/origin/${c.rama}`])));
  for (const [i, c] of CANALES.entries()) {
    const ref = `refs/remotes/origin/${c.rama}`, f = fetches[i];
    if (f.ok) { gitBienT[c.nombre] = Date.now(); delete errores["git " + c.nombre]; }
    else if (avisoGit(gitBienT[c.nombre], Date.now(), arranque)) errores["git " + c.nombre] = limpiaErr(f.err);
    const s = await run("git", ["-C", REPO, "log", "-1", "--format=%H%x09%ct", ref]);
    const [sha, ct] = s.out.trim().split("\t");
    if (!sha) continue;
    if (gitCache.sha[c.nombre] !== sha) {
      // hora real de cada bloque = hora del commit que lo añadió (la cabecera solo trae HH:MM, sin día)
      const idT = gitCache.idT[c.nombre] = gitCache.idT[c.nombre] || new Map();
      const vistos = gitCache.commits = gitCache.commits || new Set();
      const lg = await run("git", ["-C", REPO, "log", "-60", "--format=%H %ct", ref, "--", c.fichero]);
      const nuevos = lg.out.trim().split("\n").filter(Boolean).map((l) => l.split(" ")[0]).filter((h) => !vistos.has(h));
      const idSc = gitCache.idS[c.nombre] = gitCache.idS[c.nombre] || new Map();
      const d = nuevos.length ? await run("git", ["-C", REPO, "show", "--format=%x00%H %ct", "--unified=0", ...nuevos, "--", c.fichero]) : { out: "" };
      for (const trozo of d.out.split("\x00").slice(1)) {
        const nl = trozo.indexOf("\n"), [h, cts] = trozo.slice(0, nl < 0 ? undefined : nl).trim().split(" "), dif = nl < 0 ? "" : trozo.slice(nl + 1);
        for (const m of dif.matchAll(/^\+<!--.*?\bid:\s*([^|]+?)\s*\|/gm)) if (!idT.has(m[1])) idT.set(m[1], +cts * 1000);
        for (const m of dif.matchAll(/^\+#{2,3}\s+(.+)$/gm)) { const k = "tit:" + m[1].trim().slice(0, 160); if (!idT.has(k)) idT.set(k, +cts * 1000); if (!idSc.has(k)) idSc.set(k, h); }
        vistos.add(h);
      }
      const t = await run("git", ["-C", REPO, "show", `${ref}:${c.fichero}`]);
      const idS = gitCache.idS[c.nombre] || new Map();
      gitCache.bloques[c.nombre] = bloquesDeTexto(t.out, (x) => horaBloque(idT, x), (x) => idS.get("tit:" + x.tit.slice(0, 160)) || "").reverse();
      gitCache.sha[c.nombre] = sha;
    }
    out.push({ canal: c.nombre, rama: c.rama, sha: sha.slice(0, 10), t: +ct * 1000, bloques: (gitCache.bloques[c.nombre] || []).slice(0, 10), todos: gitCache.bloques[c.nombre] || [] });
  }
  return out;
}

// v159: los últimos 40 bloques del canal con lo que necesita la oficina. Etiquetas, autor, a quién se pide algo (faltan) y
// si es el turno de Humano salen de herramientas/canal-bloques.js, el MISMO lector que usa el vigía; aquí, lo propio del panel.
const horaBloque = (idT, x) => idT.get("tit:" + x.tit.slice(0, 160)) || idT.get(x.id) || 0;
const enHorario = (t) => { const d = new Date(t); return d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 20; };
// v476: el instante en que se cumplen `ms` de horario contados desde `desde` (la próxima mirada del vigilante)
function sumaHorasTrabajo(desde, ms) {
  let t = desde, falta = ms;
  for (let i = 0; i < 400 && falta > 0; i++) {
    const d = new Date(t), i0 = new Date(t), i1 = new Date(t); i0.setHours(8, 0, 0, 0); i1.setHours(20, 0, 0, 0);
    if (d.getDay() < 1 || d.getDay() > 5 || t >= i1.getTime()) { const n = new Date(t); n.setDate(n.getDate() + 1); n.setHours(8, 0, 0, 0); t = n.getTime(); continue; }
    if (t < i0.getTime()) { t = i0.getTime(); continue; }
    const cabe = i1.getTime() - t; if (cabe >= falta) return t + falta;
    falta -= cabe; t = i1.getTime();
  }
  return t;
}
function proximo805(t) { const d = new Date(t); d.setHours(8, 5, 0, 0); if (d.getTime() <= t || !enHorario(d.getTime())) { do { d.setDate(d.getDate() + 1); } while (!enHorario(d.getTime())); } return d.getTime(); }
// cuánto de [a, b] cae en ese horario (ms)
function horasTrabajo(a, b) {
  if (!(b > a)) return 0;
  let n = 0; const d = new Date(a); d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 400 && d.getTime() < b; i++) {
    if (d.getDay() >= 1 && d.getDay() <= 5) {
      const i0 = new Date(d.getTime()); i0.setHours(8, 0, 0, 0); const i1 = new Date(d.getTime()); i1.setHours(20, 0, 0, 0);
      n += Math.max(0, Math.min(b, i1.getTime()) - Math.max(a, i0.getTime()));
    }
    d.setDate(d.getDate() + 1);
  }
  return n;
}
// v590: los bloques «# » de antes de arrancar este proceso se enseñan, pero la oficina no despierta a nadie por ellos
const ARRANQUE_TIT1 = Date.now(); let corteTitulo1 = ARRANQUE_TIT1;
function bloquesDeTexto(txt, tDe, shaDe) {
  const raws = canal.partir(String(txt || "").replace(/\r/g, "")).slice(-40);
  const out = canal.leerLista(raws).map((x, i) => {
        const b = raws[i];
        const cab = (b.match(/^<!--(.*?)-->/) || [])[1] || "";
        const tit = x.tit, de = x.de, tag = x.tag;
        const hora = (tit.match(/\b(\d{1,2}:\d{2})\b/) || [])[1] || "";
        const etq = x.etiquetas.join(" ");
        const proyecto = (PROYECTOS.find(([, re]) => re.test(etq)) || [""])[0];   // el proyecto del bloque, por sus etiquetas (reglas de la config)
        const t = tDe(x);
        const cuerpo = x.cuerpo;
        const decision = (cuerpo.match(/^(?:PARA HUMANO:.*|\**Pregunta a Humano\b.*\?.*|DECISI[OÓ]N HUMANO:.*|Tu OK:.*|.*elecci[oó]n de Humano.*|(?:Falta|Pendiente) de Humano:.*)$/mi) || [])[0] || "";
        const borrador = (() => {
          const ls = cuerpo.split("\n"); const i = ls.findIndex((l) => /borrador[^\n]*:\**\s*$/i.test(l.replace(/\*+$/, "")) || /^\s*\d+\.\s*\**borrador/i.test(l)); if (i < 0) return "";
          const out = []; for (const l of ls.slice(i + 1)) { if (/^\s*>/.test(l)) out.push(l.replace(/^\s*>\s?/, "")); else if (out.length && l.trim()) break; }
          return out.join("\n").trim().slice(0, 3000);
        })();
        const boB = borrador ? null : borradorDe(cuerpo);
        const decJ = (() => {
          const i = cuerpo.search(/DECISI[OÓ]N HUMANO/i); if (i < 0) return null;
          const ls = cuerpo.slice(i, i + 3000).split("\n"); const id = (ls[0].match(/`([^`]+)`/) || [])[1] || "";
          const ops = []; let voto = "";
          for (const l of ls.slice(1)) {
            const m = l.match(/^\s*[-*•]\s*\*{0,2}\(([a-e])\)\*{0,2}\s*(.+)$/i);
            if (m) { ops.push({ l: m[1].toLowerCase(), t: m[2].replace(/\*\*|`/g, "").trim().slice(0, 200) }); continue; }
            const v = l.match(/voto[^:]*:\s*\*{0,2}\(([a-e])\)/i); if (v) { voto = v[1].toLowerCase(); continue; }
            if (ops.length && /^\s*\d+\.\s|^#{2,3}\s/.test(l)) break;
          }
          return ops.length >= 2 ? { id, ops, voto } : null;
        })();
        return { para: (canal.cabecera(b).para || "").trim(), id: x.id, accion: x.accion, tit: tit.slice(0, 160), hora, de, tag, etiquetas: x.etiquetas,
          proyecto, t, decJ, borrador: borrador || (boB ? boB.borrador : ""), borradorPara: boB ? boB.para : "", borradorCanal: boB ? boB.canal : "", clave: x.clave, titUno: !!x.titUno, estadoCab: x.estado, sha: String((shaDe && shaDe(x)) || "").slice(0, 10),
          cuerpo: cuerpo.slice(0, 3000), loHace: ((cuerpo.match(/\[lo hace:\s*[^\]]+\]/gi) || []).pop() || ""), decision: decision.replace(/[*_`]/g, "").replace(/^Pregunta a Humano\s*(\([^)]*\))?\s*[.:]?\s*/i, "").slice(0, /^\**Pregunta a Humano/i.test(decision) ? 480 : 300),
          pideIA: x.pideIA, faltan: x.faltan, pideHumano: x.pideHumano,
          pideHumanoTexto: !!x.pideHumanoTexto, retenido: x.retenido || null, enPreparacion: x.enPreparacion || null, respondeA: x.respondeA || "", tocaDe: x.tocaDe || "",
          humano: /(^|\n)@humano\b|para:[^|]*humano/i.test(b) || /para:[^|]*Humano/.test(cab) || (!!NOMBRE_RE && new RegExp("(^|\\n)" + NOMBRE_RE.slice(0, -1) + "|para:[^|]*" + NOMBRE_RE.slice(1, -1), "i").test(b)) };
  });
  // v398: la hora del bloque que aún espera (si lleva más de 2 h sin la IA, la pregunta a Humano sale igual: ver pideJ)
  for (const o of out) if (o.enPreparacion) { const p = out.find((y) => y.id && y.id === o.enPreparacion.id); o.prepT = p ? p.t : 0; }
  return out;
}

let raicesSemana = [];
function asuntoClaves(texto) {
  const tit = tituloHilo(texto || ""), pl = textoPlano(texto || "").slice(0, 400);
  const n = sinTildes(tit).replace(/^\s*hilo:\s*/i, "").replace(/\s*[·|]\s*parte\s*\d+\b.*$/i, "").replace(/\bparte\s*\d+\b/gi, "");
  const ks = [...tit.matchAll(/\b([A-Z][A-Z0-9]{1,9}-\d{1,6})\b/g)].map((m) => "j:" + m[1]);
  const segs = n.split("·").map((s) => s.replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  const pr = proyectoDe(tit + "\n" + pl);
  if (segs.length > 1 && segs[0].split(" ").length <= 3 && pr !== "General") ks.push("s:" + segs[0] + "|" + pr);
  const t = n.replace(/\d+/g, " ").replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
  if (t.length >= 8) ks.push("t:" + t);
  return ks;
}
const vieneDe = (texto) => {
  const u = (String(texto || "").match(/Viene de:\s*<?(https?:\/\/[^\s>|]+)/) || [])[1] || "";
  const m1 = u.match(/thread_ts=(\d+\.\d+)/), m2 = u.match(/\/p(\d{10})(\d{6})/);
  return m1 ? m1[1] : m2 ? `${m2[1]}.${m2[2]}` : "";
};
// hilos: [{ts, texto}] (los de ahora y los de 14 días); etq: ts → etiquetas del canal git que lo unen. Devuelve ts → ms
function temasDesde(hilos, etq, creadas) {
  const ids = [...new Set(hilos.map((h) => h.ts))], i0 = new Map(ids.map((t, i) => [t, i])), pad = ids.map((_, i) => i);
  const raiz = (i) => { while (pad[i] !== i) { pad[i] = pad[pad[i]]; i = pad[i]; } return i; };
  const une = (a, b) => { a = raiz(a); b = raiz(b); if (a !== b) pad[b] = a; };
  const primero = ids.map((t) => tsMs(t)), porClave = new Map();
  for (const h of hilos) {
    const i = i0.get(h.ts), v = vieneDe(h.texto);
    if (v && v !== h.ts) { if (i0.has(v)) une(i0.get(v), i); else primero[i] = Math.min(primero[i], tsMs(v)); }   // el hilo viejo puede no estar
    for (const k of [...asuntoClaves(h.texto), ...((etq && etq[h.ts]) || []).map((e) => "e:" + e)]) {
      if (k.startsWith("j:") && creadas && creadas[k.slice(2)] > 0) primero[i] = Math.min(primero[i], creadas[k.slice(2)]);   // la incidencia es de antes
      if (porClave.has(k)) une(porClave.get(k), i); else porClave.set(k, i);
    }
  }
  const min = new Map(); ids.forEach((t, i) => { const r = raiz(i); min.set(r, Math.min(min.get(r) ?? Infinity, primero[i])); });
  return Object.fromEntries(ids.map((t, i) => [t, min.get(raiz(i))]));
}

// ---------- el cerebro: estado de cada hilo ----------
// v684: una IA X pregunta a la persona («[te toca: …]») y hasta 10 min después otra IA, que aún no lo había visto, escribe
// «[lo hace: X …]»: se cruzaron. Sin nada de la persona entre medias, esa etiqueta se toma como cruzada: en lo que se analiza (no en
// Slack) pierde el «lo hace» y, si es el último mensaje, lleva la pregunta de X. v684b: vale en cualquier posición.
function encargoCruzado(h) {
  const ms = (h && h.msgs) || [], n = ms.length; if (n < 2) return h;
  let out = null;
  for (let k = 1; k < n; k++) {
    const u = ms[k], eu = u.quien !== "Humano" ? etiquetaDe(u) : null;
    if (!eu || !eu.hace || eu.toca || eu.hecho) continue;
    const tU = tsMs(u.ts);
    for (let i = k - 1; i >= 0; i--) { const x = ms[i]; if (x.quien === "Humano" || tU - tsMs(x.ts) > 10 * 60e3) break;
      if (!eu.hace.ias.includes(x.quien) || x.quien === u.quien) continue;
      const ex = etiquetaDe(x); if (!ex || !ex.toca) continue;
      const sinHace = String(u.texto || "").replace(/\[\s*lo hace\s*:?[^\]]*\]/gi, "").trim();
      const nuevo = { ...u, texto: `${sinHace}\n(cruzado con la pregunta de ${x.quien} de las ${hhmm(tsMs(x.ts))})${k === n - 1 ? ` [te toca: ${ex.toca}]` : ""}`, cruzado: x.quien };
      (out = out || ms.slice())[k] = nuevo; break;
    }
  }
  return out ? { ...h, msgs: out } : h;
}
// v723: quién trabaja en un hilo por lo que se dicen las IAs entre ellas (Coo/Charla/Gus en Grok no tienen proceso: su señal es
// esta). Una IA nombrada/encargada por OTRA IA en los últimos 10 min que aún no ha contestado → trabaja desde ese mensaje; una IA
// que acaba de publicar (<3 min, sin [hecho]/[te toca]) → trabaja. Al contestar con etiqueta de cierre o caducar, sale.
const IAS_QT = ["Claude", "Cursor", "Coo", "Charla", "Gus"];
const CIERRA_QT = /\[\s*(hecho|te toca|espera)\b/i;
// Solo para las IAs SIN proceso visible (Grok). Claude y Cursor tienen señales reales (proceso en L.sesionHilo, agente Cursor,
// L.arrancando, cola): para ellos no se inventa «trabajando» por texto; en cola = no trabaja.
const SIN_PROCESO_QT = ["Coo", "Charla", "Gus"];
function quienTrabaja(hs, ctx) {
  const ahora = (ctx && ctx.ahora) || Date.now(), out = new Map();
  const ms = ((hs && hs.msgs) || []).filter((m) => m && m.quien !== "Sistema");
  const nombra = (tx) => SIN_PROCESO_QT.filter((ia) => new RegExp(`(^|[^\\p{L}])@?${ia}(?![\\p{L}])`, "u").test(tx));
  // v763: a quién encarga un mensaje en sus «[lo hace: …]» (todas)
  const leHace = (texto, ia) => [...String(texto || "").matchAll(/\[\s*lo hace\s*:?\s*([^\]—–-]*)/gi)].some((x) => new RegExp(`\\b${ia}\\b`, "i").test(x[1]));
  ms.forEach((m, i) => {
    if (!IAS_QT.includes(m.quien)) return;
    const t = tsMs(m.ts), tx = textoPlano(m.texto || ""), tras = ms.slice(i + 1);
    if (!(ahora - t >= 0)) return;
    if (ahora - t < 10 * MIN) for (const ia of nombra(tx)) {
      if (ia === m.quien || tras.some((y) => y.quien === ia || y.quien === "Humano")) continue;
      // v763: un mensaje que cierra ([espera]/[hecho]/[te toca]) solo encarga a quien lleve en su [lo hace: …] («Charla lo trae
      // [espera: X]» no es un encargo); y un encargo lo cierra otra IA que después cierra sin volver a encargárselo
      if (CIERRA_QT.test(m.texto || "") && !leHace(m.texto, ia)) continue;
      if (tras.some((y) => IAS_QT.includes(y.quien) && y.quien !== ia && CIERRA_QT.test(y.texto || "") && !leHace(y.texto, ia))) continue;
      if (!out.has(ia)) out.set(ia, { ia, desde: t, fuente: "encargo" });
    }
    // «[lo hace: X]» con X otra IA = lo ha pasado: quien publica ya no trabaja (encendida = alguien trabajando de verdad ahora)
    const lh = (m.texto || "").match(/\[\s*lo hace\s*:?\s*([^\]—–-]*)/i), pasa = lh && !new RegExp(`\\b${m.quien}\\b`, "i").test(lh[1]);
    // v763: un mensaje solo con fichero (texto vacío, p. ej. una captura) no es trabajo
    if (SIN_PROCESO_QT.includes(m.quien) && tx.trim() && !pasa && ahora - t < 3 * MIN && !CIERRA_QT.test(m.texto || "") && !tras.some((y) => y.quien === m.quien) && !out.has(m.quien))
      out.set(m.quien, { ia: m.quien, desde: t, fuente: "publica" });
  });
  return [...out.values()];
}
// v756: corte de la regla v752 del [hecho] de una IA (los [hecho] anteriores cierran como siempre). OFICINA_CORTE_HECHO_IA (ms o fecha ISO) lo cambia.
const corteHechoIA = () => { const v = process.env.OFICINA_CORTE_HECHO_IA; const n = v && (/^\d+$/.test(v) ? +v : Date.parse(v)); return n > 0 ? n : new Date(2026, 11, 1, 14, 30).getTime(); };

function analizar(hilosSlack, L, P, agentes, git, previos) {
  const bloquesGit = (git || []).flatMap((g) => (g.todos || []).map((b) => ({ ...b, canal: g.canal })));
  const ahora = Date.now();
  hilosSlack = (hilosSlack || []).map(encargoCruzado);   // v684
  for (const hs of hilosSlack) alarmaConfusion(hs, ahora);   // v783: confusión o fallo de un humano → alarma al coordinador (escalados.log)
  const pideJ = (b) => !!b.pideHumano || (!!b.enPreparacion && !b.retenido && !!b.prepT && ahora - b.prepT > 2 * 3600e3);
  // quién trabaja en cada hilo AHORA
  const trabajando = {};  // hilo -> Set(IA)
  const desdeT = {};   // v157: hilo -> { IA: desde cuándo trabaja }
  const pon = (h, ia, t) => { if (!h) return; (trabajando[h] = trabajando[h] || new Set()).add(ia); const d = desdeT[h] = desdeT[h] || {}; if (t && (!d[ia] || t < d[ia])) d[ia] = t; };
  const claudeVivos = P ? P.claudeHilo.map((p) => ({ ...p, hilo: L.sesionHilo[p.ses] })) : [];
  claudeVivos.forEach((p) => pon(p.hilo, "Claude", p.ini));
  const agenteActivo = (id) => { const a = agentes && agentes.find((x) => x.id === id); return a ? /RUNNING|CREATING|PENDING/i.test(a.run || "") : null; };
  const cursorVivos = L.cursorSlack.filter((c) => c.agente && !c.fin && ahora - c.mod < 65 * MIN && agenteActivo(c.agente) !== false);
  cursorVivos.forEach((c) => pon(c.hilo, "Cursor", c.ini));
  const arrancan = {}, terminaron = {}, avisados = {}, cooAvisado = {};
  const verVivo = (hilo, ia) => ia === "Claude" ? claudeVivos.some((p) => p.hilo === hilo) : ia === "Cursor" ? cursorVivos.some((c) => c.hilo === hilo) : false;
  for (const [hilo, ias] of Object.entries(L.arrancando || {})) for (const [ia, v0] of Object.entries(ias || {})) {
    const v = typeof v0 === "number" ? { ini: v0, fin: 0, viejo: true } : (v0 || {});
    const hs = hilosSlack.find((x) => x.ts === hilo); if (!hs || !v.ini) continue;
    // v580: con el interruptor puesto, el encargo de Cursor o de Coo lo hace Claude (v.hace): se cuenta y se enseña como Claude
    // («✔ Claude (por Cursor) terminó»). El aviso a Coo desviado no tiene fin propio: lo enseña el proceso de Claude que se ve.
    const quien = v.hace || ia, por = v.hace && v.hace !== ia ? { por: ia } : {};
    if (ia === "Coo" && !v.lanzador && v.hace) continue;
    const escribio = hs.msgs.some((m) => m.quien === quien && tsMs(m.ts) > v.ini - 5e3);
    if (ia === "Coo" && !v.lanzador) {
      if (v.fin && v.rc) { if (ahora - v.fin < 10 * MIN) (terminaron[hilo] = terminaron[hilo] || []).push({ ia, fin: v.fin, rc: v.rc, que: "no se pudo avisar" }); }
      else if (!escribio && ahora - v.ini < 15 * MIN) (avisados[hilo] = avisados[hilo] || []).push({ ia, t: v.ini });
      if (!escribio && !v.rc && !v.hace) cooAvisado[hilo] = { t: v.ini };   // v669: despertado bien y sin contestar (para «aprueba su permiso»)
      continue;
    }
    if (v.fin) { if (ahora - v.fin < 10 * MIN) (terminaron[hilo] = terminaron[hilo] || []).push({ ia: quien, ...por, fin: v.fin, rc: v.rc || 0 }); continue; }
    if (v.viejo ? (ahora - v.ini > 3 * MIN || escribio) : ahora - v.ini > 90 * MIN) continue;
    if (quien === "Coo" && (ahora - v.ini > 15 * MIN || escribio)) continue;   // v684c: Coo corre sin proceso que ver: un relanzo de la oficina cuenta 15 min, no 90
    if (!v.viejo && ahora - v.ini > 3 * MIN && P && !verVivo(hilo, quien) && quien !== "Coo") continue;   // (no se ve: no se dice que trabaja)
    if (!(trabajando[hilo] && trabajando[hilo].has(quien))) pon(hilo, quien, v.ini);
    if (ahora - v.ini < 60e3 && !escribio && !verVivo(hilo, quien)) (arrancan[hilo] = arrancan[hilo] || []).push(quien);
  }
  // v638 (auditoría 25/11, punto 3: «@Coo @Claude @Cursor miradlo» a las 15:23 parecía colgado: Coo salía «avisado» y Cursor sin
  // nada hasta que su proceso se veía). Cuando Humano pide algo a VARIAS IAs a la vez, las nombradas están trabajando en ese hilo
  // DESDE SU MENSAJE: hasta que contesten o 20 min (si no contestan, lo de siempre: parado, sin señal). Y queda la hora a la que Coo
  // dará la respuesta conjunta (la misma que se le pide a Coo en avisar-coo.sh: el mensaje + 20 min).
  const conjunta = {};   // hilo -> { ias, t, hora }
  for (const hs of hilosSlack) {
    // v643 (reprueba de v638, 26/11 08:31, escrito EN SLACK): la app de Cursor contestó a los 3 s y Coo a los 6 s, así que el último
    // mensaje ya no era de Humano y la oficina no decía nada. Cuenta el ÚLTIMO MENSAJE DE HUMANO; lo que digan después las IAs no lo corta
    // (Coo sigue hasta su respuesta con etiqueta o la hora; Claude y Cursor, hasta que contesten algo más que un «lo miro»)
    const cv = (hs.msgs || []).filter((m) => m.quien !== "Sistema");
    let iu = cv.length - 1; while (iu >= 0 && cv[iu].quien !== "Humano") iu--;
    const u = iu >= 0 ? cv[iu] : null, tras = cv.slice(iu + 1);
    if (!u) continue;
    const t = tsMs(u.ts); if (!(ahora - t >= 0 && ahora - t < 20 * MIN)) continue;
    const ias = iasNombradas(textoPlano(u.texto || ""));
    if (ias.length < 2 || esCortesia(u.texto)) continue;
    // lo de después solo cuenta si son las nombradas contestando en los primeros 2 min («lo miro», el título de la app de Cursor, la
    // primera respuesta); cualquier otra cosa (otra IA, un relevo, una vuelta más tarde) es lo de siempre, como antes de v643
    if (tras.some((m) => !ias.includes(m.quien) || tsMs(m.ts) - t > 2 * MIN || textoPlano(m.texto || "").length >= 120
      || /\[\s*(lo hace|te toca|hecho|espera)\b/i.test(m.texto || ""))) continue;   // una etiqueta ya dice quién sigue (v373)
    // si la oficina o la escucha ya apuntaron a quién despertaron por este mensaje (L.arrancando), eso manda, con su desvío (v580:
    // «Cursor apagado» → lo hace Claude); si no hay nada apuntado (Coo y Cursor por sus apps), las que nombró
    const act = Object.entries((L.arrancando || {})[hs.ts] || {}).filter(([ia, v]) => ias.includes(ia) && v && (typeof v === "number" ? v : v.ini) >= t - 5e3);
    // v643: escrito en Slack, Coo y Cursor despiertan por sus apps aunque solo se apunte a Claude: lo apuntado manda (v580, con su
    // desvío) y además cuenta la nombrada que ya ha dicho algo en el hilo tras el mensaje (su app está en ello)
    const yaHablan = ias.filter((ia) => tras.some((m) => m.quien === ia));
    const marca = [...new Set(act.length ? [...act.map(([ia, v]) => (v && v.hace) || ia), ...yaHablan] : ias)];
    const corto = (m) => textoPlano(m.texto || "").length < 120;
    const cooCierra = tras.some((m) => m.quien === "Coo" && /\[\s*(hecho|te toca|lo hace\s*:?\s*[*_]*humano)\b/i.test(m.texto || ""));
    if (cooCierra) continue;
    const siguen = marca.filter((ia) => ia === "Coo" || !tras.some((m) => m.quien === ia && !corto(m)));
    for (const ia of siguen) pon(hs.ts, ia, t);
    conjunta[hs.ts] = { ias: ["Coo", "Claude", "Cursor"].filter((x) => marca.includes(x)), t, hora: hhmm(t + 20 * MIN) };
  }
  // v723 (Humano, A: «cuando las IAs hablan entre ellas no sale quién trabaja»): señal IA↔IA (quienTrabaja)
  // Solo para la LUZ de la sala y el Comedor/contador (Humano): va aparte (trabajanIA) y se une a «trabajan» al final, marcada
  // soloLuz, para no cambiar estado, caja, «Te toca», esperaA ni botones (rompía v575 y los «te toca» del privado).
  const trabajanIA = {};   // hilo -> { IA: desde }
  for (const hs of hilosSlack) for (const x of quienTrabaja(hs, { ahora })) { const d = trabajanIA[hs.ts] = trabajanIA[hs.ts] || {}; if (!d[x.ia] || (x.desde && x.desde < d[x.ia])) d[x.ia] = x.desde || 0; }
  const CON_ELLO = /(?:⚙️?|:gear:)\s*[*_]*\s*con ello\b/i, HECHO_T = /\[\s*hecho\b[^\]]*\]/i;
  const porSenal = {}, sinSenal = {};   // hilo -> { IA: última señal } · hilo -> [{ ia, desde, ult }]
  for (const hs of hilosSlack) for (const ia of ["Charla", "Gus"]) {
    let ini = 0, ult = 0, fin = 0;
    for (const m of hs.msgs) {
      if (m.quien !== ia) continue;
      const t = tsMs(m.ts), tx = textoPlano(m.texto || "");
      if (HECHO_T.test(tx)) { if (ini) fin = t; ini = 0; }
      else if (CON_ELLO.test(tx)) { if (!ini) ini = t; ult = t; fin = 0; }
      else if (ini) ult = t;
    }
    if (ini && ahora - ult <= 20 * MIN) { pon(hs.ts, ia, ini); (porSenal[hs.ts] = porSenal[hs.ts] || {})[ia] = ult; }
    else if (ini && ahora - ult <= 2 * 3600e3) (sinSenal[hs.ts] = sinSenal[hs.ts] || []).push({ ia, desde: ini, ult });
    else if (fin && ahora - fin < 10 * MIN) (terminaron[hs.ts] = terminaron[hs.ts] || []).push({ ia, fin, rc: 0 });
  }
  // Coo: despertado por webhook y todavía sin contestar en ese hilo (máx. 15 min)
  const ultimoDe = (h, ia) => { const m = h.msgs.filter((x) => x.quien === ia).pop(); return m ? tsMs(m.ts) : 0; };
  const hilos = [];
  const timbre = [];
  const relanzar = [];   // v174: [lo hace: X] sin señal de que X arrancara (lo relanza la oficina con turno: relanzaPendientes)
  const ultHumanoGlobal = Math.max(0, ...hilosSlack.flatMap((h) => h.msgs.filter((m) => m.quien === "Humano").map((m) => tsMs(m.ts))));
  const temaDeHilo = (h) => { const r = h.msgs[0] || {}; return objetivoDe(r.texto) ? limpiaTitulo(tituloHilo(r.texto)) : temaDe(tituloHilo(r.texto || ""), textoPlano(r.texto || "").slice(0, 400)); };
  const ultHumanoTema = {};
  const ultHumanoTemaDonde = {};
  for (const h of hilosSlack) { const k = temaDeHilo(h); for (const m of h.msgs) if (m.quien === "Humano" && tsMs(m.ts) > (ultHumanoTema[k] || 0)) {
    ultHumanoTema[k] = tsMs(m.ts); ultHumanoTemaDonde[k] = { ts: h.ts, titulo: limpiaTitulo(tituloHilo(((h.msgs || [])[0] || {}).texto || "")).slice(0, 60), texto: textoPlano(m.texto || "").replace(/\s+/g, " ").slice(0, 60) }; } }
  const normP = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, " ").trim();
  const parteDe = (tt) => { const m = String(tt).match(/^(.*?)\s*[·\-–—|,]?\s*\(?\s*parte\s*(\d+)\s*\)?\s*$/i); return m ? { base: normP(m[1]), n: +m[2] } : { base: normP(tt), n: 1 }; };
  const partes = hilosSlack.map((h) => ({ ts: h.ts, ...parteDe(tituloHilo((h.msgs[0] || {}).texto || "")) }));
  const sigueEn = {};
  for (const p of partes) {
    const nueva = partes.filter((q) => q.base === p.base && q.base.length >= 8 && q.n > p.n).sort((a, b) => b.n - a.n)[0];
    if (nueva) sigueEn[p.ts] = nueva;
  }
  const fechaTitulo = (raiz) => {
    const fm = tituloHilo(raiz.texto).match(/\b(\d{1,2})\/(\d{1,2})\b/); if (!fm || +fm[2] < 1 || +fm[2] > 12) return null;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    let f = new Date(hoy.getFullYear(), +fm[2] - 1, +fm[1]);
    if (f < hoy && hoy - f > 180 * 86400e3) f = new Date(hoy.getFullYear() + 1, +fm[2] - 1, +fm[1]);   // dic → ene
    return { f, hoy, txt: `${fm[1]}/${fm[2]}` };
  };
  // v674 (26/11 22:32, «[lo hace: Coo — envío a … por Charla mañana 08:00]» salía «Te toca» vía el guardián): también «mañana» y
  // «pasado mañana», contados desde el día en que se dijo (base: la hora del mensaje); «de la / por la / esta mañana» no es fecha
  const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const fechaEnTexto = (t, base) => {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0); const st = sinTildes(String(t));
    const mn = st.match(/(?:^|[^a-z0-9])(?:(la|esta|pasado)\s+)?manana\b/);
    if (mn && mn[1] !== "la" && mn[1] !== "esta" && !/\b\d{1,2}\/\d{1,2}\b/.test(st)) {
      const f = new Date(Number.isFinite(base) && base > 0 ? base : Date.now()); f.setHours(0, 0, 0, 0); f.setDate(f.getDate() + (mn[1] === "pasado" ? 2 : 1));
      return { f, hoy, txt: `${f.getDate()}/${f.getMonth() + 1}` };
    }
    const fm = st.match(/\b(\d{1,2})\/(\d{1,2})\b/);
    if (fm && +fm[2] >= 1 && +fm[2] <= 12) {
      let f = new Date(hoy.getFullYear(), +fm[2] - 1, +fm[1]);
      if (f < hoy && hoy - f > 180 * 86400e3) f = new Date(hoy.getFullYear() + 1, +fm[2] - 1, +fm[1]);
      const dm = st.match(/\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\s+(\d{1,2})\/(\d{1,2})\b/);
      return { f, hoy, txt: dm && dm[2] === fm[1] && dm[3] === fm[2] ? `${dm[1]} ${fm[1]}/${fm[2]}` : `${fm[1]}/${fm[2]}` };
    }
    const dm = st.match(/\b(?:el|este|el proximo)\s+(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/);
    if (!dm) return null;
    const f = new Date(hoy); let n = (DIAS.indexOf(dm[1]) - hoy.getDay() + 7) % 7; if (!n) n = 7; f.setDate(f.getDate() + n);
    return { f, hoy, txt: `${dm[1]} ${f.getDate()}/${f.getMonth() + 1}` };
  };
  const eraPara = (raiz) => { const f = fechaTitulo(raiz); return f && f.f < f.hoy ? ` (era para el ${f.txt})` : ""; };
  const relevadoA = {};
  for (const h of hilosSlack) {
    const r = (h.msgs[0] || {}).texto || "", viejo = vieneDe(r);
    if (viejo && viejo !== h.ts) relevadoA[viejo] = { titulo: limpiaTitulo(tituloHilo(r)), t: tsMs(h.ts) };
  }
  const NO_TITULO = /^(CANAL|OFICINA|RELEASE|LOGS|UAT|QA|PROD|JIRA|SLACK|SAP|MULE|SALESFORCE|NUBE|DATOS)$/;
  // v679 (27/11 13:54: el «¿OK para fusionar subida-rapida?» de Cursor salía en «Hugo · inventario de URLs de Salesforce»):
  // SALESFORCE es tan vaga como SAP o MULE (los «Cursor [OFICINA] · … · [SALESFORCE · PRJX …]» entraban por la palabra del título), y
  // la firma del asiento («Claude [OFICINA]», «Cursor [SALESFORCE]») no es etiqueta compartida: unía todo lo posterior con [OFICINA]
  const FIRMA = /^(OFICINA|SALESFORCE)$/;
  const normT = (s) => " " + sinTildes(s).replace(/[^a-z0-9]+/g, " ").trim() + " ";
  const ligadosA = {};
  const citaA = new Map();
  const menciones = {};
  // (el timbre, también por su título: cada equipo puede tener apuntado un hilo de timbre distinto en timbre-hilo.txt)
  const esTim = (h) => h.ts === L.timbreHilo || /^(🔔|:bell:)|timbre del canal/i.test(tituloHilo(((h.msgs || [])[0] || {}).texto || ""));
  // v681: el hilo fijo «🫀 Latidos de las IAs» (herramientas/trabajando.js) no es un tema; sus líneas dicen qué tema trabaja cada IA
  const TRAB = require(path.join(__dirname, "..", "herramientas", "trabajando.js"));
  const esLat = (h) => TRAB.esHiloLatidos(h.ts, ((h.msgs || [])[0] || {}).texto || "");
  // (v540: los hilos viejos, de 36 h a 14 días, no se quedan bloques del canal: ni aquí, ni por cita, parecido o proyecto, abajo)
  for (const h of hilosSlack) if (!esTim(h) && !h.viejo) for (const m of h.msgs || []) for (const x of String(m.texto || "").matchAll(/\b[A-Z][A-Z0-9]+-\d+\b/g)) {
    const l = (menciones[x[0]] = menciones[x[0]] || {}); l[h.ts] = Math.max(l[h.ts] || 0, tsMs(m.ts)); }
  const duenoClave = (b) => { let mejor = "", tm = 0;
    for (const k of new Set([...(b.etiquetas || []), ...String(b.tit || "").toUpperCase().matchAll(/\b[A-Z][A-Z0-9]+-\d+\b/g)].map((x) => (typeof x === "string" ? x : x[0])))) {
      for (const [ts, t] of Object.entries(menciones[k] || {})) if (t <= b.t + 5 * MIN && t > tm) { tm = t; mejor = ts; } }
    return mejor; };
  for (const h of hilosSlack) {
    if (h.viejo) continue;
    const sin = h.ts.replace(".", "");
    const ttH = normT(tituloHilo((h.msgs[0] || {}).texto || "")).trim();
    const citaTitulo = (b) => ttH.length >= 12 && [...`${b.tit || ""}\n${b.respondeA || ""}`.matchAll(/«([^«»]{12,})»?/g)]
      .some((m) => { const q = normT(m[1].replace(/…$/, "")).trim(); return q.length >= 12 && (ttH.startsWith(q) || q.startsWith(ttH)); });
    let ref = bloquesGit.filter((b) => b.t && (`${b.tit}\n${b.cuerpo || ""}`.includes(h.ts) || `${b.cuerpo || ""}`.includes("/p" + sin) || citaTitulo(b)));
    for (const b of ref) { if (!citaA.has(b)) citaA.set(b, new Set()); citaA.get(b).add(h.ts); }
    {
      const tt = normT(tituloHilo((h.msgs[0] || {}).texto || ""));
      const VAGAS = /^(parte|tema|canal|oficina|release|prueba|pruebas|datos|nube|logs|jira|slack|mule|humano|claude|cursor)$/;
      const porParte = (e) => !/\d/.test(e) && normT(e).trim().split(" ").some((p) => p.length >= 4 && !VAGAS.test(p) && tt.includes(" " + p + " "));
      ref = [...new Set([...ref, ...bloquesGit.filter((b) => b.t && b.t >= tsMs(h.ts) - 60 * MIN
        && (b.etiquetas || []).some((e) => e.length >= 5 && !NO_TITULO.test(e) && (tt.includes(normT(e)) || porParte(e))))])];
    }
    const extra = esTim(h) ? [] : bloquesGit.filter((b) => b.t && b.t >= tsMs(h.ts) - 60 * MIN && duenoClave(b) === h.ts);
    if (!ref.length && !extra.length) continue;
    const tags = ref.flatMap((b) => b.etiquetas || []).filter((e) => !FIRMA.test(e));   // v679
    const t0 = ref.length ? Math.min(...ref.map((b) => b.t)) - 60 * MIN : 0;
    ligadosA[h.ts] = bloquesGit.filter((b) => b.t && (ref.includes(b) || extra.includes(b) || (ref.length && canal.comparten(b.etiquetas || [], tags) && b.t >= t0))).sort((a, b) => a.t - b.t);
  }
  for (const k of Object.keys(ligadosA)) {
    const set = ligadosA[k]; if (!set.length) continue;
    const t0 = Math.min(...set.map((b) => b.t));
    for (let vuelta = 0; vuelta < 6; vuelta++) {
      const nuevos = bloquesGit.filter((b) => b.t && b.t >= t0 && !set.includes(b) && b.respondeA && set.some((s) => s.id && canal.citaId(b.respondeA, s.id)));
      if (!nuevos.length) break;
      set.push(...nuevos);
    }
    set.sort((a, b) => a.t - b.t);
  }
  const NO_FICHA = /^(?:Humano|Claude|Cursor|Coo|Grok|Gus|Charla|Slack|Jira|Hilo|Tema|Parte|Reunión|Chat|Correo|OCA|Acuse|Timbre|Voto|Hecho|Estado)$/i;
  const fichasB = (txt) => new Set([...String(txt || "").replace(/[*_`]/g, "").matchAll(/\b[A-Z][A-Z0-9]+-\d+\b|#\d{4,5}\b|\b[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{3,}\b/g)]
    .map((x) => x[0]).filter((w) => !NO_FICHA.test(w)));
  const duenoLig = new Map();
  {
    const enVarios = new Map();
    for (const [k, bs] of Object.entries(ligadosA)) for (const b of bs) { if (!enVarios.has(b)) enVarios.set(b, []); enVarios.get(b).push(k); }
    for (const [b, ks] of enVarios) {
      if (ks.length < 2) continue;
      const fb = fichasB(`${b.tit || ""}\n${b.decision || ""}\n${String(b.cuerpo || "").slice(0, 600)}`);
      const nota = ks.map((k) => { const hs = hilosSlack.find((x) => x.ts === k) || { msgs: [] }, ms = hs.msgs || [];
        return { k, cita: citaA.has(b) && citaA.get(b).has(k) ? 1 : 0, nombra: [...fichasB(tituloHilo((ms[0] || {}).texto || ""))].filter((w) => fb.has(w)).length,
          mov: Math.max(0, ...ms.map((m) => tsMs(m.ts))) }; });
      nota.sort((x, y) => (y.cita - x.cita) || (y.nombra - x.nombra) || (y.mov - x.mov));
      duenoLig.set(b, nota[0].k);
    }
  }
  const esDeAqui = (b, ts) => !duenoLig.has(b) || duenoLig.get(b) === ts;
  const deOtroHilo = new Set(Object.values(ligadosA).flat());
  const VACIAS = new Set(["humano", "claude", "cursor", "canal", "bloque", "sobre", "desde", "hasta", "entre", "porque", "tambien",
    "cuando", "donde", "todos", "todas", "antes", "despues", "slack", "coordinacion", "encargo", "estado", "respuesta"]);
  const palabras = (s) => new Set(normT(s).trim().split(" ").filter((w) => w.length >= 5 && !VACIAS.has(w)));
  const fuertes = (s) => new Set([...String(s || "").matchAll(/#\d{3,5}\b|\b[A-Z][A-Z0-9]+-\d+\b/g)].map((m) => m[0].toUpperCase()));
  const titHilo = hilosSlack.filter((h) => !h.viejo).map((h) => { const r = (h.msgs || [])[0] || {}; const tt = tituloHilo(r.texto || "");
    return { ts: h.ts, pal: palabras(tt), fu: fuertes(tt), proy: proyectoDe(tt + "\n" + textoPlano(r.texto || "").slice(0, 400)) }; });
  const duenosDe = new Map();
  for (const b of bloquesGit) {
    if (deOtroHilo.has(b) || !b.proyecto) continue;
    const pb = palabras(`${b.tit || ""}\n${String(b.cuerpo || "").slice(0, 600)}`), fb = fuertes(`${b.tit || ""}\n${String(b.cuerpo || "").slice(0, 600)}`);
    let max = 0, mejores = [];
    for (const x of titHilo) {
      if (x.proy !== b.proyecto) continue;
      let n = 0; for (const w of x.pal) if (pb.has(w)) n++;
      for (const w of x.fu) if (fb.has(w)) n += 3;
      if (n > max) { max = n; mejores = [x.ts]; } else if (n === max && n > 0) mejores.push(x.ts);
    }
    if (max >= 2) duenosDe.set(b, new Set(mejores));
  }
  const contestadoB = new Map();
  for (const [k, bs] of Object.entries(ligadosA)) {
    const hs = hilosSlack.find((x) => x.ts === k), tJ = hs ? Math.max(0, ...hs.msgs.filter((m) => m.quien === "Humano").map((m) => tsMs(m.ts))) : 0;
    for (const b of bs) if (tJ > b.t && (!contestadoB.has(b) || contestadoB.get(b).t < tJ)) contestadoB.set(b, { t: tJ, ts: k });
  }
  // v148: Cursor que no arranca por API (último intento fallido y sin uno bueno después)
  const arrC = L.arranquesCursor || [];
  const ultArr = arrC[arrC.length - 1];
  const cursorNoArranca = ultArr && !ultArr.ok && ahora - ultArr.t < 2 * 3600e3 ? ultArr : null;
  for (const h of hilosSlack.filter((x) => esTim(x))) {
    for (const m of h.msgs) {
      const tx = textoPlano(m.texto), ok = tx.match(/decisi[oó]n tuya:\s*(.+)/i);
      const humanoDespues = h.msgs.some((x) => x.quien === "Humano" && tsMs(x.ts) > tsMs(m.ts));
      if (!(ok && !humanoDespues && tsMs(m.ts) > ultHumanoGlobal && ahora - tsMs(m.ts) < 3 * 3600e3)) continue;
      const sm = tx.match(/canal (\w+) \(sha ([0-9a-f]{7,})\)/);
      const bloque = sm ? bloquesGit.find((b) => b.canal === sm[1] && b.sha && b.sha.startsWith(sm[2].slice(0, 10))) : null;
      const hiloB = bloque ? duenoLig.get(bloque) || Object.keys(ligadosA).find((k) => ligadosA[k].includes(bloque)) || [...(duenosDe.get(bloque) || [])][0] || "" : "";
      if (bloque && (bloque.retenido || (bloque.enPreparacion && !pideJ(bloque)))) continue;
      timbre.push({ ts: m.ts, texto: ok[1].replace(/\*\*/g, "").slice(0, 200), url: enlace(m.ts, h.ts), t: tsMs(m.ts), hilo: hiloB, bloque });
    }
  }
  // v672 (26/11 22:27, «… · inventario de URLs»: Cursor cruzó la subida lanzado por la nota de Claude en el canal y el Edificio no lo
  // enseñaba en ningún tema: solo se pintaba el Cursor lanzado desde Slack, cursor-slack-*.log, que lleva el hilo): el de una espera
  // del canal (esperar-bc-*.log, sin «estado final») trabaja en el hilo que dice su log o, si no, en el tema del bloque que lo lanzó
  for (const e of L.esperas || []) {
    if (!e.sha || e.fin || ahora - e.mod > 65 * MIN || agenteActivo(e.agente) === false) continue;
    const bloque = bloquesGit.find((b) => b.sha && b.sha.startsWith(e.sha.slice(0, 10)) && (!e.canal || !b.canal || b.canal === e.canal));
    const hiloE = (e.hilo && hilosSlack.some((x) => x.ts === e.hilo) ? e.hilo : "")
      || (bloque ? duenoLig.get(bloque) || Object.keys(ligadosA).find((k) => ligadosA[k].includes(bloque)) || [...(duenosDe.get(bloque) || [])][0] || "" : "");
    if (hiloE) { pon(hiloE, "Cursor", e.ini); cursorVivos.push({ hilo: hiloE, agente: e.agente, ini: e.ini, mod: e.mod }); }
  }
  for (const h of hilosSlack) {
    if (esTim(h) || esLat(h)) continue;   // v397: también por título; v681: ni el hilo de latidos
    const raiz = h.msgs[0];
    if (raiz.quien === "Sistema" && h.msgs.length === 1) continue;  // avisos sueltos del sistema
    // v99: si lo que despertó a Coo fue solo un agradecimiento (antes de este arreglo), no cuenta como trabajo
    const porCortesia = (t) => { const m = h.msgs.filter((x) => x.quien === "Humano" && tsMs(x.ts) <= t + 5e3 && tsMs(x.ts) > t - 60e3).pop(); return !!(m && esCortesia(m.texto)); };
    for (const a of L.avisosCoo) if (a.hilo === h.ts && ahora - a.t < 15 * MIN && ultimoDe(h, "Coo") < a.t && !porCortesia(a.t)
      && !(a.de && !/^Humano$/i.test(a.de) && bloquesGit.some((b) => b.de === "Coo" && b.t > a.t))) pon(h.ts, "Coo", a.t);
    const conv = h.msgs.filter((m) => m.quien !== "Sistema");
    const ult = conv[conv.length - 1] || raiz;
    const tUlt = tsMs(ult.ts);
    const despertadoTras = (t0) => (L.traspasos || []).some((x) => /^(LANZO|RELANZO)$/.test(x.tipo) && x.t > t0 && x.t <= ahora
      && String(x.clave || "").startsWith(`slack:${h.ts}:`) && !/:proceso:/.test(String(x.clave || "")));
    const vence = (t0, lim, reloj) => { const ht = horasTrabajo(t0, ahora); return ht > 24 * 3600e3 || (!despertadoTras(t0) && (reloj ? ahora - t0 : ht) > lim); };
    const enMarcha = [...(trabajando[h.ts] || [])];
    const frenos = L.frenos.filter((f) => f.hilo === h.ts && f.t > tUlt - 60e3);
    const plano = textoPlano(ult.texto);
    const tJx = Math.max(0, ...conv.filter((m) => m.quien === "Humano").map((m) => tsMs(m.ts)));
    const esTimbre = /^(🔔|:bell:)|timbre del canal/i.test(tituloHilo(raiz.texto));
    const planoIA = esTimbre ? plano : (conv.filter((m) => tsMs(m.ts) > tJx && tsMs(m.ts) >= tUlt - 30 * MIN && IAS.includes(m.quien)).map((m) => textoPlano(m.texto)).join("\n") || plano);
    let estado, espera = [], motivo = ""; let cerradoPor = null;   // v765: quién puso el [hecho] que cerró (lo mira la guardia de sube.sh)
    const relevoPersona = (() => { for (let i = conv.length - 1; i >= 0 && ["Charla", "Gus"].includes(conv[i].quien); i--)
      if (RELEVO_PERSONA.test(textoPlano(conv[i].texto).trim())) return conv[i]; return null; })();
    const preguntaPrevia = () => conv.filter((m) => tsMs(m.ts) > tJx && IAS.includes(m.quien) && !/contestó por privado/.test(m.texto || ""))
      .flatMap((m) => textoPlano(m.texto).replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map((s) => ({ s, q: m.quien })))
      .filter((x) => PIDE_HUMANO.test(x.s) || ESPERA_TU.test(x.s) || /¿[^?¿]{3,200}\?/.test(x.s)).pop();
    const SIG = /siguiente:?\s*[*_]*\s*(Claude|Cursor|Coo)\b|le toca a (Claude|Cursor|Coo)\b|(?:^|[\s(*_])@(claude|cursor|coo)\b/gi;
    const enTexto = [...COORDV.aCoo(plano).matchAll(SIG)].map((m) => { const n = (m[1] || m[2] || m[3]).toLowerCase(); return n[0].toUpperCase() + n.slice(1); });   // v707b: «siguiente: <nombre>» / «@<nombre>» valen por Coo
    const otras = [...new Set([...ult.menc, ...enTexto])].filter((x) => x !== ult.quien && x !== "Humano" && IAS.includes(x));
    const sigFrase = COORDV.visible((COORDV.aCoo(plano).replace(/\s+/g, " ").match(/siguiente:?\s*[*_]*\s*(?:Claude|Cursor|Coo)\b[^.\n]{0,120}/i) || [])[0] || "").trim();
    if (enMarcha.length) { estado = "marcha"; motivo = enMarcha.join(" y ") + " trabajando"; }
    else if (ult.privJ) {
      if (ahora - tUlt > 24 * 3600e3) { estado = "cerrado"; motivo = `↩ contestaste a ${ult.privJ} por privado (hace más de 24 h)`; }
      else { estado = "espera_ia"; motivo = `↩ contestaste a ${ult.privJ} por privado: su respuesta llegará aquí`; }
    }
    else if (ult.quien === "Humano" && !otras.length && !/@(coo|claude|cursor)\b/i.test(plano)
             && /\b(queda|est[aá]|lo doy por)\s+cerrado\b|\b(cerramos|cierro)\s+(el\s+|este\s+)?(tema|hilo)\b|\b(tema|hilo)\s+cerrado\b/i.test(plano)) {
      estado = "cerrado"; motivo = "✔ lo cerraste tú en el hilo";
    }
    else if (ult.quien === "Humano") {
      espera = otras.length ? otras : ["Coo"];
      const mins = (ahora - tUlt) / MIN;
      const dondeJ = ultHumanoTemaDonde[temaDeHilo(h)], seguidoEn = dondeJ && dondeJ.ts !== h.ts && (ultHumanoTema[temaDeHilo(h)] || 0) > tUlt ? dondeJ : null;
      const atendido = (L.lanzHilo[h.ts] || 0) > tUlt - 5e3;
      const clJ = `slack:${h.ts}:${ult.ts}`;
      const relJ = relanzadoEn(L, clJ);
      const paraClaude = ((ult.menc || []).includes("Claude") || /\bclaude\b/i.test(plano)) && !/(^|\s)@grok\b/i.test(plano);
      // v632 (P1, Humano 25/11 noche: «P1 = SÍ»): tu respuesta EN UN HILO sin nombrar a ninguna IA es para la IA que lo llevaba
      // (lleva-hilo.js, la misma regla que la escucha): Claude o Cursor. Sin IA clara, o fuera de un hilo, nadie (como antes).
      const iaJ = paraClaude ? "Claude" : iaP1(h, ult, plano);
      if (iaJ && !paraClaude) espera = [iaJ];
      if (iaJ && !ult.ofi && !atendido && !frenos.length && !relJ && !esOkHumano(ult.texto) && mins > 6 && mins < 120
        && !(L.traspasos || []).some((x) => x.tipo === "RELANZO" && String(x.clave || "").startsWith(clJ + ":despierta:")))   // (v474: si ya se la despertó por él, no otra vez)
        relanzar.push({ hilo: h.ts, ts: ult.ts, ia: iaJ, quien: "Humano", que: `${iaJ}: tu mensaje (la escucha no lo recogió)`, texto: String(ult.texto || "").slice(0, 3000), clave: clJ, oficina: true });
      if (frenos.length) { estado = "frenado"; motivo = `freno anti ping-pong (${[...new Set(frenos.map((f) => f.ia))].join(", ")})`; }
      else if (atendido) { estado = "pausa"; espera = []; motivo = "Claude lo ha atendido (su respuesta está en el canal git)"; }
      else if (relJ && ahora - relJ > 20 * MIN) { estado = "parado"; motivo = `⚠️ la escucha no recogió tu mensaje a ${iaJ || "Claude"}; se relanzó a las ${hhmm(relJ)} y tampoco consta: mira la escucha`; }
      else if (relJ) { estado = "espera_ia"; motivo = `➡️ ${iaJ || "Claude"}: relanzado a las ${hhmm(relJ)} (la escucha no había recogido tu mensaje)`; }
      else if (mins > 30 && seguidoEn && !/\?/.test(plano)) { estado = "cerrado"; espera = []; motivo = `↪ Lo seguiste en «${seguidoEn.titulo}» (${hhmm(ultHumanoTema[temaDeHilo(h)])}): aquí ya no se espera nada`; }
      else if (vence(tUlt, 3 * 3600e3)) { estado = "olvidado"; motivo = `nadie contestó en 3 h (era para ${espera.join(" y ")})`; }
      else if (mins > 30) { estado = "parado"; motivo = `nadie contesta a Humano: mete presión a ${espera.join(" y ")}`; }
      else { estado = "espera_ia"; motivo = `esperando a ${espera.join(" y ")}`; }
    } else if (relevoPersona) {
      const txtR = textoPlano(relevoPersona.texto).trim(), quienR = (txtR.match(RELEVO_PERSONA) || [])[1] || "alguien";
      estado = "humano"; espera = []; motivo = `💬 ${quienR} te ha escrito (lo trae ${relevoPersona.quien})${/\?/.test(txtR) ? " (con preguntas)" : ""}`;
      const previa = preguntaPrevia();   // (si una IA te había dejado una pregunta, se sigue viendo, como con los privados)
      if (previa) motivo = `${previa.q} espera tu respuesta: «${previa.s.trim().slice(0, 110)}» · y ${motivo}`;
    } else if (/^💬\s*\*?[^*\n]+?\*?\s+contestó por privado/.test(String(ult.texto || "").trim())) {
      const quienP = (String(ult.texto).trim().match(/^💬\s*\*?([^*\n]+?)\*?\s+contestó/) || [])[1] || "alguien";
      const hm = String(ult.texto).match(/contestó por privado \((\d{1,2}):(\d{2})\)/);
      let tP = tUlt; if (hm) { const d = new Date(tUlt); d.setHours(+hm[1], +hm[2], 0, 0); if (d.getTime() > tUlt + 60e3) d.setDate(d.getDate() - 1); tP = d.getTime(); }
      const pila = (s) => sinTildes(s).split(/\s+/)[0];
      const yaResp = hilosSlack.some((x) => x.msgs.some((m) => m.privJ && tsMs(m.ts) > tP && pila(m.privJ) === pila(quienP)));
      estado = "humano"; motivo = `💬 ${quienP} te contestó por privado${/\?/.test(plano) ? " (con preguntas)" : ""}`;
      if (yaResp) { estado = "espera_ia"; espera = []; motivo = `↩ ya le contestaste a ${quienP} por privado`; }
      const previa = preguntaPrevia();
      if (previa) { estado = "humano"; motivo = `${previa.q} espera tu respuesta: «${previa.s.trim().slice(0, 110)}» · y ${motivo.replace(/^💬 /, "💬 ")}`; }
    } else if (PIDE_HUMANO.test(sinFut(plano)) || (IAS.includes(ult.quien) && (PIDE_HUMANO.test(sinFut(planoIA)) || ESPERA_TU.test(sinFut(planoIA))))
               || (ult.menc.includes("Humano") && IAS.includes(ult.quien) && /\?|d[ií]me(lo)?\b|si prefieres|av[ií]same|tu (decisi[oó]n|respuesta)|qu[eé] prefieres/i.test(sinFut(plano)))) {
      const fr = (planoIA.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).find((s) => PIDE_HUMANO.test(sinFut(s)) || ESPERA_TU.test(sinFut(s))) || "").trim().slice(0, 120);
      const q = fr ? "" : ((plano.replace(/«[^»]*»/g, "").match(/¿[^?¿]{3,200}\?/g) || []).pop() || "");
      estado = "humano"; motivo = fr ? `${ult.quien} espera tu respuesta: «${fr}»` : q ? `${ult.quien} te pregunta: ${q.slice(0, 140)}` : `${ult.quien} espera tu respuesta`;
    } else if (frenos.length) {
      estado = "frenado"; motivo = `freno anti ping-pong (${[...new Set(frenos.map((f) => f.ia))].join(", ")})`;
      espera = [...new Set(frenos.map((f) => f.ia))];
    } else if (otras.length) {
      espera = otras;
      const mins = (ahora - tUlt) / MIN;
      // v153: si a esa IA ya se la despertó para este hilo después del mensaje, está atendido (Claude contesta en el canal git)
      const atendidoIA = otras.some((ia) => despertada(L, h.ts, ia, tUlt - 5e3));
      const que = sigFrase ? `«${sigFrase}»` : `${ult.quien} pidió algo a ${otras.join(" y ")}`;
      if (atendidoIA) { estado = "pausa"; espera = []; motivo = `${otras.join(" y ")} ya está con ello: ${que}`; }
      else if (vence(tUlt, 3 * 3600e3)) { estado = "olvidado"; motivo = `${que} hace más de 3 h y nadie lo ha cogido`; }
      else if (mins > 20) { estado = "parado"; motivo = `${que} y no se ha despertado a ${otras.join(" y ")}: mete presión a ${otras.join(" y ")}`; }
      else { estado = "espera_ia"; motivo = sigFrase ? `➡️ ${que}` : `esperando a ${otras.join(" y ")}`; }
    } else if (IAS.includes(ult.quien) && !otras.length && /¿[^?¿]{3,200}\?/.test(planoIA.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, ""))) {
      const q = (planoIA.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, "").match(/¿[^?¿]{3,200}\?/g) || []).pop() || "";
      estado = "humano"; motivo = `${ult.quien} te pregunta: ${q.slice(0, 120)}`;
    } else if (IAS.includes(ult.quien) && A_LA_ESPERA.test(plano.replace(/\s+/g, " "))) {
      const frase = (plano.replace(/\s+/g, " ").match(A_LA_ESPERA) || [""])[0].slice(0, 140);
      estado = "espera_ia"; espera = []; motivo = `⏳ a la espera: «${frase}…»`;
      const ft = fechaTitulo(raiz);
      if (ahora - tUlt > 24 * 3600e3 && !(ft && ft.f >= ft.hoy)) { estado = "olvidado"; motivo = `⏳ a la espera desde hace más de 24 h, sin novedades: «${frase}…»`; }
    } else if (IAS.includes(ult.quien) && plano.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).some((s) => PROMETE.test(s) && !OFRECE.test(s))) {
      const frase = (plano.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).find((s) => PROMETE.test(s) && !OFRECE.test(s)) || "").trim().slice(0, 140);
      espera = [ult.quien];
      if (vence(tUlt, 24 * 3600e3, true)) { estado = "olvidado"; motivo = `${ult.quien} se comprometió y no ha vuelto en más de 24 h: «${frase}»`; }
      else { estado = "espera_ia"; motivo = `${ult.quien} se ha comprometido: «${frase}»`; }
    } else if (ahora - tUlt < 30 * MIN) { estado = "pausa"; motivo = `${ult.quien} acaba de contestar`; }
    else { estado = "cerrado"; motivo = "sin nada pendiente a la vista"; }
    const mEtq0 = conv.filter((m) => m.quien !== "Humano" && tsMs(m.ts) > tJx && etiquetaDe(m)).pop();
    // v806: el informe posterior de esa IA (sin etiqueta) que da por hecho lo que preguntaba deja la pregunta vieja fuera (informeCierraPregunta)
    const infCierra = informeCierraPregunta(conv, mEtq0, etiquetaDe(mEtq0));
    const mEtq = infCierra ? null : mEtq0;
    const etq = etiquetaDe(mEtq);
    let pideOk = null, propio = null, solPend = null, borradorSol = null;   // v778
    const mEsp = conv.filter((m) => m.quien !== "Humano" && etiquetaDe(m)).pop();
    const eEsp = etiquetaDe(mEsp);
    let esperaA = null;
    const SIGO = /^\s*sigo esperando\b/i;
    const acuseDe = (m) => { const e = mEsp && etiquetaDe(mEsp), q = (String(m.texto || "").match(/^\s*💬\s*\*?([^*\n]+?)\*?\s+contestó por privado/) || [])[1];
      return q && e && e.espera && sinTildes(q).split(/\s+/)[0].startsWith(sinTildes(e.espera.quien || "").split(/\s+/)[0].slice(0, 4)) && esAcuse(m.texto) ? m : null; };
    const soloOkDespues = mEsp && conv.filter((m) => tsMs(m.ts) > tsMs(mEsp.ts)).every((m) => (m.quien === "Humano" && (esOkHumano(m.texto) || esCortesia(m.texto) || SIGO.test(textoPlano(m.texto)))) || acuseDe(m));
    const acuseP = mEsp && conv.filter((m) => tsMs(m.ts) > tsMs(mEsp.ts)).map(acuseDe).filter(Boolean).pop();
    const vigilaQue = eEsp && !eEsp.espera && !eEsp.toca && eEsp.hace && IAS.includes(eEsp.hace.ia) && !enMarcha.includes(eEsp.hace.ia)
      && /^(vigilar|esperar a que|estar atent[oa]|mirar (cuando|si))\b|\bcuando (cierre|termine|acabe)\b|\bhasta que (cierre|termine|acabe)\b/i.test(eEsp.hace.que || "") ? eEsp.hace.que : "";
    const vigilaA = vigilaQue && esperaTercero(vigilaQue);
    const vigila = !!vigilaQue && !vigilaA && /\b(simulacro|simulaci[oó]n|deploy|despliegue|batch|proceso|job|carga|migraci[oó]n|validate|check ?only|build|pipeline|ejecuci[oó]n|backup|archiv|import|export|sincroniz|release|test(s)? de|compilaci[oó]n)/i.test(vigilaQue);
    if (eEsp && (eEsp.espera || vigila || vigilaA) && !eEsp.toca && !enMarcha.length && soloOkDespues) {
      esperaA = vigila ? { quien: (vigilaQue.match(/(?:vigilar|esperar a que (?:termine|acabe|cierre))\s+(?:el |la |los |las )?(.{3,60}?)(?:\s+y\s|[,;.]|$)/i) || [])[1] || "un proceso", que: vigilaQue, proceso: true }
        : vigilaA ? { ...vigilaA } : { ...eEsp.espera };
      Object.assign(esperaA, { t: tsMs(mEsp.ts), ts: mEsp.ts, de: mEsp.quien, ia: (vigila && eEsp.hace.ia) || (IAS.includes(mEsp.quien) ? mEsp.quien : "Claude") });
      estado = "espera_otro"; espera = [];
      motivo = esperaA.proceso ? "" : `⏸ Esperando a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)}${esperaA.que ? ": " + esperaA.que : ""}`;
      if (acuseP && !esperaA.proceso) { esperaA.acuse = { t: tsMs(acuseP.ts), texto: cuerpoPrivado(acuseP.texto) }; motivo += ` · contestó (${hhmm(tsMs(acuseP.ts))}): «${esperaA.acuse.texto.slice(0, 120)}»`; }
    }
    if (!esperaA && !enMarcha.length) {
      const mF = [...conv].reverse().find((m) => m.quien !== "Humano");
      const okTras = mF && conv.filter((m) => tsMs(m.ts) > tsMs(mF.ts)).every((m) => m.quien === "Humano" && (esOkHumano(m.texto) || esCortesia(m.texto) || SIGO.test(textoPlano(m.texto))));
      const etF = mF && etiquetaDe(mF), soloHecho = !!etF && !!etF.hecho && !etF.toca && !etF.hace && !etF.espera;
      const eF = mF && IAS.includes(mF.quien) && okTras && (!etF || soloHecho) ? esperaDeFrase(textoPlano(mF.texto)) : null;
      if (eF) {
        esperaA = { ...eF, t: tsMs(mF.ts), ts: mF.ts, de: mF.quien, ia: mF.quien };
        estado = "espera_otro"; espera = [];
        motivo = `⏸ Esperando a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)}${esperaA.que ? ": " + esperaA.que : ""}`;
      }
      if (!esperaA && mF && IAS.includes(mF.quien) && okTras && soloHecho && typeof prEstado === "object") {
        const TRAS = /\b(?:en cuanto|cuando)\s+(?:entre|est[eé]\s+(?:en|dentro)\b[^,.;]{0,20}|se\s+mergee|la\s+mergeen|suba|la\s+suban)\b[^.;:]{0,40}?,\s*([A-ZÁÉÍÓÚÑ][a-záéíóúñü]{2,})\s+((?:[a-záéíóúñü]+\s+){0,1}[a-záéíóúñü]+(?:[^.;\n]{0,80}))/;
        for (const m of [...conv].reverse()) {
          if (m.quien === "Humano" || !IAS.includes(m.quien)) continue;
          const t = textoPlano(m.texto).replace(/\s+/g, " "), x = t.match(TRAS);
          if (!x || NO_PERSONA.test(x[1]) || IAS.includes(x[1])) continue;
          const n = [...t.matchAll(/(?:#|pull-requests\/)(\d{3,5})\b/g)].map((y) => y[1]).find((k) => prEstado[k] && prEstado[k].state === "MERGED" && prEstado[k].t > tsMs(m.ts) - 6 * 3600e3);
          if (!n || conv.some((y) => tsMs(y.ts) > prEstado[n].t)) continue;
          esperaA = { quien: x[1], que: `«${x[0].trim().slice(0, 140)}» (la #${n} entró en ${prEstado[n].dest || "su rama"} ${desdeCuando(prEstado[n].t, ahora)})`, t: prEstado[n].t, ts: m.ts, de: m.quien, ia: m.quien };
          estado = "espera_otro"; espera = [];
          motivo = `⏸ Esperando a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)}: ${esperaA.que}`;
          break;
        }
      }
    }
    if (esperaA && esperaA.proceso) motivo = `⏸ Esperando al proceso «${esperaA.quien}» desde ${desdeCuando(esperaA.t, ahora)}`;   // (el vigilante, abajo: v402)
    // v773 «UN OK CUBRE EL CAMINO» (regla-ok.js okCubreCamino): un «te toca» que solo pregunta por el método o por quién lo hace, con
    // un OK de Humano al objetivo antes en el hilo, no le llega: vuelve a la IA («hazlo: el OK de Humano de HH:MM cubre este paso»), con
    // la oficina y nunca como Humano, y con el enlace a ese OK (atender-slack.sh lo comprueba en Slack antes de abrir escrituras).
    let okCamino = null;
    if (etq && etq.toca && mEtq && IAS.includes(mEtq.quien) && !enMarcha.length && !esperaA) {
      const tP = tsMs(mEtq.ts), R = require(path.join(__dirname, "..", "herramientas", "regla-ok.js"));
      const oks = conv.filter((m) => m.quien === "Humano" && !m.ofi && tsMs(m.ts) < tP).map((m) => ({ t: tsMs(m.ts), ts: m.ts, texto: textoPlano(m.texto || "") }));
      const c = R.okCubreCamino({ pregunta: etq.toca, oks });
      if (c.cubre && !conv.some((m) => m.quien === "Humano" && tsMs(m.ts) > tP)) {
        const ia = (etq.hace && IAS.includes(etq.hace.ia) && etq.hace.ia) || mEtq.quien, hOk = hhmm(c.ok.t);
        const enlace = `${String(CONF.slack.espacio).replace(/\/+$/, "")}/archives/${CH}/p${String(c.ok.ts).replace(".", "")}`;
        okCamino = { ia, okT: c.ok.t, okTs: c.ok.ts, pregunta: String(etq.toca).slice(0, 200), alcance: c.alcance, t: tP };
        estado = "pausa"; espera = [ia];
        motivo = `⚙️ ${ia} sigue: tu OK de las ${hOk} cubre «${String(etq.toca).replace(/\s+/g, " ").slice(0, 120)}» (no te lo pregunto)`;
        const clave = `slack:${h.ts}:${mEtq.ts}:okcamino:${ia}`;
        if (!(L.traspasos || []).some((x) => x.clave === clave) && !relanzar.some((r) => r.clave === clave))
          relanzar.push({ hilo: h.ts, ts: mEtq.ts, ia, quien: ia === "Coo" ? "la oficina" : "Coo", oficina: true, okCamino: true, clave, que: `${ia}: el OK de Humano de las ${hOk} cubre este paso`,
            texto: `${String(mEtq.texto || "").slice(0, 2000)}\n\n(La oficina: hazlo. El OK de Humano de las ${hOk} (${enlace}) cubre este paso${c.alcance.length ? ` en ${c.alcance.join(", ")}` : ""}: no se le pregunta cómo ni quién. Solo vuelve a él lo que amplía el alcance o no tiene vuelta atrás.)` });
      }
    }
    // v795 (#305): encargo de IA parado (la guardia se lo bloquea) que pregunta por el camino: no es «Te toca» ni
    // botones; se escala al coordinador (abajo, con atascado de v772). Lo crítico sin el sí de Humano le sigue llegando, pero como UNA
    // pregunta de sí o no y sin botones de «cómo» (siNoParado; coordinador: «desinstalar es crítico»).
    let bloqueado = null, siNoParado = "";
    if (etq && etq.toca && mEtq && IAS.includes(mEtq.quien) && !enMarcha.length && !esperaA && !okCamino) {
      const tP = tsMs(mEtq.ts), R = require(path.join(__dirname, "..", "herramientas", "regla-ok.js"));
      const ordenes = conv.filter((m) => m.quien === "Humano" && tsMs(m.ts) < tP).map((m) => {
        const r = conv.filter((x) => tsMs(x.ts) < tsMs(m.ts)).sort((a, b) => tsMs(b.ts) - tsMs(a.ts))[0];   // a lo que contesta
        return { t: tsMs(m.ts), texto: textoPlano(m.texto || ""), responde: r && IAS.includes(r.quien) ? textoPlano(r.texto || "") : "" };
      });
      const c = R.encargoParado({ texto: textoPlano(mEtq.texto || ""), pregunta: etq.toca, ordenes });
      if (!conv.some((m) => m.quien === "Humano" && tsMs(m.ts) > tP)) {
        if (c.escala) {
          bloqueado = { ia: (etq.hace && IAS.includes(etq.hace.ia) && etq.hace.ia) || mEtq.quien, desde: tP, n: 1, parado: true, porque: c.porque };
          estado = "pausa"; espera = [];
        } else if (c.siNo) siNoParado = c.siNo;
      }
    }
    if (etq && !enMarcha.length && !esperaA && !okCamino && !bloqueado) {
      const mins = (ahora - tUlt) / MIN;
      if (etq.toca) {
        estado = "humano"; espera = []; motivo = `🙋 ${etq.toca}${etq.hace ? ` (lo hará ${etq.hace.ia})` : ""}`;
        const deOk = (etq.hace && etq.hace.ia) || (IAS.includes(mEtq.quien) ? mEtq.quien : "Coo");
        const candB = [mEtq, ...conv.filter((m) => m.quien !== "Humano" && tsMs(m.ts) > tJx).reverse()].filter((m) => chatDe(textoPlano(m.texto)));
        const mBorr = candB.find((m) => m.quien === deOk) || candB[0];
        const bo = (mBorr && chatDe(textoPlano(mBorr.texto))) || borradorDe(textoPlano(mEtq.texto)) || borradorCitado(etq.toca);
        pideOk = { pregunta: etq.toca, de: deOk, para: bo ? bo.para : "", canal: bo ? bo.canal : "", borrador: bo ? bo.borrador : "", t: tsMs(mEtq.ts),
          fuente: textoPlano(mEtq.texto), hace: etq.hace, quien: mEtq.quien };   // v163: de aquí salen las opciones A/B (abajo)
        // v799: «Te toca (X e Y, no tú): …» → sí/no a Humano con el texto para ellos de borrador; sin la jerga del mensaje
        // de la IA (fuente = la pregunta: ni A/B ni «tarea a mano» por el «pegue aquí lo que sale de …»)
        if (etq.paraOtros) pideOk = { ...pideOk, para: etq.paraOtros.a, canal: "", borrador: etq.paraOtros.borrador, fuente: etq.toca, siNo: true };
        if (siNoParado) {   // v795: la IA parada pregunta el cómo de algo crítico sin su sí: a Humano, solo el sí o no (sin A/B de método)
          pideOk = { ...pideOk, pregunta: siNoParado, fuente: siNoParado, para: "", canal: "", borrador: "", siNo: true };
          motivo = `🙋 ${siNoParado}`;
        }
        // v810 P2 (#357, Humano «podemos cerrarlo ya lo he hecho» → Coo [hecho] → Claude «Se cerró sin avisar a
        // Persona1… [te toca: ¿OK a enviar esto a Persona1?]»): el aviso de una IA para contestar a alguien después de un [hecho] que decidió Humano
        // (cierreDeHumano) o de hace más de SOL_MAX_H (v797: un cierre viejo ya no pregunta) no reabre «Te toca»: radar, sin despertar
        const pR = !siNoParado && IAS.includes(mEtq.quien) && personaRespuesta(pideOk);
        const mHe = pR && conv.filter((m) => IAS.includes(m.quien) && tsMs(m.ts) > tJx && tsMs(m.ts) < tsMs(mEtq.ts) && (etiquetaDe(m) || {}).hecho && !etiquetaDe(m).toca).pop();
        const viejo = mHe && tsMs(mEtq.ts) - tsMs(mHe.ts) > SOL_MAX_H * 3600e3;
        if (mHe && (viejo || cierreDeHumano(conv, mHe, etiquetaDe(mHe).hecho))) {
          estado = "espera_ia"; espera = []; pideOk = null;
          motivo = `📌 ${viejo ? `Cerrado el ${new Date(tsMs(mHe.ts)).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" })}` : `Lo cerró Humano (${hhmm(tsMs(mHe.ts))})`}: el aviso de ${mEtq.quien} para ${pR.nombre} no lo reabre`;
        }
        // v810 P3 (#357, «Mejoras del Edificio»: «Te toca (Persona1 y Persona2, no tú): … pegue aquí lo que sale de git log…»
        // salía sí/no a Humano por v799 #28): en un tema de la propia Oficina lo que tienen que hacer otras personas no es de Humano: lo
        // lleva el coordinador de la oficina y el tema queda «⏸ Esperando a Persona1 y Persona2» (sin botones, sin despertar a nadie)
        else if (etq.paraOtros && !siNoParado && temaDeLaOficina(h.titulo || tituloHilo(raiz.texto))) {
          estado = "espera_otro"; espera = []; pideOk = null;
          esperaA = { quien: etq.paraOtros.a, que: "lo lleva el coordinador de la oficina", t: tsMs(mEtq.ts), ts: mEtq.ts, de: mEtq.quien, ia: mEtq.quien };
          motivo = `⏸ Esperando a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)}: ${esperaA.que}`;
        }
      }
      else if (etq.hace) {
        const ia = etq.hace.ia; espera = [ia];
        const tTag = tsMs(mEtq.ts);
        const palabras = (t) => new Set((sinTildes(t).match(/[a-zñ0-9]{3,}/g) || []).filter((w) => !/^(con|del|los|las|que|para|por|una|uno|todo|toda|este|esta|como|claude|cursor|coo|grok|humano|sobre|desde|hasta|cuando|antes|tras)$/.test(w)));
        const enCanal = (x) => {
          if (h.viejo) return null;
          if (ligadosA[h.ts]) return ligadosA[h.ts].filter((b) => b.de === x && b.t > tTag && esDeAqui(b, h.ts)).pop() || null;
          const proy = proyectoDe(tituloHilo(raiz.texto) + "\n" + textoPlano(raiz.texto).slice(0, 400)); if (proy === "Canal e IAs") return null;
          const pq = palabras(`${etq.hace.que} ${tituloHilo(raiz.texto)}`);
          return bloquesGit.filter((b) => b.de === x && b.t > tTag && b.proyecto === proy && !deOtroHilo.has(b) && (!duenosDe.has(b) || duenosDe.get(b).has(h.ts))
            && [...palabras(`${b.tit || ""} ${String(b.cuerpo || "").slice(0, 300)}`)].filter((w) => pq.has(w)).length >= 2).sort((a, b) => a.t - b.t).pop() || null;
        };
        const bHecho = mEtq.quien !== ia ? enCanal(ia) : null;
        const atend = despertada(L, h.ts, ia, tUlt - 5e3)
          || conv.some((m) => m.quien === ia && tsMs(m.ts) > tTag);   // v174: o ya ha contestado en el hilo (p. ej. Cursor con su app)
        const que = `${ia}${etq.hace.que ? ": " + etq.hace.que : ""}`;
        const clR = `slack:${h.ts}:${mEtq.ts}`;
        const relT = relanzadoEn(L, clR);
        const frenado = (L.frenos || []).some((f) => f.hilo === h.ts && f.t > tTag - 60e3);
        const claveDe = (x) => (x === ia ? clR : `${clR}:${x}`);
        const v174de = new Set();
        for (const x of (etq.hace.ias || [ia])) {
          if (x === mEtq.quien || !IAS.includes(mEtq.quien) || !IAS.includes(x)) continue;   // (v630: a Charla y Gus, en Grok, no se las relanza desde aquí)
          const atX = despertada(L, h.ts, x, tUlt - 5e3) || conv.some((m) => m.quien === x && tsMs(m.ts) > tTag) || !!enCanal(x);   // (v563)
          if (atX || relanzadoEn(L, claveDe(x)) || frenado || ahora - tTag <= 8 * MIN || ahora - tTag >= 2 * 3600e3) continue;
          relanzar.push({ hilo: h.ts, ts: mEtq.ts, ia: x, quien: mEtq.quien, que: x === ia ? que : `${x}${etq.hace.que ? ": " + etq.hace.que : ""}`, texto: String(mEtq.texto || "").slice(0, 3000), clave: claveDe(x) });
          v174de.add(x);
        }
        const mNuevo = conv.filter((m) => IAS.includes(m.quien) && tsMs(m.ts) > tTag).pop();
        if (mNuevo && !frenado) for (const x of (etq.hace.ias || [ia])) {
          const tN = tsMs(mNuevo.ts), clN = `slack:${h.ts}:${mNuevo.ts}`;
          if (x === mNuevo.quien || !IAS.includes(x) || relanzadoEn(L, clN) || v174de.has(x)) continue;   // (si ya va el de v174, no dos)
          const yaAntes = despertada(L, h.ts, x, tTag - 5e3) || relanzadoEn(L, claveDe(x)) || conv.some((m) => m.quien === x && tsMs(m.ts) > tTag && tsMs(m.ts) < tN);
          const yaDespues = despertada(L, h.ts, x, tN - 5e3) || conv.some((m) => m.quien === x && tsMs(m.ts) > tN);
          if (yaAntes && !yaDespues && ahora - tN > 3 * MIN && ahora - tN < 2 * 3600e3)
            relanzar.push({ hilo: h.ts, ts: mNuevo.ts, ia: x, quien: mNuevo.quien, que: `${x}: seguir con lo que ha publicado ${mNuevo.quien}`, texto: String(mNuevo.texto || "").slice(0, 3000), clave: clN });
        }
        if (mEtq.quien === ia) { estado = "espera_ia"; motivo = `⚙️ ${que} (se lo ha quedado ${ia})`; propio = { ia, t: tsMs(mEtq.ts), que }; }
        else if (bHecho) { estado = "pausa"; espera = []; motivo = `✔ ${ia} ya lo dejó en el canal git a las ${hhmm(bHecho.t)}${etq.hace.que ? ` (${etq.hace.que})` : ""}`; }   // v563
        else if (atend) {
          const tD = despertadaEn(L, h.ts, ia), escribio = conv.some((m) => m.quien === ia && tsMs(m.ts) > tTag);
          if (!escribio && tD && ahora - tD > 45 * MIN) { estado = "parado"; espera = [ia]; motivo = `⚠️ ${que} — ${ia} arrancó a las ${hhmm(tD)} y no ha dejado nada en el hilo`; }
          else { estado = "pausa"; espera = []; motivo = `⚙️ ${que} (ya está con ello)`; }
        }
        else if (relT && ahora - relT > 20 * MIN) { estado = "parado"; motivo = `⚠️ ${que} — no arrancó: se le relanzó a las ${hhmm(relT)} y tampoco consta; mira la escucha`; }
        else if (relT) { estado = "espera_ia"; motivo = `➡️ ${que} (relanzado a las ${hhmm(relT)}: no constaba que arrancara)`; }
        else if (vence(tUlt, 3 * 3600e3)) { estado = "olvidado"; motivo = `➡️ ${que} — nadie lo ha cogido en 3 h`; }
        else if (mins > 20 && IAS.includes(ia)) { estado = "parado"; motivo = `➡️ ${que} — no se ha despertado a ${ia}: mete presión`; }
        else { estado = "espera_ia"; motivo = `➡️ ${que}`; }
      } else if (etq.hecho && !cierraValido(mEtq.quien)) cierreBloqueado(h.ts, mEtq);   // v765: guardia de cierres (solo IAs o Humano)
      else if (etq.hecho && ahora - tsMs(mEtq.ts) <= SOL_MAX_H * 3600e3 && !cierreDeHumano(conv, mEtq, etq.hecho) && (solPend = solicitanteDe(raiz.texto, h.titulo || tituloHilo(raiz.texto))) && !respondidoA(conv.slice(1), solPend)) {   // v778 (v797: solo cierres de las últimas 36 h; v810: no si cerró Humano)
        // un [hecho] en algo que pidió otra persona no cierra sin respuesta: te toca «¿Le contesto a X?» con el borrador exacto
        estado = "humano"; espera = [];
        const borr = borradorSolicitante(solPend, mEtq.texto, etq.hecho);
        if (borradorInterno(borr, solPend)) { estado = "espera_ia"; espera = ["Coo"]; motivo = `📨 Falta contestar a ${solPend.a}: el cierre de ${mEtq.quien} no se puede mandar tal cual; lo redacta Coo`; }   // v810 P1c
        else {
        motivo = `📨 ¿Le contesto a ${solPend.a}? El [hecho] de ${mEtq.quien} (${hhmm(tsMs(mEtq.ts))}) no cierra sin respuesta a quien lo pidió`;
        pideOk = { pregunta: `¿Le contesto a ${solPend.a}?`, de: IAS.includes(mEtq.quien) ? mEtq.quien : "Coo", para: solPend.a, canal: solPend.canal, borrador: borr,
          t: tsMs(mEtq.ts), fuente: textoPlano(mEtq.texto), quien: mEtq.quien, solicitante: true };
        borradorSol = { a: solPend.a, canal: solPend.canal, texto: borr };
        }
      }
      else if (etq.hecho) { estado = "cerrado"; espera = []; cerradoPor = mEtq.quien; motivo = `✔ cerrado en el hilo (hecho${etq.hecho !== true ? ": " + etq.hecho : ""})`; }
    }
    if (!enMarcha.length && typeof prEstado === "object") {
      const iaMsgs = conv.filter((m) => m.quien !== "Humano" && ahora - tsMs(m.ts) < 48 * 3600e3);
      const conPlan = (m) => /(cuando|tras|despu[eé]s de|en cuanto)[^.]{0,80}#\d{3,5}[^.]{0,200}\b\w+(ar|er|ir)[eé]\b/i.test(textoPlano(m.texto).replace(/\[[^\]]*\]/g, ""));
      const orden = [...iaMsgs].reverse(); orden.sort((a, b) => conPlan(b) - conPlan(a));
      for (const m of orden) {
        const t = textoPlano(m.texto).replace(/\[\s*(te toca|lo hace|hecho)\b[^\]]*\]/gi, "");
        const fraseDe = (n) => (t.replace(/\s+/g, " ").match(new RegExp(`[^.;\\n]*(?:#|pull-requests\\/)${n}\\b[^.;\\n]*`)) || [""])[0];
        const ESPERA_PR = /\b(falta|pendiente|cuando|espera|esperando|a que|que (la )?suba|tras|despu[eé]s de|en cuanto)\b/i;
        const nums = [...t.matchAll(/(?:#|pull-requests\/)(\d{3,5})\b/g)].map((x) => x[1])
          .filter((n) => prEstado[n] && prEstado[n].state === "MERGED" && prEstado[n].t > tsMs(m.ts) - 6 * 3600e3 && ESPERA_PR.test(fraseDe(n)));
        if (!nums.length) continue;
        const n = nums[0], pr = prEstado[n];
        const dicho = conv.some((x) => tsMs(x.ts) > pr.t && new RegExp(`#${n}\\b[^.\\n]{0,60}(mergead|subid|ya est[aá]|en QA|merged)|(mergead|subid|ya est[aá])[^.\\n]{0,60}#${n}\\b`, "i").test(textoPlano(x.texto)));
        if (dicho) break;
        const plan = (t.replace(/\s+/g, " ").match(new RegExp(`[^.]*(cuando|tras|despu[eé]s de|en cuanto)[^.]*#${n}[^.]*\\.?`, "i")) || [])[0] || "";
        const hace = IAS.find((ia) => new RegExp(`\\b${ia}\\b`).test(plan)) || (/pasar[eé]|asignar[eé]|a[nñ]adir[eé]|crear[eé]/i.test(plan) ? m.quien : "Claude");
        estado = "humano"; espera = [];
        motivo = `✅ La #${n} ya está en ${pr.dest || "su rama"} (mergeada ${hhmm(pr.t)}): siguiente paso`;
        pideOk = { pregunta: `La #${n} ya está en ${pr.dest || "su rama"}. ¿OK a ${hace} para seguir?`, de: hace, para: "", canal: "", borrador: "", detalle: plan.trim().slice(0, 300), t: pr.t };
        break;
      }
    }
    const proyecto = proyectoDe(tituloHilo(raiz.texto) + "\n" + textoPlano(raiz.texto).slice(0, 400));
    const ligados = ligadosA[h.ts];
    const porProyecto = () => {
      const bs = bloquesGit.filter((b) => b.proyecto === proyecto && proyecto !== "Canal e IAs" && !deOtroHilo.has(b)
        && (!duenosDe.has(b) || duenosDe.get(b).has(h.ts)));
      const pal = (t) => new Set(sinTildes(t).match(/[a-zñ0-9]{3,}/g) || []), pt = pal(tituloHilo(raiz.texto));
      const suya = (b) => [...pal(b.tag || "")].some((w) => pt.has(w));
      return bs.some((b) => b.tag && suya(b)) ? bs.filter((b) => !b.tag || suya(b)) : bs;
    };
    const delTema = h.viejo ? [] : ligados || porProyecto();
    const enGit = delTema.filter((b) => b.t > tUlt - 2 * MIN).sort((a, b) => a.t - b.t);
    let sinDespertar = false;   // v590
    const cadena = (bs) => bs.slice(-5).map((b) => `${b.de || (String(b.id || "").match(/^[A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:-[A-Za-z]+)?(?=-\d|$)/) || [])[0] || "?"} ${hhmm(b.t)}`).join(" · ");
    let ultTexto = plano, ultQuien = ult.quien, ultT = tUlt;
    if (pideOk && estado === "humano") { ultTexto = pideOk.pregunta + (pideOk.para ? ` → mensaje para ${pideOk.para}` : ""); ultQuien = pideOk.de; ultT = pideOk.t; }   // v158
    const tJTema = Math.max(tJx, ultHumanoTema[temaDeHilo(h)] || 0);   // v141: tu último mensaje en cualquier hilo del tema
    // v495: el bloque más nuevo de este tema que ya contestaste en OTRO hilo ligado a él; lo que se pedía hasta él, contestado
    const contB = delTema.filter((b) => { const c = contestadoB.get(b); return c && c.ts !== h.ts && b.t > tJTema; }).sort((a, b) => a.t - b.t).pop();
    const tPide = Math.max(tJTema, contB ? contB.t : 0);
    const mandaToca = !!pideOk && estado === "humano" && !enGit.some((b) => (b.faltan || []).length && b.t > pideOk.t);
    if (mandaToca && enGit.length) motivo += ` · en el canal git: ${cadena(enGit)}`;
    else if (enGit.length && !enMarcha.length && !["frenado", "cerrado", "olvidado"].includes(estado)) {
      const ub = enGit[enGit.length - 1];
      const pide = enGit.filter((b) => pideJ(b) && b.t > tPide && esDeAqui(b, h.ts)).pop();
      const ids = enGit.map((b) => b.id || (b.hora ? "de las " + b.hora : "")).filter(Boolean);
      const rango = ids.length > 1 ? `bloques ${ids[0]}–${ids[ids.length - 1]}` : `bloque ${ids[0] || "?"}`;
      const faltaB = enGit.filter((b) => (b.faltan || []).length).pop();
      if (faltaB && (!pide || faltaB.t >= pide.t)) {
        if (faltaB.titUno && faltaB.t < corteTitulo1) sinDespertar = true;   // v590
        const ias = faltaB.faltan, ref = /^\d+$/.test(faltaB.id) ? faltaB.id : `de ${faltaB.de || "?"} ${hhmm(faltaB.t)}`;
        const tr = (L.traspasos || []).filter((x) => x.clave === faltaB.clave && ias.includes(x.ia));
        const sinResp = [...new Set(tr.filter((x) => x.tipo === "SIN_RESPUESTA").map((x) => x.ia))];
        const lanz = tr.filter((x) => /^(LANZO|RELANZO)$/.test(x.tipo)), despiertas = [...new Set(lanz.map((x) => x.ia))];
        const dormidas = ias.filter((ia) => !despiertas.includes(ia));
        espera = ias; ultTexto = faltaB.tit; ultQuien = faltaB.de || "canal"; ultT = faltaB.t;
        if (sinResp.length) { estado = "parado"; motivo = `⚠️ ${sinResp.join(" y ")} no contestó en el canal git al bloque ${ref} (despertado ${lanz.map((x) => hhmm(x.t)).join(" y ")}): míralo`; }
        else if (dormidas.length && ahora - faltaB.t > 20 * MIN) { estado = "parado"; motivo = `🔁 ${faltaB.de || "el canal"} pidió algo a ${dormidas.join(" y ")} en el canal git (bloque ${ref}) y nadie lo ha despertado`; }
        else if (!dormidas.length) { estado = "pausa"; motivo = `⚙️ ${ias.join(" y ")} ya está con ello en el canal git (bloque ${ref}; despertado ${hhmm(lanz[lanz.length - 1].t)})`; }
        else { estado = "espera_ia"; motivo = `🔁 en el canal git: ${cadena(enGit)} · falta ${ias.join(" y ")} (bloque ${ref})`; }
      } else if (pide) {
        estado = "humano"; espera = []; motivo = `cruzado en el canal git (${cadena(enGit) || rango}): queda tu decisión`;
        ultTexto = pide.decision || pide.tit; ultQuien = pide.de || "canal"; ultT = pide.t;
      } else if (ahora - ub.t < 12 * 3600e3 && (() => {
        if (!esDeAqui(ub, h.ts)) return false;
        const lb = String(ub.loHace || "").match(/\[lo hace:\s*([^\]]+)\]/gi); if (!lb) return false;
        const txt = lb[lb.length - 1].replace(/^\[lo hace:\s*/i, "").replace(/\]$/, ""), quien = txt.split(/\s+[—–-]\s+/)[0];
        const ias = IAS.filter((ia) => new RegExp(`\\b${ia}\\b`, "i").test(quien) && ia !== ub.de);
        if (!ias.length) return false;
        estado = "espera_ia"; espera = ias; motivo = `🔁 en el canal git: ${cadena(enGit)} · ahora le toca a ${ias.join(" y ")}: ${txt.split(/\s+[—–-]\s+/).slice(1).join(" — ").slice(0, 120) || "su parte"}`;
        ultTexto = ub.tit; ultQuien = ub.de || "canal"; ultT = ub.t; return true; })()) {
        /* (v560: encargo a una IA en el último bloque, arriba) */
      } else if (ahora - ub.t < 30 * MIN) {
        // v148: se ve quién ha trabajado y cuándo, y el título del último bloque dice qué falta
        estado = "pausa"; motivo = `🔁 trabajando en el canal git: ${cadena(enGit)}`;
        ultTexto = ub.tit; ultQuien = ub.de || "canal"; ultT = ub.t;
      } else motivo += ` · en el canal git: ${cadena(enGit)} (el último hace ${Math.round((ahora - ub.t) / MIN)} min)`;
    }
    const ubE = enGit.length ? enGit[enGit.length - 1] : null, cabE = ubE && ubE.estadoCab;
    if (cabE && (cabE.tocaA || cabE.esperaA) && !(ubE.faltan || []).length && !pideJ(ubE) && !enMarcha.length && !["humano", "frenado", "olvidado"].includes(estado)
      && (estado !== "cerrado" || motivo === "sin nada pendiente a la vista") && (!!ligados || (duenosDe.get(ubE) || new Set()).has(h.ts))) {
      esperaA = { quien: cabE.esperaA || cabE.tocaA, que: String(ubE.tit || "").replace(/\s+/g, " ").slice(0, 140), t: ubE.t, de: ubE.de || "canal" };
      estado = "espera_otro"; espera = [];
      motivo = `⏸ Esperando a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)} (lo preguntó ${esperaA.de} en el canal git)`;
    }
    let refDia = 0;
    if (propio && estado === "espera_ia" && !enMarcha.length) {
      const vida = Math.max(propio.t, tUlt, ...delTema.filter((b) => b.t > propio.t).map((b) => b.t),
        ...(L.traspasos || []).filter((x) => delTema.some((b) => b.clave === x.clave) && x.t > propio.t).map((x) => x.t));
      const ftP = fechaTitulo(raiz);
      const hoyToca = ftP && +ftP.f === +ftP.hoy, desdeP = ftP && +ftP.f <= +ftP.hoy ? Math.max(vida, +ftP.f) : vida;
      if (hoyToca) { const d = new Date(ahora); d.setHours(10, 0, 0, 0); refDia = d.getTime(); }   // v466 (abajo, el despertar)
      if (ftP && ftP.f > ftP.hoy) motivo = `⏳ ${propio.que} (para el ${ftP.txt})`;
      else if (hoyToca && new Date(ahora).getHours() < 10) motivo = `⏳ hoy toca: ${propio.que}`;
      else if (vence(desdeP, 24 * 3600e3, true)) { estado = "olvidado"; motivo = `⚙️ ${propio.que}: sin movimiento en 24 h`; }
      else if (ahora - desdeP > 45 * MIN) { estado = "parado"; motivo = `⚙️ ${propio.que}: sin movimiento ${vida >= desdeP ? "desde las " + hhmm(vida) : "hoy"} (ni en el hilo ni en el canal git): mete presión a ${propio.ia}`; }
    }
    const decideAqui = (b) => (!!ligados && esDeAqui(b, h.ts)) || (duenosDe.get(b) || new Set()).size === 1;
    // v695: si la última etiqueta del hilo es un [hecho] (sin te toca), lo que el canal git pidió ANTES de ese [hecho] ya está resuelto
    const tHecho = mEtq && etq && etq.hecho && !etq.toca ? tsMs(mEtq.ts) : 0;
    const pideCanal = delTema.filter((b) => b.t > Math.max(tPide, tHecho) && pideJ(b) && decideAqui(b)).sort((a, b) => a.t - b.t).pop();
    const donde = ultHumanoTemaDonde[temaDeHilo(h)];
    const yaContestado = !pideCanal && donde && donde.ts !== h.ts
      && delTema.filter((b) => b.t > tJx && b.t <= tJTema && pideJ(b) && decideAqui(b)).sort((a, b) => a.t - b.t).pop();
    if (yaContestado && !["humano", "cerrado", "marcha"].includes(estado))
      motivo = `↩ Lo que pedía el canal (${yaContestado.de || "?"} ${hhmm(yaContestado.t)}) ya lo contestaste en «${donde.titulo}» a las ${hhmm(tJTema)} («${donde.texto}») · ${motivo}`;
    // v495: lo mismo si lo contestaste en otro hilo que tiene ligado el mismo bloque
    else if (!pideCanal && contB && pideJ(contB) && !["humano", "cerrado", "marcha"].includes(estado)) {
      const c = contestadoB.get(contB), hc = hilosSlack.find((x) => x.ts === c.ts), mj = hc && hc.msgs.filter((m) => m.quien === "Humano").pop();
      motivo = `↩ Lo que pedía el canal (${contB.de || "?"} ${hhmm(contB.t)}) ya lo contestaste en «${hc ? limpiaTitulo(tituloHilo((hc.msgs[0] || {}).texto || "")).slice(0, 60) : "otro hilo"}» a las ${hhmm(c.t)}`
        + `${mj ? ` («${textoPlano(mj.texto || "").replace(/\s+/g, " ").slice(0, 60)}»)` : ""} · ${motivo}`;
      if (estado === "parado" && tUlt <= contB.t) { estado = "pausa"; espera = []; }
    }
    if (pideCanal && pideOk && estado === "humano" && !enMarcha.length && pideCanal.t > pideOk.t) {
      pideOk = pideOkDeBloque(pideCanal);
      motivo = `🙋 ${pideOk.pregunta.slice(0, 160)} (en el canal git: ${pideCanal.de || "?"} ${hhmm(pideCanal.t)})`;
      ultTexto = pideOk.pregunta; ultQuien = pideOk.de; ultT = pideCanal.t;
    }
    else if (pideCanal && !enMarcha.length && !["frenado"].includes(estado) && !/en el canal git te piden|queda tu decisión|falta (Claude|Cursor|Coo)/.test(motivo)) {
      const que = (pideCanal.decision || pideCanal.tit || "").replace(/\s+/g, " ").slice(0, 140);
      if (estado === "humano") { if (!pideOk || pideCanal.t > pideOk.t) motivo += ` · y en el canal git: «${que}»`; }
      else { estado = "humano"; espera = []; motivo = `📋 en el canal git te piden: «${que}»`; ultTexto = que; ultQuien = pideCanal.de || "canal"; ultT = pideCanal.t; }
    }
    const prepB = !pideCanal && estado !== "humano" && delTema.filter((b) => b.t > tJTema && b.enPreparacion && !b.retenido && !pideJ(b) && decideAqui(b)).sort((a, b) => a.t - b.t).pop();
    if (prepB && estado !== "frenado" && !enMarcha.length) {
      const p = prepB.enPreparacion, hecho = bloquesGit.find((y) => y.id && y.id === p.id);
      if (["cerrado", "olvidado"].includes(estado)) { estado = "espera_ia"; espera = p.faltan.slice(); ultTexto = (hecho && hecho.tit) || ultTexto; ultQuien = (hecho && hecho.de) || ultQuien; ultT = (hecho && hecho.t) || ultT; }
      const que = /borrador/i.test(p.accion || (hecho && hecho.tit) || "") ? "el borrador" : /cruce/i.test(p.accion || "") ? "el cruce" : "su parte";
      const tocaP = String((prepB.estadoCab && prepB.estadoCab.toca) || prepB.decision || "").replace(/^\s*(?:tras|despu[eé]s de)\s+(?:el\s+)?(?:3\/3|cruce)\s*,?\s*/i, "").replace(/\s+/g, " ").slice(0, 140);
      motivo = `🛠 En preparación (aún no te toca): ${p.de || "una IA"} hizo ${que}${hecho ? ` (${hhmm(hecho.t)})` : ""}, falta ${p.faltan.join(" y ")}`
        + (tocaP ? `. Luego te tocará: «${tocaP}»` : "") + ` · ${motivo}`;
    }
    // v695: lo que el timbre pidió antes del [hecho] del hilo se queda en el hilo, sin tarjeta suelta, pero no lo reabre
    const timbreAqui = timbre.filter((x) => x.hilo === h.ts && x.t > tJTema), delTimbre = timbreAqui.filter((x) => x.t > tHecho);
    if (!enMarcha.length && estado !== "frenado") timbreAqui.forEach((y) => { y.unido = true; });
    if (delTimbre.length && !enMarcha.length && estado !== "frenado") {
      const x = delTimbre[delTimbre.length - 1];
      if (estado !== "humano") { estado = "humano"; espera = []; motivo = `📋 en el canal git te piden: «${x.texto.slice(0, 140)}»`; ultTexto = x.texto; ultQuien = (x.bloque && x.bloque.de) || "canal"; ultT = x.t; }
      if (!pideOk && x.bloque) pideOk = { ...pideOkDeBloque(x.bloque), pregunta: x.texto };
      delTimbre.forEach((y) => { y.unido = true; });
    }
    // v163: si te toca por el canal git (sin [te toca] en el hilo), la misma caja: pregunta, opciones y botones
    if (estado === "humano" && !pideOk && /canal git/.test(motivo)) {
      const b = delTema.filter((b) => b.t > tJTema && pideJ(b) && esDeAqui(b, h.ts)).sort((a, b) => a.t - b.t).pop();
      if (b) pideOk = pideOkDeBloque(b);
    }
    let tuyo = null;
    if (estado === "humano" && /canal git/.test(motivo)) {
      const dec = delTema.filter((b) => b.t > tJTema && b.decJ && esDeAqui(b, h.ts)).sort((a, b) => a.t - b.t).pop();
      if (dec) {
        const ultB = delTema.filter((b) => b.t > tJTema).sort((a, b) => a.t - b.t).pop();
        const falta = ((ultB && COORDV.aCoo(ultB.tit).match(/falta (?:el CONFORME de )?(Claude|Cursor|Coo|Grok)/i)) || [])[1] || "";
        const borr = delTema.filter((b) => b.t > tJTema && b.borrador).sort((a, b) => a.t - b.t).pop();   // v152
        // v618: una opción que es una acción de seguridad en PROD va marcada y sin botón (ni aquí ni en la página)
        const segOp = (o) => SEG_PROD_ACCION.test(o.t) && SEG_PROD_ENTORNO.test(`${o.t} ${dec.tit || ""} ${dec.decision || ""}`);
        tuyo = { id: dec.decJ.id, ops: dec.decJ.ops.map((o) => (segOp(o) ? { ...o, seguridad: true } : o)), ...(dec.decJ.ops.some(segOp) ? { seguridad: AVISO_SEG_PROD } : {}), voto: dec.decJ.voto, falta, de: dec.de, borrador: borr ? borr.borrador : "" };
        ultTexto = `Elige${dec.decJ.id ? " (" + dec.decJ.id + ")" : ""}: ` + dec.decJ.ops.map((o) => `(${o.l}) ${o.t.slice(0, 70)}`).join(" · ")
          + (dec.decJ.voto ? ` — las IAs votan (${dec.decJ.voto})` : "") + (falta ? ` · falta el CONFORME de ${falta}` : "");
        ultQuien = dec.de === "Grok" ? "Coo" : (dec.de || "Coo"); ultT = dec.t;
      }
    }
    const obj0 = objetivoDe(raiz.texto);
    const origen0 = (((raiz.texto || "").match(/(?:(?:📥|:inbox_tray:)\s*|^[ \t>*_]*)Origen:\**\s*([^\n·*]+)/m) || [])[1] || "").trim();
    if ((/^Relevo/i.test(origen0) || /Viene de:\s*<?https?:/i.test(raiz.texto || "")) && conv.length === 1 && !enMarcha.length && !/canal git/.test(motivo)) {
      const pr = textoPlano(raiz.texto);
      let pend = ((pr.match(/Pendiente:?\s*\**\s*\n?\s*(?:[•\-*]\s*)?([^\n•]{5,160})/i) || [])[1] || "").replace(/\s+/g, " ").trim();
      const tuyoP = /^[\s,;:]*(tuyo|tuya|de humano)\s*:/i.test(pend);
      pend = pend.replace(/^[\s,;:]*(?:(?:tuyo|tuya|de humano)\s*:\s*)?/i, "");
      const quienPend = IAS.filter((ia) => new RegExp(`\\(${ia}\\)|\\b${ia}\\b`).test(pr.slice(pr.search(/Pendiente/i)))).slice(0, 2);
      espera = tuyoP ? [] : quienPend;
      if (tuyoP) { estado = "humano"; motivo = `🧵 del relevo, te toca: ${pend.slice(0, 120)}`; }
      else if (ahora - tUlt > 24 * 3600e3) { estado = "cerrado"; motivo = "🧵 hilo del relevo sin novedades en 24 h"; }
      else { estado = "espera_ia"; motivo = `🧵 sigue del relevo${pend ? `; pendiente: ${pend.slice(0, 120)}` : ""}`; }
    }
    let pendExterno = false;
    if (obj0 && conv.length === 1 && !(raiz.menc || []).some((x) => IAS.includes(x)) && !/@(claude|cursor|coo)\b/i.test(raiz.texto || "")) {
      estado = "espera_ia"; espera = []; motivo = "📌 tema abierto, sin IA asignada";
      const alTanto = (obj0.match(/\b(?:estar al tanto|estar atent[oa]|esperar)\s+(?:a\s+)?(?:de\s+)?(?:la\s+)?(?:respuesta|que\s+(?:conteste|responda))\s+(?:de\s+)?([A-ZÁÉÍÓÚÑ][\p{L}]+)/u) || [])[1];
      if (/^(Jira|Correo|Chat|Reuni)/i.test(origen0) && alTanto) {
        esperaA = { quien: alTanto, que: obj0.slice(0, 140), t: tsMs(raiz.ts), ts: raiz.ts, de: raiz.quien, ia: IAS.includes(raiz.quien) ? raiz.quien : "Coo" };
        estado = "espera_otro"; espera = []; motivo = `⏸ Esperando a ${alTanto} desde ${desdeCuando(esperaA.t, ahora)}: ${obj0.slice(0, 140)}`;
      } else if (/^(Jira|Correo|Chat|Reuni)/i.test(origen0)) {
        estado = "humano"; pendExterno = true;
        motivo = `📥 nuevo de ${origen0.split(/\s/)[0]}: ${obj0}${eraPara(raiz)}`;
        if (eraPara(raiz) && /^(Chat|Reuni)/i.test(origen0) && /\b(reuni[oó]n|llamada|hoy|esta (tarde|mañana)|ma[ñn]eva)\b/i.test(obj0)) {
          estado = "olvidado"; pendExterno = false;
          motivo = `⌛ Caducado: ${obj0}${eraPara(raiz)}; si aún hace falta, díselo a una IA`;
        }
      }
    }
    if (ult.quien === "Humano" && !enMarcha.length && esCortesia(ult.texto) && !(esperaA && estado === "espera_otro")) { estado = "pausa"; espera = []; motivo = "🙂 le diste las gracias: nada pendiente"; }
    const tJ0 = tJx;
    const PIDE_GROK = /🔐|:closed_lock_with_key:|permiso en grok|tarjeta en su chat|ok tuyo directo|antes de pulsar enviar|apru[eé]balo en grok|esperando tu ok en (grok|pluma)|(borrador|correo|mensaje)\s+(en|de)\s+(grok|pluma)\b[^.\n]{0,40}(listo|preparad)|listo para enviar en (grok|pluma)/i;
    // …y deja de esperar en cuanto alguien dice que ya salió
    const YA_SALIO = /\b(enviado|ha salido|sali[oó]|ya est[aá] enviado)\b/i;
    const cand = conv.filter((m) => tsMs(m.ts) > tJ0 && m.quien !== "Humano" && PIDE_GROK.test(m.texto || "")).pop();
    let permisoGrok = false, correoGrok = null;
    const saleYa = (x) => { const s = textoPlano(x || "").replace(/\*?enviado usando\*?[^\n]*/gi, "");
      return YA_SALIO.test(s) && !/\b(no|a[uú]n no|todav[ií]a no)\s+(se\s+)?(ha\s+)?(salido|enviado)/i.test(s); };
    const yaSalio = cand && conv.some((m) => tsMs(m.ts) > tsMs(cand.ts) && m.quien !== "Humano" && !/Asunto:/i.test(m.texto || "")
      && (saleYa(m.texto) || (m.quien === cand.quien && (etiquetaDe(m) || {}).hecho)));
    if (cand && !yaSalio && ahora - tsMs(cand.ts) < 24 * 3600e3) {
      permisoGrok = true; estado = "humano"; espera = [];
      const tx = textoPlano(cand.texto).replace(/\s+/g, " ").trim();
      motivo = "🔐 te pide permiso en Grok"; ultTexto = tx; ultQuien = cand.quien; ultT = tsMs(cand.ts);
      const mc = conv.filter((m) => m.quien !== "Humano" && /Asunto:/i.test(m.texto || "") && tsMs(cand.ts) - tsMs(m.ts) < 24 * 3600e3).pop();
      if (mc) correoGrok = textoPlano(mc.texto).slice(0, 5000);
    }
    // v585: «la aprobación del envío caducó…» de una IA: ya no hay nada que aprobar (sin «Ya lo aprobé»).
    // Lo cierra una salida real posterior, un [hecho] de esa IA, otra petición de permiso o que Humano conteste.
    const caducoGrok = (x) => textoPlano(x || "").split(/[.\n]/).some((f) => /(?<!\p{L})(?:grok|env[ií]o|mensaje|correo)(?!\p{L})/iu.test(f)
      && /(?<!\p{L})aprobaci[oó]n(?!\p{L})(?:(?!(?<!\p{L})no(?!\p{L})).){0,80}?(?<!\p{L})(?:caduc[oó]|ha caducado|(?:ha vuelto|volvi[oó]) a caducar|expir[oó]|ha expirado)(?!\p{L})/iu.test(f));
    const mCad = conv.filter((m) => tsMs(m.ts) > tJ0 && m.quien !== "Humano" && caducoGrok(m.texto)).pop();
    const cadCerrada = mCad && conv.some((m) => tsMs(m.ts) > tsMs(mCad.ts) && m.quien !== "Humano" && !/Asunto:/i.test(m.texto || "")
      && (saleYa(m.texto) || (m.quien === mCad.quien && (etiquetaDe(m) || {}).hecho)));
    let grokCaducada = null;
    if (mCad && !cadCerrada && ahora - tsMs(mCad.ts) < 24 * 3600e3 && !(permisoGrok && tsMs(cand.ts) > tsMs(mCad.ts))) {
      grokCaducada = { ia: mCad.quien, t: tsMs(mCad.ts) };
      permisoGrok = false; correoGrok = null; pideOk = null; estado = "humano"; espera = [];
      motivo = "⏰ caducó la aprobación en Grok";
      ultTexto = `${mCad.quien} dice que la aprobación en Grok caducó y no se envió. Dos salidas: repetirla y aprobarla en la app de Grok Bot, o mandarlo a mano.`;
      ultQuien = mCad.quien; ultT = tsMs(mCad.ts);
    }
    // v585: OK de Humano a Coo para enviar algo a una persona y Coo aún no ha contestado: hasta 30 min, un
    // aviso informativo. La oficina NO sabe si hay aprobación (Grok Bot no tiene API): no cambia caja, ni despierta, ni manda nada.
    let avisoGrok = null;
    if (ult.quien === "Humano" && !ult.privJ && ((ult.menc || []).includes("Coo") || /(^|\s)@coo\b/i.test(COORDV.aCoo(ult.texto || ""))) && ahora - tsMs(ult.ts) < 30 * MIN) {
      const tx = textoPlano(ult.texto).replace(/<@[A-Z0-9]+>|(^|\s)@[\w.-]+/g, " ");
      const ordenSe = /(?<!\p{L})(?:m[aá]nd|env[ií])[aá]?sel[oa](?!\p{L})/iu.test(tx) && !/(?<!\p{L})(?:no|espera|todav[ií]a|a[uú]n)(?!\p{L})|\?/iu.test(tx)
        && !/(?<!\p{L})a\s+(?:claude|cursor|coo|grok)(?!\p{L})/iu.test(COORDV.aCoo(tx));
      const previa = [...conv].reverse().find((m) => m.quien !== "Humano" && tsMs(m.ts) < tsMs(ult.ts));
      const pv = previa && previa.quien === "Coo" ? textoPlano(previa.texto) : "", bo = pv && (chatDe(pv) || borradorDe(pv));
      if (ordenSe || (esOkHumano(ult.texto) && bo && bo.para && !NO_PERSONA.test(String(bo.para).split(/\s+/)[0])))
        avisoGrok = { ia: "Coo", t: tsMs(ult.ts), hasta: tsMs(ult.ts) + 30 * MIN };
    }
    // v756 (v752 sin efecto retroactivo): un «[hecho]» de una IA no cierra un
    // tema de fuera (📥 Jira/Correo/Chat/Reunión) SOLO si es posterior al corte (CORTE_HECHO_IA, el despliegue); los de
    // antes cierran como siempre. «Ciérralo tú si está» va a «Esperando», no a «Te toca»; vuelve a «Te toca» si la otra persona
    // escribe después del [hecho] (Charla trae su respuesta).
    const hechoIA = estado === "cerrado" && /^✔ cerrado en el hilo \(hecho/.test(motivo) && mEtq && mEtq.quien !== "Humano" && tsMs(mEtq.ts) >= corteHechoIA();
    const trasHecho = hechoIA ? conv.filter((m) => m.quien === "Charla" && tsMs(m.ts) > tsMs(mEtq.ts) && textoPlano(m.texto).trim()).pop() : null;
    if (trasHecho && !/^(Jira|Correo|Chat|Reuni)/i.test(origen0)) {
      estado = "humano"; espera = []; motivo = `💬 llegó respuesta después del [hecho] de ${mEtq.quien} (${hhmm(tsMs(trasHecho.ts))}): te toca`;
    }
    if (estado === "cerrado" && /^(Jira|Correo|Chat|Reuni)/i.test(origen0) && (hechoIA || !/^✔ cerrado en el hilo/.test(motivo))) {   // v155 (v756: tras el corte, ya no)
      const clave = claveJira(tituloHilo(raiz.texto));
      const contestado = clave && ((typeof jiraContestados === "object" && jiraContestados && jiraContestados[clave]) || 0) > tsMs(h.ts);
      const CIERRA_J = /\b(cerramos|cierra|cerrad|cierro)\s+(el\s+|este\s+)?(tema|hilo)\b|\bda(lo)?\s+por\s+(cerrado|hecho|resuelto)\b|\b(este\s+)?(tema|hilo)\s+cerrado\b|\b(queda|est[aá]|lo doy por)\s+cerrado\b/i;
      const CIERRA_IA = /\btema\s+cerrado\b|\bqueda\s+cerrado\b|\bdoy\s+(el\s+tema\s+)?por\s+cerrado\b/i;
      const tJu = tJx;   // v192
      const cerradoDicho = conv.some((m) => m.quien === "Humano" && CIERRA_J.test(textoPlano(m.texto)))
        || conv.some((m) => m.quien !== "Humano" && tsMs(m.ts) >= tJu && CIERRA_IA.test(textoPlano(m.texto)));
      const nombre0 = ((((raiz.texto || "").match(/Origen:\s*[^\n·*]+·\s*([^\n*·]+)/) || [])[1] || "").trim().split(/\s+/)[0] || "").replace(/[^\p{L}]/gu, "");
      const persona0 = sinTildes(nombre0);
      const enviado = persona0.length >= 3 && conv.find((m) => m.quien !== "Humano" && tsMs(m.ts) >= tJu && saleYa(m.texto)
        && new RegExp(`\\benviad[oa]\\s+(a|para)\\s+${persona0}\\b`).test(sinTildes(textoPlano(m.texto))));
      if (contestado) motivo = "contestado en Jira";
      else if (cerradoDicho) motivo = "✔ cerrado en el hilo";
      else if (enviado) {
        const bo = conv.filter((m) => m.quien !== "Humano" && tsMs(m.ts) <= tsMs(enviado.ts)).map((m) => borradorDe(textoPlano(m.texto))).filter((b) => b && (!b.para || sinTildes(b.para).includes(persona0))).pop();
        const pq = bo && (bo.borrador.replace(/«[^»]*»/g, " ").replace(/\s+/g, " ").match(/¿[^?¿]{3,200}\?|[^.!?¿]{3,200}\?/) || [])[0];
        if (pq) {
          esperaA = { quien: nombre0, que: `le preguntamos «${pq.trim().slice(0, 140)}»`, t: tsMs(enviado.ts), ts: enviado.ts, de: enviado.quien, ia: IAS.includes(enviado.quien) ? enviado.quien : "Coo" };
          estado = "espera_otro"; espera = []; motivo = `⏸ Esperando a ${nombre0} desde ${desdeCuando(esperaA.t, ahora)}: ${esperaA.que}`;
        } else motivo = `✔ enviado a ${nombre0} (${hhmm(tsMs(enviado.ts))})`;
      }
      else if (hechoIA && trasHecho) {   // v756
        estado = "humano"; espera = []; pendExterno = true;
        motivo = `💬 llegó respuesta después del [hecho] de ${mEtq.quien} (${hhmm(tsMs(trasHecho.ts))}): te toca`;
      }
      else if (hechoIA) {   // v756: a «Esperando» (caja por el «⏳»), no a «Te toca»
        estado = "pausa"; espera = []; pendExterno = false;
        motivo = `⏳ ✔ ${mEtq.quien} lo da por hecho (${hhmm(tsMs(mEtq.ts))}): ciérralo tú si está${obj0 ? ` · ${obj0}` : ""}`;
      }
      else if (infCierra) {   // v806: el informe de la IA da por hecho lo que preguntaba: a «Esperando», como el [hecho] de v756
        estado = "pausa"; espera = []; pendExterno = false;
        motivo = `⏳ ✔ ${infCierra.quien} lo da por hecho (${hhmm(tsMs(infCierra.ts))}): ciérralo tú si está${obj0 ? ` · ${obj0}` : ""}`;
      }
      else {
        estado = "humano"; espera = []; pendExterno = true;
        motivo = `📥 falta: ${obj0 || "contestar a quien lo pidió"}${eraPara(raiz)}`;
        ultTexto = `Las IAs ya lo han mirado. Falta lo tuyo: ${obj0 || "contestar a quien lo pidió"}${clave ? ` (se cierra solo cuando comentes en ${clave})` : ""}.`;
        ultQuien = origen0.split(/\s/)[0]; ultT = tUlt;
      }
    }
    if (estado === "cerrado" && !/cerrado en el hilo|lo cerraste tú|contestado en Jira/.test(motivo)) {
      const ft = fechaTitulo(raiz);   // v192: la misma fecha que el resto de reglas (antes, su propia copia)
      if (ft && ft.f > ft.hoy && ft.f - ft.hoy <= 30 * 86400e3) {
        const dd = Math.round((ft.f - ft.hoy) / 86400e3);
        estado = "espera_ia"; espera = []; motivo = `⏳ próximo paso: ${ft.txt} (en ${dd} día${dd > 1 ? "s" : ""})`;
      }
    }
    // v148: si a Cursor se le pidió algo en este hilo y no arrancó por API (y no ha arrancado después), se dice en el tema
    const arrH = arrC.filter((a) => a.hilo === h.ts && a.t > tJx - 2 * MIN), falloC = arrH.length && !arrH[arrH.length - 1].ok ? arrH[arrH.length - 1] : null;
    const cursorLuego = falloC && (arrC.some((a) => a.ok && a.t > falloC.t) || enGit.some((b) => b.de === "Cursor" && b.t > falloC.t));
    if (falloC && !cursorLuego && !enMarcha.includes("Cursor") && estado !== "cerrado")
      motivo += ` · ⚠️ Cursor no arrancó (${hhmm(falloC.t)}: ${(falloC.info.match(/http \S+/) || ["la API no respondió"])[0].replace(/http 000\S*/, "la API no respondió")})`;
    const rel = relevadoA[h.ts];
    const tReal = Math.max(0, ...conv.filter((m) => !m.privJ && !/^\s*💬\s*\*?[^*\n]+?\*?\s+contestó por privado/.test(String(m.texto || ""))).map((m) => tsMs(m.ts)));
    const privSinLeer = /^\s*💬\s*\*?[^*\n]+?\*?\s+contestó por privado/.test(String(ult.texto || ""));
    if (rel && privSinLeer && estado === "humano") motivo += ` · (este hilo ya se relevó a «${rel.titulo.slice(0, 60)}»)`;
    if (rel && tReal <= rel.t + 60e3 && !enMarcha.length && (!privSinLeer || estado !== "humano")) {
      estado = "cerrado"; espera = []; pendExterno = false; permisoGrok = false;
      motivo = `✔ cerrado en el hilo: sigue en «${rel.titulo.slice(0, 60)}»`; ultTexto = plano; ultQuien = ult.quien; ultT = tUlt;
    }
    const tJ = tJx;   // v192
    const cruzado =[...new Set(conv.filter((m) => tsMs(m.ts) > tJ && IAS.includes(m.quien)).map((m) => m.quien))];
    let pideOkFuera = null;
    if (pideOk && estado === "humano" && !tuyo) {
      const cerca = delTema.filter((b) => b.t > tJx - 5 * MIN && Math.abs(b.t - (pideOk.t || ahora)) < 30 * MIN && !b.retenido).sort((a, b) => b.t - a.t);
      const preguntan = (b) => b.pideHumanoTexto || !!b.decJ;   // v398: solo los que preguntan a Humano ponen las opciones
      const opc = opcionesDe([pideOk.fuente || pideOk.pregunta, pideOk.pregunta, ...cerca.filter(preguntan).map((b) => b.cuerpo)],
        cerca.filter((b) => !preguntan(b)).map((b) => b.cuerpo));
      const { fuente, hace, quien, ...resto } = pideOk;
      pideOkFuera = { ...resto, opciones: opc ? botonesDe(opc, hace, quien || pideOk.de) : [], recomendada: opc ? opc.voto : "", porque: opc ? opc.porque : "" };
      // v787 (#325): contestar un correo → el correo de verdad (Para, CC, «RE:», saludo, cuerpo, firma y el original
      // citado), armado aquí UNA vez: la página lo enseña tal cual y «OK, envíalo» manda a Coo ese mismo texto (correo.orden).
      // El original sale del bloque «📧 Correo original» que pone Gus en el primer mensaje; sin él no se inventa nada.
      if (pideOk.borrador && (!pideOk.canal || /correo|e-?mail|gmail/i.test(pideOk.canal)) && (/^Correo/i.test(origen0) || /Correo original/i.test(raiz.texto || ""))) {
        const co = CORREO_R.armaCorreo({ original: CORREO_R.leeOriginal(textoPlano(raiz.texto)), borrador: pideOk.borrador });
        if (co.falta) pideOkFuera.correoFalta = co.falta; else pideOkFuera.correo = co;
      }
      if (pideOk.siNo) Object.assign(pideOkFuera, { opciones: [], recomendada: "", porque: "" });   // v795: sin botones de «cómo»
      const man = tareaManual(pideOk.pregunta, fuente, tituloHilo(raiz.texto), hace, enlace(ult.ts, h.ts));
      if (man) { pideOkFuera.manual = man; pideOkFuera.opciones = []; }
      // v618: seguridad en PROD: ni OK ni opciones; la pregunta y el aviso (se mira la pregunta y cada opción)
      if (seguridadProd(pideOk.pregunta) || (opc && opc.ops.some((o) => seguridadProd(`${o.t} ${pideOk.pregunta}`) && SEG_PROD_ACCION.test(o.t)))) {
        const q = llanoS(String(pideOk.pregunta || "")).replace(/\s+/g, " ").trim().slice(0, 200);
        pideOkFuera.manual = { que: q, titulo: q, tipo: "seguridad", org: "PROD", aqui: false, como: AVISO_SEG_PROD, encargo: "", boton: "" };
        pideOkFuera.opciones = []; pideOkFuera.recomendada = ""; pideOkFuera.porque = ""; pideOkFuera.seguridad = AVISO_SEG_PROD;
      }
    }
    // v618: lectura terminada en el canal git que no ha llegado al hilo: pendiente de entregar (no «queda tu decisión»)
    const porEntregar = ["humano", "pausa"].includes(estado) && !tuyo && !enMarcha.length ? porEntregarDe(delTema.filter((b) => esDeAqui(b, h.ts)), conv, tJx, (d) => IAS.includes(d === "Grok" ? "Coo" : d)) : null;
    if (porEntregar) {
      // (v618, punto 4: no te toca: la IA aún tiene que entregar. «pausa», no «espera_ia»: sin despertar sola a la IA en bucle; el
      // turno de la lectura ya la entrega en el hilo, v618 en atender-slack.sh. La pregunta que venía detrás, en el motivo.)
      const pregE = pideOkFuera && pideOkFuera.pregunta ? llanoS(pideOkFuera.pregunta).replace(/\s+/g, " ").trim().slice(0, 160) : "";
      estado = "pausa"; espera = []; pideOk = null; pideOkFuera = null;
      motivo = `📦 ${porEntregar.de} dejó la lectura en el canal git (${hhmm(porEntregar.t)}) y no ha llegado a este hilo: pendiente de entregar (aún no te toca)${pregE ? `. Luego te preguntará: «${pregE}»` : ""}`;
      ultTexto = motivo; ultQuien = porEntregar.de; ultT = porEntregar.t;
    }
    if (sigueEn[h.ts] && !enMarcha.length) {
      estado = "cerrado"; espera = []; pideOk = null; motivo = `➡️ sigue en la parte ${sigueEn[h.ts].n}`;
      for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts) relanzar.splice(i, 1);
    }
    const tRefD = Math.max(tUlt, ultT || 0);
    const diaA = refDia > tRefD, tRefA = diaA ? refDia : tRefD, desdeD = diaA ? refDia - 2 * 3600e3 : tRefD;
    const despiertaTras = (ia) => despertada(L, h.ts, ia, desdeD - 5e3) || relanzar.some((r) => r.hilo === h.ts && r.ia === ia)
      || (L.traspasos || []).some((x) => /^(LANZO|RELANZO)$/.test(x.tipo) && x.ia === ia && x.t > desdeD - 5e3
        && (String(x.clave || "").startsWith(`slack:${h.ts}:`) || delTema.some((b) => b.clave === x.clave)));
    const iasEspera = [...new Set(espera)].filter((x) => IAS.includes(x));
    const margenD = iasEspera.length === 1 && iasEspera[0] === ult.quien ? 45 * MIN : 3 * MIN;
    const despertar = iasEspera.length && !enMarcha.length && ["espera_ia", "parado"].includes(estado) && !(propio && estado === "espera_ia")
      && ahora - tRefD > margenD && !iasEspera.some(despiertaTras) ? iasEspera : [];
    if (["espera_ia", "parado"].includes(estado) && !enMarcha.length && !/^(📌|⏳|↩)/.test(motivo)) {
      const lh = String((ult && ult.texto) || "").match(/\[lo hace:\s*([^\]]+)\]/i), fe = lh && fechaEnTexto(lh[1], ult && tsMs(ult.ts));
      // v676 (27/11 00:05, «Marta · valor de RecordType…»: Coo «[lo hace: Coo — envío a Marta 27/11 08:00 vía Charla]»; pasada la
      // medianoche la fecha ya era HOY, «fe.f > fe.hoy» fallaba y salía «parado: … mete presión a Coo» y «falta Coo»): el mismo día,
      // si lleva hora y aún no ha llegado, sigue esperando a esa hora (sin hora, hasta las 10:00, como el «hoy toca» de v262).
      // Solo estado y motivo: aquí no se despierta ni se envía nada (eso es v675).
      const hoyFe = fe && +fe.f === +fe.hoy, hm = hoyFe && sinTildes(lh[1]).match(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/);
      const aHora = hoyFe && (() => { const d = new Date(ahora); if (hm) d.setHours(+hm[1], +hm[2], 0, 0); else d.setHours(10, 0, 0, 0); return ahora < d.getTime(); })();
      if (aHora) {
        motivo = `⏳ hoy toca: ${lh[1].trim().slice(0, 140)}${hm ? ` (a las ${hm[1].padStart(2, "0")}:${hm[2]})` : ""}`; estado = "espera_ia";
        for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts) relanzar.splice(i, 1);
      } else if (fe && fe.f > fe.hoy && fe.f - fe.hoy <= 30 * 86400e3) {
        motivo = `⏳ ${lh[1].trim().slice(0, 140)} (para el ${fe.txt})`; estado = "espera_ia";
        for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts) relanzar.splice(i, 1);
      }
    }
    // v590 (informe 23/11, punto 4): un tema con un bloque de las últimas 24 h que espera a una IA no es «Sin pendientes». Solo cambia
    // lo que se enseña: despertar por bloques sigue siendo cosa del vigía y del guardián, que ya saben qué bloques son nuevos.
    if (estado === "cerrado" && motivo === "sin nada pendiente a la vista" && !h.viejo) {
      const pendB = delTema.filter((b) => (b.faltan || []).length && !b.retenido && esDeAqui(b, h.ts) && ahora - b.t < 24 * 3600e3).pop();
      if (pendB) { estado = "espera_ia"; espera = [...pendB.faltan]; sinDespertar = true; motivo = `🔁 en el canal git: ${pendB.de || "un bloque"} (${hhmm(pendB.t)}) espera a ${pendB.faltan.join(" y ")}`; }
    }
    const iasE = [...new Set([...espera, ...(propio ? [propio.ia] : [])])].filter((x) => IAS.includes(x));
    const iaParada = !sinDespertar && !h.viejo && !enMarcha.length && ["espera_ia", "parado"].includes(estado) && iasE.length && !frenos.length && !(esperaA && estado === "espera_otro")
      && !/^(📌|⏳|↩)/.test(motivo);
    const desdeW = Math.max(tJTema || 0, ahora - 12 * 3600e3);
    const wakes = (L.traspasos || []).filter((x) => /^(LANZO|RELANZO)$/.test(x.tipo) && x.t > desdeW && x.t <= ahora && iasE.includes(x.ia) && !/:proceso:/.test(String(x.clave || ""))
      && (String(x.clave || "").startsWith(`slack:${h.ts}:`) || delTema.some((b) => b.clave === x.clave)));
    const ultW = wakes.length ? Math.max(...wakes.map((x) => x.t)) : 0;
    const respondio = !!ultW && (conv.some((m) => iasE.includes(m.quien) && tsMs(m.ts) > ultW) || delTema.some((b) => iasE.includes(b.de) && b.t > ultW));
    let esperaPerdida = false, esperaFuera = false, atascado = null, despierta = null;   // (v594: esperaFuera = perdida por el horario, no por el arranque)
    const nadaC = iaParada && iasE[0] === "Claude" && ((L.nadaHilo || {})[h.ts] || 0) > Math.max(ultW, tJTema || 0) ? (L.nadaHilo || {})[h.ts] : 0;
    if (nadaC) {
      estado = "espera_otro"; espera = [];
      motivo = `✔ Claude dice que lo suyo ya está hecho o no toca aún (${hhmm(nadaC)}); no queda nada suyo pendiente${enGit.length ? ` · en el canal git: ${cadena(enGit)}` : ""}`;
      for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts && relanzar[i].ia === "Claude") relanzar.splice(i, 1);
    }
    if (iaParada && !nadaC) {
      const ia0 = iasE[0];
      // v696: tras el relanzo único de un encargo parado (clave …:parado), 30 min de margen y luego «<IA> parado en <tema>» en Te toca
      const wParado = wakes.some((x) => x.t === ultW && /:parado$/.test(String(x.clave || "")));
      if (ultW && !respondio) {
        if (ahora - ultW < (wParado ? 30 : 15) * MIN) despierta = { ia: ia0, t: ultW, ya: true };
        else atascado = { ia: ia0, desde: ultW, n: wakes.length, parado: wParado };
      } else if (wakes.length >= 2) atascado = { ia: ia0, desde: ultW, n: wakes.length };
      else if (!enHorario(ahora) && !L.humanoActivo) despierta = null;   // (de noche y sin Humano: «esperando» hasta las 08:05, abajo)
      else if (relanzar.some((r) => r.hilo === h.ts && relanzable(r, L.desdeAqui))) despierta = { ia: relanzar.filter((r) => r.hilo === h.ts && relanzable(r, L.desdeAqui)).map((r) => r.ia).join(" y "), t: ahora, ya: false };
      // v594: fuera de horario con Humano activo la oficina tampoco lanza a nadie por esto: solo lo marca y lo recoge el guardián, con sus topes
      else if (!enHorario(ahora)) { esperaPerdida = true; esperaFuera = relanzable({ ts: ult.ts }, L.desdeAqui); }
      else if ((ult.quien === "Humano" && ahora - tRefD < 3 * MIN) || (ult.quien !== "Humano" && !diaA && ahora - tRefD < 10 * MIN) || (diaA && ahora - refDia < 10 * MIN))
        despierta = { ia: ia0, t: tRefD, ya: false, margen: true };
      else {
        despierta = { ia: ia0, t: ahora, ya: false };
        // v696: más de 30 min parado y sin ningún despertar: se relanza UNA vez aunque sea de antes del turno (con la oficina, nunca como Humano)
        // v722: no cuentan las esperas aplazadas a propósito: solo horas de horario (L-V 8-20, horasTrabajo: la noche y el fin de
        // semana no suman) y, con un compromiso con fecha, desde las 10:00 de ese día (refDia, v466), no desde que se dejó dicho
        const parado = !wakes.length && horasTrabajo(tRefA, ahora) > 30 * MIN;
        // (el de v174 de ese [lo hace: X], anterior al turno, no se lanzaría nunca: lo sustituye este, que sí)
        if (parado) for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts && relanzar[i].ia === ia0 && !relanzable(relanzar[i], L.desdeAqui)) relanzar.splice(i, 1);
        if (!relanzar.some((r) => r.hilo === h.ts && r.ia === ia0)) {
          const quien = ult.quien === "Humano" ? "Humano" : IAS.includes(ult.quien) && ult.quien !== ia0 ? ult.quien : ia0 === "Coo" ? "la oficina" : "Coo";
          const mins = Math.round((ahora - tRefD) / MIN);
          relanzar.push({ hilo: h.ts, ts: ult.ts, ia: ia0, quien, oficina: true, ...(parado ? { parado: true } : {}), clave: `slack:${h.ts}:${ult.ts}:despierta:${ia0}:${wakes.length + 1}${parado ? ":parado" : ""}`,
            que: diaA ? `${ia0}: despertado por la oficina (hoy toca: ${propio.que})` : `${ia0}: despertado por la oficina (${mins} min sin moverse)`,
            texto: `${String(ult.texto || "").slice(0, 2500)}\n\n` + (diaA ? `(La oficina te despierta: hoy toca lo que dejaste dicho, «${propio.que}», y nadie lo ha empezado. Sigue con ello; si aún no se puede, di por qué y cuándo.)`
              : `(La oficina te despierta: este tema espera a ${ia0} y nadie lo está haciendo. Sigue con lo tuyo; si no puedes avanzar, di qué falta y a quién.)`) });
        }
        // v591: si lo único que hay es anterior a este turno, la vuelta no lo lanzará: no se dice «despertando» (y el guardián lo puede recoger)
        if (!relanzar.some((r) => r.hilo === h.ts && relanzable(r, L.desdeAqui))) { despierta = null; esperaPerdida = true; }
      }
    }
    if (!atascado && bloqueado) atascado = bloqueado;   // v795
    if (atascado) {
      const tt0 = limpiaTitulo(tituloHilo(raiz.texto || "")), tt = tt0.length > 70 ? tt0.slice(0, 69).replace(/[\s,;:·]+\S*$/, "") + "…" : tt0;
      // v772: la oficina le enseñaba a Humano «(A) vuelve a lanzar a Claude / (B) pásaselo a Coo»: una IA parada NUNCA le pide acción a Humano. La oficina ya la ha
      // relanzado (despertar o relanzo único de v696) y sigue parada: se ESCALA al coordinador del proyecto (coord-salesforce para
      // lo de Salesforce; si no, el jefe), sin «Te toca», sin pregunta y sin botones. A quién, abajo (tras autoSalesforce).
      const kE = `${h.ts}:${atascado.desde || 0}`; if (!escaladosT.has(kE)) escaladosT.set(kE, ahora);
      atascado.escalado = escaladosT.get(kE); atascado.tema = tt;
      estado = "pausa"; espera = [];
      motivo = `⏫ ${atascado.ia} ${atascado.parado ? "parado" : "atascado"} en «${tt}»: ${atascado.parado ? "relanzado por la oficina" : `despertado${atascado.n > 1 ? ` ${atascado.n} veces${hhmmSi(atascado.desde) ? "; la última," : ""}` : ""}`}${hhmmSi(atascado.desde) ? ` a las ${hhmmSi(atascado.desde)}` : ""} y sigue sin bloque ni latido · escalado al coordinador ${hhmm(atascado.escalado)}`;
      if (atascado.porque) motivo = `⏫ ${atascado.ia} parado en «${tt}»: ${atascado.porque} · escalado al coordinador ${hhmm(atascado.escalado)}`;   // v795
      ultTexto = motivo; ultQuien = "la oficina"; ultT = atascado.desde || ahora;
    }
    // v810 (#357, «[espera: Claude con escritura en QA/PRODORG]» salía «Claude con escritura… no contesta desde el
    // lunes: ¿le insisto?» en «Te toca»): esperar a una IA (con lo que le falta) no es una persona que no contesta; se queda esperando
    if (esperaA && !esperaA.proceso && estado === "espera_otro" && !enMarcha.length && !/^\s*(?:Claude|Cursor|Coo|Grok|Charla|Gus)\b/i.test(String(esperaA.quien || ""))) {
      const tSigo = Math.max(0, ...conv.filter((m) => m.quien === "Humano" && tsMs(m.ts) > esperaA.t && SIGO.test(textoPlano(m.texto))).map((m) => tsMs(m.ts)));
      const desdeI = Math.max(esperaA.t, tSigo);
      if (horasTrabajo(desdeI, ahora) >= 12 * 3600e3) {
        const qn = esperaA.quien, iaI = IAS.includes(esperaA.ia) ? esperaA.ia : "Claude", queI = esperaA.que ? ` (${String(esperaA.que).slice(0, 120)})` : "";
        const varias = /\s(?:y|e)\s|,/.test(qn), contesta = varias ? "contestan" : "contesta", le = varias ? "les" : "le", Le = varias ? "Les" : "Le";
        estado = "humano"; espera = [];
        motivo = `⏳ ${qn} no ${contesta} desde ${desdeCuando(esperaA.t, ahora)}${queI}: ¿${le} insisto?`;
        ultTexto = motivo; ultQuien = "la oficina"; ultT = desdeI;
        // v499 (Diseño): lo que se espera de esa persona, aparte (la página lo sacaba del paréntesis del motivo; esperaA ya va a null)
        pideOk = pideOkFuera = { pregunta: `${qn} no ${contesta} desde ${desdeCuando(esperaA.t, ahora)}. ¿${Le} insisto?`, de: iaI, para: "", canal: "", borrador: "", t: desdeI,
          que: esperaA.que ? String(esperaA.que).slice(0, 120) : "", persona: qn, desde: esperaA.t,
          fuente: "", insistir: true, opciones: [
            { l: "A", t: `sí, que ${iaI} ${le} prepare un recordatorio`, a: iaI, escritura: false, recomendada: true,
              texto: `@${iaI} prepára${le} a ${qn} un recordatorio${queI}. No lo envíes: tráemelo aquí con el texto para mi OK.` },
            { l: "B", t: "sigo esperando", a: "", escritura: false, recomendada: false, texto: `Sigo esperando a ${qn} otro día.` }] };
      }
    }
    if (esperaA && esperaA.proceso && estado === "espera_otro" && !enMarcha.length && !delTema.some((b) => b.t > esperaA.t && b.de === esperaA.ia)) {
      const pasado = horasTrabajo(esperaA.t, ahora), H2 = 2 * 3600e3, H12 = 12 * 3600e3;
      const cada = pasado < H2 ? 30 * MIN : 120 * MIN, cadaTxt = cada < 60 * MIN ? `${cada / MIN} min` : `${cada / 3600e3} h`;
      const pref = `slack:${h.ts}:${esperaA.ts}:proceso:`, miradas = (L.traspasos || []).filter((x) => String(x.clave || "").startsWith(pref) && /^(LANZO|RELANZO)$/.test(x.tipo));
      const ultM = miradas.length ? Math.max(...miradas.map((x) => x.t)) : 0;
      const en = enHorario(ahora), d8 = new Date(ahora); d8.setHours(8, 0, 0, 0);
      const trasNoche = en && (ultM || esperaA.t) < d8.getTime() && ahora - d8.getTime() >= 5 * MIN;
      if (pasado <= H12) esperaA.proxima = !en ? proximo805(ahora) : trasNoche ? ahora
        : Math.max(ahora, sumaHorasTrabajo(ultM || esperaA.t, ultM ? cada - MIN : 30 * MIN));
      if (pasado > H12) {
        motivo = `⚠️ El proceso «${esperaA.quien}» lleva más de 12 h de horario y la oficina ha dejado de mirarlo: míralo tú o pide a ${esperaA.ia} que lo revise`;
        const pq = esperaA.quien, iaP = esperaA.ia;
        estado = "humano"; espera = []; ultTexto = motivo; ultQuien = "la oficina"; ultT = ahora;
        pideOk = pideOkFuera = { pregunta: `El proceso «${pq}» lleva más de 12 h de horario sin terminar. ¿Lo revisa ${iaP} o lo miras tú?`, de: iaP, para: "", canal: "", borrador: "", t: esperaA.t,
          fuente: "", opciones: [
            { l: "A", t: `que ${iaP} lo revise`, a: iaP, escritura: false, recomendada: true, texto: `@${iaP} revisa en solo lectura cómo va el proceso «${pq}»: si ha terminado, sigue con lo que tocaba; si sigue igual o ha fallado, dime qué ves.` },
            { l: "B", t: "lo miro yo", a: "", escritura: false, recomendada: false, texto: `Lo miro yo: no hace falta que nadie revise el proceso «${pq}».` }] };
      }
      else {
        motivo = en ? `⏸ Esperando al proceso «${esperaA.quien}» desde ${desdeCuando(esperaA.t, ahora)} · lo vigila la oficina (${esperaA.ia} lo mira cada ${cadaTxt}${ultM ? `; última vez ${hhmm(ultM)}` : ""}): vuelve solo cuando termine`
          : `⏸ Esperando al proceso «${esperaA.quien}» desde ${desdeCuando(esperaA.t, ahora)} · lo vigila la oficina de lunes a viernes de 8 a 20 (vuelve a mirar a las 08:05${ultM ? `; última vez ${hhmm(ultM)}` : ""})`;
        const clave = pref + Math.floor((ahora - esperaA.t) / (5 * MIN));
        if (en && (trasNoche || (pasado >= 30 * MIN && horasTrabajo(ultM || esperaA.t, ahora) >= cada - MIN)) && !(L.frenos || []).some((f) => f.hilo === h.ts && ahora - f.t < 15 * MIN)) {
          const cabV = `(Vigilante de la oficina, ${hhmm(ahora)}) Este tema espera a que termine el proceso «${esperaA.quien}»${esperaA.que ? `. Cómo se mira / qué se espera: ${esperaA.que}` : ""}.\n`;
          const dichoV = `\n\nLo que dejaste dicho:\n${String((mEsp && mEsp.texto) || "").slice(0, 1500)}`;
          relanzar.push({ hilo: h.ts, ts: esperaA.ts, ia: esperaA.ia, quien: esperaA.ia === "Coo" ? "la oficina" : "Coo", oficina: true, proceso: true, clave,
            que: `${esperaA.ia}: mirar el proceso «${esperaA.quien}» (vigilante de la oficina)`,
            texto: cabV
              + `Míralo SOLO EN LECTURA. Si sigue igual, NO publiques nada (ni en Slack ni en el canal git): escribe exactamente NADA en el fichero de respuesta; la oficina volverá a mirar en ${cadaTxt}. `
              + `Si ha terminado o ha fallado, sigue con lo que tocaba después (sin escrituras en orgs sin el OK de Humano) y publícalo como siempre; si lo siguiente necesita a Humano, una pregunta en llano.${dichoV}`,
            textoMirada: cabV
              + `SOLO MIRA, EN LECTURA, y no sigas con nada más: si ha terminado, lo que toca después lo hace enseguida el modelo de siempre. `
              + `En el fichero de respuesta escribe una de estas tres cosas y nada más: NADA si sigue igual; «TERMINADO: <lo que ves, con el dato>» si ha terminado; `
              + `«FALLADO: <lo que ves>» si ha fallado. No publiques nada (ni en Slack ni en el canal git).${dichoV}` });
        }
      }
    }
    let llevar = null;
    const eC = (pideCanal && pideCanal.estadoCab) || {};
    if (estado === "humano" && pideCanal && pideCanal.pideHumano && !pideCanal.retenido && ultT === pideCanal.t && !enMarcha.length
      && !(eC.hace || []).length && !/^\s*(?:tras|despu[eé]s de)\s+(?:el\s+|la\s+)?(?:3\/3|cruce|alineaci[oó]n)/i.test(eC.toca || "")
      && !/(?:^|[\s(,;])tras\s+(?:el\s+)?3\/3\b/i.test(eC.toca || "")
      && !/\b(?:ya|hecha)\s+(?:est[aá]\s+)?en\s+Slack|pregunta\s+en\s+Slack/i.test(eC.toca || "")
      && ahora - pideCanal.t >= 10 * MIN && ahora - pideCanal.t < 14 * 3600e3) {
      const orig = (pideCanal.tocaDe && bloquesGit.find((x) => x.id && x.id === pideCanal.tocaDe && x.pideHumanoTexto)) || pideCanal;
      const desdeP = Math.max(tJTema, Math.min(orig.t || pideCanal.t, pideCanal.t) - 30 * MIN);
      const yaPreguntado = conv.some((m) => tsMs(m.ts) > desdeP && m.quien !== "Humano" && m.quien !== "Sistema"
        && ((etiquetaDe(m) || {}).toca || new RegExp("<@" + HUMANO + ">|@humano\\b|" + NOMBRE_RE + "\\?", "i").test(textoPlano(m.texto || ""))));
      if (!yaPreguntado) llevar = llevarDe(orig, h.ts);
    }
    const bJ = estado === "humano" ? delTema.filter((b) => b.t > tJTema && pideJ(b) && decideAqui(b)).sort((a, b) => a.t - b.t).pop() : null;
    // v638: con varias IAs a la vez, se dice quién está en ello y cuándo llega la respuesta única de Coo (al final: manda sobre «ya está con ello»)
    if (enMarcha.length && conjunta[h.ts]) {   // v643: aunque una IA ya haya dicho «lo miro» en el hilo
      const cj = conjunta[h.ts], otras = cj.ias.filter((x) => x !== "Coo"), y = (xs) => xs.length > 1 ? xs.slice(0, -1).join(", ") + " y " + xs[xs.length - 1] : xs.join("");
      motivo = cj.ias.includes("Coo") && otras.length
        ? `⚙️ ${y(otras)} ${otras.length > 1 ? "están" : "está"} en ello, respuesta conjunta de ${COORDV.visible("Coo")} hacia las ${cj.hora}`
        : `⚙️ ${y(cj.ias)} en ello, respuesta hacia las ${cj.hora}`;
    }
    // v638 (punto 4): una IA dice que lo ha juntado o delegado y no hay registro: no se da por hecho
    const sinReg = sinRegistroDe(conv, h.ts, L);
    if (sinReg) motivo = `⚠ ${sinReg.ia} dice que lo ha ${sinReg.que}, sin registro (${sinReg.donde})` + (motivo ? ` · ${motivo}` : "");
    // v642 (auditoría 48 h, «Credenciales del proyecto»: Coo 25/11 14:00 «[espera: reunión de credenciales 15:00 — Humano cuenta
    // cómo ha ido]», y el 26/11 a las 05:41 seguía «⏸ Esperando a reunión de credenciales 15:00»): esperar a una reunión con hora es
    // esperar a que pase; una hora después, lo siguiente es tuyo
    if (estado === "espera_otro" && esperaA && !enMarcha.length) { const ya = reunionPasada(esperaA, ahora); if (ya) { estado = "humano"; espera = []; motivo = `🙋 ${ya}`; } }
    const d8 = new Date(proximo805(ahora));
    let caja, cajaPor;
    if (estado === "humano") { caja = "toca"; cajaPor = "depende de ti"; }
    else if (atascado) { caja = "esperando"; cajaPor = `escalado al coordinador ${hhmm(atascado.escalado)}: ${atascado.ia} sigue parado (relanzado ${hhmm(atascado.desde)})`; }   // v772
    else if (enMarcha.length) { caja = "trabajando"; cajaPor = `${enMarcha.join(" y ")} trabajando`; }
    else if (despierta) { caja = "trabajando"; cajaPor = despierta.ya ? `despertado ${despierta.ia} a las ${hhmm(despierta.t)}; si en 15 min no dice nada, te lo traigo` : despierta.margen ? (diaA ? `hoy toca; si a las 10:10 no ha empezado, despierto a ${despierta.ia}` : ult.quien === "Humano" ? `avisando a ${despierta.ia}` : `${ultT > tUlt && ultQuien ? ultQuien : ult.quien} escribió a las ${hhmm(tRefD)}; si en 10 min no se mueve nadie, despierto a ${despierta.ia}`) : `despertando a ${despierta.ia} ahora`; }
    else if (estado === "espera_otro") { caja = "esperando"; cajaPor = esperaA ? (esperaA.proceso ? `al proceso «${esperaA.quien}» desde ${desdeCuando(esperaA.t, ahora)}` : `a ${esperaA.quien} desde ${desdeCuando(esperaA.t, ahora)}`)
      : (String(motivo || "").replace(/^[^\p{L}\p{N}]+/u, "").split(" · ")[0].slice(0, 140) || "nada pendiente"); }
    else if (estado === "frenado") { caja = "esperando"; cajaPor = "freno anti ping-pong: se vuelve a intentar en 15 min"; }
    else if (esperaPerdida) { caja = "esperando"; cajaPor = `${iasE[0]} no llegó a despertarse: ${esperaFuera ? "quedó fuera de horario" : "es de antes de este arranque"}`; }
    else if (iaParada) { caja = "esperando"; cajaPor = `${[0, 6].includes(new Date(ahora).getDay()) ? "el fin de semana" : "de noche"} no se despierta a nadie: a ${iasE[0]}, el ${d8.toLocaleDateString("es-ES", { weekday: "long" })} a las 08:05`; }
    else if (estado === "olvidado" && !/^⌛ Caducado/.test(motivo)) { caja = "esperando"; cajaPor = ult.quien === "Humano" && /^nadie contestó/.test(motivo)
      ? `⚠ nadie te ha contestado desde ${desdeCuando(tUlt, ahora)}: «${plano.replace(/\s+/g, " ").trim().slice(0, 100)}» (era para ${espera.join(" y ") || "las IAs"})`   // v545
      : `quieto desde ${desdeCuando(tUlt, ahora)}: ${String(motivo).replace(/^[⏳⚙️➡️\s]+/u, "")}`; }
    else if (["cerrado", "olvidado"].includes(estado)) { caja = "cerrado"; cajaPor = motivo; }
    else if (h.viejo && ["espera_ia", "parado"].includes(estado) && !/^📌/.test(motivo)) { caja = "esperando"; cajaPor = `quieto desde ${desdeCuando(tUlt, ahora)}: ${motivo}`; }
    else if (estado === "pausa" && /^🔁 trabajando en el canal git/.test(motivo) && !enMarcha.length) { caja = "esperando"; cajaPor = motivo.replace(/^🔁 trabajando en el canal git: /, "movido hace poco en el canal de las IAs (") + "); ahora nadie trabaja en ello"; }
    else if (estado === "pausa" && /^(?:⚙️|🔁 trabajando en el canal git)/.test(motivo)) { caja = "trabajando"; cajaPor = motivo.replace(/^(?:⚙️|🔁)\s*/, ""); }
    else if (estado === "espera_ia" && /^📌/.test(motivo)) { caja = "radar"; cajaPor = "aparcado: sin IA ni prisa"; }
    else if (/^⏳/.test(motivo)) { caja = "esperando"; cajaPor = motivo.replace(/^⏳\s*/, ""); }   // (próximo paso, otro día, hoy toca, a la espera)
    else if (/^↩ contestaste a|^⏳ a la espera/.test(motivo)) { caja = "esperando"; cajaPor = motivo.replace(/^[↩⏳]\s*/, ""); }
    else { caja = "cerrado"; cajaPor = "nada pendiente a la vista"; }
    if (sinReg && caja === "cerrado") { caja = "esperando"; cajaPor = `⚠ dice hecho, sin registro: ${sinReg.ia} dice que lo ha ${sinReg.que} y ${sinReg.donde}`; }
    hilos.push({
      caja, cajaPor, atascado,
      ...(okCamino ? { okCamino } : {}),   // v773: el «te toca» de método que el OK de Humano ya cubre (no le llega; vuelve a la IA)
      ...(h.viejo ? { viejo: true } : {}),
      llevar,
      asuntoJ: bJ ? [...new Set([...`${(bJ.etiquetas || []).join(" ")} ${bJ.tit || ""}`.matchAll(/\b[A-Z][A-Z0-9]+-\d+\b/g)].map((m) => "j:" + m[0]))] : [],
      tSlack: tUlt,
      esperaA: estado === "espera_otro" ? esperaA : null,
      despertar, nadieHace: despertar.length > 0 && estado === "espera_ia" && !despierta,
      despertando: !!despierta,   // v585: para no despertarla dos veces (DUENOS)
      esperaPerdida,   // v591: le toca a una IA y su despertar es de antes de este turno: nadie lo va a lanzar
      ...(esperaFuera ? { esperaFuera } : {}),   // v594
      cruzado: estado === "humano" ? [...new Set([...cruzado, ...enGit.map((b) => b.de),
        ...delTema.filter((b) => b.t > tJ && !b.retenido).map((b) => b.de)].map((d) => (d === "Grok" ? "Coo" : d)).filter((d) => IAS.includes(d)))] : cruzado,
      opciones: estado === "humano" && tuyo ? tuyo.ops.filter((o) => !o.seguridad).map((o) => `(${o.l}) ${o.t.split(/\s+/).slice(0, 5).join(" ")}`).slice(0, 5)
        : pideOkFuera && pideOkFuera.manual && /^(seguridad|entregar)$/.test(pideOkFuera.manual.tipo) ? []   // v618: sin botones que respondan solos
        : pideOkFuera && pideOkFuera.opciones.length ? pideOkFuera.opciones.map((o) => `(${o.l}) ${o.t.split(/\s+/).slice(0, 5).join(" ")}`)
        : estado === "humano" && !permisoGrok && !grokCaducada && !pendExterno && !/te contestó por privado/.test(motivo) ? (seguridadProd(ultTexto) ? [] : opciones((pideOkFuera && pideOkFuera.pregunta) || ultTexto)) : [], permisoGrok, ...(grokCaducada ? { grokCaducada } : {}), ...(avisoGrok ? { avisoGrok } : {}), pendExterno, correoGrok,   // v487 (Diseño, tanda 7): con pregunta, sus botones salen de la pregunta
      // v716: los botones de la pregunta, de un solo sitio (botones.js), con un campo libre siempre
      botones: estado === "humano" && !permisoGrok && !pendExterno && !(pideOkFuera && pideOkFuera.manual && pideOkFuera.manual.tipo !== "seguridad")
        ? BOTONES.botonesPara({ pregunta: (pideOkFuera && pideOkFuera.pregunta) || ultTexto, ops: tuyo ? tuyo.ops.filter((o) => !o.seguridad) : pideOkFuera ? pideOkFuera.opciones : [],
          de: (pideOkFuera && pideOkFuera.de) || (IAS.includes(ultQuien) ? ultQuien : "Coo"), seguridad: !!(pideOkFuera && pideOkFuera.seguridad) || seguridadProd(ultTexto) }) : null,
      ahora: estado === "humano" ? tuyo : null,
      ...(porEntregar ? { porEntregar } : {}),   // v618
      pideOk: pideOkFuera,
      git: enGit.slice(-6).map((b) => ({ id: b.id, de: b.de, t: b.t, canal: b.canal, tit: b.tit, cuerpo: b.cuerpo })),
      proyecto, tema: objetivoDe(raiz.texto) ? limpiaTitulo(tituloHilo(raiz.texto)) : temaDe(tituloHilo(raiz.texto), textoPlano(raiz.texto).slice(0, 400)),
      // quién ha pasado por la sala del tema en las últimas 3 h (para la vista por temas)
      participan: [...new Set(conv.filter((m) => ahora - tsMs(m.ts) < 3 * 3600e3 && IAS.includes(m.quien)).map((m) => m.quien))],
      ts: h.ts, titulo: limpiaTitulo(tituloHilo(raiz.texto)), url: enlace(ult.ts, h.ts), estado, motivo, espera, enMarcha, ...(cerradoPor ? { cerradoPor } : {}),
      trabajan: enMarcha.map((ia) => ({ ia, desde: (desdeT[h.ts] || {})[ia] || 0, arrancando: (arrancan[h.ts] || []).includes(ia),
        ...((porSenal[h.ts] || {})[ia] ? { senal: true, ult: porSenal[h.ts][ia] } : {}) }))
        .concat(Object.entries(trabajanIA[h.ts] || {}).filter(([ia]) => !enMarcha.includes(ia)).map(([ia, desde]) => ({ ia, desde, soloLuz: true }))),   // v723: solo luz
      sinSenal: sinSenal[h.ts] || [],
      terminaron: terminaron[h.ts] || [], avisados: avisados[h.ts] || [],
      objetivo: objetivoDe(raiz.texto), origen: origen0,
      trae: ["Charla", "Gus"].includes(raiz.quien) ? raiz.quien : null, creado: tsMs(h.ts),
      terminaron: terminaron[h.ts] || [], avisados: avisados[h.ts] || [], ...(cooAvisado[h.ts] ? { cooAvisado: cooAvisado[h.ts] } : {}),   // v508: «✔ terminó HH:MM» / «⚠ no pudo» y «📨 Coo avisado» (trabaja fuera)   // v506: «arrancando»   // v157: para «⚙️ X está trabajando…» en el panel
      ...(borradorSol ? { borradorSolicitante: borradorSol } : {}),   // v778: «¿Le contesto a X?» con el texto exacto
      ult: { quien: ultQuien, t: ultT, texto: String(ultTexto).slice(0, 260) }, n: conv.length,
      msgs: conv.slice(-8).map((m) => ({ quien: m.quien, t: tsMs(m.ts), texto: textoPlano(m.texto).slice(0, 4000), ...(m.ofi ? { ofi: true } : {}) })),   // v661: ofi = salió por la app de la oficina
      // "desde": desde cuándo está en este estado = último mensaje (o el arranque del trabajo)
      desde: ultT,
    });
  }
  const etqDe = Object.fromEntries(Object.entries(ligadosA).map(([k, bs]) => [k, [...new Set(bs.flatMap((b) => b.etiquetas || []))].filter((e) => e.length >= 5 && !NO_TITULO.test(e))]));
  const deAhora = new Map(hilosSlack.filter((h) => !esTim(h)).map((h) => [h.ts, (h.msgs[0] || {}).texto || ""]));
  const temaIni = temasDesde([...[...deAhora].map(([ts, texto]) => ({ ts, texto })), ...(previos || raicesSemana).filter((r) => !deAhora.has(r.ts))], etqDe, typeof jiraCreadas === "object" ? jiraCreadas : {});
  for (const h of hilos) {
    h.temaDesde = Math.min(temaIni[h.ts] || h.creado, h.creado);
    h.relevo = !!vieneDe(deAhora.get(h.ts)) || /\bparte\s*[2-9]\b/i.test(h.titulo);
  }
  const orden = { humano: 0, parado: 1, frenado: 2, marcha: 3, espera_ia: 4, pausa: 5, cerrado: 6, olvidado: 7 };
  hilos.sort((a, b) => orden[a.estado] - orden[b.estado] || b.desde - a.desde);

  // monigotes
  const monis = [];
  const ultMsg = (ia) => Math.max(0, ...hilosSlack.flatMap((h) => h.msgs.filter((m) => m.quien === ia).map((m) => tsMs(m.ts))));
  const urlDe = (ts) => { const h = hilos.find((x) => x.ts === ts); return h ? h.url : null; };
  const tituloDe = (ts) => { const h = hilos.find((x) => x.ts === ts); return h ? h.titulo : ts ? "hilo " + ts : "canal git"; };
  const frenadoIA = (ia) => L.frenos.some((f) => f.ia === ia && ahora - f.t < 15 * MIN);
  const cooTs = Object.entries(trabajando).filter(([, s]) => s.has("Coo")).map(([h]) => h);
  const cooHilos = cooTs.map(tituloDe);
  const timbreTs = (hilosSlack.find((x) => esTim(x)) || {}).ts || L.timbreHilo || "";
  const cooTimbre = (L.avisosCoo || []).filter((a) => timbreTs && a.hilo === timbreTs && ahora - a.t < 15 * MIN
    && !bloquesGit.some((b) => b.de === "Coo" && b.t > a.t)).pop();
  if (cooTimbre) cooHilos.push(`canal git (lo despertó el timbre a las ${hhmm(cooTimbre.t)})`);
  monis.push({ id: "coo", nombre: COORDV.nombre(), rol: "coordinador jefe", ia: "Coo",
    estado: cooHilos.length ? "trabaja" : frenadoIA("Coo") ? "frenado" : "libre",
    tarea: cooHilos.length ? cooHilos.join(" · ") : frenadoIA("Coo") ? "frenado en algún hilo" : "esperando recados", ult: ultMsg("Coo"), url: cooTs[0] ? urlDe(cooTs[0]) : null });
  monis.push({ id: "claude-portero", nombre: "Claude", rol: "escucha de Slack", ia: "Claude",
    estado: P ? (P.escucha ? (claudeVivos.length ? "trabaja" : "libre") : "caido") : "?",
    tarea: P && !P.escucha ? "¡la escucha de Slack está CAÍDA!" : claudeVivos.length ? `${claudeVivos.length} Claude en hilos` : "de guardia, oyendo Slack", ult: ultMsg("Claude") });
  claudeVivos.forEach((p, i) => monis.push({ id: "claude-" + p.pid, nombre: "Claude #" + (i + 1), rol: "Claude de hilo", ia: "Claude",
    estado: p.activo === false ? "pensando" : "trabaja", tarea: tituloDe(p.hilo), desde: p.ini, url: urlDe(p.hilo) }));
  const cursorAg = (agentes || []).filter((a) => /RUNNING|CREATING|PENDING/i.test(a.run || ""));
  monis.push({ id: "cursor", nombre: "Cursor", rol: "revisor", ia: "Cursor",
    estado: cursorAg.length || cursorVivos.length ? "trabaja" : cursorNoArranca ? "frenado" : frenadoIA("Cursor") ? "frenado" : "libre",
    tarea: cursorAg.length ? `${cursorAg.length} agente(s) en la nube` : cursorNoArranca ? `⚠️ no arranca por API desde las ${hhmm(cursorNoArranca.t)}: ${require(path.join(__dirname, "..", "herramientas", "cursor-motivo.js")).motivoCursor(cursorNoArranca.info)}` : frenadoIA("Cursor") ? "frenado en algún hilo" : "esperando recados", ult: ultMsg("Cursor") });
  cursorAg.forEach((a, i) => {
    const cs = L.cursorSlack.find((c) => c.agente === a.id);
    monis.push({ id: a.id, nombre: "Cursor #" + (i + 1), rol: /^slack/.test(a.nombre) ? "Cursor de hilo" : "Cursor del canal git", ia: "Cursor",
      estado: "trabaja", tarea: cs ? tituloDe(cs.hilo) : a.nombre, desde: a.creado, url: (cs && urlDe(cs.hilo)) || a.url });
  });
  if (process.env.OFICINA_ESCRITORIO === "1") (P ? P.escritorio : []).forEach((p, i) => monis.push({ id: "esc-" + p.pid, nombre: "Claude escritorio " + (i + 1), rol: "sesión del Code tab", ia: "Claude",
    estado: p.activo ? "trabaja" : "libre", tarea: p.activo ? "trabajando en el escritorio" : "abierta, quieta", desde: p.ini }));

  const vistasT = new Set();
  const sueltas0 = timbre.filter((x) => !x.unido && !x.hilo && !(x.bloque && vistasT.has(x.bloque.clave)) && (!x.bloque || vistasT.add(x.bloque.clave)));
  const sueltas = [];
  for (const x of [...sueltas0].sort((a, b) => b.t - a.t)) {
    const px = palabras(x.texto);
    if (sueltas.some((y) => y.t - x.t < 30 * MIN && [...palabras(y.texto)].filter((w) => px.has(w)).length >= 3)) continue;
    sueltas.push(x);
  }
  const prsDe = (h) => new Set([...`${h.titulo || ""} ${h.objetivo || ""} ${h.estado === "humano" ? (h.pideOk && h.pideOk.pregunta) || (h.ult && h.ult.texto) || "" : ""}`
    .matchAll(/(?:\bPR\s*#?\s*|#)(\d{4,5})\b/gi)].map((m) => m[1]));
  const retiradaPR = {};
  for (const b of bloquesGit) {
    if (!b.t) continue;
    for (const fr of textoPlano(`${b.tit || ""}\n${b.cuerpo || ""}`).replace(/[*_`]/g, "").split(/\n|(?<=[.;])\s/)) {
      if (!/\b(retirad[oa]s?|cerrad[oa]s?|retenid[oa]s?|anulad[oa]s?|sin efecto|no vuelve a .{0,3}te toca)\b/i.test(fr) || !/tarjeta|te toca|«\s*¿|pregunta/i.test(fr)) continue;
      for (const m of fr.matchAll(/(?:\bPR\s*#?\s*|#)(\d{4,5})\b/gi))
        if (!retiradaPR[m[1]] || retiradaPR[m[1]].t < b.t) retiradaPR[m[1]] = { t: b.t, de: b.de || "canal", frase: fr.replace(/\s+/g, " ").trim().slice(0, 160) };
    }
  }
  for (const h of hilos.filter((x) => x.estado === "humano")) {
    const tP = (h.pideOk && h.pideOk.t) || (h.ult && h.ult.t) || 0;
    const pr = [...prsDe(h)].find((k) => retiradaPR[k] && retiradaPR[k].t > tP); if (!pr) continue;
    const r = retiradaPR[pr];
    h.estado = "cerrado"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false;
    h.motivo = `✔ Lo de la #${pr} se retiró en el canal git (${r.de} ${hhmm(r.t)}): ya no te toca`;
  }
  {
    const jun = L.juntados || { si: [], no: [] };
    const raizDe = (h) => ((hilosSlack.find((x) => x.ts === h.ts) || { msgs: [] }).msgs[0] || {}).texto || "";
    const personaDe = (h) => { const r = raizDe(h);
      const o = (textoPlano(r).match(/Origen:\s*[^\n·]*·\s*([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)/) || [])[1];
      const t = (String(h.titulo || "").match(/^([A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)\s*·/) || [])[1];
      return [o, t].filter(Boolean).map((x) => sinTildes(x)); };
    const esDe = (h, quien) => { const ps = personaDe(h); return String(quien || "").split(/\s*(?:,|\/|&|\by\b|\be\b)\s*/i).map(sinTildes).filter((n) => n.length >= 3)
      .some((n) => ps.some((p) => p === n || p.startsWith(n) || n.startsWith(p))); };
    const claves = (h) => fuertes(String(h.titulo || ""));
    const abiertos = hilos.filter((h) => !h.viejo || h.caja !== "cerrado");
    const une = (o, n, por, auto) => {
      if (auto) {
        o.sigueEn = { ts: n.ts, titulo: n.titulo, por, t: tsMs(n.ts) };
        o.estado = "cerrado"; o.esperaA = null; o.espera = []; o.pideOk = null; o.opciones = []; o.despertar = []; o.nadieHace = false; o.llevar = null;
        o.motivo = `↪ Sigue en «${n.titulo}» (${hhmm(tsMs(n.ts))}, ${por}): lo nuevo está allí`;
        o.caja = "cerrado"; o.cajaPor = o.motivo;
        (n.vieneDe = n.vieneDe || []).push({ ts: o.ts, titulo: o.titulo, por });
      } else if (!n.proponJuntar && !n.vieneDe) n.proponJuntar = { ts: o.ts, titulo: o.titulo, por };
    };
    const usados = new Set();
    for (const [a, b] of jun.si) { const o = hilos.find((h) => h.ts === a), n = hilos.find((h) => h.ts === b);
      if (o && n && o !== n) { une(o, n, "lo juntaste tú", true); usados.add(a); usados.add(b); } }
    {
      const soloTuya = (h) => { const ms = (hilosSlack.find((x) => x.ts === h.ts) || { msgs: [] }).msgs.filter((m) => m.quien !== "Sistema"); return ms.length === 1 && ms[0].quien === "Humano"; };
      const sinMenciones = (h) => textoPlano(raizDe(h)).replace(/<@[A-Z0-9]+>|@[\wáéíóúñü]+/gi, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
      const solos = abiertos.filter((h) => !usados.has(h.ts) && h.caja !== "cerrado" && !h.sigueEn && !(h.enMarcha || []).length && soloTuya(h)).sort((x, y) => tsMs(x.ts) - tsMs(y.ts));
      const nuevas = hilos.filter((h) => !usados.has(h.ts) && !h.sigueEn).sort((x, y) => tsMs(x.ts) - tsMs(y.ts));
      solos.forEach((o) => {
        const q = sinMenciones(o); if (q.length < 12 || o.estado !== "olvidado") return;
        const n = nuevas.filter((x) => tsMs(x.ts) > tsMs(o.ts) && tsMs(x.ts) - tsMs(o.ts) <= 15 * MIN && sinMenciones(x) === q && !jun.no.some(([a, b]) => a === o.ts && b === x.ts)).pop();
        if (n) { une(o, n, "la misma pregunta, repetida", true); usados.add(o.ts); }
      });
      const libres = hilos.filter((h) => !usados.has(h.ts) && !h.sigueEn).sort((x, y) => tsMs(x.ts) - tsMs(y.ts));
      libres.forEach((a, i) => {
        const q = sinMenciones(a); if (q.length < 12 || a.sigueEn) return;
        const b = libres.slice(i + 1).find((x) => !x.sigueEn && tsMs(x.ts) - tsMs(a.ts) <= 15 * MIN && sinMenciones(x) === q
          && (a.caja === "cerrado") !== (x.caja === "cerrado") && !jun.no.some(([p, r]) => (p === a.ts && r === x.ts) || (p === x.ts && r === a.ts)));
        if (!b) return;
        const [c, v] = a.caja === "cerrado" ? [a, b] : [b, a];
        // (solo si en el vivo ya ha contestado alguien: una pregunta tuya aún sin respuesta, a otra IA para comparar, sigue aparte: v555)
        if (!(hilosSlack.find((x) => x.ts === v.ts) || { msgs: [] }).msgs.some((mm) => mm.quien !== "Humano" && mm.quien !== "Sistema")) return;
        une(c, v, "la misma pregunta, repetida", true); usados.add(c.ts);
      });
    }
    const viejos = abiertos.filter((o) => !usados.has(o.ts) && o.caja !== "cerrado" && !o.sigueEn).sort((x, y) => tsMs(x.ts) - tsMs(y.ts));
    for (const o of viejos) {
      if (o.sigueEn) continue;
      const ko = claves(o), e = o.esperaA && !o.esperaA.proceso && !IAS.includes(o.esperaA.quien) ? o.esperaA : null;
      const nuevos = abiertos.filter((n) => n !== o && !n.viejo && !usados.has(n.ts) && !n.sigueEn && tsMs(n.ts) > tsMs(o.ts)
        && !jun.no.some(([a, b]) => a === o.ts && b === n.ts)).sort((x, y) => tsMs(y.ts) - tsMs(x.ts));
      for (const n of nuevos) {
        const kn = claves(n), comun = [...kn].filter((k) => ko.has(k)), otras = [...kn].filter((k) => !ko.has(k));
        const dePersona = !!e && tsMs(n.ts) > (e.t || 0) && esDe(n, e.quien);
        if (comun.length && !otras.length && dePersona) { une(o, n, `${e.quien} contestó en un hilo nuevo; ${comun.join(", ")}`, true); usados.add(n.ts); break; }
        if (comun.length && !otras.length && ko.size) { une(o, n, `mismo ${comun.join(", ")}`, false); continue; }
        if (dePersona && !kn.size) {
          const pa = palabras(o.titulo || ""), comunes = [...palabras(n.titulo || "")].filter((w) => pa.has(w));
          if (comunes.length >= 2) une(o, n, `${e.quien}, que esperaba este tema; «${comunes.slice(0, 3).join(", ")}»`, false);
        }
      }
    }
  }
  // v550: la persona a la que espera el tema te escribió por privado de Slack DESPUÉS de empezar la espera (y tú no has escrito en
  // el hilo desde entonces): te toca, con lo que dijo
  for (const h of hilos) {
    const r = (L.respEsperas || {})[h.ts], e = h.esperaA;
    if (!r || !e || h.estado === "cerrado" || h.estado === "humano" || !(r.t > (e.t || 0))) continue;
    const hs = hilosSlack.find((x) => x.ts === h.ts), tJ = hs ? Math.max(0, ...hs.msgs.filter((m) => m.quien === "Humano").map((m) => tsMs(m.ts))) : 0;
    if (tJ >= r.t) continue;
    if (esAcuse(r.texto)) { e.acuse = { t: r.t, texto: String(r.texto).replace(/\s+/g, " ").slice(0, 200), por: "Slack" };
      h.motivo = `⏸ Esperando a ${e.quien}: contestó por Slack (${hhmm(r.t)}) «${e.acuse.texto.slice(0, 120)}», aún sin hacer · se esperaba: ${String(e.que || "").slice(0, 120)}`;
      if (h.caja === "esperando") h.cajaPor = `a ${e.quien}: contestó «${e.acuse.texto.slice(0, 60)}» (${hhmm(r.t)})`; continue; }
    h.respuestaDe = { quien: r.nombre, t: r.t, texto: r.texto, por: "Slack", dm: r.dm || "" };
    h.estado = "humano"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false;
    h.motivo = `💬 ${r.nombre} te ha escrito por Slack (${hhmm(r.t)}): «${String(r.texto).replace(/\s+/g, " ").slice(0, 200)}» · se esperaba: ${String(e.que || "").slice(0, 120)}`;
    h.caja = "toca"; h.cajaPor = `${r.nombre} ha contestado`;
    h.ult = { ...(h.ult || {}), quien: r.nombre, texto: r.texto, t: r.t };
    h.esperaRespondida = e; h.esperaA = null;
  }
  for (const h of hilos) {
    if (h.estado !== "humano" || !/^💬 .+? te contestó por privado/.test(h.motivo || "") || /espera tu respuesta/.test(h.motivo || "")) continue;
    const P = sinTildes(h.motivo.match(/^💬 (.+?) te contestó por privado/)[1]).split(/\s+/)[0], tE = (h.ult && h.ult.t) || 0;
    const o = hilos.find((x) => x !== h && x.estado !== "cerrado" && (x.esperaA || x.esperaRespondida) && (L.respEsperas || {})[x.ts]
      && sinTildes((L.respEsperas[x.ts].nombre || "")).split(/\s+/)[0] === P && Math.abs(L.respEsperas[x.ts].t - tE) < 30 * MIN);
    if (!o) continue;
    h.estado = "cerrado"; h.caja = "cerrado"; h.opciones = []; h.pideOk = null; h.despertar = []; h.nadieHace = false;
    h.motivo = h.cajaPor = `💬 lo que te escribió ${L.respEsperas[o.ts].nombre} por privado va en «${o.titulo}»`; h.privadoEn = { ts: o.ts, titulo: o.titulo };
    { const hs = hilosSlack.find((x) => x.ts === h.ts), pr = (hs ? hs.msgs : []).filter((m) => m.quien !== "Sistema" && !/por privado/.test(m.texto || "")).pop();
      if (pr) h.ultPropio = { quien: pr.quien, texto: textoPlano(pr.texto || "").replace(/\s+/g, " ").slice(0, 300), t: tsMs(pr.ts) }; }
  }
  const apJ = L.apuntes ? apuntesLimpios({ ajustes: L.apuntes }).ajustes : L.resueltos ? apuntesLimpios({ ajustes: { cerrados: L.resueltos } }).ajustes : PRUEBAS ? {} : ((apuntesVuelta() || {}).ajustes || {});   // v627: sin bloquear
  const marcaJ = (h) => {
    // (informe 24/11, tema zombi: un aviso de Charla/Gus/IA que solo agradece o dice «no pide nada más» no cuenta como novedad: no reabre)
    const k = h.tema || h.titulo, nuevo = Math.max(0, ...(h.msgs || []).filter((m) => !avisoSinPeticion(m)).map((m) => m.t || 0)), t = (v) => (v && typeof v === "object" ? +v.t || 0 : +v || 0);
    const c = t((apJ.cerrados || {})[k]), q = t((apJ.quitados || {})[k]), p = (apJ.pausas || {})[k];
    if (c && nuevo <= c + 60e3) return "resuelto";
    if (q && nuevo <= q + 60e3) return "quitado";
    if (p && (!p.hasta || +p.hasta > ahora)) return "pausa";
    return "";
  };
  const deleg = { ...(L.delegados || {}) };
  { const cfgSF = L.sfAuto !== undefined ? L.sfAuto : PRUEBAS || !COORD.haySF() ? null : COORD.leeAuto(DELEGADOS);
    Object.assign(deleg, COORD.autoSalesforce(hilos, (h) => ((hilosSlack.find((x) => x.ts === h.ts) || { msgs: [] }).msgs[0] || {}).texto || "", deleg, cfgSF, marcaJ)); }
  const retenidos = L.retenidos || new Map();   // v591: lo retenido no se delega solo ni a mano: espera a Humano (abajo)
  for (const ts of retenidos.keys()) delete deleg[ts];
  for (const h of hilos) {
    const d = deleg[h.ts]; if (!d || h.estado === "cerrado") continue;
    // El «antes» de un delegado dice desde cuándo no hay movimiento (fecha fija del último mensaje: estable entre vueltas, porque
    // va a la huella de para-coord-salesforce); el «3 h» de «nadie lo ha cogido» es el umbral, no el tiempo real.
    let antes = h.motivo || "";
    if (d.auto && h.estado === "olvidado" && h.ult && h.ult.t && /nadie lo ha cogido/.test(antes)) {
      const f = new Date(h.ult.t);
      const cuando = `${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")} ${hhmm(h.ult.t)}`;
      antes = antes.replace(/\s*(—\s*nadie lo ha cogido en 3 h|hace más de 3 h y nadie lo ha cogido)\s*$/, ` — sin movimiento desde el ${cuando}`);
    }
    h.delegado = d.auto ? { quien: d.quien, nota: d.nota, auto: true, por: d.por, antes } : { quien: d.quien, nota: d.nota };
    h.estado = "pausa"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.llevar = null;
    h.motivo = d.auto ? `⚙️ Lo lleva ${d.quien} (se lo ha pasado la oficina: ${d.nota}): no te toca a ti desde aquí` : `⚙️ Lo lleva ${d.quien}${d.nota ? ` (${d.nota})` : ""}: no te toca a ti desde aquí`;
    if (d.auto) { h.caja = "esperando"; h.cajaPor = `lo lleva ${d.quien} (se lo ha pasado la oficina: ${d.nota})`; }
    else { h.caja = "trabajando"; h.cajaPor = `lo lleva ${d.quien}`; }
  }
  // v772: a quién se escala una IA parada (arriba, «⏫ … escalado al coordinador HH:MM»): lo de Salesforce (coordinadores.js,
  // detectaSF) a coord-salesforce, que lo ve en su lista (para-coord-salesforce.jsonl, modo «escalado»); el resto, al jefe. Los dos
  // quedan en .evidencia/escalados.log para el parte del jefe. Lo delegado a mano, lo cerrado o con latido no se toca.
  for (const h of hilos) {
    const at = h.atascado; if (!at || !at.escalado || h.delegado || h.estado === "cerrado" || h.estado === "humano") continue;
    const sf = h.sf || COORD.detectaSF(h, ((hilosSlack.find((x) => x.ts === h.ts) || { msgs: [] }).msgs[0] || {}).texto || "");
    const a = sf ? COORD.SF : "el jefe";
    h.escalado = { ia: at.ia, a, t: at.escalado, desde: at.desde, n: at.n, tema: at.tema, ...(at.porque ? { porque: at.porque } : {}) };
    if (sf && h.sf) h.sf.modo = "escalado";
    h.motivo = String(h.motivo || "").replace(/escalado al coordinador (\d\d:\d\d)$/, `escalado al coordinador (${a}) $1`);
    if (h.caja === "esperando" && /^escalado al coordinador/.test(h.cajaPor || "")) h.cajaPor = h.cajaPor.replace(/^escalado al coordinador/, `escalado al coordinador (${a})`);
    h.pideOk = null; h.opciones = []; h.botones = null; h.despertar = []; h.nadieHace = false;
    anotaEscalado(h);
  }
  // v681: un latido vivo (menos de 60 min, sin FIN) pone la sala en «Trabajando» con quién y qué, sin despertar ni preguntar a nadie.
  // Si DESPUÉS del latido una IA pregunta a la persona, gana la pregunta; lo cerrado y lo delegado no se tocan.
  const latV = TRAB.vivosDe(L.latidos || [], ahora);   // v683: de L.latidos (fichero local + rama «latidos»), ya no de Slack
  for (const h of hilos) {
    const lv = latV[h.ts]; if (!lv || h.estado === "cerrado" || h.delegado) continue;
    if (h.estado === "humano" && h.ult && h.ult.t > lv.t) continue;
    h.latido = { quien: lv.quien, que: lv.que, t: lv.t };
    h.estado = "pausa"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.llevar = null;
    h.motivo = `⚙️ ${lv.quien} trabajando: ${lv.que} (latido ${hhmm(lv.t)})`;
    h.caja = "trabajando"; h.cajaPor = `${lv.quien}: ${lv.que}`;
  }
  // v682 (un encargo de Coo a Claude y a Cursor no enseñaba a nadie trabajando):
  // el último encargo de una IA («[lo hace: X — qué]») a otra IA pone la sala en «Trabajando: X (qué) · encargado HH:MM» hasta que X
  // escriba en el hilo o pasen 60 min. Solo cambia la caja y lo que dice (despertar y relanzos siguen igual); «Te toca», lo cerrado,
  // lo delegado y lo que ya marca un latido no se tocan.
  const IAS_E = ["Coo", "Claude", "Cursor", "Grok", "Charla", "Gus"];
  for (const h of hilos) {
    if (h.estado === "cerrado" || h.estado === "humano" || h.delegado || h.latido || !Array.isArray(h.msgs)) continue;
    let iE = -1, e = null;
    for (let i = h.msgs.length - 1; i >= 0; i--) { const mm = h.msgs[i]; if (mm.quien === "Humano") break;
      const x = IAS_E.includes(mm.quien) ? etiquetaDe(mm) : null; if (x && (x.toca || x.hecho)) break; if (x && x.hace) { iE = i; e = x; break; } }
    if (!e) continue;
    const tE = h.msgs[iE].t || tsMs(h.msgs[iE].ts); if (!tE || ahora - tE > 60 * MIN) continue;   // (los mensajes de h.msgs traen t, no ts)
    const pend = (e.hace.encargos || [{ ia: e.hace.ia, que: e.hace.que }]).filter((x) => x.ia !== h.msgs[iE].quien && !h.msgs.slice(iE + 1).some((mm) => mm.quien === x.ia)
      && !(h.git || []).some((b) => b.t > tE && String(b.de || "").startsWith(x.ia)));   // (contestar en el canal git también cuenta)
    if (!pend.length) continue;
    h.encargo = { ias: pend.map((x) => x.ia), por: h.msgs[iE].quien, t: tE };
    const txtE = `${pend.map((x) => `${x.ia}${x.que ? ` (${x.que})` : ""}`).join(" y ")} · encargado ${hhmm(tE)} por ${h.msgs[iE].quien}`;
    // (v684d: si ya estaba en «Trabajando», su aviso de despertar va delante y el encargo detrás: sigue diciendo «… despierto a X»)
    if (h.caja === "trabajando" && h.cajaPor) h.cajaPor = `${h.cajaPor} · ${txtE}`; else { h.caja = "trabajando"; h.cajaPor = txtE; }
  }
  // lo que la persona dio por resuelto y sin nada escrito después es un tema CERRADO también en el servidor: sin caja viva, sin
  // pregunta, sin despertar ni relanzar a nadie. Si alguien escribe después, marcaJ ya no lo da por resuelto y vuelve solo.
  for (const h of hilos) {
    const mj = marcaJ(h);
    if (h.delegado || h.sigueEn || h.estado === "cerrado" || (h.enMarcha || []).length || !["resuelto", "quitado"].includes(mj) || (mj === "quitado" && h.caja !== "toca")) continue;
    // (informe 24/11, tema zombi: lo «quitado» salía con marcaHumano:"quitado" y caja «toca». Solo «toca» se cierra: lo quitado que está en «Esperando» lo decide la página, v570)
    const v = (apJ[mj === "quitado" ? "quitados" : "cerrados"] || {})[h.tema || h.titulo], t = v && typeof v === "object" ? +v.t || 0 : +v || 0;
    h.estado = "cerrado"; h.caja = "cerrado"; h.motivo = h.cajaPor = mj === "quitado" ? "🗑 Lo quitaste tú" : "✔ Lo diste por resuelto tú"; h.resueltoJ = t; h.desde = t;
    h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.llevar = null; h.esperaA = null; h.atascado = null; h.espera = [];
    for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts) relanzar.splice(i, 1);
  }
  { const ocupados = hilos.filter((x) => (x.enMarcha || []).some((e) => (e.quien || e) === "Claude")).map((x) => x.titulo);
    for (const h of hilos) {
      const c = (L.colaHilo || {})[h.ts]; if (!c || ["cerrado", "olvidado", "frenado"].includes(h.estado) || (h.enMarcha || []).some((e) => (e.quien || e) === "Claude")) continue;
      h.enCola = { t: c.t, por: c.por, ocupados };
      h.cajaPor = c.por === "hueco"
        ? `en cola desde las ${hhmm(c.t)}: Claude se pone en cuanto acabe uno de los que trabajan${ocupados.length ? ` (${ocupados.slice(0, 2).map((t) => `«${String(t).slice(0, 40)}»`).join(", ")})` : ""}`
        : `en cola desde las ${hhmm(c.t)}: Claude ya está en este hilo y lo coge en cuanto termine lo anterior`;
      if (h.caja !== "toca") h.motivo = `⏳ ${h.cajaPor[0].toUpperCase()}${h.cajaPor.slice(1)}`;
    }
  }
  // (v555: tampoco en lo que sigue en otro hilo: la pregunta repetida se atiende en el hilo nuevo)
  const siguen = new Set(hilos.filter((h) => h.sigueEn).map((h) => h.ts));
  for (let i = relanzar.length - 1; i >= 0; i--) if (deleg[relanzar[i].hilo] || siguen.has(relanzar[i].hilo)) relanzar.splice(i, 1);
  const vivosA = hilos.filter((h) => !["cerrado", "olvidado", "frenado"].includes(h.estado));
  const candA = hilos.filter((h) => !["olvidado", "frenado"].includes(h.estado));
  const asuntos = (h) => new Set([...prsDe(h), ...(h.estado === "humano" ? h.asuntoJ || [] : [])]);
  const nombreA = (k) => (k.startsWith("j:") ? `Lo de ${k.slice(2)}` : `La #${k}`);
  const masNuevo = (o, h) => { const a = (o.ult && o.ult.t) || 0, b = (h.ult && h.ult.t) || 0; return a > b || (a === b && (o.tSlack || 0) > (h.tSlack || 0)); };
  for (const h of vivosA.filter((x) => x.estado === "humano")) {
    const ks = asuntos(h); if (!ks.size) continue;
    const otro = candA.filter((o) => o !== h && masNuevo(o, h) && [...asuntos(o)].some((k) => ks.has(k)))
      .sort((a, b) => (masNuevo(a, b) ? -1 : masNuevo(b, a) ? 1 : 0))[0];
    if (!otro) continue;
    const pr = nombreA([...ks].find((k) => asuntos(otro).has(k)));
    if (otro.estado === "cerrado") {
      h.estado = "cerrado"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.mismoAsunto = { ts: otro.ts, titulo: otro.titulo };
      h.motivo = `✔ ${pr} ya se resolvió en «${otro.titulo}» (${hhmm(otro.ult.t)}): lo que se preguntaba aquí ya no hace falta`;
      continue;
    }
    h.estado = "pausa"; h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.mismoAsunto = { ts: otro.ts, titulo: otro.titulo };
    h.motivo = `↪ ${pr} sigue en «${otro.titulo}» (${hhmm(otro.ult.t)}), que es lo más nuevo: ${String(otro.motivo || "").slice(0, 160)}`;
    (otro.tambienEn = otro.tambienEn || []).push({ ts: h.ts, titulo: h.titulo });
    if (otro.estado === "humano") otro.motivo += ` · (lo mismo te preguntaban en «${h.titulo}»)`;
  }
  for (const h of hilos) {
    if (h.estado === "humano") { if (h.caja !== "toca") { h.caja = "toca"; h.cajaPor = h.cajaPor || "depende de ti"; } }
    else if (h.caja === "toca") { h.caja = "cerrado"; h.cajaPor = h.motivo; }
  }
  // Un tema que te tocaba y tienes en pausa (apuntes.ajustes.pausas) no cuenta como «toca» ni en deTi ni en los contadores: caja y
  // estado «pausa», con los de antes en h.cajaReal / h.estadoReal (la página los usa para su línea «Está en pausa y te toca»).
  // Vuelve solo al vencer la pausa (marcaJ mira p.hasta en cada cálculo). Un mensaje nuevo no levanta la pausa.
  for (const h of hilos) {
    if (h.estado !== "humano" || h.caja !== "toca" || marcaJ(h) !== "pausa") continue;
    const p = (apJ.pausas || {})[h.tema || h.titulo];
    h.cajaReal = h.caja; h.estadoReal = h.estado; h.estado = "pausa"; h.caja = "pausa";
    h.cajaPor = h.motivo = `⏸ Lo pausaste tú${p && p.hasta ? ` hasta ${hastaCuando(+p.hasta, ahora)}` : ""}`;   // (v618: con el día si no es hoy)
    h.pideOk = null; h.opciones = []; h.despertar = []; h.nadieHace = false; h.llevar = null; h.atascado = null;
    for (let i = relanzar.length - 1; i >= 0; i--) if (relanzar[i].hilo === h.ts) relanzar.splice(i, 1);
  }
  const huellaL = (t) => { const s = textoPlano(String(t || "")).replace(/\s+/g, " "), a = s.match(/En el canal de las IAs \(([^,()]+), (\d{1,2}:\d{2})\)/i), q = s.match(/\[te toca:\s*([^\]]+)\]/i);
    return a && q ? sinTildes(`${a[1]} ${a[2]} ${q[1]}`).replace(/[^a-z0-9]+/g, " ").trim() : ""; };
  const yaLlevadoS = new Set();
  for (const hs of hilosSlack) for (const m of hs.msgs) if (ahora - tsMs(m.ts) < 14 * 3600e3 && /En el canal de las IAs/i.test(m.texto || "")) { const k = huellaL(m.texto); if (k) yaLlevadoS.add(k); }
  const porBloque = new Map();
  for (const h of hilos) {
    if (!h.llevar) continue;
    if (h.estado !== "humano" || yaLlevadoS.has(huellaL(h.llevar.texto))) { h.llevar = null; continue; }
    const k = String(h.llevar.clave || "").replace(/^llevar:[^:]+:/, "");
    if (!porBloque.has(k)) porBloque.set(k, []); porBloque.get(k).push(h);
  }
  const NO_NOMBRE = /^(?:Humano|Claude|Cursor|Coo|Grok|Slack|Jira|Hilo|Tema|Parte|Reunión|Chat|Correo|OCA)$/i;
  const fichas = (txt) => new Set([...String(txt || "").replace(/[*_`]/g, "").matchAll(/\b[A-Z][A-Z0-9]+-\d+\b|#\d{4,5}\b|\b[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{3,}\b/g)]
    .map((x) => x[0]).filter((w) => !NO_NOMBRE.test(w)));
  for (const hs of porBloque.values()) {
    if (hs.length < 2) continue;
    const enPreg = fichas(hs[0].llevar.texto.split("\n").slice(1).join(" "));
    const nombra = (h) => [...fichas(h.titulo)].filter((w) => enPreg.has(w)).length;
    const gana = hs.slice().sort((a, b) => (nombra(b) - nombra(a)) || ((b.tSlack || 0) - (a.tSlack || 0)))[0];
    for (const h of hs) if (h !== gana) h.llevar = null;
  }
  // v540: de los hilos viejos (36 h a 14 días) solo se enseña lo que sigue abierto
  // (informe del 23/11, bug 14: menos lo que Humano ha fijado con 📌, que se sigue viendo, cerrado y sin despertar a nadie, hasta que lo quite)
  { const fijadosJ = new Set((Array.isArray(apJ.fijados) ? apJ.fijados : []).map((k) => limpiaTitulo(k)));
    for (let i = hilos.length - 1; i >= 0; i--) if (hilos[i].viejo && hilos[i].caja === "cerrado" && (!fijadosJ.has(limpiaTitulo(hilos[i].tema || hilos[i].titulo)) || ["resuelto", "quitado"].includes(marcaJ(hilos[i])))) hilos.splice(i, 1); }   // (24/11: un fijado que Humano ha cerrado o quitado se va)
  for (const h of hilos) {
    if (h.estado !== "humano") continue;
    const mot = String(h.motivo || ""), ult = h.ult || {};
    let x = null;
    if (h.respuestaDe && h.respuestaDe.dm) x = { posible: true, canal: "slack", a: h.respuestaDe.quien, de: h.respuestaDe.t, dm: h.respuestaDe.dm };
    else if (/^💬 .+? te contestó por privado/.test(mot)) { const a = mot.match(/^💬 (.+?) te contestó por privado/)[1]; x = { posible: true, canal: "slack", a, de: ult.t || 0, persona: a }; }
    else { const r = mot.match(/^💬 (.+?) te ha escrito \(lo trae (Charla|Gus)\)/);
      if (r) x = { posible: false, canal: r[2] === "Gus" ? "correo" : "google-chat", a: r[1], de: ult.t || 0,
        motivo: `La oficina no puede escribir por ${r[2] === "Gus" ? "correo" : "Google Chat"}: ${r[2]} solo envía cuando ${COORDV.visible("Coo")} se lo pide. Copia el texto y mándaselo tú.` }; }
    if (!x) continue;
    const ya = (L.estoyEnEllo || {})[`${h.ts}|${sinTildes(x.a)}|${x.de}`];
    h.estoyEnEllo = { ...x, texto: TEXTO_EN_ELLO, yaEnviado: ya ? { t: ya.t } : null };
  }
  const resueltos = apJ.cerrados || {};
  for (const h of hilos) { const mj = marcaJ(h); if (mj) h.marcaHumano = mj; }   // v585: resuelto, quitado y pausa se respetan en DUENOS
  // v591: tema retenido (~/.canal-logs/retenidos.txt): nadie lo despierta y sale en «Te toca» con el motivo; si después escribe una persona, se dice aquí
  for (let i = relanzar.length - 1; i >= 0; i--) if (retenidos.has(relanzar[i].hilo)) relanzar.splice(i, 1);
  for (const h of hilos) {
    const r = retenidos.get(h.ts); if (!r || ["resuelto", "quitado"].includes(h.marcaHumano)) continue;
    const q = h.ult && h.ult.quien, persona = !!q && q !== "?" && ![...IAS, "Grok", "Humano", "Sistema", "Charla", "Gus", "canal", "la oficina"].includes(q), nueva = persona && r.t && h.ult.t > r.t;
    // v618: un tema retenido por una IA o por el jefe NO te
    // toca, salvo que la retención diga expresamente que la decisión es tuya (RETENIDO_TUYO); entonces sí, con ese texto. La línea de
    // retenidos.txt no se toca: sigue sin despertar a nadie.
    const tuyoR = RETENIDO_TUYO.test(String(r.motivo || ""));
    h.retenido = { motivo: r.motivo, tuyo: tuyoR, ...(nueva ? { respuesta: { quien: q, t: h.ult.t } } : {}) };
    h.espera = []; h.despertar = []; h.nadieHace = false; h.despertando = false; h.esperaPerdida = false; h.atascado = null; h.llevar = null; h.pideOk = null; h.opciones = [];
    if (tuyoR) { h.estado = "humano"; h.motivo = `✋ espera a Humano: ${r.motivo}${nueva ? ` · ${q} ha contestado a las ${hhmm(h.ult.t)}` : ""}`; h.caja = "toca"; h.teToca = String(r.motivo).trim(); }
    else { h.estado = "pausa"; h.motivo = `✋ retenido (aún no te toca): ${r.motivo}${nueva ? ` · ${q} ha contestado a las ${hhmm(h.ult.t)}` : ""}`; h.caja = "esperando"; delete h.teToca; }
    h.cajaPor = h.motivo;
  }
  for (const h of hilos) if (h.grokCaducada && h.estado !== "humano") delete h.grokCaducada;   // v586: relevado, resuelto, pausa…
  for (const h of hilos) if (h.avisoGrok && (h.delegado || h.estado === "cerrado" || marcaJ(h))) delete h.avisoGrok;
  // v618 (punto 4): lo que te toca sale en «Te toca» con QUÉ se te pide, en una frase (h.teToca): la pregunta o la tarea, la decisión
  // del canal git, lo que dice la retención (si es tuya) o, si no hay otra cosa, el motivo sin el emoji delante
  for (const h of hilos) {
    if (h.estado !== "humano") { delete h.teToca; continue; }
    const P = h.pideOk, A = h.ahora;
    const f = h.teToca || (P && P.manual && (P.manual.titulo || P.manual.que)) || (P && P.pregunta)
      || (A && A.ops && A.ops.length ? `Elegir: ${A.ops.filter((o) => !o.seguridad).map((o) => `(${o.l}) ${o.t}`).join(" · ")}` : "")
      || String(h.motivo || "").replace(/^[^\p{L}\d¿«]+/u, "").replace(/^(?:espera a Humano|te toca)\s*:\s*/i, "");
    h.teToca = llanoS(String(f || "")).replace(/\s+/g, " ").trim().slice(0, 200);
  }
  const noResuelto = (h) => !(resueltos[h.tema || h.titulo] && ((h.ult && h.ult.t) || 0) <= resueltos[h.tema || h.titulo] + 60e3);
  agrupaRespuestas(hilos, noResuelto);   // v797 #24: una entrada por persona y como mucho 3 personas con «¿Le contesto a…?»
  const deTi = hilos.filter((h) => h.estado === "humano" && noResuelto(h)).map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, quien: h.ult.quien, texto: h.retenido ? h.motivo : h.ult.texto, url: h.url, t: h.desde, cruzado: h.cruzado, opciones: h.opciones, pideOk: h.pideOk, teToca: h.teToca || "", ...(h.teTocaGrupo ? { teTocaGrupo: h.teTocaGrupo } : {}), ...(h.retenido ? { retenido: h.retenido } : {}) }))
    .concat(sueltas.map((x) => ({ tipo: "timbre", titulo: "Decisión del canal git (sin tema: ábrela)", quien: "canal", texto: x.texto, url: x.url, t: x.t, cruzado: [], opciones: [] })));
  const trabajandoAhora = [...new Set(hilos.flatMap((h) => (h.trabajan || []).map((x) => x.ia)))];   // v723: la misma fuente para el menú
  // v804: la caja única decide; lo que no es «toca» sale de «Te toca» y pierde pregunta y botones («Va junto con…»)
  const salida = { hilos, monis, deTi, frenosHora: L.lanz.length, relanzar, trabajandoAhora };
  try { CAJA.aplica(salida, { resuelto: (h) => !noResuelto(h) }); } catch (e) {}
  return salida;
}

// ---------- historial de la semana (v30): temas nuevos y mensajes por persona, los últimos 7 días ----------
// Solo lectura de #canal-humano; va por libre cada 30 min y reutiliza la caché de respuestas de los hilos.
let semana = null, semanaEnCurso = false, semanaT = 0;
const diaDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
async function leerSemana() {
  // v56: 14 días (esta semana y la anterior, para comparar)
  const ini = new Date(); ini.setHours(0, 0, 0, 0); ini.setDate(ini.getDate() - 13);
  const dias = {};
  for (let i = 0; i < 14; i++) { const d = new Date(ini); d.setDate(ini.getDate() + i); dias[diaDe(d)] = { temas: 0, msgs: { Humano: 0, Coo: 0, Claude: 0, Cursor: 0 } }; }
  let cursor = "", raices = [];
  for (let pag = 0; pag < 5; pag++) {
    const h = await slack("conversations.history", { channel: CH, limit: 200, oldest: (ini.getTime() / 1000).toFixed(6), ...(cursor ? { cursor } : {}) });
    raices.push(...(h.messages || []).filter(esRaiz));
    cursor = h.response_metadata && h.response_metadata.next_cursor; if (!cursor) break;
  }
  // v169: las raíces de los 14 días, para saber desde cuándo dura cada tema (hilos[].temaDesde)
  raicesSemana = raices.map((r) => ({ ts: r.ts, texto: String(r.text || "").slice(0, 600) }));
  for (const d of Object.values(dias)) { d.horas = Array(24).fill(0); d.porTema = {}; d.jIni = null; d.jFin = null; }
  const temaDeHilo = {};
  for (const r of raices) {
    const tit = tituloHilo(r.text || ""), tema = temaDe(tit, textoPlano(r.text || ""));
    temaDeHilo[r.ts] = tema;
    const dr = dias[diaDe(tsMs(r.ts))]; if (dr) dr.temas++;
    let msgs = [r];
    if (r.reply_count) {
      const c = cacheReplies.get(r.ts);
      if (c && c.latest === r.latest_reply) msgs = c.msgs;
      else {
        await new Promise((ok) => setTimeout(ok, 250));   // v63: sin prisas, para no chocar con el límite de Slack
        const rep = await repliesTodas(r.ts);
        msgs = (rep.messages || []).filter((m) => !m.subtype || m.subtype === "bot_message" || m.subtype === "thread_broadcast");
        cacheReplies.set(r.ts, { latest: r.latest_reply, msgs, visto: Date.now() });
      }
    }
    let antes = null, prev = null;
    for (const m of msgs) {
      const t = tsMs(m.ts), d = dias[diaDe(t)], q = quien(m);
      // v72: tiempos de respuesta (IA tras un mensaje tuyo; tú tras uno de una IA) y quién menciona a quién
      if (d && prev && prev.q !== q && t - prev.t < 12 * 3600e3) {
        const min = Math.round((t - prev.t) / 6000) / 10;
        if (prev.q === "Humano" && IAS.includes(q)) (d.respIA = d.respIA || []).length < 300 && d.respIA.push(min);
        if (IAS.includes(prev.q) && q === "Humano") (d.respTu = d.respTu || []).length < 300 && d.respTu.push(min);
      }
      if (d && (q === "Humano" || IAS.includes(q))) {
        const a = new Set([...menciones(m.text), ...[...COORDV.aCoo(m.text || "").matchAll(/@(Coo|Claude|Cursor|Humano)\b/gi)].map((x) => x[1][0].toUpperCase() + x[1].slice(1).toLowerCase())]);
        for (const to of a) if (to !== q && (to === "Humano" || IAS.includes(to))) { d.menc = d.menc || {}; d.menc[q + ">" + to] = (d.menc[q + ">" + to] || 0) + 1; }
      }
      if (q === "Humano" || IAS.includes(q)) prev = { q, t };
      if (!d) { antes = q; continue; }
      if (q in d.msgs) d.msgs[q]++;
      const h = new Date(t).getHours(); d.horas[h]++;
      const pt = d.porTema[temaDeHilo[r.ts]] = d.porTema[temaDeHilo[r.ts]] || { msgs: 0, vueltas: 0, lanz: 0 };
      pt.msgs++; if (antes && antes !== q) pt.vueltas++; antes = q;
      if (q === "Humano") { const hf = h + new Date(t).getMinutes() / 60; d.jIni = d.jIni === null ? hf : Math.min(d.jIni, hf); d.jFin = d.jFin === null ? hf : Math.max(d.jFin, hf); }
    }
  }
  for (const d of Object.values(dias)) { d.lanz = {}; d.frenos = 0; }
  for (const l of lineas(path.join(HOME, ".canal-lanzamientos.log"), 20000)) {
    const [s, q, hilo] = l.split(/\s+/), t = +s * 1000, d = dias[diaDe(t)]; if (!d || !q) continue;
    d.lanz[q] = (d.lanz[q] || 0) + 1;
    const tema = temaDeHilo[hilo]; if (tema) { const pt = d.porTema[tema] = d.porTema[tema] || { msgs: 0, vueltas: 0, lanz: 0 }; pt.lanz++; }
  }
  for (const l of lineas(path.join(LOGS, "freno.log"), 5000)) { const m = l.match(/^(\S+) FRENO/); if (m) { const d = dias[diaDe(ms(m[1]))]; if (d) d.frenos++; } }
  return Object.entries(dias).map(([dia, v]) => ({ dia, ...v }));
}
// ---------- historial (v42): un resumen por día que se guarda y crece (para rachas y logros) ----------
const HISTORIAL = path.join(HOME, ".oficina", "historial.json");
// v63: si el fichero existe pero no se puede leer, se guarda una copia y NO se sobrescribe (se perdería la historia)
let historialRoto = false;
let historial = (() => {
  if (!fs.existsSync(HISTORIAL)) return {};
  try { return JSON.parse(fs.readFileSync(HISTORIAL, "utf8")); }
  catch (e) { historialRoto = true; try { fs.copyFileSync(HISTORIAL, HISTORIAL + ".roto-" + Date.now()); } catch (e2) {} errores.historial = "historial.json ilegible: no se sobrescribe (copia .roto guardada)"; return {}; }
})();
function guardaHistorial() {
  if (historialRoto) return;
  try {
    const dias = Object.keys(historial).sort(); for (const d of dias.slice(0, Math.max(0, dias.length - 400))) delete historial[d];
    fs.mkdirSync(path.dirname(HISTORIAL), { recursive: true }); fs.writeFileSync(HISTORIAL + ".tmp", JSON.stringify(historial)); fs.renameSync(HISTORIAL + ".tmp", HISTORIAL);
  } catch (e) { errores.historial = limpiaErr(e.message); }
}
function historialDeSemana(sem) {
  for (const d of sem) historial[d.dia] = { ...(historial[d.dia] || {}), temas: d.temas, msgs: d.msgs, horas: d.horas, porTema: d.porTema, lanz: d.lanz, frenos: d.frenos, jIni: d.jIni, jFin: d.jFin,
    respIA: d.respIA || [], respTu: d.respTu || [], menc: d.menc || {} };
  guardaHistorial();
}
// lo de hoy que solo se ve en directo: cuántos temas se cerraron y cuántas cosas te esperaban al final del día
let ultHoyGuardado = 0;
function historialDeHoy(a) {
  const hoy = diaDe(Date.now()), ini = new Date(); ini.setHours(0, 0, 0, 0);
  const h = historial[hoy] = historial[hoy] || {};
  h.cerrados = a.hilos.filter((x) => x.estado === "cerrado" && x.desde >= ini.getTime()).length;
  h.esperaFin = a.hilos.filter((x) => x.estado === "humano").length + a.deTi.filter((d) => d.tipo !== "hilo").length;
  h.esperaMax = Math.max(h.esperaMax || 0, h.esperaFin);
  if (Date.now() - ultHoyGuardado > 5 * MIN) { ultHoyGuardado = Date.now(); guardaHistorial(); }
}
function quizaSemana() {
  if (semanaEnCurso || Date.now() - semanaT < 30 * MIN) return;
  semanaEnCurso = true;
  leerSemana().then((x) => { semana = x; semanaT = Date.now(); delete errores.semana; historialDeSemana(x); if (estado.listo) { estado.semana = semana; estado.historial = historial; } })
    .catch((e) => { errores.semana = limpiaErr(e.message); semanaT = Date.now() - 25 * MIN; })   // reintenta en 5 min
    .finally(() => { semanaEnCurso = false; });
}

const CONSUMO_F = path.join(HOME, ".oficina", "consumo.json");
let consumo = (() => { try { return JSON.parse(fs.readFileSync(CONSUMO_F, "utf8")); } catch (e) { return { archivos: {}, dias: {} }; } })();
if (!consumo.v || consumo.v < 4) consumo = { v: 4, archivos: {}, dias: {}, ses: {} };
let consumoEnCurso = false, consumoT = 0, vistosMsg = new Set();
// el repo de tu empresa (canalGit.repoUrl y la carpeta de canalGit.repoLocal de config.local.json), tal como Claude nombra su carpeta de proyectos
const REPO_EMPRESA_RE = (() => { const C = require(path.join(__dirname, "..", "herramientas", "config.js")), aDir = (x) => String(x || "").replace(/[^A-Za-z0-9]/g, "-");
  const n = [path.basename(String(CONF.canalGit.repoUrl || "").replace(/\.git$/i, "").replace(/[\/\\]+$/, "")), path.basename(String(CONF.canalGit.repoLocal || "").replace(/[\/\\]+$/, ""))]
    .filter((x) => x && x.length > 2).map((x) => C.reTexto(aDir(x)));
  return n.length ? new RegExp(`(^|-)(${[...new Set(n)].join("|")})(-|$)`, "i") : /(?!)/; })();
const esCanal = (dir) => REPO_EMPRESA_RE.test(dir) || /wt-canal|wt-[\w-]+-claude$/i.test(dir);
const esTrabajo = (dir) => REPO_EMPRESA_RE.test(dir) || /--claude-relevo(--claude-worktrees-[\w-]+)?$|wt-canal|wt-[\w-]+-claude$/i.test(dir) || dir.toLowerCase().startsWith(CONF.edificio.proyectoClaude.toLowerCase());
async function leerConsumo({ base = path.join(HOME, ".claude", "projects"), fichero = CONSUMO_F } = {}) {
  const limite = Date.now() - 9 * 86400e3;
  let dirs = []; try { dirs = fs.readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory() && esTrabajo(d.name)).map((d) => d.name); } catch (e) { return; }
  for (const dir of dirs) {
    let fs_ = []; try { fs_ = fs.readdirSync(path.join(base, dir)).filter((f) => f.endsWith(".jsonl")); } catch (e) { continue; }
    for (const f of fs_) {
      const ruta = path.join(base, dir, f); let st; try { st = fs.statSync(ruta); } catch (e) { continue; }
      if (st.mtimeMs < limite) continue;
      const prev = consumo.archivos[ruta] || { off: 0 }; let off = st.size < prev.off ? 0 : prev.off;
      if (st.size === off) continue;
      // se lee por trozos desde la última posición; la línea a medias se deja para la próxima vez
      const fd = fs.openSync(ruta, "r"); let resto = "";
      try {
        const buf = Buffer.alloc(4 * 1024 * 1024);
        while (off < st.size) {
          const n = fs.readSync(fd, buf, 0, Math.min(buf.length, st.size - off), off); if (!n) break;
          const txt = resto + buf.toString("utf8", 0, n); const corte = txt.lastIndexOf("\n");
          const lineas = corte >= 0 ? txt.slice(0, corte).split("\n") : []; resto = corte >= 0 ? txt.slice(corte + 1) : txt;
          off += n;
          for (const l of lineas) {
            if (l.indexOf('"usage"') < 0) continue;
            let j; try { j = JSON.parse(l); } catch (e) { continue; }
            const m = j.message; if (!m || !m.usage || !m.id || vistosMsg.has(m.id)) continue;
            vistosMsg.add(m.id); if (vistosMsg.size > 50000) vistosMsg = new Set();
            const t = Date.parse(j.timestamp || ""); if (!t || t < limite) continue;
            const u = m.usage, d = consumo.dias[diaDe(t)] = consumo.dias[diaDe(t)] || { canal: { nuevos: 0, cache: 0, msgs: 0 }, tu: { nuevos: 0, cache: 0, msgs: 0 } };
            const lado = esCanal(dir) ? d.canal : d.tu;
            lado.nuevos += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
            lado.cache += u.cache_read_input_tokens || 0; lado.msgs++;
            // v91: desglose por sesión (el nombre del fichero es el id de la sesión)
            const sid = f.slice(0, -6), dk = diaDe(t), sd = (consumo.ses[dk] = consumo.ses[dk] || {});
            const x = (sd[sid] = sd[sid] || { dir, inp: 0, cw: 0, cr: 0, out: 0, n: 0, ini: t, fin: t, mod: "" });
            x.inp += u.input_tokens || 0; x.cw += u.cache_creation_input_tokens || 0; x.cr += u.cache_read_input_tokens || 0;
            x.out += u.output_tokens || 0; x.n++; if (t < x.ini) x.ini = t; if (t > x.fin) x.fin = t;
            if (m.model && m.model !== "<synthetic>") x.mod = m.model;
            if (j.entrypoint) x.ep = j.entrypoint;
          }
          await new Promise((ok) => setImmediate(ok));   // no bloquear el servidor con ficheros grandes
        }
        off -= Buffer.byteLength(resto, "utf8");
      } finally { fs.closeSync(fd); }
      consumo.archivos[ruta] = { off };
    }
  }
  // limpieza: fuera días de más de 30 días y ficheros que ya no existen
  for (const k of Object.keys(consumo.dias)) if (Date.parse(k) < Date.now() - 30 * 86400e3) delete consumo.dias[k];
  for (const k of Object.keys(consumo.ses || {})) if (Date.parse(k) < Date.now() - 8 * 86400e3) delete consumo.ses[k];
  for (const k of Object.keys(consumo.archivos)) if (!(await fs.promises.access(k).then(() => true, () => false))) delete consumo.archivos[k];   // v640: sin existsSync
  // v640 (25/11 16:35: «writeFileSync consumo.json.tmp tardó 4.8 s»): en asíncrono, entero o nada (escribeEntero, la de escribeSinBloquear)
  if (!escribiendoSB.has(fichero)) { escribiendoSB.add(fichero); try { await escribeEntero(fichero, JSON.stringify(consumo)); } finally { escribiendoSB.delete(fichero); } }
}
// v640 (25/11 11:09: «readFileSync CCANAL00001-….reglas tardó 2.5 s»: aun cada 5 min, leía SÍNCRONO un fichero por hilo de
// sesiones-slack/). Con `calculaAsync` (la vuelta), solo la primera vez se calcula en el momento; luego se da el último y el nuevo
// se calcula en asíncrono (gastoSesionesAsync: sin ninguna lectura síncrona). Sin él (las pruebas de v514), como antes.
let gastoCache = { t: 0, v: null, enCurso: false };
function gastoSesionesCada(ahora = Date.now(), calcula = gastoSesiones, calculaAsync = null) {
  if (gastoCache.v && ahora - gastoCache.t <= 5 * MIN) return gastoCache.v;
  if (!gastoCache.v || !calculaAsync) { gastoCache = { t: ahora, v: calcula(), enCurso: false }; return gastoCache.v; }
  if (!gastoCache.enCurso) { gastoCache.enCurso = true; const c = gastoCache;
    Promise.resolve().then(calculaAsync).then((v) => { if (v) Object.assign(c, { t: ahora, v }); }, () => { c.t = ahora; }).finally(() => { c.enCurso = false; }); }
  return gastoCache.v;
}
// v514: un canal git solo se da por caído si lleva más de 5 min sin leerse bien (o, sin ninguna lectura buena, 5 min desde arrancar)
const gitBienT = {};
const avisoGit = (bienT, ahora = Date.now(), desde = 0) => ahora - (bienT || desde || 0) > 5 * MIN;
// (v640: solo los ficheros con nombre de hilo: los «.reglas» no son sesiones y antes se leían para nada)
const SES_HILO = /^([A-Z0-9]+)-(\d+\.\d+)$/;
function mapaSesiones(mapa, ficheros, lineasLog) {
  for (const [f, txt] of ficheros) { const sid = String(txt || "").trim(), m = f.match(SES_HILO); if (sid && m) mapa[sid] = { canal: m[1], hilo: m[2] }; }
  for (const l of lineasLog) {
    const m = l.match(/hilo ([\d.]+) .*?(?:--session-id|--resume|vieja=)\s*([0-9a-f-]{36})/); if (m && !mapa[m[2]]) mapa[m[2]] = { canal: CH, hilo: m[1] };
  }
  return mapa;
}
// v640: lo mismo que gastoSesiones, leyendo todo en asíncrono (fs.promises y lineasAsync)
async function gastoSesionesAsync(logs = LOGS) {
  const SD = path.join(logs, "sesiones-slack"), P = fs.promises;
  const nombres = (await P.readdir(SD).catch(() => [])).filter((f) => SES_HILO.test(f));
  const ficheros = await Promise.all(nombres.map(async (f) => [f, await P.readFile(path.join(SD, f), "utf8").catch(() => "")]));
  return gastoSesiones(logs, mapaSesiones({}, ficheros, await lineasAsync(path.join(logs, "sesiones-slack.log"), 5000)));
}
function gastoSesiones(logs = LOGS, mapaHecho = null) {
  const SD = path.join(logs, "sesiones-slack");
  const mapa = mapaHecho || mapaSesiones({}, (() => { const o = []; try { for (const f of fs.readdirSync(SD)) { if (!SES_HILO.test(f)) continue; try { o.push([f, fs.readFileSync(path.join(SD, f), "utf8")]); } catch (e) {} } } catch (e) {} return o; })(),
    lineas(path.join(logs, "sesiones-slack.log"), 5000));
  const equiv = (x) => x.inp + 1.25 * x.cw + 0.1 * x.cr + 5 * x.out;
  const hoyK = diaDe(Date.now()), dias = Object.keys(consumo.ses || {}).filter((k) => Date.parse(k) >= Date.now() - 7 * 86400e3);
  const junta = (ks) => { const r = {};
    for (const k of ks) for (const [sid, x] of Object.entries((consumo.ses || {})[k] || {})) {
      if (!esTrabajo(x.dir || "")) continue;   // v166: por si acaso, nada de fuera de la lista blanca
      const y = (r[sid] = r[sid] || { sid, dir: x.dir, inp: 0, cw: 0, cr: 0, out: 0, n: 0, ini: x.ini, fin: x.fin, mod: x.mod, ep: x.ep });
      y.inp += x.inp; y.cw += x.cw; y.cr += x.cr; y.out += x.out; y.n += x.n; y.ini = Math.min(y.ini, x.ini); y.fin = Math.max(y.fin, x.fin); if (x.mod) y.mod = x.mod; }
    const lista = Object.values(r).map((y) => { const sl = mapa[y.sid];
      return { ...y, equiv: Math.round(equiv(y)), ctx: y.n ? Math.round((y.inp + y.cw + y.cr) / y.n) : 0,
        tipo: sl ? "slack" : esCanal(y.dir) && y.ep !== "claude-desktop" ? "canal" : "tu", hilo: sl ? sl.hilo : null,
        nombre: y.dir.replace(/^C--Users-[^-]+-/, "").replace(/^AppData-Local-Claude-Data-.*scratch-.*$/, "chat sin carpeta").replace(/^[A-Z]--/, "").replace(/-/g, " ") }; });
    const total = lista.reduce((a, b) => a + b.equiv, 0), porTipo = { slack: 0, canal: 0, tu: 0 };
    for (const y of lista) porTipo[y.tipo] += y.equiv;
    return { total, porTipo, top: lista.sort((a, b) => b.equiv - a.equiv).slice(0, 12) }; };
  return { hoy: junta([hoyK]), semana: junta(dias) };
}
function quizaConsumo() {
  if (consumoEnCurso || Date.now() - consumoT < 5 * MIN) return;
  consumoEnCurso = true;
  leerConsumo().then(() => { consumoT = Date.now(); delete errores.consumo; if (estado.listo) estado.consumo = consumo.dias; })
    .catch((e) => { errores.consumo = limpiaErr(e.message); consumoT = Date.now(); }).finally(() => { consumoEnCurso = false; });
}

// ---------- bucle ----------
let estado = { listo: false };
let ultimo = { slack: [], cursor: null, git: [], procesos: null };
let vuelta = 0, gitEnCurso = false;
let gitListo = false; const arranque = Date.now();
const tArranque = {};
const canalDia = { dia: "", shas: "", cuenta: null, entre: null, enCurso: false };
const IAS_C = ["Coo", "Claude", "Cursor"];
const iaDe = (s) => { const m = String(s || "").match(/\b(Coo|Claude|Cursor)\b/i); return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : ""; };
async function cuentaCanalDia(ejecuta = run, repo = REPO, canales = CANALES, ahora = Date.now()) {
  const d = new Date(ahora); d.setHours(0, 0, 0, 0);
  const r = {}, bloques = [];
  for (const c of canales) {
    const g = await ejecuta("git", ["-C", repo, "log", "--reverse", "--since=" + d.toISOString(), "-p", "--format=@@C %H %ct", "refs/remotes/origin/" + c.rama, "--", c.fichero], { timeout: 60e3 });
    if (!g.ok) return null;
    for (const parte of String(g.out).split(/^@@C /m).slice(1)) {
      const [sha, ct] = parte.split("\n")[0].split(" ");
      const add = parte.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)).join("\n");
      for (const b of canal.leer(add)) {
        const de = IAS_C.includes(b.de) ? b.de : iaDe(b.tit);
        if (!IAS_C.includes(de)) continue;
        r[de] = (r[de] || 0) + 1;
        bloques.push({ canal: c.nombre, sha: String(sha || "").slice(0, 10), t: +ct * 1000, de, id: b.id || "", tit: String(b.tit || "").slice(0, 160),
          pide: [...new Set((b.pideIA || []).map((x) => iaDe(typeof x === "string" ? x : x.ia || x.quien || "")))].filter((x) => x && x !== de),
          etiquetas: b.etiquetas || [], txt: [b.tit, String(b.cuerpo || "").slice(0, 2000), b.respondeA].join("\n"),
          respondeA: String(b.respondeA || ""), ...(b.retenido ? { retenido: true } : {}) });   // v401
      }
    }
  }
  const actuales = [];
  for (const c of canales) {
    const cur = await ejecuta("git", ["-C", repo, "show", `refs/remotes/origin/${c.rama}:${c.fichero}`], { timeout: 60e3 });
    if (!cur || !cur.ok) continue;
    actuales.push({ canal: c.nombre, todos: canal.leerLista(canal.partir(String(cur.out || "").replace(/\r/g, "")).slice(-150))
      .map((x) => ({ id: x.id, tit: String(x.tit || "").slice(0, 160), faltan: x.faltan, retenido: x.retenido || null })) });
  }
  return { cuenta: r, entre: vivasEntre(entreIAs(bloques, ahora), actuales) };
}
const NO_TEMA = /^(COO|CLAUDE|CURSOR|GROK|CRIBA|OCA|SLACK|CANAL|CRUCE|ACUSE|COORD|COORDINACION|RESPUESTA|ENCARGO|VOTO|VOTOS|FINAL|START|NOTA|HUMANO|INFO|PARA|FASE|PARTE|\d+)$/;
function temasDe(b) {
  const s = new Set(), pon = (p) => { p = String(p || "").toUpperCase(); if (p.length >= 4 && !NO_TEMA.test(p)) s.add(p); };
  for (const e of b.etiquetas || []) { pon(e); String(e).split(/[^A-Za-z0-9-]+/).forEach(pon); }
  for (const m of String(b.tit + " " + b.id).matchAll(/\b[A-Z][A-Z0-9]+-\d+\b/g)) pon(m[0]);
  String(b.id || "").split("-").forEach(pon);
  for (const m of String(b.tit || "").matchAll(/\[([^\]]+)\]/g)) m[1].split(/[^A-Za-z0-9-]+/).forEach(pon);
  return s;
}
// v597: y la ventana de 2 h de entreIAs se reaplica aquí (entreIAs solo corre cuando cambia un canal; esto, en cada vuelta).
function vivasEntre(entre, git, ahora = Date.now()) {
  if (!entre || !Array.isArray(entre.pendientes)) return entre;
  const todos = (git || []).flatMap((g) => (g.todos || []).map((b) => ({ ...b, canal: g.canal })));
  const pendientes = entre.pendientes.filter((p) => {
    const b = todos.find((x) => x.canal === p.canal && ((p.id && x.id === p.id) || x.tit === p.tit));
    return !b || (!b.retenido && (b.faltan || []).includes(p.a) && ahora - p.t < 2 * 3600e3);   // (si es más viejo que los que lee la oficina, como antes)
  });
  return { ...entre, pendientes };
}
function entreIAs(bloques, ahora = Date.now()) {
  const dir = {}, pend = [];
  bloques.sort((a, b) => a.t - b.t);
  for (const b of bloques) b.temas = temasDe(b);
  for (const [i, b] of bloques.entries()) for (const a of b.pide) {
    const k = `${b.de}>${a}`; const x = (dir[k] = dir[k] || { de: b.de, a, n: 0, ok: 0, lat: [] }); x.n++;
    const r = bloques.slice(i + 1).find((y) => y.de === a && y.t - b.t < 4 * 3600e3 && (
      [...b.temas].some((t) => y.temas.has(t) || String(y.tit).toUpperCase().includes(t))
      || (b.id.length > 2 && y.txt.includes(b.id)) || (b.sha && y.txt.includes(b.sha))
      || String(b.respondeA || "").split(/\s*[,;]\s*/).filter((k) => k.length >= 4).some((k) => canal.citaId(y.respondeA || "", k))   // v401: misma cadena
      || (y.t - b.t < 30 * MIN && new RegExp(`respuesta a ${b.de}\\b`, "i").test(y.tit))));
    if (r) { x.ok++; x.lat.push(r.t - b.t); }
    else if (ahora - b.t < 2 * 3600e3 && !b.retenido) pend.push({ de: b.de, a, tit: b.tit, t: b.t, canal: b.canal, id: b.id });
  }
  const matriz = Object.values(dir).map(({ lat, ...x }) => { lat.sort((p, q) => p - q); return { ...x, mediana: lat.length ? Math.round(lat[Math.floor(lat.length / 2)] / MIN) : null }; })
    .sort((p, q) => q.n - p.n);
  return { matriz, pendientes: pend.sort((p, q) => p.t - q.t), t: ahora };
}
const canalHoy = (g, ahora = Date.now()) => { const d = new Date(ahora); d.setHours(0, 0, 0, 0); const r = {};
  for (const c of g || []) for (const b of c.todos || c.bloques || []) if (b.t >= d.getTime() && ["Coo", "Claude", "Cursor"].includes(b.de)) r[b.de] = (r[b.de] || 0) + 1;
  return r; };
const sinTodos = (g) => (g || []).map(({ todos, ...r }) => ({ ...r, bloques: r.bloques.map(({ cuerpo, ...b }) => b) }));
// v56: la línea de tiempo de hoy (desde ini, ms): cada mensaje con su hora, quién, de qué tema y el principio del texto.
// v799 (un mensaje salía en otro tema por una palabra de su texto): el tema de cada línea es el del hilo (hilos[].tema, el de la sala); el clasificador, solo si no lo hay
function lineaDeHoy(slack, hilos, ini) {
  const temaHilo = new Map((hilos || []).map((x) => [x.ts, x.tema])), linea = [];
  for (const h of slack || []) {
    const raiz = h.msgs[0] || {}, tit = tituloHilo(raiz.texto || ""), tema = temaHilo.get(h.ts) || temaDe(tit, textoPlano(raiz.texto || ""));
    for (const m of h.msgs) { const t = tsMs(m.ts); if (t >= ini && m.quien !== "Sistema") linea.push({ t, quien: m.quien, tema, hilo: h.ts, texto: textoPlano(m.texto).replace(/\s+/g, " ").slice(0, 90) }); }
  }
  linea.sort((x, y) => x.t - y.t); return linea.slice(-600);
}
async function refrescar() {
  await null;
  vuelta++;
  // v565: cada fuente, de una en una y con su tope de espera (leeFuente); al arrancar (sin datos de antes) se espera lo que tarde
  const tope = (n) => (estado.listo && !estado.heredado ? ESPERA_FUENTE[n] : 0);   // (v566: con el estado heredado de un estreno, como al arrancar)
  const tareas = [
    leeFuente("slack", leerSlack, (x) => { ultimo.slack = x; delete errores.slack; tArranque.slack = tArranque.slack || Date.now(); }, (e) => { errores.slack = limpiaErr(e.message); }, tope("slack")),
  ];
  // v63: si una fuente falla, no se sigue enseñando su último dato como si fuera de ahora
  // v244: los procesos solo cuando hacen falta (ver hacenFaltaProcesos)
  if (hacenFaltaProcesos(Date.now() - ultimaVista < 3 * MIN, conTurno(), (estado.relanzar || []).length > 0, Date.now() - procesosT))
    tareas.push(leeFuente("procesos", leerProcesos, (x) => { ultimo.procesos = x; procesosT = Date.now(); delete errores.procesos; }, (e) => { errores.procesos = limpiaErr(e.message); ultimo.procesos = null; }, tope("procesos")));
  // con cursor-apagado ni se lee, ni se apunta como lectura (rendimiento.fuentes), ni cuenta como fallo
  if (vuelta % 2 === 1 && !cursorApagado(undefined, true)) tareas.push(leeFuente("cursor", leerCursor, (x) => trasCursor(x, null), (e) => trasCursor(null, e), tope("cursor")));
  if ((vuelta % 4 === 1 || gitYa || enMovimiento()) && !gitEnCurso) {
    gitYa = false; gitEnCurso = true;
    leerGit().then((x) => { ultimo.git = x; gitListo = true; delete errores.git; tArranque.git = tArranque.git || Date.now(); if (estado.listo && !estado.heredado) estado.git = sinTodos(x); else setTimeout(() => { tic(true).catch(() => {}); }, 0); }).catch((e) => { errores.git = limpiaErr(e.message); })
      .finally(() => { gitEnCurso = false; });
  }
  rend.fase = "leer Slack y procesos";   // v503
  await Promise.all(tareas);
  rend.fase = "semana y consumo"; quizaSemana(); quizaConsumo();
  if (!gitListo && Date.now() - arranque < 90e3) return;
  if (!gitListo && !errores.git) errores.git = "aún sin leer (el equipo va lento): lo de las IAs puede no estar al día y no despierto a nadie hasta leerlo";
  rend.fase = "precargar logs"; await precargaLogs().catch(() => {});   // v515: sin bloquear
  rend.fase = "logs y avisos";
  const L = leerLogs(); L.arrancando = arrancando;   // v506
  L.respEsperas = respEsperas;   // v550: lo que te escribió por privado de Slack la persona a la que se espera
  // v202: el token de Claude, en los avisos de la oficina (con lo que hay que hacer) en cuanto el último Claude no pudo entrar
  const au = authClaude();
  if (au) errores.claude = `Claude no puede entrar desde las ${hhmm(au.t)} (token no válido): genera uno nuevo con «claude setup-token» y cámbialo en ~/.config/canal-slack.env (CLAUDE_CODE_OAUTH_TOKEN)`;
  else delete errores.claude;
  // v204: la escucha viva pero DESCONECTADA de Slack (solo importa en el equipo con el turno: en el otro debe estar en espera)
  if (L.conexion && L.conexion.estado === "caida" && conTurno())
    errores.escucha = `La escucha de Slack está viva pero desconectada desde las ${hhmm(L.conexion.desde)} («${L.conexion.linea}»): tus mensajes no despiertan a nadie. ` +
      (/fetch failed|ENOTFOUND|EAI_AGAIN|ECONNRE|ETIMEDOUT|network|timeout/i.test(L.conexion.linea || "")   // v254: sin red no es el token
        ? "Parece la red: mira la conexión o la VPN de este equipo (vuelve sola al volver la red)"
        : "Reinicia la tarea «Canal IAs - escucha Slack»; si sigue, mira SLACK_APP_TOKEN en canal-slack.env");
  else delete errores.escucha;
  // v210: la escucha muerta del todo se vuelve a arrancar (tope 3 por hora; luego, aviso)
  const ve = vigilaEscucha(vigilaEsc.pid ? L.escLineas : lineas(path.join(LOGS, "escucha-slack.log"), 3000), vigilaEsc, {   // v226: las 200 de leerLogs
    arrancar: (pid) => run("schtasks", ["/run", "/tn", TAREA_ESCUCHA], { timeout: 30e3 })
      .then((r) => anota(`la escucha no vivía (pid ${pid}): arranco su tarea → ${r.ok ? "ok" : limpiaErr(r.err).trim().slice(0, 120)}`)) });
  if (ve.que === "tope") errores.escuchaParada = `La escucha de Slack se ha parado ${ve.n} veces en la última hora y no se queda en marcha: tus mensajes no despiertan a nadie. Mira el final de ~/.canal-logs/escucha-slack.log`;
  else if (ve.que === "viva") delete errores.escuchaParada;
  // v393: el conteo del día en el canal git (todos los bloques de hoy), cuando cambia algún canal o cambia el día
  { const shasHoy = Object.values(gitCache.sha || {}).join(","), diaHoy = new Date().toDateString();
    if (gitListo && !canalDia.enCurso && (canalDia.shas !== shasHoy || canalDia.dia !== diaHoy)) { canalDia.enCurso = true;
      cuentaCanalDia().then((r) => { if (r) Object.assign(canalDia, { cuenta: r.cuenta, entre: r.entre, shas: shasHoy, dia: diaHoy }); }).catch(() => {}).finally(() => { canalDia.enCurso = false; }); } }
  const arrEsc = (() => { for (let i = (L.escLineas || []).length - 1; i >= 0; i--) { const m = L.escLineas[i].match(/^(\S+) arranco \(pid/); if (m) return ms(m[1]); } return 0; })();
  upd.arrEsc = arrEsc;
  if (Date.now() - codigo.comprobado > 3 * MIN && !codigo.enCurso) { codigo.comprobado = Date.now(); codigo.enCurso = true;
    repasaCodigo().catch(() => {}).finally(() => { codigo.enCurso = false; }); }
  const ac = upd.cfg.actualizar === "manual" || (upd.mem.malo && upd.mem.malo.sha && upd.mem.malo.sha === codigo.remotoSha) ? null : avisoCodigo(codigo, Date.now(), aplazoEstreno.desde ? [] : [{ que: "la oficina", cambio: cambioOficina(arranque), arranque }, { que: "la escucha", cambio: Math.max(...DEP_ESCUCHA.map(mtimeDe)), arranque: arrEsc }])
  if (ac) errores.codigo = ac; else delete errores.codigo;
  // v278: Claudes de hilo que llevan 90 min sin avanzar
  const colg = claudesColgados(ultimo.procesos, L.sesionHilo);
  if (colg.length) { const c = colg[0]; errores.colgado = `Un Claude lleva más de 90 min sin avanzar en el hilo ${c.hilo || "?"} (pid ${c.pid}; lo último que escribió, a las ${hhmm(c.ult)}): puede estar colgado esperando algo. Si no esperas nada de él, ciérralo (Stop-Process -Id ${c.pid}) y escribe «sigue» en el hilo${colg.length > 1 ? ` (y ${colg.length - 1} más)` : ""}`; }
  else delete errores.colgado;
  // v274: respuestas para ti que no salieron a Slack (responder-slack.sh las apunta tras 3 intentos)
  const nos = noEnviadas(lineas(path.join(LOGS, "slack-no-enviado.log"), 50));
  if (nos.length) errores.respuesta = `${nos.length === 1 ? "Una respuesta" : nos.length + " respuestas"} de Claude para ti no ${nos.length === 1 ? "se pudo" : "se pudieron"} publicar en Slack (la última a las ${hhmm(nos[nos.length - 1].t)}, hilo ${nos[nos.length - 1].hilo}: «${nos[nos.length - 1].err}»). El texto está en ${nos[nos.length - 1].f}; escribe «sigue» en el hilo para que lo intente otra vez`;
  else delete errores.respuesta;
  // v258: worktrees del canal con cambios a medias (cada 10 min)
  // v701: y si llevan más de 10 min sin publicar-canal.sh en marcha, se guarda el diff y se limpia (un intento por episodio)
  if (Date.now() - suciosT > 10 * MIN) { suciosT = Date.now(); miraWorktrees().then(() => rescataSucios()).then((rs) => {
    for (const r of rs) { if (r.ok) { errores.canalGuardado = avisoRescate(r); canalGuardadoT = Date.now(); } else canalMal[r.can] = avisoRescate(r); }
  }).catch(() => {}); }
  for (const can of Object.keys(canalMal)) if (!sucios[can]) delete canalMal[can];
  if (errores.canalGuardado && Date.now() - canalGuardadoT > 24 * 60 * MIN) delete errores.canalGuardado;
  const sz = Object.values(canalMal)[0] || avisoSucio(sucios); if (sz) errores.canal = sz; else delete errores.canal;
  // v230: ¿quién vigila al vigía? La oficina: si su latido (vigia-canal.ultimo, cada 15 min a cualquier hora) tiene más de 45 min,
  // aviso y una pasada a mano (como mucho una por hora). Sin el fichero (equipo sin vigía), nada.
  const vp = vigiaParado(LECTOR_VUELTA(path.join(LOGS, "vigia-canal.ultimo"), (t) => t == null ? "" : t));   // v628: sin bloquear (como leer: "" si no está)
  if (vp) {
    errores.vigia = `El vigía no pasa desde las ${hhmm(vp)}: nadie despierta a quien piden en el canal git ni vigila la oficina. Mira la tarea «${TAREA_VIGIA}» en el Programador de tareas (debe repetirse cada 15 min)`;
    if (Date.now() - vigiaRun > 60 * MIN) { vigiaRun = Date.now(); run("schtasks", ["/run", "/tn", TAREA_VIGIA], { timeout: 30e3 }).then((r) => anota(`el vigía no pasaba desde las ${hhmm(vp)}: lanzo una pasada → ${r.ok ? "ok" : limpiaErr(r.err).trim().slice(0, 120)}`)); }
  } else delete errores.vigia;
  // v208: el equipo con el turno late mientras su escucha no esté caída; si no late, en el otro equipo se avisa
  escuchaCaida = !!(L.conexion && L.conexion.estado === "caida");
  const hu = turnoHuerfano(turno);
  if (hu) errores.turno = `«${hu.de}» tiene el turno pero no da señales desde las ${hhmm(hu.desde)} (apagado, sin red o con la escucha caída): nadie atiende Slack y tus mensajes no despiertan a nadie. Si ese equipo no está en marcha, haz doble clic en «Atender desde aquí.cmd» en este equipo`;
  else delete errores.turno;
  try {
    rend.fase = "analizar";
    const desdeAqui = turno.equipo ? (turno.desde || Date.now()) : 0; L.desdeAqui = desdeAqui;   // v591: analizar no dice «despertando» de lo que abajo no se lanza
    L.humanoActivo = vigilanciaAhora(LOGS, Date.now(), true).causa === "humano-activo";   // v594: la misma señal que guardián y vigía (v628: sin bloquear)
    const a = analizar([...(ultimo.slack || []), ...slackViejos.map((h) => ({ ...h, viejo: true }))], L, ultimo.procesos, ultimo.cursor, ultimo.git);   // v540
    rend.fase = "después de analizar";
    // v174: [lo hace: X] sin señal de arranque → se relanza una vez (solo con turno; necesita también los procesos leídos,
    // para no relanzar a un Claude que ya trabaja en el hilo)
    // v212: un mensaje de Humano solo si llegó con este equipo ya atendiendo (desde que arrancó y con el turno): si lo escribió
    // cuando el turno era del otro, lo atendió su escucha y aquí no consta (sus logs son de allí)
    // v222: TODO relanzo (los [lo hace: X] de v174 y tus mensajes de v212), solo de lo escrito con este equipo ya atendiendo
    // (con turno; sin turno configurado, todo). Lo de antes lo atendió la escucha del otro equipo y aquí no consta: se duplicaba.
    const rel = (a.relanzar || []).filter((r) => r.proceso || tsMs(r.ts) > desdeAqui);   // v402: el vigilante de un proceso, también si la espera se dejó antes del turno
    // (v244: y con los procesos leídos hace menos de 90 s: si no, la vuelta siguiente los lee, porque hay algo que relanzar)
    if (gitListo && conTurno() && ultimo.procesos && Date.now() - procesosT < 90e3 && rel.length) relanzaPendientes(rel);   // (v469: con el canal leído)
    if (gitListo) try { llevaASlack(a.hilos); } catch (e) { anota(`pedido 13: ${limpiaErr(e.message)}`); }   // v500 (v469: con el canal leído)
    try { escribeRelacionados(a.hilos); } catch (e) {}   // v512: los otros hilos del mismo tema, para las IAs
    historialDeHoy(a);
    // v56: la línea de tiempo de hoy: cada mensaje con su hora, quién, de qué tema y el principio del texto
    const ini = new Date(); ini.setHours(0, 0, 0, 0);
    a.linea = lineaDeHoy(ultimo.slack || [], a.hilos, ini.getTime());
    // v585 (pedido 21): el único punto del invariante, justo antes de publicar. No lanza nada: deja la señal para el guardián
    try { DUENOS.publica(a, { logs: LOGS, ...vueltaSinBloqueo }); } catch (e) { anota(`v585 dueños: ${limpiaErr(e.message)}`); }
    try { vigilaEscalados(a.hilos, Date.now()); } catch (e) {}   // v805: plazo de 1 h para el coordinador; si no, aviso al jefe
    try { CAJA.aplica(a); } catch (e) { anota(`v804 caja única: ${limpiaErr(e.message)}`); }   // v804: los dueños cambian cajas: otra vez la caja única
    if (!estado.listo || estado.heredado) { const s = (t) => t ? Math.round((t - arranque) / 100) / 10 + " s" : "—";   // v280: cuánto tarda en arrancar (v566: o en dejar de enseñar lo heredado)
      anota(`arranque: lista en ${s(Date.now())} (Slack a los ${s(tArranque.slack)}, canal git a los ${s(tArranque.git)}, vuelta ${vuelta})`); }
    delete errores.analisis;   // v565: analizado bien: fuera el aviso (antes, un fallo suelto de analizar se quedaba pintado hasta reiniciar)
    if (DIARIO) DIARIO.errores(errores);
    estado = { listo: true, t: Date.now(), ...a, git: sinTodos(ultimo.git), errores: { ...errores }, alDia: codigo.alDia || null,
      canalHoy: canalDia.cuenta || canalHoy(ultimo.git), entreIAs: vivasEntre(canalDia.entre, ultimo.git),
      vigilancia: vigilanciaAhora(LOGS, Date.now(), true),   // v592 (v628: sin bloquear)
      escucha: { viva: ultimo.procesos ? ultimo.procesos.escucha : null, ultLog: L.ultEsc, conexion: L.conexion },
      freno: { ultimaHora: L.lanz.length, max: 40,
        proximo: L.lanz.length ? Math.max(0, Math.min(...L.lanz.map((x) => x.t)) + 60 * MIN - Date.now()) : 0,
        porQuien: L.lanz.reduce((a, x) => { a[x.quien] = (a[x.quien] || 0) + 1; return a; }, {}) },
      envio: { directo: !!tokenHumano(), k: CLAVE }, traerYa: { t: traerYaEst.t, hilo: traerYaEst.hilo, code: traerYaEst.code, fase: traerYaEst.fase || "", n: traerYaEst.n || 0, motivo: traerYaEst.motivo || "", tf: traerYaEst.tf || 0 }, turno: { ...turno }, semana, historial, consumo: consumo.dias, gastoSes: gastoSesionesCada(Date.now(), gastoSesiones, gastoSesionesAsync),
      cursorApagado: cursorApagado(undefined, true),   // v576 (v640: sin bloquear; v768): true = Team Y personal agotadas: la oficina no llama a la API de Cursor
      cursorTeamAgotada: cursorTeamAgotada(true),   // v768: herramientas/cursor-apagado = Team agotada → Cursor con la cuenta personal
      cursorPersonalAgotada: cursorPersonalAgotada(undefined, true),   // v768: sin clave personal o herramientas/cursor-personal-apagado
      cursorCuenta: cursorTeamAgotada(true) ? (cursorPersonalAgotada(undefined, true) ? "ninguna" : "personal") : "team",   // v580/v768: con qué cuenta va Cursor ahora
      cursorTexto: cursorTeamAgotada(true) ? (cursorPersonalAgotada(undefined, true) ? "Cursor no disponible: Team y personal agotadas (lo hace Claude)" : "Team agotada: Cursor con la cuenta personal") : "Cursor con la cuenta Team",
      orgProd: CONF.salesforce.orgProd,   // alias del org de producción (config.local.json) para segProd() de index.html
      coordinador: COORDV.nombre(),   // v707: nombre visible del coordinador para index.html («Coo» por defecto)
      grokApagado: grokApagado(true),   // v580 (v640: sin bloquear): true = herramientas/grok-apagado puesto: lo de Coo y Grok lo hace Claude
      coordinadores: coordinadores(),
      diarioOtro: diarioOtro(),
      coordinacion: COORD.coordinacion(),
      reuniones: typeof reuniones === "undefined" ? null : reuniones, casa: HOME,
      version: versionPagina(),   // v660: la de todo public/, no solo index.html. v640: sin bloquear (19/11: «statSync index.html tardó 9.6 s»)
      perfilPintado: perfilPintado(),   // v745: portátil = lienzo ≤1920x1080 px y sin HDR (perfil-pintado.js)
      appPc: versionAppPc(),   // v743: versión de la app de escritorio (Oficina.exe) en app-pc
      update: estadoUpdate(),
      rendimiento: resumenRendimiento(rend) };
    if (!paraCoord.enCurso && COORD.haySF()) { paraCoord.enCurso = true;
      COORD.quizaParaCoord(estado.hilos, CH, paraCoord, { listo: gitListo && Date.now() - arranque >= 60e3, anotar: anota }).catch(() => {}).finally(() => { paraCoord.enCurso = false; }); }
    avisaOyentes(estado.t);   // v506: la página se entera ya
  } catch (e) { errores.analisis = limpiaErr(e.stack || e.message); estado.errores = { ...errores }; if (DIARIO) DIARIO.errores(errores); }
  rend.fase = ""; sueltaPrecarga();   // v515
}
const rend = { lags: [], cpu: [], vueltas: [], fase: "", avisado: 0, lentos: [], avisoLento: 0, pasos: [], avisoSuelta: 0 };
// v565: lo que tardó cada lectura de una fuente (leeFuente) y si la vuelta tuvo que soltarla; una suelta se apunta en el log (como
// mucho cada 30 min) con su nombre
function notaPaso(paso, ms, suelta, r = rend, ahora = Date.now()) {
  r.pasos = r.pasos || []; r.pasos.push({ t: ahora, paso, ms, ...(suelta ? { suelta: true } : {}) }); if (r.pasos.length > 300) r.pasos.splice(0, r.pasos.length - 300);
  if (suelta && ahora - (r.avisoSuelta || 0) > 30 * MIN) { r.avisoSuelta = ahora; anota(`rendimiento: leer ${paso} tardó ${(ms / 1000).toFixed(1)} s: la vuelta siguió sin esperarlo, con lo último leído`); }
}
// de los últimos 5 min, por fuente: { slack: { n, mediana, max, sueltas }, … } (null sin lecturas)
function resumenFuentes(r, desde) {
  const o = {};
  for (const x of r.pasos || []) { if (!(x.t > desde)) continue; (o[x.paso] = o[x.paso] || []).push(x); }
  for (const k of Object.keys(o)) { const v = o[k].map((x) => x.ms).sort((a, b) => a - b); o[k] = { n: v.length, mediana: v[Math.floor(v.length / 2)], max: v[v.length - 1], sueltas: o[k].filter((x) => x.suelta).length }; }
  return Object.keys(o).length ? o : null;
}
function resumenRendimiento(r, ahora = Date.now()) {
  const desde = ahora - 5 * MIN;
  const lags = r.lags.filter((x) => x.t > desde), cpu = r.cpu.filter((x) => x.t > desde);
  const v = r.vueltas.slice(-20).map((x) => x.ms).sort((a, b) => a - b);
  const peor = lags.reduce((a, x) => (!a || x.ms > a.ms ? x : a), null);
  const lento = (r.lentos || []).filter((x) => x.t > desde).reduce((a, x) => (!a || x.ms > a.ms ? x : a), null);   // v517
  return { cpu: cpu.length ? Math.round(cpu.reduce((s, x) => s + x.pct, 0) / cpu.length) : null,
    bloqueoMax: peor ? peor.ms : 0, bloqueoFase: peor ? peor.fase || "fuera de la vuelta" : "", bloqueos: lags.filter((x) => x.ms >= 1000).length,
    vuelta: v.length ? { mediana: v[Math.floor(v.length / 2)], max: v[v.length - 1] } : null, lento: lento ? { que: lento.que, ms: lento.ms } : null,
    fuentes: resumenFuentes(r, desde) };   // v565
}
function notaLento(que, ms, r = rend, ahora = Date.now()) {
  if (!(ms > 300)) return false;
  r.lentos.push({ t: ahora, que, ms }); if (r.lentos.length > 100) r.lentos.splice(0, r.lentos.length - 100);
  if (ms > 2000 && ahora - r.avisoLento > 30 * MIN) { r.avisoLento = ahora; anota(`rendimiento: ${que} tardó ${(ms / 1000).toFixed(1)} s (y mientras, la oficina no contesta)`); }
  return true;
}
const FS_SINCRONO = ["readFileSync", "writeFileSync", "appendFileSync", "statSync", "readdirSync", "openSync", "readSync", "existsSync", "renameSync", "unlinkSync", "mkdirSync"];
function vigilaFsSync(obj = fs, nota = notaLento, nombres = FS_SINCRONO, reloj = Date.now) {
  const hechos = [];
  for (const k of nombres) {
    const orig = obj[k]; if (typeof orig !== "function" || orig.__vigilado) continue;
    const envuelto = function (...a) { const t0 = reloj(); try { return orig.apply(this, a); } finally { const ms = reloj() - t0; if (ms > 300) try { nota(`disco: ${k} ${path.basename(String(typeof a[0] === "number" ? "(fichero abierto)" : a[0] || ""))}`, ms); } catch (e) {} } };
    envuelto.__vigilado = true; obj[k] = envuelto; hechos.push(k);
  }
  return hechos;
}
if (!PRUEBAS) vigilaFsSync();
function anotaRetraso(r, ahora, tarde) {
  if (tarde <= 200) return false;
  // (v517: si en ese rato se arrancó un proceso lento, el bloqueo dice cuál)
  const lento = r.fase ? null : (r.lentos || []).filter((x) => x.t >= ahora - tarde - 200 && x.t <= ahora).sort((a, b) => b.ms - a.ms)[0];
  r.lags.push({ t: ahora, ms: tarde, fase: r.fase || (lento ? `fuera de la vuelta: ${lento.que}` : "") }); if (r.lags.length > 200) r.lags.splice(0, r.lags.length - 200);
  if (tarde > 3000 && ahora - r.avisado > 30 * MIN) { r.avisado = ahora; anota(`rendimiento: la oficina se ha quedado bloqueada ${(tarde / 1000).toFixed(1)} s (${r.lags[r.lags.length - 1].fase || "fuera de la vuelta"})`); }
  return true;
}
alAbrir(() => {
  let esperado = Date.now() + 500;
  setInterval(() => { const ahora = Date.now(); anotaRetraso(rend, ahora, ahora - esperado); esperado = ahora + 500; }, 500).unref();
  let cpu0 = process.cpuUsage(), t0 = Date.now();
  setInterval(() => { const c = process.cpuUsage(cpu0), dt = Date.now() - t0; cpu0 = process.cpuUsage(); t0 = Date.now();
    rend.cpu.push({ t: t0, pct: Math.round((c.user + c.system) / 10 / dt) }); if (rend.cpu.length > 30) rend.cpu.shift(); }, MIN).unref();
});
const ACTIVIDAD = path.join(LOGS, "actividad.json");
const arrancando = (() => { if (PRUEBAS) return {}; try { const x = JSON.parse(fs.readFileSync(ACTIVIDAD, "utf8")); const t = Date.now();
  for (const h of Object.keys(x)) for (const ia of Object.keys(x[h])) if (!x[h][ia] || t - (x[h][ia].fin || x[h][ia].ini || 0) > 2 * 3600e3) delete x[h][ia];
  return x; } catch (e) { return {}; } })();
const guardaActividad = () => { if (PRUEBAS) return; try { fs.writeFileSync(ACTIVIDAD + ".tmp", JSON.stringify(arrancando)); fs.renameSync(ACTIVIDAD + ".tmp", ACTIVIDAD); } catch (e) {} };
function limpiaActividad(t) {
  for (const h of Object.keys(arrancando)) { for (const x of Object.keys(arrancando[h])) { const v = arrancando[h][x]; if (t - (typeof v === "number" ? v : (v.fin || v.ini || 0)) > 2 * 3600e3) delete arrancando[h][x]; }
    if (!Object.keys(arrancando[h]).length) delete arrancando[h]; }
}
// v580: quién lo hace DE VERDAD (la página decía «Cursor terminó» cuando Cursor estaba apagado y lo hizo Claude).
// Con el interruptor puesto el script de Cursor (o el aviso a Coo) pasa el encargo a Claude: se apunta al arrancar, con el
// interruptor de ese momento, y la página dice «Claude (por Cursor)».
const quienLoHace = (ia) => (ia === "Cursor" && cursorApagado()) || (ia === "Coo" && grokApagado()) ? "Claude" : "";
function marcaArranque(hilo, ia, t = Date.now(), lanzador = ia !== "Coo", hace = quienLoHace(ia)) {
  if (!hilo || !["Claude", "Cursor", "Coo"].includes(ia)) return false;
  (arrancando[hilo] = arrancando[hilo] || {})[ia] = { ini: t, fin: 0, rc: 0, lanzador, ...(hace ? { hace } : {}) };
  limpiaActividad(t); guardaActividad(); return true;
}
function marcaFin(hilo, ia, rc, t = Date.now()) {
  if (!hilo || !["Claude", "Cursor", "Coo"].includes(ia)) return false;
  const hace = quienLoHace(ia);   // v580: si no se vio el arranque, el interruptor de ahora
  const v = ((arrancando[hilo] = arrancando[hilo] || {})[ia]) || { ini: t, lanzador: ia !== "Coo", ...(hace ? { hace } : {}) };
  arrancando[hilo][ia] = { ...(typeof v === "number" ? { ini: v, lanzador: true } : v), fin: t, rc: Number.isFinite(+rc) ? +rc : -1 };
  limpiaActividad(t); guardaActividad(); return true;
}
let ultToque = 0, toqueEnCola = null, otraVuelta = false, gitYa = false;   // v510: gitYa = leer el canal git en la vuelta que viene
function enMovimiento(ahora = Date.now(), act = arrancando) {
  return Object.values(act).some((ias) => Object.values(ias || {}).some((v) => v && typeof v === "object" &&
    ((!v.fin && ahora - v.ini < 30 * MIN) || (v.fin && ahora - v.fin < 2 * MIN) || (!v.lanzador && ahora - v.ini < 15 * MIN))));
}
function pideRefresco(ahora = Date.now(), programa = setTimeout) {
  if (toqueEnCola) return "en cola";
  const espera = Math.max(0, 2000 - (ahora - ultToque));
  toqueEnCola = programa(() => { toqueEnCola = null; ultToque = Date.now(); tic(true).catch(() => {}); }, espera);
  return espera ? "en cola" : "ya";
}
function toque(req, res) {
  const origen = req.headers.origin || "";
  if (!HOSTS.has(req.headers.host || "") || (origen && !HOSTS.has(origen.replace(/^https?:\/\//, "")))) { res.writeHead(403); return res.end(); }
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", () => {
    let j = {}; try { j = JSON.parse(cuerpo || "{}"); } catch (e) {}
    if (j && j.git) gitYa = true;
    if (j && j.hilo && j.ia) { const h = String(j.hilo).slice(0, 30), ia = String(j.ia);
      if (j.fin) marcaFin(h, ia, j.rc); else marcaArranque(h, ia, Date.now(), ia !== "Coo" || !!j.lanzador); }
    pideRefresco(); res.writeHead(204); res.end();
  });
}
const oyentes = new Set();
function eventos(req, res) {
  if (!hostOk(req)) { res.writeHead(403); return res.end(); }
  if (oyentes.size >= 20) { res.writeHead(503); return res.end(); }
  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", Connection: "keep-alive" });
  res.write("retry: 5000\n\n"); if (estado.listo) res.write(`event: estado\ndata: ${JSON.stringify({ t: estado.t })}\n\n`);
  oyentes.add(res); ultimaVista = Date.now();
  req.on("close", () => oyentes.delete(res));
}
function avisaOyentes(t) { const m = `event: estado\ndata: ${JSON.stringify({ t })}\n\n`; for (const r of oyentes) { try { r.write(m); } catch (e) { oyentes.delete(r); } } return oyentes.size; }
alAbrir(() => setInterval(() => { for (const r of oyentes) { try { r.write(": latido\n\n"); } catch (e) { oyentes.delete(r); } } if (oyentes.size) ultimaVista = Date.now(); }, 25e3).unref());
const INFORME = path.join(HOME, ".oficina", "informe-trabajo.json");
let informeEnCurso = false;
function rehazInforme(motivo) {
  if (informeEnCurso) return false; informeEnCurso = true;
  run(process.execPath, [path.join(__dirname, "..", "herramientas", "informe-trabajo.js")], { timeout: 10 * MIN })
    .then((r) => anota(`informe «Mi trabajo» (${motivo}): ${r.ok ? r.out.trim().slice(0, 200) : "no salió: " + limpiaErr(r.err).slice(0, 160)}`))
    .finally(() => { informeEnCurso = false; avisaOyentes(estado.t || Date.now()); });
  return true;
}
function informeHttp(req, res, f = INFORME) {
  if (!hostOk(req)) { res.writeHead(403); return res.end(); }
  const json = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
  if (req.method === "POST") { if (!postLocal(req)) return json(403, { ok: false, error: "origen no permitido" }); const ok = rehazInforme("a mano"); return json(202, { ok: true, haciendo: true, yaEnCurso: !ok }); }
  let txt = null; try { txt = fs.readFileSync(f, "utf8"); } catch (e) {}
  if (!txt) return json(404, { ok: false, haciendo: informeEnCurso, error: "Aún no hay informe: pulsa «Rehacer» (tarda uno o dos minutos)." });
  try { const j = JSON.parse(txt); if (Array.isArray(j.temas)) { for (const t of j.temas) if (t && t.titulo) t.titulo = limpiaTitulo(t.titulo); txt = JSON.stringify(j); } } catch (e) {}
  const gz = /\bgzip\b/i.test(req.headers["accept-encoding"] || "");
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Informe-Haciendo": informeEnCurso ? "1" : "0", ...(gz ? { "Content-Encoding": "gzip", Vary: "Accept-Encoding" } : {}) });
  return res.end(gz ? require("zlib").gzipSync(txt, { level: 1 }) : txt);
}
// v640: `fecha` = la fecha del informe ya mirada en asíncrono (miraInforme); sin ella (las pruebas), statSync como antes
function quizaInforme(ahora = new Date(), turnoMio = conTurno(), f = INFORME, rehacer = rehazInforme, mirando = false, fecha) {
  if (!turnoMio || ahora.getHours() < 7) return false;
  let hecho = -Infinity; if (fecha !== undefined) hecho = fecha; else try { hecho = fs.statSync(f).mtimeMs; } catch (e) {}
  const edad = ahora.getTime() - hecho, las6 = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 6).getTime();
  if (edad > 20 * 3600e3 || hecho < las6) return rehacer("cada mañana");
  return mirando && edad > 3 * 3600e3 ? rehacer("oficina abierta") : false;
}
let informeIntento = 0;   // si no sale (sin red), no se reintenta hasta pasados 30 min
const miraInforme = () => { try { if (Date.now() - informeIntento < 30 * MIN) return;
  // v640: la fecha del informe, con fs.promises.stat (antes statSync cada 10 min y al volver a abrir la página)
  fs.promises.stat(INFORME).then((s) => s.mtimeMs, () => -Infinity).then((fecha) => {
    if (quizaInforme(new Date(), conTurno(), INFORME, rehazInforme, Date.now() - ultimaVista < 3 * MIN, fecha)) informeIntento = Date.now(); }).catch(() => {}); } catch (e) {} };
alAbrir(() => { setTimeout(miraInforme, MIN).unref(); setInterval(miraInforme, 10 * MIN).unref(); });
let corriendo = false, vueltaRotaT = 0, refrescarDe = null;   // (refrescarDe: solo para las pruebas)
let ultimaVista = Date.now(), ultimoRefresco = 0;
const ritmoDe = (mirando, turnoMio) => (mirando ? 15e3 : turnoMio ? 45e3 : 10 * MIN);
const ritmo = () => (Date.now() - ultimaVista < 3 * MIN ? ritmoDe(true) : ritmoDe(false, conTurno()));
async function tic(forzado) {
  if (saliendo) return;   // (v566: cediendo el puerto a la oficina nueva)
  // v194: si una vuelta lleva más de 3 min (algo colgado que no tenía tope), se suelta y la oficina sigue viva
  if (corriendo && Date.now() - ultimoRefresco > 3 * MIN) { anota("refresco colgado más de 3 min: lo suelto"); corriendo = false; }
  if (corriendo) { if (forzado) otraVuelta = true; return; } if (!forzado && Date.now() - ultimoRefresco < ritmo() - 1e3) return;   // v506
  corriendo = true; ultimoRefresco = Date.now();
  try { await (refrescarDe || refrescar)(); if (/^la vuelta de refresco ha fallado/.test(errores.analisis || "")) { delete errores.analisis; if (estado && estado.errores) delete estado.errores.analisis; } }
  catch (e) { rend.fase = ""; errores.analisis = `la vuelta de refresco ha fallado (lo de la página puede no estar al día): ${limpiaErr(e && (e.message || e))}`;
    if (estado && estado.errores) estado.errores = { ...errores };
    if (Date.now() - vueltaRotaT > 30 * MIN) { vueltaRotaT = Date.now(); anota(`error en la vuelta de refresco: ${limpiaErr(e && (e.stack || e.message || e))}`); } }
  finally { corriendo = false; rend.vueltas.push({ t: Date.now(), ms: Date.now() - ultimoRefresco }); if (rend.vueltas.length > 40) rend.vueltas.shift();   // v503
    if (otraVuelta) { otraVuelta = false; setTimeout(() => { tic(true).catch(() => {}); }, 300); } }   // v506: lo que llegó durante la vuelta
}
alAbrir(() => { tic(); setInterval(tic, 15e3); });
// v661 (pedido del jefe): «Auditor de Te toca», sin IA, cada 5 min sobre el mismo estado que da /api/estado (herramientas/auditor-toca.js):
// prueba, encargo abierto, pregunta de Humano sin respuesta o texto de la oficina con su nombre → fuera de «Te toca» (fuera-de-ti.json, que
// lee DUENOS: no vuelve hasta que el hilo se mueva) y una línea en .evidencia/auditor-toca.log
function auditaToca({ est = estado, logs = LOGS, log } = {}) {
  const AUD = require(path.join(__dirname, "..", "herramientas", "auditor-toca.js"));
  const fallos = AUD.audita(est || {}, { esPrueba: typeof esPrueba === "function" ? esPrueba : null }); if (!fallos.length) return [];   // a) la regla de v659b
  AUD.aplica(fallos, { logs, ...(log ? { log } : {}) });
  const fuera = new Set(fallos.map((x) => x.hilo)); if (est && est.deTi) est.deTi = est.deTi.filter((d) => !(d.tipo === "hilo" && fuera.has(d.hilo)));
  try { CAJA.aplica(est); } catch (e) {}   // v804: la caja sigue a «Te toca» (sin esto, caja «toca» fuera de «Te toca»)
  return fallos;
}
alAbrir(() => { setTimeout(() => { traeLatidosOtro(); }, 20e3).unref(); setInterval(() => { traeLatidosOtro(); }, 2 * MIN).unref(); });   // v683
alAbrir(() => { setTimeout(() => { try { auditaToca(); } catch (e) {} }, 60e3).unref(); setInterval(() => { try { auditaToca(); } catch (e) { anota(`auditor de Te toca: ${limpiaErr(e.message)}`); } }, 5 * MIN).unref(); });
// v186: rotación de logs al minuto de arrancar y cada 24 h (en cualquier equipo: los logs son de cada uno)
alAbrir(() => { const rota = () => { const r = rotaLogs(); if (r.borrados || r.recortados.length) anota(`logs: ${r.borrados} de lanzamientos viejos fuera${r.recortados.length ? "; recortados " + r.recortados.join(", ") : ""}`); };
  setTimeout(rota, 60e3); setInterval(rota, 24 * 3600e3); });

// v745: cómo pinta el Refugio en este equipo: OFICINA_PINTADO o ~/.config/oficina-pintado.txt (portatil|normal); si no, el nombre de equipo
let perfilPintadoMem = null;
const perfilPintado = () => { if (perfilPintadoMem) return perfilPintadoMem; const P = require("./public/perfil-pintado.js"); let v = process.env.OFICINA_PINTADO || ""; if (!v) try { v = fs.readFileSync(path.join(HOME, ".config", "oficina-pintado.txt"), "utf8"); } catch (e) {} return (perfilPintadoMem = P.deEquipo(String(v).trim() || EQUIPO)); };
const EQUIPO = (() => { try { return fs.readFileSync(path.join(HOME, ".config", "oficina-equipo.txt"), "utf8").trim().toLowerCase(); } catch (e) { return ""; } })();
let turno = { equipo: EQUIPO, de: "", mio: !EQUIPO, sabido: !EQUIPO };
// v563: el diario solo existe con nombre de equipo (sin él no hay turno ni nada que viaje) y nunca en las pruebas
if (!PRUEBAS && EQUIPO && /^[\w-]{1,40}$/.test(EQUIPO)) DIARIO = require("./diario.js").abre(path.join(HOME, ".oficina", `diario--${EQUIPO}.json`), EQUIPO);
const conTurno = () => turno.mio;
const sinTurno = () => `Este equipo («${EQUIPO}») no tiene el turno${turno.de ? ` (lo tiene «${turno.de}»)` : turno.sabido ? "" : " (aún no lo he podido leer)"}: aquí la oficina es solo de lectura. Para contestar desde este equipo, «Atender desde aquí.cmd».`;
const ESTADO_JS = path.join(__dirname, "..", "herramientas", "estado-oficina.js");
// v634: el repo del turno (el del Edificio: el de este código). OFICINA_TURNO_REPO lo cambia (arranques aislados: un clon de un bare temporal)
const TURNO_DIR = process.env.OFICINA_TURNO_REPO || path.join(__dirname, "..");
const estadoOficina = (orden) => run(process.execPath, [ESTADO_JS, orden], { timeout: 120e3, ...(process.env.OFICINA_TURNO_REPO ? { env: { ...process.env, ESTADO_REPO: TURNO_DIR } } : {}) })
  .then((r) => { anota(`estado ${orden}: ${(r.out || r.err || "").trim().split("\n").pop().slice(0, 160)}`); return r; });
async function leerTurno({ ejecuta = run, baja = () => estadoOficina("baja"), equipo = EQUIPO, anotar = anota, marcaTurno = PRUEBAS ? null : MARCA_TURNO, dir = TURNO_DIR, auto = !PRUEBAS } = {}) {
  if (!equipo) return;
  const r = await ejecuta("git", ["-C", dir, "ls-remote", "origin", "refs/tags/turno-*", "refs/latido/*"], { timeout: 30e3 });
  if (!r.ok) return;
  const de = ((r.out.match(/refs\/tags\/turno-([\w-]+)/) || [])[1] || "").toLowerCase();
  if (de === equipo && !turno.mio) await baja();   // primero lo que dejó el otro equipo; luego ya se escribe
  const lat = latidosDe(r.out);
  const shaT = shaDeTurno(r.out, de), marcaAntes = turno.sabido ? null : leeMarcaTurno(marcaTurno);   // v587: solo la 1.ª lectura tras arrancar
  turno = { equipo, de, mio: de === equipo, sabido: true, latidos: lat, desde: desdeTurno(turno, de, equipo, lat, Date.now(), marcaAntes, shaT), leido: Date.now() };   // v254: «leido»
  guardaMarcaTurno(marcaTurno, { de, sha: shaT, t: Date.now(), desde: turno.desde });
  if (estado.listo) estado.turno = { ...turno };
  if (turno.mio) latir(r.out, ejecuta, equipo, anotar, dir).catch(() => {});
  else if (errores.repo) { delete errores.repo; notaLatido(fallosLatido, true); }   // v218: sin turno no se sube latido: fuera el aviso
  // v634: el que tiene el turno lleva más de 15 min sin latir, en horario y con la escucha de AQUÍ viva: este equipo lo coge solo
  if (auto && !turno.mio) turnoAuto({ equipo, dir, ejecuta, anotar, out: r.out, vistoDesde: turno.desde })
    .then((x) => { if (x && x.coge) { latidoT = 0; return leerTurno({ ejecuta, baja, equipo, anotar, marcaTurno, dir, auto: false }); } }).catch(() => {});
}

const LATIDO_MIN = 10, HUERFANO_MIN = 30;
let latidoT = 0, latiendo = false, escuchaCaida = false;
function latidosDe(out) {
  const r = {};
  for (const m of String(out || "").matchAll(/refs\/latido\/([\w-]+?)-(\d{9,})\s*$/gm)) { const e = m[1].toLowerCase(); r[e] = Math.max(r[e] || 0, +m[2] * 1000); }
  return r;
}
// el push del latido: la ref nueva y fuera las viejas de ESTE equipo (las del otro, no se tocan)
function ordenLatido(equipo, out, ahora = Date.now()) {
  const sha = (String(out || "").match(new RegExp(`^([0-9a-f]{40})\\s+refs/tags/turno-${equipo}\\s*$`, "m")) || [])[1];
  if (!equipo || !sha) return null;
  const viejas = [...String(out).matchAll(/refs\/latido\/([\w-]+?)-(\d{9,})\s*$/gm)].filter((m) => m[1].toLowerCase() === equipo).map((m) => `:refs/latido/${m[1]}-${m[2]}`);
  return ["push", "-q", "origin", `${sha}:refs/latido/${equipo}-${Math.floor(ahora / 1000)}`, ...viejas];
}
// v222: desde cuándo vale el turno que se acaba de leer. Si no cambia, lo de antes; si es la PRIMERA lectura tras arrancar la
// oficina y es de este equipo con su latido reciente (< 15 min), ya lo tenía antes del reinicio: desde siempre (1); si no, ahora.
// v587: el latido puede tener más de 15 min sin que el turno haya cambiado, y reiniciar para estrenar perdía lo pendiente. La marca
// local ~/.canal-logs/turno-visto.json (de quién era el turno, sha de su etiqueta, última lectura y «desde») dice si este equipo
// YA lo tenía: entonces conserva su «desde», con un tope de 2 h para que un apagado largo no despierte un aluvión de temas viejos.
const MARCA_TURNO = path.join(LOGS, "turno-visto.json"), TOPE_RECUPERA = 2 * 3600e3, MARGEN_OTRO = 2 * MIN;
const shaDeTurno = (out, de) => (de && (String(out || "").match(new RegExp(`^([0-9a-f]{40})\\s+refs/tags/turno-${de}\\s*$`, "mi")) || [])[1]) || "";
function leeMarcaTurno(f) { if (!f) return null; try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } }
function guardaMarcaTurno(f, m) {
  if (!f) return;
  try { const tmp = `${f}.${process.pid}.tmp`; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(m)); fs.renameSync(tmp, f); } catch (e) {}
}
// ¿sigue siendo el turno que esta oficina vio? Misma etiqueta, visto hace menos del tope y ningún otro equipo ha latido desde entonces
function sigueMiTurno(m, equipo, sha, lat, ahora) {
  if (!m || m.de !== equipo || !sha || m.sha !== sha || !(m.t <= ahora) || ahora - m.t >= TOPE_RECUPERA) return false;
  return !Object.entries(lat || {}).some(([e, t]) => e !== equipo && t > m.t - MARGEN_OTRO);
}
function desdeTurno(prev, de, equipo, lat, ahora = Date.now(), marca = null, sha = "") {
  if (prev && prev.sabido && de === prev.de && prev.desde) return prev.desde;
  if (!(prev && prev.sabido) && de && de === equipo) {
    if (sigueMiTurno(marca, equipo, sha, lat, ahora)) return Math.max(ahora - TOPE_RECUPERA, Number(marca.desde) || 1);
    if (marca && marca.de && marca.de !== equipo) return ahora;   // la última vez era de otro: lo acaba de ganar
    if (ahora - ((lat || {})[equipo] || 0) < 15 * MIN) return 1;
  }
  return ahora;
}
function turnoHuerfano(t, ahora = Date.now()) {
  if (!t || !t.equipo || t.mio || !t.de) return null;
  if (t.leido && ahora - t.leido > 5 * MIN) return null;
  const l = (t.latidos || {})[t.de];
  if (!l || ahora - l <= HUERFANO_MIN * MIN || (t.desde && ahora - t.desde <= HUERFANO_MIN * MIN)) return null;
  return { de: t.de, desde: l };
}
// ---------- v634: el TURNO SOLO y «Atender desde aquí» desde la página ----------
// 25/11: el portátil tenía el turno y dejó de latir a las 18:00; Humano, en casa, se quedó en solo lectura en el móvil con «haz
// doble clic en Atender desde aquí.cmd» y sin poder contestar. Ahora: (1) si el equipo con el turno lleva más de 15 min sin latir,
// este equipo lleva al menos 15 min viéndolo así, es horario laboral (hora de Madrid) y la escucha de AQUÍ está viva, este equipo
// coge el turno solo, como turno.sh (etiqueta; al leerlo se baja el estado, y la escucha del otro se para sola al ver la etiqueta).
// Antes de coger se vuelve a leer el remoto; el push es ATÓMICO y con «lease» (la etiqueta del otro tal cual se leyó y la de aquí
// inexistente): si alguien se ha movido entre medias, no se toca nada y nunca quedan dos turnos. Cerrojo: uno a la vez y 10 min
// entre intentos. Si el otro vuelve, no le quita el turno a nadie (este late): se queda en solo lectura con el aviso de siempre.
// (2) POST /api/turno: el botón «Atender desde aquí» de la franja de solo lectura (y del móvil) hace lo mismo a cualquier hora, con
// las defensas de /api/apuntes. Franja configurable: ~/.config/oficina-turno.json { "horario": { "1": ["08:30","18:00"], … } }
// (1 = lunes … 7 = domingo) u OFICINA_TURNO_HORARIO con el mismo JSON; sin nada, de lunes a jueves de 8:30 a 18:00 y el viernes
// de 8:30 a 15:30 (hora de Madrid).
const AUTO_SIN_LATIR_MIN = 15, AUTO_CERROJO_MIN = 10;
const HORARIO_AUTO = { 1: ["08:30", "18:00"], 2: ["08:30", "18:00"], 3: ["08:30", "18:00"], 4: ["08:30", "18:00"], 5: ["08:30", "15:30"] };
function horarioAuto(home = HOME) {
  let h = null;
  try { if (process.env.OFICINA_TURNO_HORARIO) h = JSON.parse(process.env.OFICINA_TURNO_HORARIO); } catch (e) {}
  if (!h) try { h = (JSON.parse(fs.readFileSync(path.join(home, ".config", "oficina-turno.json"), "utf8")) || {}).horario; } catch (e) {}
  const ok = h && typeof h === "object" && Object.entries(h).every(([d, f]) => /^[1-7]$/.test(d) && Array.isArray(f) && f.length === 2 && f.every((x) => /^\d\d?:\d\d$/.test(x)));
  return ok ? h : HORARIO_AUTO;
}
const minDe = (hm) => { const [h, m] = String(hm).split(":"); return +h * 60 + +m; };
// ¿es horario del turno automático? (día y hora de Madrid, sea cual sea la zona del equipo)
function enFranjaAuto(ahora = Date.now(), h = horarioAuto()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ahora)).map((x) => [x.type, x.value]));
  const f = h[{ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday]];
  const m = +p.hour * 60 + +p.minute;
  return !!f && m >= minDe(f[0]) && m < minDe(f[1]);
}
// las etiquetas turno-* que hay en el remoto: [{ eq, sha }]
const turnosDe = (out) => [...String(out || "").matchAll(/^([0-9a-f]{40})\s+refs\/tags\/turno-([\w-]+)\s*$/gm)].map((m) => ({ sha: m[1], eq: m[2] }));
// ¿coge este equipo el turno solo? → { coge, por, de, sha, lat }
function decideTurnoAuto({ equipo, out, ahora = Date.now(), vistoDesde = 0, horario } = {}) {
  if (!equipo) return { coge: false, por: "sin equipo" };
  const ts = turnosDe(out);
  if (ts.some((t) => t.eq.toLowerCase() === equipo)) return { coge: false, por: "el turno ya es de aquí" };
  if (ts.length !== 1) return { coge: false, por: ts.length ? "hay más de un turno: no toco nada" : "nadie tiene el turno" };
  const de = ts[0].eq.toLowerCase(), lat = latidosDe(out)[de] || 0;
  if (!lat) return { coge: false, por: `«${de}» nunca ha latido (versión vieja): no se sabe`, de };
  if (ahora - lat <= AUTO_SIN_LATIR_MIN * MIN) return { coge: false, por: `«${de}» late`, de, lat };
  if (!vistoDesde || ahora - vistoDesde < AUTO_SIN_LATIR_MIN * MIN) return { coge: false, por: "el turno acaba de cambiar: margen", de, lat };
  if (!enFranjaAuto(ahora, horario || horarioAuto())) return { coge: false, por: "fuera de horario", de, lat };
  return { coge: true, por: "sin latir", de, sha: ts[0].sha, lat };
}
// ¿la escucha de ESTE equipo está viva (su proceso vive y no está caída)? Sin ella, coger el turno dejaría Slack sin nadie.
async function escuchaVivaAqui(f = path.join(LOGS, "escucha-slack.log"), vive = vivePid, ahora = Date.now()) {
  const ls = await lineasAsync(f, 400);
  let pid = 0; for (let i = ls.length - 1; i >= 0 && !pid; i--) { const m = ls[i].match(/ arranco \(pid (\d+)\)\s*$/); if (m) pid = +m[1]; }
  if (!pid || !vive(pid)) return false;
  return ["en_espera", "conectada"].includes(estadoEscucha(ls, ahora).estado);
}
// lo que hace turno.sh, en un solo push atómico: la etiqueta de aquí (en HEAD) y fuera las de los demás, con lease sobre todas
async function pasaTurno({ equipo, dir = TURNO_DIR, ejecuta = run, out }) {
  const ts = turnosDe(out), otros = ts.filter((t) => t.eq.toLowerCase() !== equipo), mio = ts.find((t) => t.eq.toLowerCase() === equipo);
  const args = ["-C", dir, "push", "--atomic", "-q", "origin",
    ...otros.map((t) => `--force-with-lease=refs/tags/turno-${t.eq}:${t.sha}`), `--force-with-lease=refs/tags/turno-${equipo}:${mio ? mio.sha : ""}`,
    `HEAD:refs/tags/turno-${equipo}`, ...otros.map((t) => `:refs/tags/turno-${t.eq}`)];
  const p = await ejecuta("git", args, { timeout: 60e3 });
  if (!p.ok) return { ok: false, err: limpiaErr(p.err || p.out || "").replace(/\s+/g, " ").trim().slice(0, 200) };
  await ejecuta("git", ["-C", dir, "tag", "-f", `turno-${equipo}`], { timeout: 30e3 });   // como turno.sh (lo que manda es el remoto)
  for (const t of otros) await ejecuta("git", ["-C", dir, "tag", "-d", `turno-${t.eq}`], { timeout: 30e3 });
  return { ok: true };
}
const lsTurno = (ejecuta, dir) => ejecuta("git", ["-C", dir, "ls-remote", "origin", "refs/tags/turno-*", "refs/latido/*"], { timeout: 30e3 });
const cerrojoAuto = { enCurso: false, t: 0, ultimo: null };
async function turnoAuto({ equipo = EQUIPO, dir = TURNO_DIR, ejecuta = run, anotar = anota, out, ahora = Date.now(), vistoDesde = 0, horario, escuchaViva = () => escuchaVivaAqui(), cerrojo = cerrojoAuto } = {}) {
  const d = decideTurnoAuto({ equipo, out, ahora, vistoDesde, horario });
  if (!d.coge) return d;
  if (cerrojo.enCurso || turnoManual || (cerrojo.t && ahora - cerrojo.t < AUTO_CERROJO_MIN * MIN)) return { coge: false, por: "cerrojo" };
  cerrojo.enCurso = true; cerrojo.t = ahora;
  try {
    if (!(await escuchaViva())) return (cerrojo.ultimo = { coge: false, por: "la escucha de aquí no está viva" });
    const r = await lsTurno(ejecuta, dir);   // otra vez el remoto, justo antes de coger
    if (!r.ok) return (cerrojo.ultimo = { coge: false, por: "no puedo leer el remoto" });
    const d2 = decideTurnoAuto({ equipo, out: r.out, ahora, vistoDesde, horario });
    if (!d2.coge || d2.de !== d.de || d2.sha !== d.sha) return (cerrojo.ultimo = { ...d2, coge: false, por: "al volver a mirar: " + (d2.coge ? "ha cambiado" : d2.por) });
    const p = await pasaTurno({ equipo, dir, ejecuta, out: r.out });
    if (!p.ok) { anotar(`turno: no he podido cogerlo solo («${d2.de}» sin latir desde ${hhmm(d2.lat)}): ${p.err}`); return (cerrojo.ultimo = { coge: false, por: p.err }); }
    anotar(`turno cogido solo: «${d2.de}» sin latir desde ${hhmm(d2.lat)}`);
    return (cerrojo.ultimo = { coge: true, por: "sin latir", de: d2.de, lat: d2.lat });
  } finally { cerrojo.enCurso = false; }
}
// POST /api/turno: «Atender desde aquí» desde la página (también la del móvil), a cualquier hora → { ok, linea }
let turnoManual = false;
function turnoRuta(req, res, o = {}) {
  const fin = (code, x) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(x)); };
  const origen = req.headers.origin || "";
  if (req.method !== "POST" || !hostOk(req) || (origen && !origenOk(req, origen)) || !postLocal(req)) return fin(403, { ok: false, linea: "Origen no permitido." });
  if (!/application\/json/.test(req.headers["content-type"] || "")) return fin(415, { ok: false, linea: "Hace falta JSON." });
  let cuerpo = "";
  req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 5000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, linea: "JSON roto." }); }
    if (!j || typeof j !== "object" || j.k !== CLAVE) return fin(403, { ok: false, linea: "Clave no válida: recarga la página." });
    const equipo = o.equipo !== undefined ? o.equipo : EQUIPO, dir = o.dir || TURNO_DIR, ejecuta = o.ejecuta || run, anotar = o.anotar || anota;
    const leer = o.leer || (() => leerTurno({ ejecuta, dir, anotar, auto: false }));
    if (!equipo) return fin(409, { ok: false, linea: "Este equipo no tiene nombre (~/.config/oficina-equipo.txt): aquí no hay turno que coger." });
    if (turnoManual || cerrojoAuto.enCurso) return fin(409, { ok: false, linea: "Ya estoy cogiendo el turno: espera unos segundos." });
    turnoManual = true;
    try {
      const r = await lsTurno(ejecuta, dir);
      if (!r.ok) return fin(502, { ok: false, linea: "No puedo leer el turno en GitHub: " + limpiaErr(r.err || "").replace(/\s+/g, " ").trim().slice(0, 160) });
      const ts = turnosDe(r.out);
      if (ts.length === 1 && ts[0].eq.toLowerCase() === equipo) { await leer(); return fin(200, { ok: true, linea: `Hecho: el turno ya era de ${equipo}` }); }
      const p = await pasaTurno({ equipo, dir, ejecuta, out: r.out });
      if (!p.ok) return fin(409, { ok: false, linea: "No he podido coger el turno: " + p.err });
      const de = ts.map((t) => t.eq).filter((e) => e.toLowerCase() !== equipo).join(", ");
      anotar(`turno cogido desde la página${de ? ` (era de «${de}»)` : ""}`);
      latidoT = 0;
      await leer();   // como al ganarlo: baja el estado del otro y late ya
      fin(200, { ok: true, linea: `Hecho: el turno es de ${equipo}` });
    } catch (e) { fin(500, { ok: false, linea: "Error cogiendo el turno: " + limpiaErr(String((e && e.message) || e)).slice(0, 160) }); }
    finally { turnoManual = false; }
  });
}
// v218: si el latido no sube dos veces seguidas (credenciales de git caducadas, GitHub caído…), se dice AQUÍ: el otro equipo
// creerá que este está apagado y el estado compartido tampoco viaja. Se quita en cuanto vuelve a subir.
const fallosLatido = { n: 0, desde: 0, err: "" };
function notaLatido(f, ok, err, ahora = Date.now()) {
  if (ok) { f.n = 0; f.desde = 0; f.err = ""; return null; }
  if (!f.n++) f.desde = ahora; f.err = String(err || "").replace(/\s+/g, " ").trim().slice(0, 120);
  // v254: sin red no es cosa de las credenciales
  const red = /could not resolve host|unable to access|failed to connect|connection (timed out|refused|reset)|network is unreachable|timed out|SSL/i.test(f.err);
  return f.n >= 2 ? (red
    ? `Sin conexión con GitHub desde las ${hhmm(f.desde)} («${f.err}»): el latido no sube, así que el otro equipo creerá que este está apagado. Mira la red o la VPN de este equipo`
    : `No puedo subir al repo del Edificio desde las ${hhmm(f.desde)} («${f.err}»): el otro equipo creerá que este está apagado y el estado compartido no viaja. Mira las credenciales de git (un «git push» en ~/.claude/relevo)`) : null;
}
async function latir(out, ejecuta = run, equipo = EQUIPO, anotar = anota, dir = TURNO_DIR) {
  if (!equipo || !turno.mio || latiendo || escuchaCaida || Date.now() - latidoT < LATIDO_MIN * MIN) return;
  const orden = ordenLatido(equipo, out); if (!orden) return;
  latiendo = true; latidoT = Date.now();
  try {
    const p = await ejecuta("git", ["-C", dir, ...orden], { timeout: 60e3 });
    if (!p.ok) anotar("latido: no he podido subirlo: " + limpiaErr(p.err || p.out).trim().slice(0, 160));
    const aviso = notaLatido(fallosLatido, p.ok, limpiaErr(p.err || p.out));
    if (aviso) errores.repo = aviso; else if (p.ok) delete errores.repo;
  } finally { latiendo = false; }
}
let subeT = 0, subeEnCurso = false, subePend = false;
const FICH_ESTADO = ["apuntes.json", "jira-vistos.json", "privados.json"];
// v555: y lo de ~/.canal-logs que también viaja (delegados/, juntados.txt, estoy-en-ello.json: la lista la da estado-oficina.js)
const fichHuella = (dir, logs) => FICH_ESTADO.map((f) => ({ nombre: f, ruta: path.join(dir, f) })).concat(logs ? require(ESTADO_JS).deLogs(logs) : [])
    .concat(require("./diario.js").enCarpeta(dir))   // v563: y el diario de errores (solo si existe: sin él, la huella de siempre)
    .concat(require(ESTADO_JS).contextos(dir));   // v680b: y el contexto de trabajo (contexto--<equipo>.md): un cambio viaja en 10 min, no en 1 h
// v680b: en un contexto no cuenta la línea «Generado:» (cambia en cada regeneración: si contara, se subiría cada 10 min sin motivo)
const sha1De = (nombre, buf) => nombre + ":" + (buf == null ? "-" : require("crypto").createHash("sha1")
  .update(/^contexto--/.test(nombre) ? require(ESTADO_JS).sinFecha(buf.toString("utf8")) : buf).digest("hex"));
const huellaEstado = (dir = path.join(HOME, ".oficina"), logs = dir === path.join(HOME, ".oficina") ? LOGS : null) =>
  fichHuella(dir, logs).map(({ nombre, ruta }) => { let b = null; try { b = fs.readFileSync(ruta); } catch (e) {} return sha1De(nombre, b); }).join("|");   // por contenido: dos escrituras seguidas pueden tener la misma hora
// v640 (25/11 15:03 «readFileSync apuntes.json tardó 2.4 s» y 21:19 «privados.json 5.2 s»: la huella de cada 10 min los leía enteros,
// síncronos): la misma huella, leyendo cada fichero en asíncrono (las dos carpetas se siguen listando en el momento)
async function huellaEstadoAsync(dir = path.join(HOME, ".oficina"), logs = dir === path.join(HOME, ".oficina") ? LOGS : null) {
  const fs_ = fichHuella(dir, logs);
  return (await Promise.all(fs_.map(async ({ nombre, ruta }) => sha1De(nombre, await fs.promises.readFile(ruta).catch(() => null))))).join("|");
}
const subeSobra = (huella, ult, ahora = Date.now()) => !!ult.huella && huella === ult.huella && ahora - ult.t < 60 * MIN;
const ultSube = { huella: "", t: 0 };
// v680 (27/11: un Claude nuevo en el portátil empezó sin contexto; handoffs\ no viaja): CONTEXTO-TRABAJO.md se rehace como mucho
// cada 10 min en los dos equipos, en un proceso aparte (herramientas/contexto-trabajo.js; la vuelta no lo espera). El equipo con el
// turno lo rehace justo antes de mirar si sube el estado, así la subida lleva el último (estado-oficina.js: contexto--<equipo>.md).
const CONTEXTO_JS = path.join(__dirname, "..", "herramientas", "contexto-trabajo.js");
let ctxT = 0, ctxEnCurso = null;
function quizaContexto(ahora = Date.now()) {
  if (PRUEBAS || process.env.OFICINA_TURNO_REPO) return Promise.resolve();
  if (ctxEnCurso) return ctxEnCurso;
  if (ahora - ctxT < 10 * MIN) return Promise.resolve();
  ctxT = ahora;
  ctxEnCurso = Promise.resolve().then(() => run(process.execPath, [CONTEXTO_JS], { timeout: 60e3 })).catch(() => {}).finally(() => { ctxEnCurso = null; });
  return ctxEnCurso;
}
function quizaSubirEstado(ya) {
  if (!EQUIPO || !turno.mio) return;
  if (subeEnCurso) { if (ya) subePend = true; return; }
  if (!ya && Date.now() - subeT < 10 * MIN) return;
  subeT = Date.now(); subeEnCurso = true;   // v640: la huella, en asíncrono (subeEnCurso ya cubre mientras se calcula)
  quizaContexto().then(() => huellaEstadoAsync()).then((h) => { if (!ya && subeSobra(h, ultSube)) return;
    return estadoOficina("sube").then((r) => { if (r && r.ok && /^(subido|sin cambios)/m.test(r.out || "")) Object.assign(ultSube, { huella: h, t: Date.now() }); }); })
    .catch(() => {}).finally(() => { subeEnCurso = false; if (subePend) { subePend = false; setTimeout(() => quizaSubirEstado(true), 2000); } });
}
let turnoEnCurso = false;
const tocaTurno = () => { if (turnoEnCurso) return; turnoEnCurso = true; leerTurno().catch(() => {}).finally(() => { turnoEnCurso = false; }); };
alAbrir(() => { tocaTurno(); setInterval(tocaTurno, MIN); setInterval(() => { quizaContexto(); quizaSubirEstado(false); }, MIN); });

let tokenCache = { t: 0, v: null };
function tokenHumano() {
  if (!PRUEBAS && tokenCache.t) return tokenCache.v;   // v519/v520: de memoria (refrescaConfig lo pone al día en asíncrono)
  let v = null;
  try {
    const m = fs.readFileSync(path.join(HOME, ".config", "oficina-slack.env"), "utf8").match(/^SLACK_USER_TOKEN=\s*["']?(xoxp-[^"'\s]+)/m);
    v = m ? m[1] : null;
  } catch (e) { v = null; }
  if (!PRUEBAS) tokenCache = { t: Date.now(), v };
  return v;
}
async function refrescaConfig(home = HOME) {
  const P = fs.promises;
  try { const txt = await P.readFile(path.join(home, ".config", "canal-slack.env"), "utf8"); cfgCache = { t: Date.now(), v: cfg(txt) }; } catch (e) {}
  try { const t = await P.readFile(path.join(home, ".config", "oficina-slack.env"), "utf8"); const m = t.match(/^SLACK_USER_TOKEN=\s*["']?(xoxp-[^"'\s]+)/m); tokenCache = { t: Date.now(), v: m ? m[1] : null }; }
  catch (e) { tokenCache = { t: Date.now(), v: null }; }
  return { cfg: cfgCache.v, token: !!tokenCache.v };
}
alAbrir(() => setInterval(() => { refrescaConfig().catch(() => {}); }, CFG_MEMORIA_MS).unref());
const CLAVE = require("crypto").randomBytes(24).toString("hex");
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
// v621: la oficina en el móvil por Tailscale, con «tailscale serve --https=4443 http://127.0.0.1:4317»
// (solo tailnet; nada de funnel ni 0.0.0.0). Serve deja el Host del nombre MagicDNS, llega desde 127.0.0.1 y pone
// Tailscale-User-Login con la identidad de verdad (la que mande el cliente la sustituye). El modo lo da un fichero privado,
// ~/.config/oficina-movil.json { "origen": "https://<equipo>.<tailnet>.ts.net:4443", "usuario": "<login de Tailscale>" }, nunca
// el Host: sin él, la oficina es solo local como siempre. Con él: ese Host + 127.0.0.1 + ese usuario = como la página local.
function leeMovil(home = HOME) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(home, ".config", "oficina-movil.json"), "utf8")); } catch (e) { return null; }
  if (!j || typeof j.origen !== "string" || typeof j.usuario !== "string") return null;
  let u; try { u = new URL(j.origen); } catch (e) { return null; }
  const usuario = j.usuario.trim().toLowerCase();
  if (u.protocol !== "https:" || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(u.hostname) || u.username || u.password
    || u.pathname !== "/" || u.search || u.hash || /\/./.test(j.origen.replace(/^https:\/\//, ""))) return null;
  if (!usuario || usuario.length > 254 || /[\s\x00-\x1f]/.test(usuario)) return null;
  return { origen: u.origin, host: u.host, usuario };
}
let MOVIL = PRUEBAS ? null : leeMovil();
const deLoopback = (req) => /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/.test((req.socket && req.socket.remoteAddress) || "");
function esMovil(req, m = MOVIL) {
  const login = String(req.headers["tailscale-user-login"] || "").trim().toLowerCase();
  return !!m && req.headers.host === m.host && deLoopback(req) && !!login && login === m.usuario;
}
// el Host vale si es el local de siempre o el del móvil con su identidad; el Origin, el que toca a ESE Host (no se mezclan)
const hostOk = (req, hosts = HOSTS) => hosts.has(req.headers.host || "") || esMovil(req);
function origenOk(req, origen = req.headers.origin || "", hosts = HOSTS) {
  if (esMovil(req)) return origen === MOVIL.origen;
  return hosts.has(req.headers.host || "") && hosts.has(origen.replace(/^https?:\/\//, ""));
}
const MENC = { coo: CONF.slack.ias.coo, claude: CONF.slack.ias.claude, cursor: CONF.slack.ias.cursor };
// v63: escribir en el log de envíos nunca debe tumbar el servidor
// v320: en las pruebas, lo que se anota se queda en memoria (anotados): antes iba al oficina-envios.log de verdad.
const anotados = [];
function anota(l) { if (PRUEBAS) { anotados.push(l); return; } if (DIARIO) DIARIO.linea(limpiaErr(l)); try { fs.mkdirSync(LOGS, { recursive: true }); fs.appendFileSync(path.join(LOGS, "oficina-envios.log"), `${new Date().toISOString()} ${l}\n`); } catch (e) {} }
let relanzados = [];
function relanzaPendientes(lista, lanzar = lanzaScript, logf = path.join(LOGS, "traspasos.log"), anotar = anota, barato) {
  relanzados = relanzados.filter((t) => Date.now() - t < 30 * MIN);
  // v491: el vigilante barato (mirada con un modelo pequeño), solo con VIGILANTE_BARATO=1 y solo para Claude (atender-slack.sh)
  if (barato === undefined) barato = String(cfg().VIGILANTE_BARATO || "").trim() === "1";
  const H = path.join(RAIZ.raiz(), "herramientas"), hechos = [];
  const orden = [...(lista || []).filter((r) => !r.proceso), ...(lista || []).filter((r) => r.proceso)];
  for (const r of orden) {
    if (r.proceso && relanzados.length >= 2) continue;
    if (relanzados.length >= 3) { anotar(`relanzo: tope de 3 cada 30 min; no relanzo a ${r.ia} en el hilo ${r.hilo}`); break; }
    let ok = false, mira = false;
    if (r.ia === "Coo") ok = lanzar([path.join(H, "avisar-coo.sh"), CH, r.hilo, r.quien, r.ts], `hilo ${r.hilo} relanzo a Coo`, { hilo: r.hilo, ia: "Coo" });
    else {
      const f = path.join(os.tmpdir(), `slack-relanzo-${Date.now()}-${r.ia}.json`);
      mira = !!(barato && r.proceso && r.oficina && r.textoMirada && r.ia !== "Cursor");
      try { fs.writeFileSync(f, JSON.stringify({ text: mira ? r.textoMirada : r.texto, channel: CH, ts: r.ts, thread_ts: r.hilo, quien: r.quien, ...(r.oficina ? { oficina: true } : {}),
        ...(mira ? { mirada: true, normal: r.texto } : {}), ...(r.okCamino ? { ok_camino: true } : {}) })); ok = true; } catch (e) {}   // v773: atender-slack.sh comprueba en Slack el OK enlazado
      ok = ok && lanzar([path.join(H, r.ia === "Cursor" ? "atender-cursor-slack.sh" : "atender-slack.sh"), f], `hilo ${r.hilo} relanzo a ${r.ia}`, { hilo: r.hilo, ia: r.ia });
    }
    if (ok) marcaArranque(r.hilo, r.ia);   // v506
    relanzados.push(Date.now());
    const l = [new Date().toISOString(), ok ? "RELANZO" : "FALLO", r.ia, "slack", r.clave, (String(r.que || "") + (mira ? " · mirada barata" : "")).replace(/\s+/g, " ").slice(0, 140)].join("\t");
    try { fs.mkdirSync(path.dirname(logf), { recursive: true }); fs.appendFileSync(logf, l + "\n"); } catch (e) {}
    hechos.push(l);
  }
  return hechos;
}
const LLEVAR_LOG = path.join(HOME, ".canal-logs", "llevar-a-slack.log");
let llevados = null;
let llevadoT = 0; const LLEVAR_CADA = 2 * 60e3;
let llevadosB = new Map();
const bloqueLlevar = (c) => String(c || "").replace(/^llevar:[^:]+:/, "");
function llevaASlack(hilos, o = {}) {
  const ahoraT = o.ahora || Date.now(), d = new Date(ahoraT), log = o.log || LLEVAR_LOG;
  if (!llevados || o.log) { llevados = new Set(); llevadosB = new Map();
    try { for (const l of fs.readFileSync(log, "utf8").split("\n")) { const c = l.split("\t"), m = c[1]; if (m) { llevados.add(m); llevadosB.set(bloqueLlevar(m), Date.parse(c[0]) || 0); } } } catch (e) {} }
  const activo = "activo" in o ? !!o.activo : String(cfg().LLEVAR_A_SLACK || "").trim() === "1";
  const pausas = o.pausas || (((apuntesVuelta() || {}).ajustes || {}).pausas) || {};   // v627: sin bloquear
  const horario = d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 20;
  const turnoMio = "turno" in o ? !!o.turno : conTurno();
  // v496: el turno se relee cada minuto en cada equipo: justo al cambiar, el que lo pierde aún puede estar publicando (hasta ~1 min
  // en enterarse, más lo que tarde responder-slack.sh). El que lo acaba de coger espera 3 min; después ya ve en Slack lo que llevó
  // el otro (analizar no lo vuelve a llevar). (desde = 1: lo tenía antes de arrancar, sin espera)
  const desdeT = "turno" in o ? o.turnoDesde || 0 : (turno && turno.desde) || 0;
  const recien = desdeT > 1 && ahoraT >= desdeT && ahoraT - desdeT < 3 * MIN;
  const hechos = [];
  for (const h of hilos || []) {
    const x = h.llevar; if (!x || (h.estado && h.estado !== "humano")) continue;   // (v492: solo un tema que te toca)
    const p = pausas[h.tema || h.titulo]; if (p && (!p.hasta || p.hasta > ahoraT)) continue;
    const modo = !activo ? "PROPUESTA" : turnoMio && horario && !recien ? "PUBLICO" : null;
    if (!modo) continue;
    const clave = x.clave + (modo === "PROPUESTA" ? ":propuesta" : "");
    if (llevados.has(clave)) continue;
    const kB = bloqueLlevar(clave), yaB = llevadosB.get(kB);
    if (yaB !== undefined && ahoraT - yaB < 14 * 3600e3 && ahoraT >= yaB) continue;   // v492: ese bloque ya se llevó a otro hilo
    const ultL = "llevadoT" in o ? o.llevadoT : llevadoT;
    if (modo === "PUBLICO" && ahoraT >= ultL && ahoraT - ultL < LLEVAR_CADA) continue;   // v486: una cada 2 min
    if (modo === "PUBLICO") { llevadoT = ahoraT; if ("llevadoT" in o) o.llevadoT = ahoraT; }
    llevados.add(clave); llevadosB.set(kB, ahoraT);
    const linea = (r) => [new Date(ahoraT).toISOString(), clave, r, String(h.titulo || "").slice(0, 80), x.texto.replace(/\n/g, " ⏎ ")].join("\t");
    const apunta = (r) => { try { fs.mkdirSync(path.dirname(log), { recursive: true }); fs.appendFileSync(log, linea(r) + "\n"); } catch (e) {} hechos.push(linea(r)); };
    if (modo === "PROPUESTA") { apunta("PROPUESTA (sin publicar: falta el OK de Humano, LLEVAR_A_SLACK=1)"); continue; }
    const publica = o.publica || ((hilo, texto) => {
      const f = path.join(os.tmpdir(), `oficina-llevar-${process.pid}-${Date.now()}.txt`); fs.writeFileSync(f, texto);
      const BASH = bashDeGit("responder-slack.sh"); if (!BASH) { try { fs.unlinkSync(f); } catch (e) {} return Promise.resolve({ ok: false, err: "no encuentro Git Bash" }); }   // v785
      return run1(BASH, [path.join(__dirname, "..", "herramientas", "responder-slack.sh"), CH, hilo, f], { timeout: 90e3 })
        .then((r) => { try { fs.unlinkSync(f); } catch (e) {} return r; });
    });
    Promise.resolve(publica(h.ts, x.texto)).then((r) => { apunta(r && r.ok ? "PUBLICADO" : `FALLO ${limpiaErr((r && r.err) || "").replace(/\s+/g, " ").slice(0, 120)}`);
      anota(`pedido 13: ${r && r.ok ? "llevo al hilo" : "NO he podido llevar al hilo"} «${String(h.titulo || "").slice(0, 60)}» lo que pide el canal git`); });
  }
  return hechos;
}
function lanzaScript(args, etiqueta, al) {
  // v276: Git Bash donde esté (también %ProgramFiles%\Git, como acepta el instalador)
  const BASH = bashDeGit(path.basename(String(args[0] || "")));   // v356: la misma búsqueda que la escucha; v785: sin Git Bash, no se lanza (nunca WSL)
  if (!BASH) { errores.lanzar = `${etiqueta}: no encuentro Git Bash`; if (al) { marcaFin(al.hilo, al.ia, -1); pideRefresco(); } return false; }
  try {
    const t0 = Date.now(); const p = require("child_process").spawn(BASH, args, { detached: true, stdio: "ignore", windowsHide: true });
    notaLento(`arrancar «${path.basename(String(args[0] || "bash"))}»`, Date.now() - t0);   // v517
    p.on("error", (e) => { anota(`${etiqueta}: no se pudo lanzar (${limpiaErr(e.message)})`); errores.lanzar = `${etiqueta}: ${limpiaErr(e.message)}`; if (al) { marcaFin(al.hilo, al.ia, -1); pideRefresco(); } });
    // v508: al acabar su lanzador, la IA ha terminado (o no pudo): se apunta y se refresca ya (la respuesta acaba de salir)
    p.on("exit", (c) => { anota(`${etiqueta} rc=${c}`); if (al) { marcaFin(al.hilo, al.ia, c); pideRefresco(); } });
    p.unref(); return true;
  } catch (e) { anota(`${etiqueta}: no se pudo lanzar (${limpiaErr(e.message)})`); return false; }
}
// v63: los POST solo valen si vienen de la propia página de la oficina (Origin local y Sec-Fetch-Site same-origin,
// que el navegador pone y una web de fuera no puede falsificar). No para a un programa del propio PC decidido a
// falsificar cabeceras (podría igualmente leer el token del disco), pero sí cualquier uso accidental.
function postLocal(req) {
  const origen = req.headers.origin || "", sfs = req.headers["sec-fetch-site"] || "";
  return hostOk(req) && !!origen && origenOk(req, origen) && sfs === "same-origin";   // v621: o la página del móvil por Tailscale
}
// El encargo que la oficina le pasa a atender-slack.sh como Humano (v624: aparte, para que las pruebas usen el mismo).
function encargoComoHumano(texto, ts, hilo, extra) {
  const x = { ...(extra || {}) }; const escritura = x.escritura === true; delete x.escritura;
  return { text: texto, channel: CH, ts, thread_ts: hilo, quien: "Humano", oficina: true, escritura, ...x };
}
// v624: con Cursor apagado esto pasa a Claude; sin la marca de la oficina llegaba como un mensaje de Humano sin ID comprobado
// («no se puede comprobar el ID de Slack de quien escribe»). Lo lanza la oficina, como Humano: su marca, y nunca permiso de escritura.
function encargoCursorComoHumano(texto, ts, hilo) { return { text: texto, channel: CH, ts, thread_ts: hilo, quien: "Humano", oficina: true }; }
// Lanza atender-slack.sh igual que lo haría escucha-slack.js con un mensaje escrito a mano por Humano.
function lanzarClaudeComoHumano(texto, ts, hilo, extra) {
  const f = path.join(os.tmpdir(), `slack-mencion-${Date.now()}-oficina.json`);
  try { fs.writeFileSync(f, JSON.stringify(encargoComoHumano(texto, ts, hilo, extra))); } catch (e) { anota(`hilo ${hilo} no se pudo preparar el lanzamiento de Claude`); return; }
  const sc = RAIZ.herramienta("atender-slack.sh");
  anota(`hilo ${hilo} lanzo Claude como Humano (mensaje ${ts})`);
  if (lanzaScript([sc, f], `hilo ${hilo} Claude lanzado como Humano`, { hilo, ia: "Claude" })) marcaArranque(hilo, "Claude");   // v506/v508
}
// v765: GUARDIA de cierres. Un [hecho] solo cierra el tema si es de una IA (Coo, Claude, Cursor, Grok, Charla, Gus) o de Humano (su cuenta o la app «Oficina Humano»). El de
// cualquier otro (la oficina, Sistema/bot, coordinador, persona, desconocido) no cierra: el tema sigue como estaría sin ese [hecho]
// y queda una alarma para el jefe en .evidencia/cierres-bloqueados.log, una vez por mensaje.
const CIERRAN = new Set(["Coo", "Claude", "Cursor", "Grok", "Charla", "Gus", "Humano"]);
const cierraValido = (q) => CIERRAN.has(String(q || ""));
const logCierres = () => process.env.OFICINA_CIERRES_LOG || require("path").join(__dirname, "..", ".evidencia", "cierres-bloqueados.log");
const cierresVistos = new Set();
// v772: una IA parada que la oficina ya relanzó se escala al coordinador (nunca a «Te toca» de Humano). escaladosT: hora del primer
// escalado de cada atasco (hilo:desde), estable entre vueltas. Una línea por atasco en .evidencia/escalados.log (para el parte del jefe,
// como cierres-bloqueados.log): «AAAA-MM-DD HH:MM:SS | escalado | <hilo> | <a quién> | <IA> parado en «tema» …». En las pruebas solo
// se escribe con OFICINA_ESCALADOS_LOG (no se ensucia el de verdad).
const escaladosT = new Map(), escaladosVistos = new Set();
const logEscalados = () => process.env.OFICINA_ESCALADOS_LOG || (PRUEBAS ? "" : require("path").join(__dirname, "..", ".evidencia", "escalados.log"));
// v799 (los mismos escalados se repetían, una tanda por reinicio): lo ya
// escalado se guarda en disco (<escalados>-vistos.json junto al log: { "hilo:desde": ms }) y se lee al arrancar; 14 días como mucho
const vistosRuta = (LE) => LE.replace(/\.log$/i, "") + "-vistos.json";
let vistosDisco = null;
function yaEscalado(LE, k) {
  const f = vistosRuta(LE);
  if (!vistosDisco || vistosDisco.f !== f) { let o = {}; try { o = JSON.parse(fs.readFileSync(f, "utf8")) || {}; } catch (x) {} vistosDisco = { f, o }; }
  const o = vistosDisco.o; if (o[k]) return true;
  const ahora = Date.now(); for (const [x, t] of Object.entries(o)) if (!(ahora - t < 14 * 864e5)) delete o[x];
  o[k] = ahora; try { fs.mkdirSync(require("path").dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); } catch (x) {}
  return false;
}
function anotaEscalado(h) {
  const e = h.escalado, k = `${h.ts}:${e.desde || 0}`; if (escaladosVistos.has(k)) return; escaladosVistos.add(k);
  const LE = logEscalados(); if (!LE) return;
  if (yaEscalado(LE, k)) return;   // v799: ya escalado antes de un reinicio
  // v783: una alarma con su propio texto (la de confusión: «!! confusión HH:MM <persona> en «tema»: …») va tal cual
  if (e.texto) { try { fs.mkdirSync(require("path").dirname(LE), { recursive: true }); fs.appendFileSync(LE, `${new Date(e.t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" })} | ${e.tipo || "escalado"} | ${h.ts} | ${e.a} | ${e.texto}\n`); } catch (x) {} return; }
  // v786: la comprobación vencida de v774 trae desde = «comp:<hora>» (no la relanzó nadie): dice qué falta y para cuándo era; la hora del
  // relanzamiento, con hhmmSi (ms o segundos) y, si no se sabe, sin «a las …» (antes, «a las Invalid Date»)
  const comp = String(e.desde || "").match(/^comp:(.*)$/), hr = hhmmSi(comp ? comp[1] : e.desde), tema = e.tema || h.titulo || "";
  const que = comp ? `La comprobación de ${e.ia} en «${tema}» no ha llegado${hr ? ` (era para las ${hr})` : ""}`
    : e.porque ? `${e.ia} parado en «${tema}»: ${e.porque}${hr ? ` (desde las ${hr})` : ""}; no se le pregunta a Humano`   // v795
    : `${e.ia} parado en «${tema}»: relanzado por la oficina${hr ? ` a las ${hr}` : ""} y sigue sin bloque ni latido (${e.n || 1} despertar${(e.n || 1) > 1 ? "es" : ""})`;
  const linea = `${new Date(e.t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" })} | escalado | ${h.ts} | ${e.a} | ${que}\n`;
  try { fs.mkdirSync(require("path").dirname(LE), { recursive: true }); fs.appendFileSync(LE, linea); } catch (x) {}
}
// v805: cada escalado es una TAREA del coordinador al que va, con hora límite:
// 1 h de horario (L-V 8-20) desde el PRIMER escalado (el de <escalados>-vistos.json, que no se reinicia con la oficina). Va en
// h.escalado (desde0, limite) y en su línea de para-coord-salesforce.jsonl. Recogido = apuntado a mano en delegados, un latido en el
// hilo, o que ya no esté escalado (alguien lo movió). Pasada la hora sin recoger: UNA línea para el jefe en escalados.log (tipo
// «sin recoger», a «el jefe»), sin repetir ni tras reiniciar (clave «…:jefe» en el mismo -vistos.json).
const ESC_PLAZO = 60 * 60e3, escSinRecoger = new Set();
function limiteEscalado(t0, plazo = ESC_PLAZO) {
  let t = t0, falta = plazo;
  for (let i = 0; i < 40 && falta > 0; i++) {
    const d = new Date(t), ini = new Date(t), fin = new Date(t); ini.setHours(8, 0, 0, 0); fin.setHours(20, 0, 0, 0);
    if (d.getDay() === 0 || d.getDay() === 6 || t >= fin.getTime()) { const n = new Date(t); n.setDate(n.getDate() + 1); n.setHours(8, 0, 0, 0); t = n.getTime(); continue; }
    if (t < ini.getTime()) { t = ini.getTime(); continue; }
    const usa = Math.min(falta, fin.getTime() - t); t += usa; falta -= usa;
  }
  return t;
}
function vigilaEscalados(hilos, ahora = Date.now()) {
  const LE = logEscalados();
  for (const h of hilos || []) {
    const e = h && h.escalado; if (!e || !e.a || h.estado === "cerrado") continue;
    const k = `${h.ts}:${e.desde || 0}`;
    let t0 = +e.t || ahora;
    if (LE) { try { yaEscalado(LE, `${k}:v805`); } catch (x) {} const o = (vistosDisco && vistosDisco.o) || {}; if (o[k]) t0 = Math.min(t0, o[k]); else if (o[`${k}:v805`]) t0 = Math.min(t0, o[`${k}:v805`]); }
    const lim = limiteEscalado(t0);
    e.desde0 = t0; e.limite = lim;
    const recogido = !!((h.delegado && !h.delegado.auto) || h.latido);
    if (recogido) { e.recogido = true; continue; }
    if (ahora < lim) continue;
    e.sinRecoger = true;
    const kj = `${k}:jefe`; if (escSinRecoger.has(kj)) continue; escSinRecoger.add(kj);
    if (!LE || yaEscalado(LE, kj)) continue;
    const tema = e.tema || h.titulo || "";
    const linea = `${new Date(ahora).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" })} | sin recoger | ${h.ts} | el jefe | ${e.a} no ha recogido el escalado de las ${hhmm(t0)} en «${tema}» (plazo: las ${hhmm(lim)}): pásaselo o recógelo tú\n`;
    try { fs.mkdirSync(require("path").dirname(LE), { recursive: true }); fs.appendFileSync(LE, linea); } catch (x) {}
  }
}
// v783: un humano (Humano o un compañero; nunca una IA ni un bot) que responde en un hilo con señales de confusión o de
// fallo abre al momento una alarma para el coordinador, antes de que Humano lo vea: una línea en escalados.log vía anotaEscalado
// («!! confusión HH:MM <persona> en «tema»: <texto, 120>»). Una sola por mensaje (clave hilo:conf:ts; no se repite en cada vuelta).
// Solo mensajes de las últimas 6 h (al arrancar no se reabren las de días pasados). No publica nada en Slack.
const NO_HUMANO = new Set(["Coo", "Claude", "Cursor", "Grok", "Charla", "Gus", "Sistema", "la oficina", "canal", "?", ""]);
const CONFUSION = /\bwtf\b|no entiendo|otra vez|\?\?|\bjoe+r\b|\bfallos?\b|qu[eé] ha pasado|no me entero/i;
function alarmaConfusion(hs, ahora) {
  for (const m of (hs && hs.msgs) || []) {
    if (!m || NO_HUMANO.has(String(m.quien || ""))) continue;
    const t = tsMs(m.ts), txt = textoPlano(m.texto || "").replace(/\s+/g, " ").trim();
    if (!(ahora - t >= 0 && ahora - t < 6 * 3600e3) || /^\s*(?:🤖|:robot_face:)/u.test(txt) || !CONFUSION.test(txt)) continue;
    const tema = hs.titulo || textoPlano(((hs.msgs || [])[0] || {}).texto || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const sf = hs.sf || (() => { try { return COORD.detectaSF(hs, ((hs.msgs || [])[0] || {}).texto || ""); } catch (x) { return null; } })();
    anotaEscalado({ ts: hs.ts, titulo: tema, escalado: { tipo: "confusión", a: sf ? COORD.SF : "el jefe", t, desde: `conf:${m.ts}`,
      texto: `!! confusión ${hhmm(t)} ${m.quien} en «${tema}»: ${txt.slice(0, 120)}` } });
  }
}
function cierreBloqueado(hilo, m) {
  const k = `${hilo}:${m && m.ts}`; if (cierresVistos.has(k)) return; cierresVistos.add(k);
  const linea = `${new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" })} | cierre bloqueado | ${hilo} | ${(m && m.quien) || "?"} (msg ${m && m.ts}) puso [hecho] sin poder cerrar: el tema sigue abierto | ${textoPlano((m && m.texto) || "").replace(/\s+/g, " ").slice(0, 160)}\n`;
  try { const LC = logCierres(); fs.mkdirSync(require("path").dirname(LC), { recursive: true }); fs.appendFileSync(LC, linea); } catch (e) {}
}
// v155: la etiqueta de estado con la que acaba cada mensaje de una IA para Humano (pauta, punto 0)
//   [te toca: ¿OK a X?]   [lo hace: Claude — X]   [hecho]
function etiquetaDe(m) {
  if (!m) return null; const t = textoPlano(m.texto || ""); let toca = "", hace = null, hecho = false, hay = false, espera = null;
  // v764: el aviso de la oficina citaba «un [espera]/[hecho] posterior…» y salía como cierre; los
  // mensajes de la propia oficina («🤖 Oficina…», el bot) NUNCA son etiquetas: ni cierre, ni luces, ni «te toca»
  if (/^\s*(?:🤖|:robot_face:)\s*[*_]*\s*Oficina\b/u.test(t)) return null;
  for (const x of t.matchAll(/\[\s*(te toca|lo hace|hecho|espera)\s*:?\s*([^\]]*)\]/gi)) {
    if (!x[2].trim() && x[1].toLowerCase() !== "hecho" && /\p{L}/u.test(t.slice(x.index + x[0].length).replace(/\[\s*(te toca|lo hace|hecho|espera)\b[^\]]*\]/gi, ""))) continue;
    // v810 (#357, «Cierre de coordinación» de Coo: «…pongo en el hilo el texto literal con [te toca: ¿envío tal cual?]. No dejo
    // ninguna tarjeta… [lo hace: …] [espera: …]» salía en «Te toca» con «¿envío tal cual?»): un [te toca: …] CON texto que va dentro
    // de una frase (justo detrás de «con/un/una/el/la/pongo/dejo…»), con más frase detrás, en un mensaje que acaba con OTRAS
    // etiquetas, también solo la nombra: mandan las del final
    if (x[1].toLowerCase() === "te toca" && x[2].trim() && /\b(?:con|un|una|el|la|del|al|cada|sin|pongo|pone|dejo|deja|escribo|escribe|meto|mete)\s*$/i.test(t.slice(Math.max(0, x.index - 20), x.index))) {
      const resto = t.slice(x.index + x[0].length), cola = resto.match(/(?:\s*\[\s*(?:te toca|lo hace|hecho|espera)\b[^\]]*\]\s*)+\s*$/i);
      if (cola && !/\[\s*te toca\b/i.test(cola[0]) && /\p{L}/u.test(resto.slice(0, resto.length - cola[0].length))) continue; }
    hay = true; const k = x[1].toLowerCase(), v = x[2].trim();
    // v638 (punto 5): una hora HH:MM no parte (ni un guion dentro de un nombre, «Proyecto-Datos»): separan —, –, « - » y unos dos puntos que no son de hora
    if (k === "espera") { const vp = protegeHoras(v), mm = vp.match(/^(.+?)\s*(?:[—–]|\s-\s|:)\s*([\s\S]*)$/);
      espera = { quien: sueltaHoras((mm && mm[1]) || vp).trim().slice(0, 60), que: sueltaHoras((mm && mm[2]) || "").trim().slice(0, 240) };
      if (/^proceso\b/i.test(espera.quien)) espera = { quien: espera.quien.replace(/^proceso\s*/i, "").trim() || "un proceso", que: espera.que, proceso: true };
      // v585 (provisional, pedido 19): «[espera: Humano — enviar a X]» no espera a un tercero: le toca a él (y así no se delega solo)
      else if (/^humano$/i.test(espera.quien)) { toca = toca || espera.que || "te toca a ti"; espera = null; } }
    else if (k === "te toca" && esperaTercero(v)) espera = esperaTercero(v);
    else if (k === "te toca") toca = v || "te toca a ti";
    // v630: «[lo hace: Charla — …]» no contaba como
    // encargo y el tema seguía en «te toca a ti»): Charla y Gus también son IAs a las que se encarga
    else if (k === "lo hace") { const va = COORDV.aCoo(v);   // v708: «[lo hace: <nombre> — …]» vale por Coo
      const ia = (va.match(/^(Claude|Cursor|Coo|Charla|Gus)\b/i) || [])[1]; const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
      const lista = (va.match(/^(?:(?:Claude|Cursor|Coo|Charla|Gus)\s*(?:,|\by\b|\be\b|\+|&|\/)?\s*)+/i) || [""])[0];
      const ias = [...new Set([...lista.matchAll(/Claude|Cursor|Coo|Charla|Gus/gi)].map((x) => cap(x[0])))];
      // v682 («[lo hace: Claude — búsqueda…] [lo hace: Cursor — búsqueda independiente]»: solo contaba la última y Claude
      // se perdía): varias etiquetas «lo hace» en un mensaje se suman; la primera sigue siendo hace.ia/hace.que (como antes)
      if (ia) { const que = COORDV.visible(va.replace(/^(?:(?:Claude|Cursor|Coo|Charla|Gus)\s*(?:,|\by\b|\be\b|\+|&|\/)?\s*)+[—–:-]?\s*/i, "")).slice(0, 140);
        const enc = ias.map((x) => ({ ia: x, que }));
        if (!hace) hace = { ia: cap(ia), ias, que, encargos: enc };
        else { for (const x of ias) if (!hace.ias.includes(x)) hace.ias.push(x); for (const x of enc) if (!hace.encargos.some((y) => y.ia === x.ia)) hace.encargos.push(x); } } }
    else hecho = v || true;
  }
  // v799: «Te toca (Persona1 y Persona2, no tú): … Texto para
  // pasarles si quieres: "…"» de una IA, en el hilo de Humano y sin etiqueta: la cabecera seguía con el OK viejo y el texto llevaba jerga
  // («candado de Coo/Grok»). Lo que tienen que hacer otras personas lo pasa Humano: sale como sí/no «¿OK a enviar esto a Persona1 y Persona2?»
  // con el texto para ellos de borrador (paraOtros). Una etiqueta [te toca: …] del mismo mensaje manda.
  let paraOtros = null;
  const po = !toca && !espera && t.match(/^\s*[*_]*\s*te toca\s*\(\s*([^()\n]{2,60}?)\s*,?\s*no\s+(?:a\s+)?t[uú]\s*\)\s*[*_]*\s*:?\s*([\s\S]*)$/i);
  if (po && !/^(?:humano|t[uú])$/i.test(po[1].trim())) {
    const a = po[1].replace(/\s+/g, " ").trim(), cuerpo = po[2].trim();
    const cit = cuerpo.match(/\b(?:texto|mensaje)\s+(?:para\s+(?:pas[aá]rse?l[oae]s?|ell[oa]s|[A-ZÁÉÍÓÚÑ][\wáéíóúñü]+)|que\s+(?:les\s+)?puedes\s+pasar)[^:\n"«“]{0,40}:\s*["«“]([^"»”]{3,600})["»”]/i);
    const borrador = cit ? cit[1].trim() : cuerpo.replace(/\s*\b(?:texto|mensaje)\s+para\s+pas[aá]rse?l[oae]s?\b[\s\S]*$/i, "").trim().slice(0, 600);
    toca = `¿OK a enviar esto a ${a}?`; paraOtros = { a, borrador }; hay = true;
  }
  return hay ? { toca: toca.slice(0, 160), hace, hecho, espera, paraOtros } : null;
}
// v638 (punto 3): a qué IAs nombra Humano en un mensaje («@Coo @Claude @Cursor miradlo», «miradlo los 3»), en orden Coo, Claude, Cursor
function iasNombradas(t) {
  const s = String(t || ""), hay = new Set();
  for (const m of s.matchAll(/[@＠](coo|claude|cursor)(?![\p{L}\d_])/giu)) hay.add(m[1][0].toUpperCase() + m[1].slice(1).toLowerCase());
  if (hay.size && /(?:^|[^\p{L}])(?:los|las|a)\s+(?:3|tres)(?![\p{L}\d])/iu.test(s)) ["Coo", "Claude", "Cursor"].forEach((x) => hay.add(x));
  return ["Coo", "Claude", "Cursor"].filter((x) => hay.has(x));
}
// v638 (auditoría 25/11, punto 5: en «Credenciales del proyecto», «[espera: Marta hasta las 15:00 — …]» salía «Esperando a Marta hasta
// las 15» y el resto, «00 — …»): los dos puntos de una hora HH:MM no separan nada. Se protegen antes de partir y se devuelven después.
const protegeHoras = (s) => String(s || "").replace(/(^|[^\d])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g, "$1$2∶$3");
const sueltaHoras = (s) => String(s || "").replace(/∶/g, ":");
// v638 (auditoría 25/11, punto 4: a las 17:09 Coo dijo «lo junto» y en juntados.txt no había nada): si una IA dice que ha juntado o
// delegado un tema, eso deja registro (juntados.txt: «<ts> <ts>»; delegados/<coordinador>.txt: el hilo). Si no está, la oficina no
// lo da por hecho: «dice hecho, sin registro». Solo lo que la IA dijo después de lo último de Humano. «Lo junto con Claude y Cursor»
// (juntar las respuestas, v157) no es juntar temas.
const DICE_JUNTADO = /(?:^|[^\p{L}])(?:(?:lo|los|las)\s+(?:he\s+|hemos\s+|ha\s+|han\s+)?junt(?:o|ado|amos|ada|ados|adas)(?![\p{L}])(?!\s+(?:con\s+)?(?:Claude|Cursor|Coo|Grok|vosotr|ellos|ellas|las\s+IAs|las\s+respuestas|tu\s+respuesta|la\s+respuesta|una\s+sola))|(?:he|hemos|ha|han|quedan?|est[aá]n?)\s+(?:juntad|unid|fusionad)[oa]s?(?![\p{L}])|junt(?:o|ado|amos)\s+(?:este|ese|el|los|ambos|los\s+dos)\s+(?:hilos?|temas?))/iu;
const DICE_DELEGADO = /(?:^|[^\p{L}])(?:(?:lo|la|los|las)\s+)?(?:he|hemos|ha|han)\s+delegad[oa]s?(?![\p{L}])|delegad[oa]s?\s+(?:a|en)\s+coord-|(?:^|[^\p{L}])lo\s+lleva\s+(?:ya\s+)?coord-/iu;
const NEGADO_HECHO = /(?:^|[^\p{L}])(?:no|ni|todav[ií]a\s+no|a[uú]n\s+no)\s+(?:lo\s+|los\s+|las\s+)?(?:he\s+|hemos\s+)?(?:junt|deleg)/iu;
function sinRegistroDe(conv, ts, L) {
  const tJ = Math.max(0, ...conv.filter((m) => m.quien === "Humano").map((m) => tsMs(m.ts)));
  const ms = conv.filter((m) => ["Coo", "Claude", "Cursor", "Charla", "Gus", "Grok"].includes(m.quien) && tsMs(m.ts) > tJ);
  const jun = (L && L.juntados) || { si: [] }, del = (L && L.delegados) || {};
  for (const m of ms.reverse()) {
    const t = textoPlano(m.texto || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ");
    if (NEGADO_HECHO.test(t)) continue;
    if (DICE_JUNTADO.test(t) && !(jun.si || []).some((p) => p[0] === ts || p[1] === ts))
      return { ia: m.quien, que: "juntado", donde: "no está en juntados.txt", t: tsMs(m.ts) };
    if (DICE_DELEGADO.test(t) && !del[ts]) return { ia: m.quien, que: "delegado", donde: "no está en delegados/", t: tsMs(m.ts) };
  }
  return null;
}
const NO_PERSONA = /^(Humano|Claude|Cursor|Coo|Grok|Gus|Charla|Slack|Chat|QA|PROD|UAT|OK|Te|Tu|Su|El|La|Lo|Los|Las|Un|Una|Aqu[ií]|Cuando|Av[ií]same|Dime)$/;
function esperaTercero(v) {
  const s = String(v || "");
  if (!/\b(av[ií]s[ae]me|av[ií]sanos|dime|dinos|cu[eé]ntame|reenv[ií]ame|p[aá]same)\b[^.?!]{0,40}\bcuando\b|\bcuando\b[^.?!]{0,40}\b(conteste|responda|diga|escriba|confirme|mande|env[ií]e|devuelva|pruebe|lo pruebe|revise|apruebe|suba)\b|^\s*esperando (a|la respuesta de)\b/i.test(s)) return null;   // v402: + pruebe, revise, apruebe, suba
  const nombres = [...s.matchAll(/(?:^|[^\p{L}])(\p{Lu}[\p{Ll}]{2,14})(?![\p{L}])/gu)].map((x) => x[1]).filter((n) => !NO_PERSONA.test(n));
  return nombres.length ? { quien: nombres[0], que: s.replace(/\s+/g, " ").trim().slice(0, 140) } : null;
}
const ESCRITURA = /escritura|\bDML\b|\bdeploy\b|\bdespleg|\binsert\b|en el org\b|crea(r|rlo|rla)? en (QA|PROD|UAT)\b/i;
const sinNegadas = (d) => String(d).replace(/\b(sin|ni|nada de)\s+(\S+\s+){0,2}?(escritura|DML|deploy|tocar|escribir)[^,.;)]*/gi, "");
function sinEncargos(t) {
  const out = []; let dentro = false;
  for (const l of String(t).replace(/\s+(?=\d{1,2}[.)]\s+Encargos?\s+(?:a|para)\s)/gi, "\n").split("\n")) {
    if (/^\s*(?:\d{1,2}[.)]\s*|[-•]\s*)?(?:#+\s*)?Encargos?\s+(?:a|para)\s+(?:Claude|Cursor|Coo|Grok|Criba)\b/i.test(COORDV.aCoo(l))) { dentro = true; continue; }
    if (dentro && (/^\s*\d{1,2}[.)]\s/.test(l) || /^\s*#/.test(l) || /^\s*(?:Para|Decisi[oó]n(?: de)?|Pregunta (?:a|para)) Humano\b/i.test(l))) dentro = false;
    if (!dentro) out.push(l);
  }
  return out.join("\n");
}
function leeOps(raw) {
  const t = sinEncargos(textoPlano(raw || "").replace(/[*_`]/g, "")).replace(/\s+(?=\d{1,2}\.\s+(?:[Oo]pci[oó]n\s+)?[A-E](?:\s*\(|\s*[.:)—–]))/g, "\n");
  const por = new Map();
  const add = (l, d) => { l = l.toUpperCase(); d = String(d).replace(/\[\s*(te toca|lo hace|hecho)\b[^\]]*\]/gi, "").replace(/\s+/g, " ").trim(); if (d.length >= 3 && !por.has(l)) por.set(l, d.slice(0, 240)); };
  for (const m of t.matchAll(/(?:^|[¿\s,;:])([A-E])\s*\(/g)) {
    const i = m.index + m[0].length; let d = 1, j = i;
    for (; j < t.length && d; j++) { if (t[j] === "(") d++; else if (t[j] === ")") d--; }
    if (!d && !/^\s*:/.test(t.slice(j))) add(m[1], t.slice(i, j - 1));
  }
  if (por.size < 2) for (const l of t.split("\n")) {                // en líneas
    const m = l.match(/^\s*(?:\d+\.\s*|[-•]\s*)?(?:[Oo]pci[oó]n\s+)?(?:\(([A-Ea-e])\)|([A-E])(?:\s*\([^)]*\))?\s*[.:)—–])\s*(.{3,})$/);
    if (m) add(m[1] || m[2], m[3]);
  }
  const ops = []; for (const l of "ABCDE") { if (!por.has(l)) break; ops.push({ l, t: por.get(l) }); }
  if (ops.length === 2 && /¿[^?¿]*\b(las dos|ambas)\b[^?¿]*\?/i.test(t)) ops.push({ l: "A+B", t: `las dos: A (${ops[0].t.slice(0, 80)}) y B (${ops[1].t.slice(0, 80)})` });
  const v = t.match(/\b[Vv]oto\b[^\n:]{0,30}?:?\s*(?:\(([A-Ea-e])\)|([A-E])(?![\p{L}]))([^\n.;]*)/u) || t.match(/\b([A-E])\s*\(voto\b/)
    || t.match(/\b([A-E])\s*\([^)]*\brecomiend[^)]*\)/i);
  return { ops, voto: v ? (v[1] || v[2] || "").toUpperCase() : "", porque: v && v[3] ? v[3].trim() : "" };
}
function opcionesDe(textos, extras = []) {
  let base = null, voto = "", porque = ""; const todas = {};
  for (const [i, raw] of [...textos, ...extras].entries()) {
    const r = leeOps(raw);
    if (!base && i < textos.length && r.ops.length >= 2) base = r.ops;
    for (const o of r.ops) (todas[o.l] = todas[o.l] || []).push(o.t);
    if (!voto && r.voto) { voto = r.voto; porque = r.porque; }
  }
  if (!base) return null;
  const esc = (l) => (l === "A+B" ? [...(todas.A || []), ...(todas.B || [])] : (todas[l] || [])).some((d) => ESCRITURA.test(sinNegadas(d)));   // v395
  return { ops: base.map((o) => ({ l: o.l, t: o.t, escritura: esc(o.l) })),
    voto: base.some((o) => o.l === voto) ? voto : "", porque: base.some((o) => o.l === voto) ? porque.slice(0, 160) : "" };
}
function botonesDe(opc, hace, quien) {
  return opc.ops.map((o) => {
    const ia = (o.t.match(/\b(Claude|Cursor|Coo)\b/) || [])[1]
      || (hace && (new RegExp(`\\b${o.l}\\b`).test(hace.que || "") || !/\b[A-E]\b/.test(hace.que || "")) ? hace.ia : "")
      || (IAS.includes(quien) ? quien : "Coo");
    return { l: o.l, t: o.t, escritura: o.escritura, recomendada: o.l === opc.voto, a: ia, texto: `@${ia} ${o.escritura ? "ok, " : ""}opción ${o.l}: ${o.t}`.slice(0, 400) };
  });
}
function pideOkDeBloque(b) {
  const e = b.estadoCab || null, hace = e && e.hace && e.hace.length ? { ia: e.hace[0], que: e.que || "" } : e && e.luego && e.luego.length ? { ...(e.luego.find((x) => /\bOK\b|visto bueno|aprobaci/i.test(x.que)) || e.luego[0]) } : null;
  const quien = !IAS.includes(b.de) ? "Coo" : b.de;
  const preg = (e && e.toca) || String(b.decision || b.tit || "").replace(/^(PARA HUMANO|Tu OK|DECISI[OÓ]N HUMANO|(?:Falta|Pendiente) de Humano)\s*:\s*/i, "");
  const bo = b.borrador ? null : borradorDe(b.cuerpo);
  return { pregunta: preg.replace(/\s+/g, " ").slice(0, String(b.decision || "").length > 300 ? 480 : 300), de: (hace && hace.ia) || quien,
    fuente: b.cuerpo || "", hace, quien, bloque: /^\d+$/.test(b.id) ? b.id : (b.hora || "") };
}
const RE_CHAT_B = /(?:💬\s*|(?:^|\n|[ \t]{2,})(?=Para\s))Para\s+([^\n:]+?)\s+por\s+([^\n:()]{2,30}?(?:\s*\([^\n()]{1,60}\))?):[ \t]*\n?([\s\S]*?)(?=\s*\[\s*(?:te toca|lo hace|hecho)\b|$)/i;
const CANAL_CHAT = /^(?:Slack|Google\s*Chat|Chat|WhatsApp|Teams|correo|e-?mail|Gmail|privado|DM|SMS|mensaje)\b/i;
function chatDe(t) {
  for (const c of String(t || "").replace(/\r/g, "").matchAll(new RegExp(RE_CHAT_B.source, "gi")))
    if (c[3].trim() && c[1].trim().length <= 60 && CANAL_CHAT.test(c[2].trim())) return { para: c[1].trim(), canal: c[2].trim(), borrador: c[3].trim().slice(0, 2000) };
  return null;
}
function borradorDe(t) {
  const s = String(t || "").replace(/\r/g, "");
  const c = chatDe(s); if (c) return c;
  for (const m of s.matchAll(/(?:^|\n|[ \t]{2,}|[*_]\s?)De:\s/g)) {
    const ini = m.index + m[0].indexOf("De:"), cola = s.slice(ini, ini + 700);
    const iP = cola.search(/\bPara:\s/), iA = cola.search(/\bAsunto:\s/);
    if (iP < 0 || iA < iP) continue;
    if (!new RegExp("humano|" + String(CONF.persona.nombre || "humano").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(cola.slice(0, iP))) continue;   // el «De:» es de la persona de config.local.json
    let txt = s.slice(ini).replace(/\s*\[\s*(?:te toca|lo hace|hecho)\b[\s\S]*$/i, "");
    const corte = txt.search(/\n[ \t]*(?:-{3,}[ \t]*(?:\n|$)|#{1,6}\s|\||\*\*|—\s)/); if (corte > 0) txt = txt.slice(0, corte);
    if (!/\n/.test(txt.trim()))   // (Grok, en una línea: los huecos dobles eran saltos de línea)
      txt = txt.replace(/[ \t]{2,}/g, "\n").replace(/[ \t]+(Para:|Asunto:)/g, "\n$1").replace(/[ \t]+·[ \t]+(En respuesta a:)/g, "\n$1")
        .replace(/^(Asunto:[^\n]*)\n(?!\n)/m, "$1\n\n");
    txt = txt.replace(/[*_]+(?=\s*$)/gm, "").trim();
    const para = (txt.match(/\bPara:\s*([^\n]*?)(?=\s+·\s|\s+CC:|\n|$)/) || [])[1] || "";
    if (txt.length > 40) return { para: para.replace(/[*_]/g, "").trim().slice(0, 120), canal: "correo", borrador: txt.slice(0, 3000) };
  }
  const hd = s.match(/(?:^|\n)#{2,4}[ \t]*(?:Mensaje|Texto|Borrador|Correo)\b([^\n]*\bpara\b[^\n]*)\n([\s\S]*?)(?=\n[ \t]*(?:\d+\.\s|#{1,6}\s|-{3,}|—\s)|$)/i);
  if (hd) {
    const cuerpo = hd[2].split("\n").filter((l) => !/^\s*\*\*[^*]+\*\*\s*$/.test(l)).join("\n").trim();
    const pm = hd[1].match(/\s(?:a|para)\s+(?!(?:Slack|Google|Chat|correo|Gmail|WhatsApp)\b)([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+y\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)?)/);
    const cm = hd[1].match(/\bpara\s+(Slack|Google Chat|correo|Gmail|WhatsApp)\b/i);
    if (cuerpo.length > 20) return { para: pm ? pm[1] : "", canal: cm ? cm[1] : "", borrador: cuerpo.slice(0, 3000) };
  }
  return null;
}
let orgsAqui = new Set();
async function leeOrgs() { try { const j = JSON.parse(await fs.promises.readFile(path.join(HOME, ".sfdx", "alias.json"), "utf8")); orgsAqui = new Set(Object.keys(j.orgs || j).map((x) => String(x).toLowerCase())); } catch (e) {} }
alAbrir(() => { leeOrgs(); setInterval(leeOrgs, 10 * MIN); });
const ORGS_NOMBRE = [[/\buat[-\s]?prod\b|\buat\s?full\b/i, "UAT-PROD", ["uat-prod", "uatprod", "uatfull"]], [/\buat\b/i, "UAT", ["uat"]],
  [/\bqa\b/i, "QA", ["qa"]], [new RegExp(`\\bprod\\b|\\b${require(path.join(__dirname, "..", "herramientas", "config.js")).reTexto(CONF.salesforce.orgProd)}\\b|\\bproducci[oó]n\\b`, "i"), "PROD", [String(CONF.salesforce.orgProd).toLowerCase(), "prod"]], [/\bsgag\b/i, "SGAG", ["sgag"]]];
const TAREA_A_MANO = /\b(?:abr(?:e|ir|as)|lanza(?:r|s)?|ejecuta(?:r|s)?|arranca(?:r|s)?|corre(?:r)?|inicia(?:r)?|entra(?:r)?(?:\s+en)?|log(?:u[eé]a(?:r|te)?|in))\b[^.?¿]{0,50}\b(?:sesi[oó]n|terminal|PowerShell|consola|CLI|cmd|navegador|Anypoint)\b|\bsf\s+org\s+login\b|\biniciar?\s+sesi[oó]n\b/i;
const FALTA_ORG = /\b(?:no\s+tiene|sin|necesita(?:s)?|hace\s+falta|requiere)\b[^.]{0,30}\bacceso\s+(?:al?\s+|a\s+la\s+)?(?:org|sandbox|humano\s?dev|QA|UAT|PROD)\b/i;
function tareaManual(pregunta, fuente, titulo, hace, url, aqui0) {
  const p = llanoS(String(pregunta || "")).replace(/\s+/g, " ").trim();
  if (!p || /[¿?]/.test(p)) return null;
  const f = textoPlano(String(fuente || "")).replace(/\s+/g, " ");
  if (!TAREA_A_MANO.test(p) && !FALTA_ORG.test(p) && !(FALTA_ORG.test(f) && /\b(?:abr|lanz|ejecut|arranc|inici|entr|sesi[oó]n|PowerShell|terminal)/i.test(p))) return null;
  const web = /\b(?:navegador|Anypoint|web)\b/i.test(p) && !/\b(?:PowerShell|terminal|consola|CLI|org)\b/i.test(p + " " + f);
  const que = p.slice(0, 160), hq = hace && hace.que ? llanoS(hace.que).replace(/\s+/g, " ").trim().slice(0, 140) : "";
  if (web) return { que, titulo: p.charAt(0).toUpperCase() + p.slice(1, 160), tipo: "otro", org: "", aqui: false, como: "Esto es tuyo: si es entrar en una web para las IAs, doble clic en «Navegador de las IAs.cmd» (el perfil de las IAs), entra una vez y ciérralo.", encargo: "", boton: "" };
  let o = null; for (const s of [p, hq, f, titulo || ""]) { o = ORGS_NOMBRE.find(([re]) => re.test(s)); if (o) break; }   // (v546: lo que dice la tarea, antes que el título del hilo)
  const org = o ? o[1] : "";
  const dadoDeAlta = !!o && o[2].some((a) => orgsAqui.has(a)), aqui = aqui0 !== undefined ? !!aqui0 : dadoDeAlta && conTurno();
  const paraF = (f.match(/\bpara\s+([^.;:¿?]{8,120}?)\s+(?:hace\s+falta|se\s+necesita|necesit[oa]s?|tienes\s+que)\b/i) || [])[1] || "";
  const sinSesion = que.replace(/^(?:abr(?:e|ir|as)|lanza(?:r)?|inicia(?:r)?|arranca(?:r)?)\s+(?:la\s+|una\s+)?(?:sesi[oó]n|terminal|consola|PowerShell)(?:\s+de\s+\S+)?(?:\s+en\s+(?:PowerShell|la\s+terminal|una\s+terminal))?\s*[:,.-]?\s*/i, "")
    .replace(/^y\s+/i, "").replace(/\s+(?:en|desde)\s+PowerShell\b/i, "").trim();
  const tarea = (paraF || hq || sinSesion || que).replace(/\s+/g, " ").trim();
  const enOrg = org && !new RegExp(`\\b${org.replace(/-/g, "\\W?")}\\b`, "i").test(tarea) ? ` en ${org}` : "";
  const tituloT = (tarea.charAt(0).toUpperCase() + tarea.slice(1) + enOrg).slice(0, 160);
  if (aqui) return { que, titulo: tituloT, tipo: "org", org, aqui: true,
    como: `No hace falta que abras nada: el Claude de la oficina trabaja en este equipo con PowerShell y la CLI de Salesforce, y ${org} está dado de alta aquí. Con tu OK lo hace él: «${tarea}».`,
    encargo: `@Claude ok: hazlo tú desde aquí, con la CLI de este equipo: ${tarea}${enOrg}.`, boton: "OK, que lo haga Claude aquí" };
  return { que, titulo: tituloT, tipo: "org", org, aqui: false,
    como: `Necesita un Claude con acceso a ${org || "ese org"}${!o ? "" : !dadoDeAlta ? ", y en este equipo no está dado de alta" : " en el equipo que tiene el turno"}. Pásale el encargo a una sesión de Claude Code que lo tenga (en este PC, cualquiera con la CLI de Salesforce). Nada con escritura sin tu OK.`,
    encargo: `Encargo de la oficina (hilo «${String(titulo || "").slice(0, 80)}»${url ? `, ${url}` : ""}): ${tarea}${enOrg}. Lee el hilo antes de empezar; en el org, solo lectura hasta que Humano dé el OK a lo que propongas.`,
    boton: "Copiar el encargo" };
}
// v618: la tarjeta de una acción de seguridad en PROD salía «¿Descongelo a <usuario> en PROD?» con «OK, adelante
// / No / Cámbialo…»: un clic habría abierto una acción de SEGURIDAD en producción. Ninguna (descongelar, desbloquear, contraseñas,
// activar o desactivar usuarios, permisos, perfiles, permission sets, tokens, rangos de IP, sesiones, MFA…) en PROD sale como botón:
// la tarjeta deja la pregunta y el aviso, sin OK ni opciones que respondan solas (pideOk.manual.tipo «seguridad», opciones []); solo
// «No». La página tiene la MISMA regla como segunda barrera (SEG_PROD en public/index.html; pruebas/prod-seguridad.js las compara).
const SEG_PROD_ENTORNO = require(path.join(__dirname, "..", "herramientas", "config.js")).prodEntornoRe(CONF.salesforce.orgProd);
const SEG_PROD_ACCION = /(des)?congel|unfreeze|freeze|desbloque|bloque[ao]r|contrase[nñ]a|password|reset|restablec|(des)?activ\p{L}*\s+(?:a\s+|al\s+|el\s+|la\s+|los\s+|las\s+)?(?:usuari|cuenta)|usuari\p{L}*\s+(?:in)?activ|permis|perfil|permission\s*sets?|profile|(^|[^\p{L}])tokens?(?!\p{L})|revoc|regener|rangos?\s+de\s+ip|ip\s+ranges?|login\s+ip|sesi[oó]n|sesiones|session|(^|[^\p{L}])(?:mfa|2fa|sso|saml)(?!\p{L})|doble\s+factor|autenticaci[oó]n|certificad|credencial/iu;
const AVISO_SEG_PROD = "Acción de seguridad en PROD: escríbelo tú en el hilo con una frase explícita (qué, a quién y en PROD). Desde aquí no hay botón de sí.";
function seguridadProd(t) { const s = String(t || ""); return SEG_PROD_ENTORNO.test(s) && SEG_PROD_ACCION.test(s); }
// v618 (punto 4): la retención (retenidos.txt) solo te pone en «Te toca» si dice EXPRESAMENTE que la decisión es tuya: «decide
// Humano», «decisión de Humano», «le toca a Humano», «OK de Humano», «Humano tiene que…», «decisión tuya», «te toca». Si no, la tiene una
// IA o el jefe: no es tuyo todavía.
const RETENIDO_TUYO = /\b(?:decid[ea]n?|decisi[oó]n|le\s+toca|toca|ok|visto\s+bueno|respuesta|elige|responde|contesta)\s+(?:a\s+|de\s+|del\s+)?Humano\b|\bHumano\s+(?:decide|elige|tiene\s+que|debe|da\s+el\s+ok|contesta|responde)\b|\b(?:decisi[oó]n|decide|te\s+toca)\s*(?:es\s+)?:?\s*(?:tuya|t[uú]|a\s+ti)(?![\p{L}])|^\s*te\s+toca\b|\bespera\s+(?:a\s+)?(?:Humano|tu\s+(?:ok|decisi[oó]n|respuesta))\b/iu;
// v618 (mismo tema): la lectura terminada en PROD se quedó en el canal git y en el hilo solo había «⚠️ No he hecho el cambio…»; la
// oficina decía «queda tu decisión» con un botón de sí. Un bloque de una IA, después de lo último que dijiste, con el resultado de una
// LECTURA (consulta, sf data query, SOQL…), sin nada de una IA en el hilo después (los avisos de atender-slack.sh no cuentan), está
// PENDIENTE DE ENTREGAR: eso es lo que se ve, no una decisión.
const LECTURA_HECHA = /\blectura\s+(?:en\s+|de\s+|del\s+)?(?:prod\w*|producci[oó]n|qa|uat|humano\s?dev|org|sandbox)\b|\bs[oó]lo\s+lectura\b|\bsf\s+data\s+query\b|\bSOQL\b|\bconsulta\s+(?:hecha|en\s+(?:prod|qa|uat))\b|\bresultado\s+de\s+la\s+(?:lectura|consulta)\b/i;
const AVISO_SCRIPT = /^\s*(?:⚠️|:warning:)\s*(?:No he hecho el cambio|He terminado)/;
// (v618: solo el bloque de la IA a la que se le ENCARGÓ en este hilo después de lo último tuyo —la nombra otro: «@Claude …», «Claude saca en solo lectura…», «[lo hace: Claude — …]»—,
// publicado después del encargo, que no sea un cruce o una tercera lectura, y que empiece con el resultado de una lectura; así no
// cuenta un bloque de otro tema del mismo proyecto)
const CRUCE_TIT = /tercera\s+lectura|\bcruce\b|\bCONFORME\b|coordinaci[oó]n|\bacuse\b/i;
function porEntregarDe(bloques, conv, tJ, esIA) {
  const enc = [];
  for (const m of conv || []) {
    const t = tsMs(m.ts); if (t <= tJ || !(m.quien === "Humano" || esIA(m.quien))) continue;
    const x = String(m.texto || "");
    for (const r of COORDV.aCoo(x).matchAll(/\b(Claude|Cursor|Coo)\b/gi)) { const ia = r[1].charAt(0).toUpperCase() + r[1].slice(1).toLowerCase(); if (ia !== m.quien) enc.push({ ia, t }); }
  }
  if (!enc.length) return null;
  const b = (bloques || []).filter((x) => x.t > tJ && esIA(x.de) && enc.some((e) => e.ia === (x.de === "Grok" ? "Coo" : x.de) && x.t >= e.t - 60e3)
    && !CRUCE_TIT.test(String(x.tit || "")) && LECTURA_HECHA.test(`${x.tit || ""}\n${String(x.cuerpo || "").slice(0, 600)}`) && !(x.faltan || []).length).sort((a, c) => a.t - c.t).pop();
  if (!b) return null;
  // (si la decisión para Humano la ha subido OTRA IA en su propio bloque —el cruce de Coo con «PARA HUMANO», y esta lectura es su
  // aportación—, eso es lo que te toca: no hay nada pendiente de entregar)
  if ((bloques || []).some((x) => x !== b && x.t > tJ && !!x.pideHumano && (x.de === "Grok" ? "Coo" : x.de) !== (b.de === "Grok" ? "Coo" : b.de))) return null;
  if ((conv || []).some((m) => tsMs(m.ts) > b.t && esIA(m.quien) && !AVISO_SCRIPT.test(String(m.texto || "")))) return null;
  return { de: b.de === "Grok" ? "Coo" : (b.de || "Claude"), t: b.t, tit: String(b.tit || "").replace(/\s+/g, " ").slice(0, 140), id: b.id || "" };
}
function borradorCitado(preg) {
  const m = String(preg || "").match(/\b(?:mando|mandamos|env[ií]o|enviamos|escribo|escribirle|digo|decirle|contesto|respondo|paso|pongo)\s+(?:a|al|en)\s+([^«»?¿:]{2,60}?)\s*:?\s*«([^«»]{3,600})»/i);
  return m ? { para: m[1].trim(), canal: "", borrador: m[2].trim() } : null;
}
function llanoS(t) { return require(path.join(__dirname, "..", "herramientas", "llano.js")).llano(t); }
const ID_BLOQUE = /`?\b[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*-(?:(?=[0-9a-f]*\d)[0-9a-f]{6,12}|20\d{6})\b`?/g;
const QUE_VACIO = /^(?:(?:acuse|aviso|avisos|voto|votos|timbre|nota|cruce|respuesta|coordinaci[oó]n|correcci[oó]n|cierre|resumen|estado)(?:\s+(?:de|del|sobre|a|al|para|en))?\s*)+$/i;
function quePasaDe(tit) {
  let s = String(tit || ""); const i = s.lastIndexOf("]"); if (i >= 0) s = s.slice(i + 1);
  s = s.replace(ID_BLOQUE, " ");
  s = s.replace(/^(?:[\s·—–-]*(?:#+\s*)?(?:\d+\s*·\s*)?(?:Claude|Cursor|Coo|Grok|OCA|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}:\d{2}(?:\s*UTC)?)\b)+/i, "");
  s = s.replace(/^[\s·:—–-]*(?:acuse|cruce|borrador|nota|correcci[oó]n|coordinaci[oó]n)\s*[:·—–-]\s+(?=\S)/i, "")
    .replace(/[\s;,.·—–-]*(?:y\s+)?(?:pido|pide|piden|pedimos)\s+(?:el\s+|tu\s+)?OK\s+(?:a|de)\s+Humano\b[^;·]*$/i, "");
  const r = llanoS(s).replace(/^[\s·:—–-]+|[\s·:—–-]+$/g, "").slice(0, 140);
  const nucleo = r.replace(/\([^()]*\)/g, " ").replace(/[\s·:—–\-/`]+/g, " ").trim();
  return nucleo.length < 4 || QUE_VACIO.test(nucleo) ? "" : r;
}
function llevarDe(b, hilo) {
  const p = pideOkDeBloque(b);
  let preg = llanoS(p.pregunta).replace(/^\s*te toca\s*:?\s*/i, "").replace(/\s+(?:en|por)\s+Slack\s*\.?$/i, "").replace(/[[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 220);
  if (preg.length < 4) return null;
  const letras = preg.length < 80 ? [...new Set(preg.match(/\b[A-E]\b(?!\s*\()/g) || [])] : [];
  if (letras.length === 1) {
    const d = String(p.fuente || "").replace(/[*_`]/g, "").match(new RegExp(`\\b${letras[0]}\\b\\s*\\(([^()\\n]{5,140})\\)`));
    if (d) preg = preg.replace(new RegExp(`\\b${letras[0]}\\b(?!\\s*\\()`), `${letras[0]} (${llanoS(d[1]).replace(/\s+/g, " ").trim()})`).slice(0, 260);
  }
  const opc = opcionesDe([p.fuente, p.pregunta]);
  const rec = opc && opc.voto ? opc.ops.find((o) => o.l === opc.voto) : null;
  const deId = (String(b.id || "").match(/^(claude|cursor|coo)\b/i) || String(b.tit || "").match(/^(claude|cursor|coo)\b/i) || [])[1];
  const de = b.de && b.de !== "Grok" ? b.de : !b.de && deId ? deId[0].toUpperCase() + deId.slice(1).toLowerCase() : "Coo", qp = quePasaDe(b.tit);
  const l1 = `📋 Humano: en el canal de las IAs (${de}, ${hhmm(b.t)})${qp ? `: «${qp}»` : ""}. Nadie te lo había preguntado aquí.`
    + (rec ? ` Recomendada: ${rec.l}, ${llanoS(rec.t).replace(/[.\s]+$/, "").slice(0, 140)}${opc.porque ? ` (${llanoS(opc.porque).replace(/[.\s]+$/, "").slice(0, 120)})` : ""}.` : "");
  const hace = IAS.includes(p.de) ? p.de : "Coo";
  return { clave: `llevar:${hilo}:${b.id || b.t}`, texto: `${l1}\n[te toca: ${preg}] [lo hace: ${hace} — seguir con lo que decidas]`, de, hace, t: b.t };
}
function okParaClaude(m) {
  if (!m) return false; const e = etiquetaDe(m); if (e) return !!(e.hace && e.hace.ia === "Claude");
  const t = textoPlano(m.texto || ""); return /\b(ok|okey)\b/i.test(t) && /\?/.test(t) && /\bclaude\b/i.test(t);
}
function esOkHumano(t) { return require(path.join(__dirname, "..", "herramientas", "regla-ok.js")).esOk(t); }
// v598: el aviso de un OK no afirma lo que el OK no abre (misma regla que atender-slack.sh, v589c). Sin entorno en el texto, depende de la
// última pregunta de la IA, que aquí no se lee: se dice así.
function avisoOkEscritura(texto, siAbre = "✍️ OK enviado: Claude hace lo que propuso.") {
  const R = require(path.join(__dirname, "..", "herramientas", "regla-ok.js")), d = (alcancePregunta) => R.decideEscritura({ texto, oficina: true, base: true, quien: "Humano", alcancePregunta });
  const r = d("");
  if (r.ok) return siAbre;
  if (d("QA").ok) return "✍️ OK enviado a Claude. No dice el entorno: solo escribirá si la pregunta a la que respondes nombra uno (QA o UAT); si no, te lo preguntará en el hilo.";
  return `OK enviado, pero Claude no escribirá en ningún org: ${r.causa}.`;
}
const CORTESIA = new Set(["gracias", "muchas", "mil", "perfecto", "perfect", "genial", "vale", "ok", "okey", "okay", "guay", "top", "crack", "maquina", "máquina",
  "de", "lujo", "estupendo", "buen", "buenisimo", "buenísimo", "trabajo", "bien", "hecho", "a", "todos", "chicos", "equipo", "thanks", "thank", "you", "merci", "tío", "tio", "y", "muy"]);
function esCortesia(t) {
  const limpio = String(t || "").replace(/<@[A-Z0-9]+>|@\w+/g, " ").toLowerCase();
  if (/\?/.test(limpio) || limpio.length > 80) return false;
  const pal = limpio.normalize("NFC").split(/[^a-záéíóúüñ+]+/i).filter(Boolean);
  return pal.some((w) => /^(gracias|thanks|thank|merci)$/.test(w)) && pal.every((w) => CORTESIA.has(w));
}
// tema zombi: un aviso que solo agradecía («Fulana ha contestado… Gracias. No pide
// nada más.») reabría un tema que Humano había quitado: un aviso de Charla, Gus u otra IA que solo agradece, o que dice
// que no pide nada, no es una novedad. Una PERSONA que pide algo (o cualquier aviso con pregunta) sí lo es, como en Slack.
const SIN_PETICION = /\bno\s+(?:te\s+)?pide\s+nada(?:\s+m[aá]s)?\b|\bsin\s+nada\s+(?:m[aá]s\s+)?(?:pendiente|que\s+hacer)\b|\bno\s+requiere\s+(?:ninguna\s+)?(?:acci[oó]n|respuesta)\b/i;
function avisoSinPeticion(m) {
  if (!m || ![...IAS, "Charla", "Gus", "Sistema"].includes(m.quien)) return false;
  const txt = textoPlano(m.texto || "").replace(/\s+/g, " ").trim();
  if (/\?/.test(txt)) return false;
  const citado = (txt.match(/[«"“]([^»"”]{1,200})[»"”]/) || [])[1];
  return SIN_PETICION.test(txt) || esCortesia(txt) || (!!citado && esCortesia(citado));
}
function lanzarCursorComoHumano(texto, ts, hilo) {
  const f = path.join(os.tmpdir(), `slack-cursor-${Date.now()}-oficina.json`);
  try { fs.writeFileSync(f, JSON.stringify(encargoCursorComoHumano(texto, ts, hilo))); } catch (e) { anota(`hilo ${hilo} no se pudo preparar el lanzamiento de Cursor`); return; }
  const sc = RAIZ.herramienta("atender-cursor-slack.sh");
  anota(`hilo ${hilo} lanzo Cursor por API como Humano (mensaje ${ts})`);
  if (lanzaScript([sc, f], `hilo ${hilo} Cursor lanzado como Humano`, { hilo, ia: "Cursor" })) marcaArranque(hilo, "Cursor");   // v506/v508
}
// ---------- apuntes de Humano (v39): notas por tema y recordatorios ----------
// Fichero propio (~/.oficina/apuntes.json), fuera de ~/.config y ~/.canal-logs, que leen las IAs.
const APUNTES = path.join(HOME, ".oficina", "apuntes.json");
function leeApuntes(f = APUNTES) { try { return apuntesLimpios(JSON.parse(fs.readFileSync(f, "utf8"))); } catch (e) { return { notas: {}, recordatorios: [] }; } }   // v556: claves limpias
// v627: lo que lee la vuelta (analizar, llevaASlack), sin bloquear: lo último leído y, a los 2 s, la lectura nueva en asíncrono.
// GET/POST /api/apuntes siguen leyendo en el momento; lo que escribe el POST entra en la caché (LECTOR_VUELTA.pon) al guardarlo.
const apuntesDeTexto = (txt) => { try { return apuntesLimpios(JSON.parse(txt)); } catch (e) { return { notas: {}, recordatorios: [] }; } };
const apuntesVuelta = (f = APUNTES) => LECTOR_VUELTA(f, apuntesDeTexto);
function apuntes(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
  const origen = req.headers.origin || "";
  if (!hostOk(req) || (origen && !origenOk(req, origen)))   // v621: o el móvil por Tailscale
    return fin(403, { ok: false, error: "origen no permitido" });
  if (req.method === "GET") return fin(200, { ok: true, ver: 0, ...leeApuntes() });
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  // v167: sin turno, solo lectura (pausas, notas y fijados son del equipo que atiende; viajan con el turno)
  if (!conTurno()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno }, ...leeApuntes() });
  if (!/application\/json/.test(req.headers["content-type"] || "")) return fin(415, { ok: false, error: "json" });
  let cuerpo = "";
  req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 1500000) req.destroy(); });
  req.on("end", () => { try {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || typeof j !== "object") return fin(400, { ok: false, error: "json roto" });
    if (j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const a = leeApuntes();
    // v63: versión: si otra pestaña guardó entre medias, no se pisa; se devuelven los datos buenos
    if (j.ver !== undefined && +j.ver !== +(a.ver || 0)) return fin(409, { ok: false, error: "cambiado en otra pestaña", ...a });
    a.ver = (+a.ver || 0) + 1;
    if (j.notas && typeof j.notas === "object") a.notas = Object.fromEntries(Object.entries(j.notas).filter(([k, v]) => typeof v === "string" && v.trim()).map(([k, v]) => [String(k).slice(0, 200), v.slice(0, 20000)]));
    if (j.ajustes && typeof j.ajustes === "object") {
      if (JSON.stringify(j.ajustes).length > 400000) return fin(413, { ok: false, error: "ajustes demasiado grandes" });
      a.ajustes = j.ajustes;
    }
    // v63: sin nulos; fuera los ya avisados de hace más de 7 días; se quedan los 200 más NUEVOS
    if (Array.isArray(j.recordatorios)) a.recordatorios = j.recordatorios.filter((r) => r && typeof r === "object")
      .filter((r) => !(r.hecho && Date.now() - (+r.t || 0) > 7 * 86400e3)).slice(-200)
      .map((r) => ({ id: String(r.id || ""), t: +r.t || 0, texto: String(r.texto || "").slice(0, 300), hilo: String(r.hilo || ""), hecho: !!r.hecho }));
    try { fs.mkdirSync(path.dirname(APUNTES), { recursive: true }); const txt = JSON.stringify(a, null, 1); fs.writeFileSync(APUNTES + ".tmp", txt); fs.renameSync(APUNTES + ".tmp", APUNTES); LECTOR_VUELTA.pon(APUNTES, txt); }
    catch (e) { return fin(500, { ok: false, error: "no se pudo guardar" }); }
    fin(200, { ok: true, ...a });
    quizaSubirEstado(true);   // v167: la pausa o la nota viaja enseguida al estado compartido
  } catch (e) { fin(500, { ok: false, error: "error guardando" }); } });
}

// ---------- v656: adjuntos (oficina/adjuntos.js) ----------
// Pegar, arrastrar o 📎 en la caja de escribir: el fichero se queda en ~/.canal-logs/adjuntos/AAAA-MM-DD/ (nada sale a terceros). Mismas
// defensas que /api/apuntes (Host, Origin y Sec-Fetch-Site; la clave del arranque va en X-Oficina-Clave porque el cuerpo es el fichero).
const ADJ = require("./adjuntos.js"), ADJ_DIR = path.join(LOGS, "adjuntos");
function adjuntoRuta(req, res) { return ADJ.ruta(req, res, { dir: ADJ_DIR, clave: CLAVE, postLocal, conTurno, sinTurno, anota }); }

// ---------- v631: «💬 Feedback» (oficina/feedback.js) ----------
// Lo de quien usa la oficina, en ~/.oficina/feedback/; «Enviar» lo sube a feedback/<autor> en el remoto del repo de la instalación
// (OFICINA_REPO; OFICINA_FEEDBACK_REPO lo cambia). Mismas defensas que /api/apuntes, sin turno. o: para las pruebas.
const FEEDBACK = require("./feedback.js");
function feedbackRuta(req, res, o = {}) {
  return FEEDBACK.ruta(req, res, { dir: path.join(HOME, ".oficina", "feedback"), clave: CLAVE, hostOk, origenOk, postLocal, leeme: path.join(__dirname, "LEEME.md"),
    repo: process.env.OFICINA_FEEDBACK_REPO || REPO, cfg: () => FEEDBACK.leeConfig(), ...o });
}

function enviar(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!conTurno()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno } });   // v167
  if (!/application\/json/.test(req.headers["content-type"] || "")) return fin(415, { ok: false, error: "json" });
  let cuerpo = "";
  req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 20000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || typeof j !== "object") return fin(400, { ok: false, error: "json roto" });
    if (j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const hilo = String(j.hilo || ""), escrito = String(j.texto || "").trim();
    // v641 (auditoría 25/11, punto 5): «Cámbialo…» con un texto que solo aprueba («enviaselo», «tal cual») es un OK: sale como «ok, …»
    // (Coo leía «cámbialo» y volvía a pedir el OK). Con un cambio de verdad, tal cual.
    const texto = require(path.join(__dirname, "..", "herramientas", "regla-ok.js")).okDeCambialo(escrito) || escrito;
    // v656: adjuntos (ids de /api/adjunto): con alguno, el texto puede ir vacío
    const ra = ADJ.resuelve(j.adjuntos, ADJ_DIR); if (ra.error) return fin(400, { ok: false, error: ra.error });
    const adjs = ra.adjs;
    // v787: el correo entero para Coo (con el original citado) puede pasar de 3000: ese, hasta 12000
    if ((!texto && !adjs.length) || texto.length > (texto.startsWith(CORREO_R.ORDEN_COO) ? 12000 : 3000)) return fin(400, { ok: false, error: "texto vacío o demasiado largo" });
    if (!(estado.hilos || []).some((h) => h.ts === hilo)) return fin(400, { ok: false, error: "hilo desconocido" });
    const tok = tokenHumano();
    if (!tok) return fin(409, { ok: false, error: "falta el token en ~/.config/oficina-slack.env" });
    // v656: a Slack solo «📎 nombre (adjunto local)» de cada adjunto, nunca el fichero ni su ruta
    const t = [texto.replace(/(^|[\s(])@(coo)\b/gi, (_, a, n) => `${a}<@${MENC[n.toLowerCase()]}>`), ADJ.textoSlack(adjs)].filter(Boolean).join("\n");
    // v779: el mismo texto a este hilo hace menos de 2 min: no sale otra vez ni despierta a nadie
    const rsv = reservaEnvio(hilo, t);
    if (rsv.repetido) {
      anota(`hilo ${hilo} repetido: el mismo texto salió hace ${rsv.hace} s, no se vuelve a enviar`);
      return fin(200, { ok: true, repetido: true, url: rsv.ts ? enlace(rsv.ts, hilo) : "", despierta: [], aviso: `Ya lo enviaste hace ${rsv.hace} s: no lo mando otra vez.` });
    }
    let salio = false;
    try {
      const k = await slackPost({ channel: CH, thread_ts: hilo, text: t }, tok);
      anota(`hilo ${hilo} ${k.ok ? "ok " + k.ts : "error " + k.error} (${texto.length} car.)`);
      if (!k.ok) { rsv.suelta(); return fin(502, { ok: false, error: "Slack: " + k.error }); }
      rsv.apunta(k.ts); salio = true;
      cacheReplies.delete(hilo); setTimeout(tic, 1500);
      let despierta = [];
      // v656: lo que reciben las IAs de este PC: el texto y, con adjuntos, sus rutas (y los fotogramas de cada vídeo, que se esperan aquí)
      const paraIA = adjs.length ? texto + await ADJ.textoIA(adjs) : texto;
      if (adjs.length) anota(`hilo ${hilo} con ${adjs.length} adjunto(s) local(es): ${adjs.map((a) => a.id).join(", ")}`);
      if (!adjs.length && esCortesia(texto)) {   // v99: solo un agradecimiento: se publica, pero no se despierta a nadie
        fin(200, { ok: true, url: enlace(k.ts, hilo), despierta: [], aviso: "Era un agradecimiento: no he despertado a nadie." });
        [1500, 11000].forEach((ms) => setTimeout(() => { tic(true).catch(() => {}); }, ms));
        return;
      }
      if (/@coo\b/i.test(texto)) {
        const sc = RAIZ.herramienta("avisar-coo.sh");
        if (lanzaScript([sc, CH, hilo, "Humano", k.ts, ["Claude", "Cursor"].filter((n) => new RegExp(`@${n}\\b`, "i").test(texto)).join(","), ...(adjs.length ? [ADJ.rutasCoo(adjs)] : [])], `hilo ${hilo} aviso a Coo`, { hilo, ia: "Coo" })) { despierta.push("Coo"); marcaArranque(hilo, "Coo"); }   // v157: «varias» → Coo da la única respuesta
      }
      let aviso = "";
      if (!/@claude\b/i.test(texto) && esOkHumano(texto)) {
        const hh = (estado.hilos || []).find((x) => x.ts === hilo), ultIA = hh && (hh.msgs || []).filter((m) => m.quien !== "Humano").pop();
        if (okParaClaude(ultIA)) {
          lanzarClaudeComoHumano(`${paraIA}\n(Es el OK de Humano a lo que propuso ${ultIA.quien} en este hilo: «${String(ultIA.texto).replace(/\s+/g, " ").slice(0, 400)}». Lo haces tú, Claude.)`, k.ts, hilo, { escritura: true });
          despierta.push("Claude"); anota(`hilo ${hilo} OK de Humano a Coo pasado a Claude ${k.ts}`);
          aviso = avisoOkEscritura(texto, "✍️ Tu OK le llega también a Claude, que es quien lo hace.");   // v598
        }
      }
      if (/@(claude|cursor)\b/i.test(texto)) {
        const PRIV = /\bcont[eé]sta(le)?\b|\bresp[oó]nde(le)?\b|\bd[ií]le (a|que)\b|por privado|por dm|\bescr[ií]bele\b/i;
        const esOk = esOkHumano(texto) || j.ok_escritura === true;
        const pideCodigo = /\b(rama|fix|arregl\w*|aplica\w*|implementa\w*|commits?|s[uú]bel[ao]s?|programa\w*)\b/i.test(texto);
        if (esOk && /@claude\b/i.test(texto) && /(^|[^a-z])PRs?([^a-z]|$)|pull ?request/i.test(texto) && !pideCodigo) {
          lanzarClaudeComoHumano(paraIA, k.ts, hilo, { solo_pr: true }); despierta.push("Claude");
          aviso = "OK para abrir la PR: Claude la abre.";
        }
        // v135: lo mismo para que Claude conteste por privado (solo responder-privado.sh, nada de orgs)
        else if (esOk && /@claude\b/i.test(texto) && PRIV.test(texto)) {
          lanzarClaudeComoHumano(paraIA, k.ts, hilo, { solo_priv: true }); despierta.push("Claude");
          aviso = "OK para contestar por privado: Claude lo envía.";
        }
        else if (esOk && /@claude\b/i.test(texto)) {
          lanzarClaudeComoHumano(paraIA, k.ts, hilo, { escritura: true }); despierta.push("Claude");
          anota(`hilo ${hilo} OK de Humano desde la oficina ${k.ts}`);
          aviso = avisoOkEscritura(texto);   // v598
          if (/@cursor\b/i.test(texto)) { lanzarCursorComoHumano(paraIA, k.ts, hilo); despierta.push("Cursor"); }
        }
        else {
          if (/@claude\b/i.test(texto)) { lanzarClaudeComoHumano(paraIA, k.ts, hilo); despierta.push("Claude"); }
          if (/@cursor\b/i.test(texto)) { lanzarCursorComoHumano(paraIA, k.ts, hilo); despierta.push("Cursor"); }
        }
      }
      fin(200, { ok: true, url: enlace(k.ts, hilo), despierta, aviso });
      // v92: releer Slack enseguida (y cuando suele llegar la respuesta) para que el panel lo vea sin esperar 15-30 s
      [1500, 11000, 22000].forEach((ms) => setTimeout(() => { tic(true).catch(() => {}); }, ms));
    } catch (e) { if (!salio) rsv.suelta(); fin(502, { ok: false, error: limpiaErr(e.message) }); }
  });
}

// v754: ¿lo publica una IA o un script y no Humano desde la página? (campo «autor» que no es Humano, o User-Agent de script)
function temaDeIA(req, j) {
  const autor = String((j && j.autor) || "").trim(), ua = String((req.headers && req.headers["user-agent"]) || "");
  return (!!autor && !/^humano$/i.test(autor)) || /\b(curl|node|undici|python|wget|powershell|axios|go-http|java|okhttp)\b/i.test(ua);
}
function crearTema(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!conTurno()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno } });   // v167
  if (!/application\/json/.test(req.headers["content-type"] || "")) return fin(415, { ok: false, error: "json" });
  let cuerpo = "";
  req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 20000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || typeof j !== "object" || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const limpia = (x, n) => String(x || "").replace(/[\r]/g, "").replace(/[<>]/g, "").trim().slice(0, n);
    const titulo = limpia(j.titulo, 90).replace(/\n/g, " "), objetivo = limpia(j.objetivo, 220).replace(/\n/g, " ");
    const origen = limpia(j.origen, 40), quien = limpia(j.quien, 60), detalle = limpia(j.detalle, 2500);
    const desp = Array.isArray(j.despierta) ? j.despierta.filter((x) => ["Claude", "Coo", "Cursor"].includes(x)) : [];
    if (!titulo) return fin(400, { ok: false, error: "falta el título" });
    // v754: si no lo pulsa Humano en
    // la página (un campo «autor» que no es Humano, o lo llama un script: curl, node, python…), sale con el BOT y lo dice («🤖 Oficina:»)
    const ia = temaDeIA(req, j);
    const lineas = [`*Hilo: ${titulo}*`];
    if (ia) lineas.push(`🤖 Oficina: tema abierto por ${limpia(j.autor, 60).replace(/\n/g, " ") || "una IA"} (no por Humano)`);
    else lineas.push("🤖 Oficina: tema de Humano");   // v762: lo publica el bot (con su cuenta Slack le suscribía al hilo y cada IA le notificaba)
    if (objetivo) lineas.push(`🎯 Objetivo: ${objetivo}`);
    if (origen || quien) lineas.push(`📥 Origen: ${[origen, quien].filter(Boolean).join(" · ")}`);
    if (detalle) lineas.push("", detalle);
    if (desp.length) lineas.push("", desp.map((d) => "@" + d).join(" ") + " tema nuevo: mirad el objetivo y decidme cómo lo atacamos.");
    const texto = lineas.join("\n");
    if (j.prueba) return fin(200, { ok: true, prueba: true, texto, comoIA: ia });
    // v754: la IA nunca cae al token de Humano. v762: tampoco cuando lo pulsa él: SIEMPRE el bot
    const tok = cfg().SLACK_BOT_TOKEN;
    if (!tok) return fin(409, { ok: false, error: "falta SLACK_BOT_TOKEN: la oficina no abre temas con la cuenta de Humano" });
    if (ia) desp.length = 0;   // y no despierta a nadie «como Humano»
    const t = texto.replace(/(^|[\s(])@(coo)\b/gi, (_, a, n) => `${a}<@${MENC[n.toLowerCase()]}>`);
    try {
      const k = await slackPost({ channel: CH, text: t }, tok);
      anota(`tema nuevo «${titulo}» ${k.ok ? "ok " + k.ts : "error " + k.error}`);
      if (!k.ok) return fin(502, { ok: false, error: "Slack: " + k.error });
      const despierta = [];
      if (desp.includes("Coo")) { const sc = RAIZ.herramienta("avisar-coo.sh");
        if (lanzaScript([sc, CH, k.ts, "Humano", k.ts], `tema ${k.ts} aviso a Coo`, { hilo: k.ts, ia: "Coo" })) { despierta.push("Coo"); marcaArranque(k.ts, "Coo"); } }
      if (desp.includes("Claude")) { lanzarClaudeComoHumano(texto, k.ts, k.ts); despierta.push("Claude"); }
      if (desp.includes("Cursor")) { lanzarCursorComoHumano(texto, k.ts, k.ts); despierta.push("Cursor"); }
      fin(200, { ok: true, ts: k.ts, url: enlace(k.ts, k.ts), despierta });
      [1500, 11000, 22000].forEach((ms) => setTimeout(() => { tic(true).catch(() => {}); }, ms));
    } catch (e) { fin(502, { ok: false, error: limpiaErr(e.message) }); }
  });
}

// ---------- v639: relevo automático de los hilos enormes (relevo-auto.js) ----------
// Al pasar el umbral (60 mensajes, como el aviso «🧵 … Toca relevo» del panel), la IA que lleva el hilo escribe su relevo (se la despierta
// como siempre, sin publicar nada como Humano) y, con «relevoAuto.publicarComoHumano» ENCENDIDO en config.local.json, se abre el hilo
// nuevo enlazado al viejo con la cuenta de Humano y a él le llega una línea «relevado → enlace». APAGADO (por defecto): queda preparado
// y el hilo nuevo lo abre él con un clic (el botón de v111). Solo el equipo con el turno; nunca en las pruebas.
const RELEVO_AUTO = require("./relevo-auto.js");
const RELEVO_AUTO_F = path.join(HOME, ".oficina", "relevos-auto.json");
var relevoReg = PRUEBAS ? {} : RELEVO_AUTO.leeReg(RELEVO_AUTO_F);   // var: cuerpoEstado puede leerla antes de llegar aquí
let relevoCfgC = { t: 0, c: RELEVO_AUTO.POR_DEFECTO }, relevoEnCurso = false;
const relevoCfg = () => { if (PRUEBAS) return RELEVO_AUTO.POR_DEFECTO; if (Date.now() - relevoCfgC.t > 60e3) relevoCfgC = { t: Date.now(), c: RELEVO_AUTO.leeConfig() }; return relevoCfgC.c; };
const relevoDeps = {
  despierta: (ia, texto, h) => { try { if (ia === "Cursor") lanzarCursorComoHumano(texto, h.ts, h.ts); else lanzarClaudeComoHumano(texto, h.ts, h.ts); return true; } catch (e) { return false; } },
  // SOLO con publicarComoHumano encendido (relevo-auto.js no la llama si no): el hilo nuevo y «Sigue en» en el viejo, con su cuenta
  publica: async ({ titulo, detalle, viejo }) => {
    const tok = cfg().SLACK_BOT_TOKEN; if (!tok) return { ok: false, error: "falta SLACK_BOT_TOKEN" };   // v762: con el bot, no con la cuenta de Humano
    const limpia = (x) => String(x || "").replace(/[<>]/g, "");
    const k = await slackPost({ channel: CH, text: [`*Hilo: ${limpia(titulo)}*`, "📥 Origen: Relevo automático", "", limpia(detalle)].join("\n") }, tok);
    anota(`relevo automático: tema nuevo «${titulo}» ${k.ok ? "ok " + k.ts : "error " + k.error}`);
    if (!k.ok) return { ok: false, error: "Slack: " + k.error };
    const url = enlace(k.ts, k.ts);
    try { await slackPost({ channel: CH, thread_ts: viejo, text: ENC.conPrefijo(`🧵 Sigue en «${limpia(titulo)}»: ${url}`) }, tok); } catch (e) {}   // v661: no con el nombre de Humano
    [1500, 11000].forEach((ms) => setTimeout(() => { tic(true).catch(() => {}); }, ms));
    return { ok: true, ts: k.ts, url };
  },
  anota: (t) => anota(t),
};
async function relevoAutoTic({ hilos, reg = relevoReg, cfg = relevoCfg(), deps = relevoDeps, guarda = (r) => RELEVO_AUTO.guardaReg(RELEVO_AUTO_F, r), mio = conTurno(), ahora = Date.now() } = {}) {
  if (relevoEnCurso || !mio) return [];
  const hs = hilos || (estado && estado.listo ? estado.hilos : null); if (!Array.isArray(hs)) return [];
  relevoEnCurso = true;
  try { const hechos = await RELEVO_AUTO.vuelta({ hilos: hs, reg, cfg, ahora, deps }); if (hechos.length) guarda(reg); return hechos; }
  finally { relevoEnCurso = false; }
}
alAbrir(() => setInterval(() => { relevoAutoTic().catch((e) => anota(`relevo automático: error ${limpiaErr(e && e.message || e)}`)); }, 60e3));

const JIRA_SITE = process.env.JIRA_SITE || CONF.jira.sitio;
const JIRA_F_REAL = path.join(HOME, ".oficina", "jira-vistos.json");
let jiraT = 0, jiraEnCurso = false;
// v116: clave de Jira -> cuándo comentaste tú en ella (o pasó a terminada). Lo usa analizar() para no cerrar el tema antes.
var jiraContestados = (() => { try { return JSON.parse(fs.readFileSync(JIRA_F_REAL, "utf8")).contestados || {}; } catch (e) { return {}; } })();
// v169: cuándo se creó cada incidencia vista (para fechar los temas con clave de Jira); viaja con el turno en jira-vistos.json
var jiraCreadas = (() => { try { return JSON.parse(fs.readFileSync(JIRA_F_REAL, "utf8")).creadas || {}; } catch (e) { return {}; } })();
// v322: con cfg() (antes, otra copia del lector de canal-slack.env)
function jiraCred(o = cfg()) {
  return o.JIRA_EMAIL && o.JIRA_API_TOKEN ? "Basic " + Buffer.from(o.JIRA_EMAIL + ":" + o.JIRA_API_TOKEN).toString("base64") : null;
}
// texto plano de un documento ADF de Jira (las menciones salen como @Nombre)
function adfTexto(n) {
  if (!n) return ""; if (typeof n === "string") return n;
  if (n.type === "text") return n.text || ""; if (n.type === "mention") return (n.attrs && n.attrs.text) || "@?";
  if (n.type === "hardBreak") return "\n"; if (n.type === "inlineCard") return (n.attrs && n.attrs.url) || "";
  const hijos = (n.content || []).map(adfTexto).join("");
  return /^(paragraph|heading|listItem|codeBlock|blockquote)$/.test(n.type) ? hijos + "\n" : hijos;
}
const adfMenciona = (n, id) => JSON.stringify(n || "").includes(id);
async function jiraVigia({ JIRA_F = JIRA_F_REAL, auth = jiraCred() } = {}) {
  if (!auth) return;
  const api = async (u, b) => { const r = await fetch(JIRA_SITE + u, { method: b ? "POST" : "GET", headers: { Authorization: auth, Accept: "application/json", ...(b ? { "Content-Type": "application/json" } : {}) }, body: b ? JSON.stringify(b) : undefined });
    if (!r.ok) throw new Error("Jira " + r.status); return r.json(); };
  // v628: en asíncrono (cada 5 min, con la vuelta en marcha; la primera lectura, al arrancar, sigue síncrona: jiraContestados/jiraCreadas)
  const P = fs.promises, leerA = (f) => P.readFile(f, "utf8").catch(() => "");
  let v; try { v = JSON.parse(await leerA(JIRA_F)); } catch (e) { v = { desde: Date.now() - 3 * 3600e3, vistos: {}, asignadas: {} }; }
  if (!v.yo) v.yo = (await api("/rest/api/3/myself")).accountId;
  const yo = v.yo, desde = v.desde, ahora = Date.now();
  const r = await api("/rest/api/3/search/jql", { jql: `(assignee = currentUser() OR text ~ "${yo}") AND updated >= -1d ORDER BY updated DESC`, maxResults: 40,
    fields: ["summary", "status", "assignee", "reporter", "creator", "created", "description", "comment", "issuetype"] });
  const nuevos = [];
  for (const i of r.issues || []) {
    const f = i.fields, url = `${JIRA_SITE}/browse/${i.key}`, sum = f.summary || "";
    const tit = `${i.key} · ${sum.length > 72 ? sum.slice(0, 72).replace(/\s+\S*$/, "") + "…" : sum}`;
    const creada = Date.parse(f.created), creador = (f.creator || f.reporter || {});
    if (creada) (v.creadas = v.creadas || {})[i.key] = creada;   // v169: inicio real de los temas con su clave (temaDesde)
    // (a) mención en la descripción de una incidencia nueva que no es tuya
    if (creada > desde && creador.accountId !== yo && adfMenciona(f.description, yo) && !v.vistos[i.key + "#d"])
      nuevos.push({ id: i.key + "#d", tit, quien: creador.displayName, texto: adfTexto(f.description), url, tipo: "te menciona" });
    // (a) menciones en comentarios nuevos de otras personas
    for (const c of (f.comment && f.comment.comments) || []) {
      const cid = i.key + "#c" + c.id;
      if (Date.parse(c.created) > desde && c.author && c.author.accountId !== yo && adfMenciona(c.body, yo) && !v.vistos[cid])
        nuevos.push({ id: cid, tit, quien: c.author.displayName, texto: adfTexto(c.body), url: `${url}?focusedCommentId=${c.id}`, tipo: "te menciona en un comentario" });
    }
    // (b) asignada a ti ahora y antes no (y no la creaste tú)
    const mia = f.assignee && f.assignee.accountId === yo;
    if (mia && v.base && !v.asignadas[i.key] && creador.accountId !== yo && Date.parse(f.updated || f.created || 0) > desde)
      nuevos.push({ id: i.key + "#a" + ahora, tit, quien: creador.displayName, texto: adfTexto(f.description).slice(0, 600), url, tipo: "te la han asignado", estado: f.status && f.status.name });
    if (mia) v.asignadas[i.key] = v.asignadas[i.key] || ahora; else delete v.asignadas[i.key];
  }
  for (const n of nuevos.slice(0, 5)) {   // como mucho 5 temas por vuelta (si algo se tuerce, no inunda el canal)
    const limpio = (x) => String(x || "").replace(/[<>]/g, "").replace(/\bclaude\b/gi, (m) => m.slice(0, 2) + "​" + m.slice(2)).trim();
    const lineas = [`*Hilo: ${limpio(n.tit)}*`, `🎯 Objetivo: contestar o atender lo que pide ${limpio(n.quien)} en Jira (${n.tipo})`,
      `📥 Origen: Jira · ${limpio(n.quien)}`, "", limpio(n.texto).slice(0, 1800), "", `🔗 ${n.url}${n.estado ? " · estado: " + n.estado : ""}`];
    const texto = lineas.join("\n").replace(/\n{3,}/g, "\n\n");
    if (process.env.JIRA_PRUEBA) { anota(`JIRA (prueba, no publico) ${n.id}:\n${texto}`); v.vistos[n.id] = ahora; continue; }
    const tok = cfg().SLACK_BOT_TOKEN; if (!tok) { anota("JIRA: falta SLACK_BOT_TOKEN; no publico"); break; }   // v762: con el bot, no con la cuenta de Humano
    const k = await slackPost({ channel: CH, text: texto }, tok);
    anota(`JIRA tema «${n.tit}» (${n.tipo}) ${k.ok ? "ok " + k.ts : "error " + k.error}`);
    if (k.ok) v.vistos[n.id] = ahora;
  }
  for (const n of nuevos.slice(5)) v.vistos[n.id] = ahora;
  const claves = [...new Set(((estado && estado.hilos) || []).filter((x) => /en Jira/.test(x.objetivo || "") || /^Jira\b/i.test(x.origen || ""))
    .map((x) => claveJira(x.titulo)).filter(Boolean))].slice(0, 40);
  v.contestados = v.contestados || {};
  if (claves.length) {
    const rc = await api("/rest/api/3/search/jql", { jql: `key in (${claves.join(",")})`, maxResults: 50, fields: ["comment", "status"] });
    for (const i of rc.issues || []) {
      const mios = ((i.fields.comment && i.fields.comment.comments) || []).filter((c) => c.author && c.author.accountId === yo).map((c) => Date.parse(c.created));
      const fin = i.fields.status && i.fields.status.statusCategory && i.fields.status.statusCategory.key === "done";
      const t = Math.max(0, ...mios, fin ? ahora : 0);
      if (t) v.contestados[i.key] = Math.max(v.contestados[i.key] || 0, fin ? Math.min(t, v.contestados[i.key] || t) : t);
    }
  }
  jiraContestados = v.contestados;
  // v170: la fecha de creación de las incidencias que dan título a un tema y que la consulta no ha traído (solo lectura,
  // como mucho 5 por vuelta; si no existe o no se puede leer, se apunta -1 y no se vuelve a pedir)
  const sinFecha = [...new Set((estado.hilos || []).flatMap((h) => String(h.titulo || "").match(/\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/g) || []))].filter((k) => !(v.creadas || {})[k]).slice(0, 5);
  for (const k of sinFecha) {
    let t = -1; try { const r = await api(`/rest/api/3/issue/${encodeURIComponent(k)}?fields=created`); t = Date.parse(r && r.fields && r.fields.created) || -1; } catch (e) {}
    (v.creadas = v.creadas || {})[k] = t;
  }
  jiraCreadas = v.creadas || {};   // v169
  { const ks = Object.keys(v.creadas || {}); if (ks.length > 400) for (const k2 of ks.slice(0, ks.length - 400)) delete v.creadas[k2]; }   // no crece sin fin
  for (const [k2, t] of Object.entries(v.vistos)) if (t < ahora - 14 * 86400e3) delete v.vistos[k2];
  v.base = true;
  v.desde = Math.max(desde, Math.floor((ahora - 2 * 86400e3) / 3600e3) * 3600e3);
  const json = JSON.stringify(v);
  if (json !== await leerA(JIRA_F)) { await P.mkdir(path.dirname(JIRA_F), { recursive: true }); await P.writeFile(JIRA_F + ".tmp", json); await P.rename(JIRA_F + ".tmp", JIRA_F); }   // v628: sin bloquear
  if (nuevos.length && !PRUEBAS) setTimeout(() => { tic(true).catch(() => {}); }, 1500);   // v320: en las pruebas, sin refresco de verdad
  return nuevos.length;
}
function quizaJira() {
  if (!conTurno()) return;   // v167: solo el equipo con el turno abre temas de Jira (si no, salen duplicados)
  if (jiraEnCurso || Date.now() - jiraT < 5 * MIN) return;
  jiraEnCurso = true; jiraT = Date.now();
  jiraVigia().then(() => { delete errores.jira; }).catch((e) => { errores.jira = limpiaErr(e.message); }).finally(() => { jiraEnCurso = false; });
}
alAbrir(() => { setInterval(quizaJira, MIN); setTimeout(quizaJira, 20e3); });

// ---------- v113: reuniones del calendario (sin bot: la dirección secreta iCal, ver calendario.js) ----------
const calendario = require("./calendario.js");
var reuniones = null, calT = 0, calEnCurso = false;
const CAL_TOPE = 45e3;
function quizaCalendario({ leer = calendario.leerReuniones, tope = CAL_TOPE, ahora = Date.now() } = {}) {
  if (calEnCurso || ahora - calT < 10 * MIN) return null;
  calEnCurso = true; calT = ahora;
  let reloj;
  const corte = new Promise((_, no) => { reloj = setTimeout(() => no(new Error(`la agenda no contesta (más de ${Math.round(tope / 1000)} s): se reintenta en 2 min`)), tope); });
  return Promise.race([Promise.resolve().then(leer), corte]).then((r) => { reuniones = r; delete errores.calendario; if (estado.listo) estado.reuniones = r;
      if (r && r.vieja) errores.calendario = "la agenda lleva más de 7 h sin llegar a #agenda-humano (¿se paró el Apps Script?)"; })
    .catch((e) => { errores.calendario = limpiaErr(String(e.message).replace(/https?:\/\/\S+/g, "[enlace]")); calT = ahora - 8 * MIN; })
    .finally(() => { clearTimeout(reloj); calEnCurso = false; if (estado.listo) estado.errores = { ...errores }; });
}
alAbrir(() => { setInterval(() => quizaCalendario(), MIN); setTimeout(() => quizaCalendario(), 3e3); });

var prEstado = {};
let prT = 0, prEnCurso = false;
async function prVigia({ c = cfg(), hilos = estado.hilos || [], ahora = Date.now() } = {}) {
  if (!c.BITBUCKET_EMAIL || !c.BITBUCKET_API_TOKEN) return;
  const auth = "Basic " + Buffer.from(c.BITBUCKET_EMAIL + ":" + c.BITBUCKET_API_TOKEN).toString("base64");
  const nums = new Set();
  const TRAS_PR = /\b(?:en cuanto|cuando)\s+(?:entre|est[eé]\s+(?:en|dentro)|se\s+mergee|la\s+mergeen|suba|la\s+suban)\b/i;
  for (const h of hilos) {
    const cerrado = ["cerrado", "olvidado"].includes(h.estado);
    for (const m of (h.msgs || []).slice(-12)) if (!cerrado || TRAS_PR.test(String(m.texto || ""))) for (const x of String(m.texto || "").matchAll(/(?:#|pull-requests\/)(\d{3,5})\b/g)) nums.add(x[1]);
  }
  for (const n of [...nums].slice(0, 15)) {
    const p = prEstado[n]; if (p && /MERGED|DECLINED|SUPERSEDED/.test(p.state)) continue;   // las cerradas no cambian
    if (p && p.state === "NO_EXISTE" && ahora - p.visto < 6 * 3600e3) continue;
    const r = await fetch(`https://api.bitbucket.org/2.0/repositories/${process.env.BB_REPO || CONF.canalGit.bitbucket}/pullrequests/${n}`, { headers: { Authorization: auth, Accept: "application/json" } });
    if (r.status === 404) { prEstado[n] = { state: "NO_EXISTE", visto: ahora }; continue; }
    if (!r.ok) continue; const j = await r.json();
    prEstado[n] = { state: j.state, dest: (j.destination && j.destination.branch && j.destination.branch.name) || "", t: Date.parse(j.updated_on) || 0, tit: String(j.title || "").slice(0, 120) };
  }
}
// v324: cada 3 min mientras alguien mira la oficina; si no, cada 15 (antes, cada 3 siempre: hasta 15 peticiones a Bitbucket cada
// vez, toda la noche). Al volver a mirar, en menos de 1 min se pone al día.
const prCada = (mirando) => (mirando ? 3 : 15) * MIN;
function quizaPRs() {
  if (prEnCurso || Date.now() - prT < prCada(Date.now() - ultimaVista < 3 * MIN) || !estado.listo || estado.heredado) return;
  prEnCurso = true; prT = Date.now();
  prVigia().then(() => { delete errores.prs; }).catch((e) => { errores.prs = limpiaErr(e.message); }).finally(() => { prEnCurso = false; });
}
alAbrir(() => { setInterval(quizaPRs, MIN); setTimeout(quizaPRs, 25e3); });

// ---------- v134: respuestas a los privados que mandan las IAs (ver privados.js) ----------
const privados = require("./privados.js");
let privT = 0, privEnCurso = false;
function quizaPrivados() {
  if (!conTurno()) return;   // v167: solo el equipo con el turno trae las respuestas de los privados al hilo
  if (privEnCurso || Date.now() - privT < 2 * MIN || !ultimo.slack || !ultimo.slack.length) return;
  privEnCurso = true; privT = Date.now();
  privados.vigila(ultimo.slack, { tokUser: tokenHumano(), tokBot: cfg().SLACK_BOT_TOKEN, CH, HUMANO, IAS, anota,
    enviados: Object.entries(leeEnEllo()).map(([k, x]) => ({ hilo: k.split("|")[0], t: x.t })) })
    .then(() => { delete errores.privados; })
    .catch((e) => { errores.privados = /missing_scope|falta el permiso/.test(e.message) ? "privados: al token de la oficina le faltan los permisos im:history, im:read y users:read" : limpiaErr(e.message); })
    .finally(() => { privEnCurso = false; });
}
alAbrir(() => setInterval(quizaPrivados, 30e3));
let respEsperas = {}, esperasEnCurso = false;
function quizaEsperas() {
  if (esperasEnCurso || !estado.listo || estado.heredado) return;
  const esp = (h) => h.esperaA || h.esperaRespondida;
  const lista = (estado.hilos || []).filter((h) => esp(h) && esp(h).quien && !esp(h).proceso && !IAS.includes(esp(h).quien) && h.estado !== "cerrado")
    .map((h) => ({ hilo: h.ts, quien: esp(h).quien, desde: esp(h).t || 0 }));
  for (const k of Object.keys(respEsperas)) if (!lista.some((e) => e.hilo === k)) delete respEsperas[k];
  if (!lista.length) return;
  esperasEnCurso = true;
  privados.esperas(lista, { tokUser: tokenHumano(), HUMANO })
    .then((r) => {
      delete errores.esperas;
      let nuevo = false;
      for (const [k, x] of Object.entries(r)) { if (!respEsperas[k] || respEsperas[k].t !== x.t) nuevo = true; respEsperas[k] = x; }
      if (nuevo) { anota(`esperas: contestaron por privado de Slack: ${Object.values(r).map((x) => `${x.nombre} ${hhmm(x.t)}`).join(", ")}`); tic(true).catch(() => {}); }
    })
    .catch((e) => { errores.esperas = /missing_scope|falta el permiso/.test(e.message) ? "esperas: al token de la oficina le faltan los permisos im:history, im:read y users:read" : limpiaErr(e.message); })
    .finally(() => { esperasEnCurso = false; });
}
alAbrir(() => { setInterval(quizaEsperas, 30e3); setTimeout(quizaEsperas, 20e3); });

function responderPrivado(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!conTurno()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno } });   // v167
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 12000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const texto = String(j.texto || "").replace(/\r/g, "").trim().slice(0, 3000), hilo = String(j.hilo || "");
    if (!texto || !hilo) return fin(400, { ok: false, error: "falta el texto" });
    let v = {}; try { v = JSON.parse(fs.readFileSync(path.join(HOME, ".oficina", "privados.json"), "utf8")); } catch (e) {}
    const persona = String(j.persona || "").trim();
    const cands = Object.values(v.avisos || {}).filter((x) => x.hilo === hilo && x.dm && (!persona || x.persona === persona));
    if (new Set(cands.map((x) => x.dm)).size > 1 && !persona) return fin(409, { ok: false, error: "hay varios privados en este hilo: no sé a quién" });
    const a = cands.sort((x, y) => parseFloat(y.avisoTs) - parseFloat(x.avisoTs))[0];
    if (!a) return fin(404, { ok: false, error: persona ? `no hay privado vigilado con ${persona} en este hilo` : "no hay privado vigilado para este hilo" });
    const tokU = tokenHumano(), tokB = cfg().SLACK_BOT_TOKEN;
    if (!tokU || !tokB) return fin(409, { ok: false, error: "falta un token" });
    const post = slackPost;
    try {
      const r = await post({ channel: a.dm, text: texto }, tokU);
      if (!r.ok) return fin(502, { ok: false, error: "Slack: " + r.error });
      const hora = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
      await post({ channel: CH, thread_ts: hilo, text: `↩ *${NOMBRE}* a *${a.persona}* por privado (${hora}):\n> ${texto.replace(/\n/g, "\n> ")}`, unfurl_links: false }, tokB);
      anota(`PRIVADO: Humano responde a ${a.persona} (hilo ${hilo})`);
      fin(200, { ok: true, persona: a.persona });
      [1500, 11000].forEach((ms) => setTimeout(() => { tic(true).catch(() => {}); }, ms));
    } catch (e) { fin(502, { ok: false, error: limpiaErr(e.message) }); }
  });
}

function abrirRuta(req, res) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 4000) req.destroy(); });
  req.on("end", () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    let r = String(j.ruta || "").trim().replace(/^["'`]+|["'`.,;:)»]+$/g, "");
    if (/^~[\\/]/.test(r)) r = path.join(HOME, r.slice(2));
    r = path.normalize(r.replace(/\//g, "\\"));
    if (!/^[A-Za-z]:\\/.test(r) || /[<>"|?*\0]/.test(r.slice(2))) return fin(400, { ok: false, error: "no parece una ruta de Windows" });
    let p = r; while (!fs.existsSync(p)) { const up = path.dirname(p); if (up === p) break; p = up; }
    if (!fs.existsSync(p)) return fin(404, { ok: false, error: "no existe ni la unidad" });
    const carpeta = fs.statSync(p).isDirectory();
    try {
      require("child_process").spawn("explorer.exe", [carpeta ? `"${p}"` : `/select,"${p}"`], { windowsHide: false, detached: true, stdio: "ignore", windowsVerbatimArguments: true }).unref();   // v796: ventana a propósito (la carpeta que Humano pide abrir)
    } catch (e) { return fin(500, { ok: false, error: limpiaErr(e.message) }); }
    fin(200, { ok: true, abierto: p, existe: p === r });
  });
}

function juntarRuta(req, res, f = JUNTADOS, refresca = () => tic(true).catch(() => {})) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const ts = /^\d{9,}\.\d{6}$/;
    if (!ts.test(String(j.viejo || "")) || !ts.test(String(j.nuevo || "")) || j.viejo === j.nuevo) return fin(400, { ok: false, error: "faltan los dos hilos" });
    try { fs.mkdirSync(path.dirname(f), { recursive: true });
      const ya = leeJuntados(f)[j.si === false ? "no" : "si"].some((x) => x[0] === j.viejo && x[1] === j.nuevo);   // no se apunta dos veces
      if (!ya) fs.appendFileSync(f, `${j.si === false ? "no " : ""}${j.viejo} ${j.nuevo}\n`); }
    catch (e) { return fin(500, { ok: false, error: limpiaErr(e.message) }); }
    refresca(); if (!PRUEBAS) quizaSubirEstado(true);   // v555: lo juntado viaja con el turno
    fin(200, { ok: true });
  });
}

function delegarRuta(req, res, { dir = DELEGADOS, hilos = () => estado.hilos || [], refresca = () => { tic(true).catch(() => {}); quizaSubirEstado(true); }, conT = conTurno } = {}) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!conT()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno } });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const hilo = String(j.hilo || ""), si = j.si !== false, a = String(j.a || "").trim().toLowerCase();
    if (!/^\d{9,}\.\d{6}$/.test(hilo)) return fin(400, { ok: false, error: "falta el hilo" });
    if (si && !ES_COORD.test(a)) return fin(400, { ok: false, error: "falta a qué coordinador (coord-…)", coordinadores: coordinadores(dir) });
    const h = hilos().find((x) => x.ts === hilo);
    if (si && !h) return fin(404, { ok: false, error: "ese tema no está en la oficina" });
    if (si && h.estado === "cerrado") return fin(409, { ok: false, error: "ese tema ya está cerrado: no hay nada que delegar" });
    const eraAuto = !si && !!(h && h.delegado && h.delegado.auto);
    let r; try { r = apuntaDelegado(a, hilo, j.nota || (h && h.titulo) || "", si, dir); if (si || eraAuto) COORD.apuntaNo(hilo, (h && h.titulo) || "", eraAuto, dir, CH); } catch (e) { return fin(500, { ok: false, error: limpiaErr(e.message) }); }
    anota(si ? `DELEGADO: el hilo ${hilo} lo lleva ${a}` : `DELEGADO: el hilo ${hilo} vuelve a Humano (${r.quitados} línea(s) quitada(s)${eraAuto ? "; no se le vuelve a pasar solo a coord-salesforce" : ""})`);
    refresca(); fin(200, { ok: true, delegado: si ? { quien: a } : null, ...(si ? { ya: !!r.ya } : { quitados: r.quitados, ...(eraAuto ? { auto: true } : {}) }) });
  });
}

const enElloEnCurso = new Set();
async function mandaEnEllo(hilo, { hilos = estado.hilos || [], post = slackPost, tok = tokenHumano(), privadosV = null, f = EN_ELLO, ahora = Date.now() } = {}) {
  const h = (hilos || []).find((x) => x.ts === hilo), x = h && h.estoyEnEllo;
  if (!x) return { code: 404, body: { ok: false, error: "en este tema no te ha escrito nadie a quien avisar" } };
  if (!x.posible) return { code: 409, body: { ok: false, error: x.motivo || "por ese canal no se puede", copiar: x.texto } };
  const clave = `${hilo}|${sinTildes(x.a)}|${x.de}`, reg = leeEnEllo(f);
  if (reg[clave] || enElloEnCurso.has(clave)) return { code: 409, body: { ok: false, error: `ya se lo dijiste a ${x.a}`, yaEnviado: reg[clave] || { t: ahora } } };
  let dm = x.dm;
  if (!dm && x.persona) {
    let v = privadosV; if (!v) { try { v = JSON.parse(fs.readFileSync(path.join(HOME, ".oficina", "privados.json"), "utf8")); } catch (e) { v = {}; } }
    const a = Object.values(v.avisos || {}).filter((y) => y.hilo === hilo && y.dm && y.persona === x.persona).sort((p, q) => parseFloat(q.avisoTs) - parseFloat(p.avisoTs))[0];
    dm = a && a.dm;
  }
  if (!dm) return { code: 404, body: { ok: false, error: `no encuentro el privado con ${x.a}` } };
  if (!tok) return { code: 409, body: { ok: false, error: "falta el token de Slack de Humano" } };
  enElloEnCurso.add(clave);
  try {
    const r = await post({ channel: dm, text: x.texto }, tok);
    if (!r || !r.ok) return { code: 502, body: { ok: false, error: "Slack: " + ((r && r.error) || "sin respuesta") } };
    reg[clave] = { t: ahora, a: x.a, canal: x.canal };
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(reg)); fs.renameSync(f + ".tmp", f); } catch (e) {}
    anota(`ESTOY EN ELLO: Humano a ${x.a} por privado de Slack (hilo ${hilo})`);
    return { code: 200, body: { ok: true, a: x.a, canal: x.canal, yaEnviado: { t: ahora } } };
  } catch (e) { return { code: 502, body: { ok: false, error: limpiaErr(e.message) } }; }
  finally { enElloEnCurso.delete(clave); }
}
// v755: «Traer ya» en «Te tocan».
// POST /api/traer-ya {k}: dispara la routine de Grok (Coo/Charla) por su webhook (GROK_* manda, COO_* alias, como avisar-coo.sh) con
// TEXTO_TRAER_YA. Como mucho una llamada cada 2 min (antes: «ya pedido hace X s»). Con grok-apagado o sin webhook no hace nada y lo dice.
// No publica nada en Slack ni con el nombre de Humano: quien pide es «la oficina».
const TEXTO_TRAER_YA = "Charla: trae ya los mensajes nuevos que le hayan llegado a Humano (Google Chat, correo) y enlázalos o crea su tema";
const TRAER_YA_CADA = 120e3, traerYaEst = { t: 0, hilo: "", titulo: "", code: 0 };
// v766: se publica EN el hilo con el bot (nunca etiqueta: «🤖 Oficina…» no cierra ni enciende luces; sin menciones) y a Coo se le despierta con ese mensaje (avisar-coo.sh, como los demás avisos)
const TEXTO_TRAER_YA_HILO = "🤖 Oficina: Humano ha pulsado «Traer ya». Coo, que Charla traiga ya lo nuevo de Google Chat y del correo (enlazar o crear el tema) y contesta aquí una línea: qué ha traído o «nada nuevo».";
async function publicaTraerYa({ canal, hilo, texto }) {
  const tok = cfg().SLACK_BOT_TOKEN; if (!tok) throw new Error("falta SLACK_BOT_TOKEN");
  const k = await slackPost({ channel: canal, thread_ts: hilo, text: texto }, tok); if (!k.ok) throw new Error("Slack: " + k.error); return k.ts;
}
function lanzaAvisoTraerYa({ canal, hilo, quien, ts }) {
  return new Promise((ok) => { const BASH = bashDeGit("avisar-coo.sh"), LOGF = path.join(process.env.HOME || require("os").homedir(), ".canal-logs", "avisar-coo.log");
    if (!BASH) return ok({ code: 0 });   // v785: sin Git Bash, no se lanza (nunca WSL)
    require("child_process").execFile(BASH, [path.join(__dirname, "..", "herramientas", "avisar-coo.sh"), canal, hilo, quien, ts], { windowsHide: true, timeout: 60e3 }, () => {
      let code = 0; try { const l = String(fs.readFileSync(LOGF, "utf8")).trimEnd().split(String.fromCharCode(10)).pop() || "", m = /hilo ([0-9.]+),.*: http ([0-9]+)$/.exec(l); if (m && m[1] === hilo) code = +m[2]; } catch (e) {}
      ok({ code }); }); });
}
// El webhook de Grok solo tiene probado el cuerpo de avisar-coo.sh (tipo «slack» con canal e hilo: su «modo Slack»). Sin hilo fijo nuevo
// (saldría como tema en la oficina): si config.local.json no trae { "traerYa": { "canal": "C…", "hilo": "ts" } }, va al tema de más arriba
// en «Te tocan» (mismo orden que tocan-pc.js: el de J.deTi y luego el más nuevo) o, si no hay, al último con origen Chat/Correo. Sin ninguno: 409.
function traerYaHilo({ leer = (f) => fs.readFileSync(f, "utf8"), dirs = [path.join(__dirname, ".."), __dirname], est = () => estado, canal = () => CH, pedido = "" } = {}) {
  for (const d of dirs) {
    try { const x = JSON.parse(String(leer(path.join(d, "config.local.json"))).replace(/^﻿/, "")), t = x && x.traerYa;
      if (t && /^\d+\.\d+$/.test(String(t.hilo || ""))) return { canal: /^[CG][A-Z0-9]{6,}$/.test(String(t.canal || "")) ? String(t.canal) : canal(), hilo: String(t.hilo) };
    } catch (e) {}
  }
  const e = est() || {}, hs = Array.isArray(e.hilos) ? e.hilos : [], orden = (e.deTi || []).map((d) => d.hilo), ch = canal();
  if (pedido) return ch && hs.some((h) => h && String(h.ts) === String(pedido)) ? { canal: ch, hilo: String(pedido) } : { desconocido: true };   // v766: el tema que Humano tiene delante
  if (!ch) return null;
  const fueraH = !!(e.horarioLaboral && e.horarioLaboral.fuera);
  const toca = hs.filter((h) => h && h.ts && h.caja === "toca" && !h.juntado && (!fueraH || h.urgenteProd))
    .sort((a, c) => { const ia = orden.indexOf(a.ts), ic = orden.indexOf(c.ts); return (ia < 0 ? 99 : ia) - (ic < 0 ? 99 : ic) || (c.desde || 0) - (a.desde || 0); });
  if (toca.length) return { canal: ch, hilo: String(toca[0].ts) };
  const fuera = hs.filter((h) => h && h.ts && /^(Chat|Correo)/i.test(String(h.origen || ""))).sort((a, c) => (c.desde || c.creado || 0) - (a.desde || a.creado || 0));
  return fuera.length ? { canal: ch, hilo: String(fuera[0].ts) } : null;
}
function cuerpoTraerYa({ canal, hilo }) {
  return { tipo: "slack", canal, hilo, mensaje: hilo, enlace: SLACK_WS + "/archives/" + canal + "/p" + hilo.replace(".", "") + "?thread_ts=" + hilo + "&cid=" + canal,
    quien: "la oficina (botón «Traer ya» de Humano)", responder_en: "slack",
    personas: "PROHIBIDO escribir a una persona (Slack, correo, Google Chat) desde tu app o bot, ni «de parte de Humano».",
    instruccion: "Te despierta la OFICINA, no una IA: Humano ha pulsado «⚡ Traer ya» porque le están escribiendo y Charla aún no lo ha traído (este hilo es solo dónde contestar). " +
      TEXTO_TRAER_YA + ", como en su pasada de siempre (con su prefijo «💬 Charla:» en el hilo de cada tema). En ESTE hilo solo una línea: qué has traído o «nada nuevo». No contestes a nadie de fuera." };
}
async function disparaTraerYa({ url, key, cuerpo }) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(30e3) });
  return r.ok ? { ok: true } : { ok: false, error: "webhook http " + r.status };
}
// v770 (#295 paso 2, camino A): antes que a Coo, la oficina lee ella misma Google Chat (herramientas/gchat-leer.js: perfil propio, headless,
// solo lectura) y publica lo nuevo en el hilo con el bot. Fases en estado.traerYa para el botón: leyendo → traído N | falló (motivo).
// Si falla (sin sesión, sin lista…), lo de siempre: aviso a Coo (v766). En pruebas no lee nada salvo que se le pase leerChat.
const GCHAT = () => require("../herramientas/gchat-leer.js");
const leerChatDefecto = PRUEBAS ? null : () => GCHAT().leer();
const nuevosChatDefecto = (items) => GCHAT().nuevos(items);
const limpioChat = (s) => String(s || "").replace(/[<>\[\]]/g, "").replace(/\s+/g, " ").trim();
const textoTraidoChat = (nv, ahora) => "🤖 Oficina: Google Chat, leído por la oficina a las " + new Date(ahora).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) +
  " (sin contestar ni marcar nada): " + nv.map((i) => limpioChat(i.nombre) + (i.hora ? " (" + limpioChat(i.hora) + ")" : "") + ": «" + limpioChat(i.texto).slice(0, 220) + "»").join(" · ");
async function traerYaChat({ h, c, apagado, publicar, lanzarAviso, leerChat, nuevosChat, est, ahora }) {
  let r; try { r = await leerChat(); } catch (e) { r = { ok: false, motivo: "error", error: String(e.message || e) }; }
  if (r && r.ok) {
    const nv = nuevosChat(r.items || []);
    try { if (nv.length) await publicar({ canal: h.canal, hilo: h.hilo, texto: textoTraidoChat(nv, ahora) }); est.fase = "traido"; est.n = nv.length; }
    catch (e) { est.fase = "fallo"; est.motivo = "no pude publicar en Slack: " + limpiaErr(String(e.message || e)); }
  } else { est.fase = "fallo"; est.motivo = limpioChat((r && (r.error || r.motivo)) || "sin respuesta").slice(0, 160); }
  est.tf = Date.now();
  if (est.fase === "fallo" && !apagado() && (c.GROK_WEBHOOK_URL || c.COO_WEBHOOK_URL)) {   // respaldo: Coo y Charla, como en v766
    try { const ts = await publicar({ canal: h.canal, hilo: h.hilo, texto: TEXTO_TRAER_YA_HILO }); const a = await lanzarAviso({ canal: h.canal, hilo: h.hilo, quien: "Humano", ts }); est.code = (a && a.code) || 0; } catch (e) { est.code = 0; }
  }
  try { anota("TRAER YA: hilo " + h.hilo + ", Google Chat " + (est.fase === "traido" ? "traído " + est.n : "falló (" + est.motivo + ")") + (est.code ? ", webhook http " + est.code : "")); } catch (e) {}
}
async function traerYa({ conf = () => cfg(), apagado = () => grokApagado(), hiloFijo = (p) => traerYaHilo({ pedido: p }), publicar = publicaTraerYa, lanzarAviso = lanzaAvisoTraerYa, ahora = Date.now(), est = traerYaEst, pedido = "", leerChat = leerChatDefecto, nuevosChat = nuevosChatDefecto } = {}) {
  if (leerChat) {
    const h = hiloFijo(pedido);
    if (h && h.desconocido) return { code: 404, body: { ok: false, motivo: "hilo-desconocido", error: "Ese tema ya no está en la oficina." } };
    if (!h) return { code: 409, body: { ok: false, motivo: "sin-hilo", error: "No hay ningún tema donde dejar lo traído." } };
    if (est.fase === "leyendo" || (est.t && ahora - est.t < 30e3)) return { code: 200, body: { ok: true, yaPedido: true, hace: Math.round((ahora - est.t) / 1000), t: est.t, fase: est.fase } };
    Object.assign(est, { t: ahora, hilo: h.hilo, code: 0, fase: "leyendo", n: 0, motivo: "", tf: 0 });
    est.trabajo = traerYaChat({ h, c: conf() || {}, apagado, publicar, lanzarAviso, leerChat, nuevosChat, est, ahora }).catch(() => {}).then(() => { est.fase = est.fase === "leyendo" ? "fallo" : est.fase; });
    return { code: 200, body: { ok: true, t: ahora, hilo: h.hilo, fase: "leyendo" } };
  }
  if (apagado()) return { code: 409, body: { ok: false, motivo: "apagado", error: "Grok (Coo y Charla) está apagado (grok-apagado): no se le pide nada." } };
  const c = conf() || {}, url = c.GROK_WEBHOOK_URL || c.COO_WEBHOOK_URL, key = c.GROK_WEBHOOK_KEY || c.COO_WEBHOOK_KEY;
  if (!url || !key) return { code: 409, body: { ok: false, motivo: "sin-webhook", error: "No hay webhook de Grok configurado: no se puede pedir a Charla." } };
  const h = hiloFijo(pedido);
  if (h && h.desconocido) return { code: 404, body: { ok: false, motivo: "hilo-desconocido", error: "Ese tema ya no está en la oficina: no se puede pedir a Charla desde él." } };
  if (!h) return { code: 409, body: { ok: false, motivo: "sin-hilo", error: "No hay ningún tema en «Te tocan» ni de Chat/Correo donde pedírselo a Coo: no se puede pedir a Charla." } };
  if (est.t && ahora - est.t < TRAER_YA_CADA) return { code: 200, body: { ok: true, yaPedido: true, hace: Math.round((ahora - est.t) / 1000), t: est.t } };
  const prev = est.t; est.t = ahora;
  try { const ts = await publicar({ canal: h.canal, hilo: h.hilo, texto: TEXTO_TRAER_YA_HILO });
    const r = await lanzarAviso({ canal: h.canal, hilo: h.hilo, quien: "Humano", ts });
    est.hilo = h.hilo; est.code = (r && r.code) || 0;
    if (!r || !/^2/.test(String(r.code))) { est.t = prev; return { code: 502, body: { ok: false, error: "el aviso a Coo falló (http " + ((r && r.code) || "?") + ")" } }; }
  } catch (e) { est.t = prev; return { code: 502, body: { ok: false, error: limpiaErr(String(e.message || e)) } }; }
  try { anota("TRAER YA: hilo " + h.hilo + " (" + ((((estado && estado.hilos) || []).find((x) => x && String(x.ts) === h.hilo) || {}).titulo || "?") + "), webhook http " + est.code); } catch (e) {}
  return { code: 200, body: { ok: true, t: ahora, hilo: h.hilo, code: est.code } };
}
function traerYaRuta(req, res, { local = postLocal, ...o } = {}) {
  const fin = (code, x) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(x)); };
  if (!local(req)) return fin(403, { ok: false, error: "origen no permitido" });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo || "{}"); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const r = await traerYa({ ...o, pedido: /^\d+\.\d+$/.test(String(j.hilo || "")) ? String(j.hilo) : "", ahora: Date.now() }); fin(r.code, r.body);
  });
}
function enElloRuta(req, res, { mandar = (hilo) => mandaEnEllo(hilo), refresca = () => { tic(true).catch(() => {}); quizaSubirEstado(true); } } = {}) {
  const fin = (code, o) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(o)); };
  if (!postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!conTurno()) return fin(423, { ok: false, error: sinTurno(), turno: { ...turno } });
  let cuerpo = ""; req.on("data", (d) => { cuerpo += d; if (cuerpo.length > 2000) req.destroy(); });
  req.on("end", async () => {
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || j.k !== CLAVE) return fin(403, { ok: false, error: "clave" });
    const r = await mandar(String(j.hilo || ""));
    fin(r.code, r.body);
    if (r.code === 200) refresca();   // (v555: lo enviado viaja con el turno)
  });
}

const diarioOtroMemo = { clave: "", v: null };
function diarioOtro({ dir = path.join(HOME, ".oficina"), equipo = EQUIPO, ahora = Date.now(), memo = diarioOtroMemo } = {}) {
  try {
    const D = require("./diario.js"), otros = D.enCarpeta(dir).filter((x) => x.equipo !== equipo);
    const clave = otros.map((x) => { const s = fs.statSync(x.ruta); return `${x.nombre}:${s.mtimeMs}:${s.size}`; }).join("|") + "|" + Math.floor(ahora / 3600e3);
    if (memo && memo.clave === clave) return memo.v;
    const d = otros.map((x) => D.lee(x.ruta, x.equipo)).filter((x) => x.t && ahora - x.t < 3 * 24 * 3600e3).sort((a, b) => b.t - a.t)[0];
    let v = null;
    if (d) { const r = D.resumen(d), k = Object.keys(d.dias).sort().pop(), x = d.dias[k] || {};
      v = { equipo: d.equipo, t: d.t, n: Object.keys(x.errores || {}).length + (x.avisos || []).length, linea: r[0].replace(/[:.]$/, ""), detalle: r.slice(1, 13).map((l) => l.trim()) }; }
    if (memo) { memo.clave = clave; memo.v = v; }
    return v;
  } catch (e) { return null; }
}
// v563: GET /api/diario → { equipo, equipos: { <equipo>: { t, dias, resumen: [líneas del último día] } } } (solo lectura; el de
// este equipo y los bajados con el turno). Mismo cerrojo que /api/estado: solo Host local.
function diarioHttp(req, res, { dir = path.join(HOME, ".oficina"), hosts = HOSTS, equipo = EQUIPO } = {}) {
  if (req.method !== "GET" || !hostOk(req, hosts)) { res.writeHead(req.method !== "GET" ? 405 : 403); return res.end(); }
  const D = require("./diario.js"), equipos = {};
  for (const x of D.enCarpeta(dir)) { const d = D.lee(x.ruta, x.equipo); equipos[x.equipo] = { t: d.t || 0, dias: d.dias, resumen: D.resumen(d) }; }
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ ok: true, equipo, equipos }));
}

// v625: vista previa AISLADA (de v623, prototipos del móvil): con OFICINA_FOTO_ESTADO (una foto de /api/estado), /api/estado la sirve
// tal cual con una clave falsa («vista-previa»: los botones se ven como en la de verdad) y todo POST es 403 «vista previa: no se escribe
// nada». Solo para la vista previa; la oficina de verdad no la pone.
const FOTO_ESTADO = PRUEBAS ? "" : (process.env.OFICINA_FOTO_ESTADO || "");
const servidor = PRUEBAS ? null : http.createServer((req, res) => {
  if (FOTO_ESTADO) {
    if (req.method === "POST") { res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" }); return res.end(JSON.stringify({ ok: false, error: "vista previa: no se escribe nada" })); }
    if (req.url.startsWith("/api/estado")) {
      if (!hostOk(req)) { res.writeHead(403); return res.end(); }
      let j = { listo: false }; try { j = JSON.parse(fs.readFileSync(FOTO_ESTADO, "utf8")); } catch (e) {}
      j.envio = { ...(j.envio || {}), k: "vista-previa" };
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); return res.end(JSON.stringify(j));
    }
  }
  // v592: un POST de la página con gesto real y que ha ido bien: Humano está activo. Nada de GET, eventos ni pestañas abiertas.
  if (req.method === "POST") { try { const A = require("../herramientas/humano-activo.js"); if (A.esPostHumano(req) && postLocal(req)) res.on("finish", () => { if (res.statusCode >= 200 && res.statusCode < 300) marcaHumano(); }); } catch (e) {} }
  if (req.method === "POST" && req.url === "/api/relevo") return relevoRuta(req, res);   // v566: la oficina nueva pide el puerto
  // v566: en el relevo (la que se va) y con el estado heredado (la que llega, hasta su primera vuelta) no se envía nada: unos segundos
  if (req.method === "POST" && req.url.split("?")[0] !== "/api/apuntes") {
    if (saliendo || estado.heredado) { res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Retry-After": "5" }); return res.end(JSON.stringify({ ok: false, error: "La oficina se está actualizando: prueba otra vez en unos segundos." })); }
    postsVivos++; let visto = false; const baja = () => { if (!visto) { visto = true; postsVivos--; } }; res.on("finish", baja); res.on("close", baja);
  }
  if (req.method === "POST" && req.url === "/api/actualizar") return actualizarRuta(req, res);   // v566
  if (req.method === "POST" && req.url === "/api/estoy-en-ello") return enElloRuta(req, res);
  if (req.method === "POST" && req.url === "/api/traer-ya") return traerYaRuta(req, res);   // v755
  if (req.method === "POST" && req.url === "/api/juntar") return juntarRuta(req, res);
  if (req.method === "POST" && req.url === "/api/delegar") return delegarRuta(req, res);
  if (req.method === "POST" && req.url === "/api/abrir") return abrirRuta(req, res);
  if (req.method === "POST" && req.url === "/api/privado") return responderPrivado(req, res);
  if (req.method === "POST" && req.url === "/api/enviar") return enviar(req, res);
  if (req.url.split("?")[0] === "/api/adjunto") return adjuntoRuta(req, res);   // v656: imágenes y vídeos, en local
  if (req.method === "POST" && req.url === "/api/tema") return crearTema(req, res);
  if (req.url.split("?")[0] === "/api/turno") return turnoRuta(req, res);   // v634: «Atender desde aquí» desde la página
  if (req.url.split("?")[0] === "/api/apuntes") return apuntes(req, res);
  if (req.url.split("?")[0] === "/api/feedback") return feedbackRuta(req, res);   // v631: «💬 Feedback» (sin turno)
  if (req.url.startsWith("/api/eventos")) return eventos(req, res);
  if (req.url.split("?")[0] === "/api/informe") return informeHttp(req, res);
  if (req.url.split("?")[0] === "/api/diario") return diarioHttp(req, res);
  if (req.method === "POST" && req.url === "/api/toque") return toque(req, res);
  if (req.url.startsWith("/api/estado")) {
    if (!hostOk(req)) { res.writeHead(403); return res.end(); }
    // v186: alguien mira la oficina: vuelve al ritmo de 15 s y, si venía del ritmo lento, refresca ya
    const dormida = Date.now() - ultimaVista > 3 * MIN; ultimaVista = Date.now(); if (dormida) { tic(true).catch(() => {}); miraInforme(); }
    const ver = versionPagina();   // v660: todo public/. v640: sin bloquear (lo mirado hace 2 s como mucho)
    const c = cuerpoEstado(estado, ver, req.headers["accept-encoding"]);   // v505
    // v717: si quien lo pide ya tiene este cuerpo, 304 sin cuerpo
    const inm = String(req.headers["if-none-match"] || "");
    if (c.etag && inm && inm.split(",").some((x) => x.trim().replace(/^W\//, "") === c.etag)) { res.writeHead(304, { ETag: c.etag, "Cache-Control": "no-store", Vary: "Accept-Encoding" }); return res.end(); }
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(c.etag ? { ETag: c.etag } : {}), ...(c.gzip ? { "Content-Encoding": "gzip", Vary: "Accept-Encoding" } : {}) });
    return res.end(c.buf);
  }
  const ruta = req.url.split("?")[0];
  // v625: /movil-propuestas compara las tres vistas del móvil (A, B, C); cada una se activa en index.html con ?movil=a|b|c|clasico
  const f = path.join(__dirname, "public", ruta === "/" ? "index.html" : ruta === "/movil-propuestas" ? "movil-propuestas.html" : path.basename(ruta));
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("no"); }
    const tipo = f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css"
      : f.endsWith(".webmanifest") ? "application/manifest+json" : f.endsWith(".png") ? "image/png" : "application/octet-stream";   // v621: la PWA
    // la página recibe la identidad de la config (nombre de la persona y de su canal) en window.EDIFICIO
    if (f.endsWith("index.html")) buf = Buffer.from(String(buf).replace("</head>", `<script>window.EDIFICIO=${JSON.stringify({ nombre: CONF.persona.nombre, canal: CONF.slack.canalNombre, visitantes: CONF.oficina.visitantes }).replace(/</g, "\\u003c")}</script><script src="/persona.js"></script></head>`));
    res.writeHead(200, { "Content-Type": tipo + (f.endsWith(".png") ? "" : "; charset=utf-8"), "Cache-Control": "no-store" }); res.end(buf);
  });
});
// v566: con el relevo concedido, el puerto se suelta en unos milisegundos: se reintenta cada 40 ms (10 s como mucho)
let relevoDado = 0;
const abrePuerto = () => servidor.listen(PORT, "127.0.0.1");
if (servidor) servidor.on("error", (e) => {
  if (e && e.code === "EADDRINUSE" && relevoDado && Date.now() - relevoDado < 10e3) return void setTimeout(abrePuerto, 40);
  // v547: otra oficina ya contesta en el puerto (p. ej. la tarea que arranca tarde después del arranque directo del relanzador o del
  // vigía): se sale sin hacer nada y con 0, para que la tarea no lo cuente como fallo y no la reintente 5 veces
  if (e && e.code === "EADDRINUSE") { anota(`otra oficina ya contesta en el puerto ${PORT}: esta (pid ${process.pid}) sale sin hacer nada`); process.exit(0); }
  if (!puertoAbierto) { anota(`error: no puedo abrir el puerto ${PORT}: ${limpiaErr(e && e.message)}; salgo con 1`); process.exit(1); }   // (v565: explícito)
  anota(`error del servidor de la página (sigo en marcha): ${limpiaErr(e && e.message)}`);
}).once("listening", () => {
  puertoAbierto = true;
  if (relevoDado) anota(`estreno en caliente: tengo el puerto ${Date.now() - relevoDado} ms después de pedirlo${estado.heredado ? "; enseño lo último de la oficina de antes hasta mi primera vuelta" : ""}`);
  for (const f of (() => { try { return fs.readdirSync(LOGS); } catch (e) { return []; } })()) if (/^relevo-error-\d+\.log$/.test(f)) { try { fs.unlinkSync(path.join(LOGS, f)); } catch (e) {} }   // (la que está en uso no se deja borrar)
  if (upd.mem.malo && upd.mem.malo.aviso && Date.now() - upd.mem.malo.t < 7 * 24 * 3600e3) errores.update = upd.mem.malo.aviso;
  console.log(`Oficina de las IAs en http://127.0.0.1:${PORT}`);
  // v549: con el puerto ya nuestro, lo del arranque (antes no se ha tocado nada: una oficina de más no hace nada)
  for (const f of trasAbrir.splice(0)) { try { f(); } catch (e) { anota(`arranque: ${limpiaErr(e.message || String(e))}`); } }
  // v216: su pid, para que el vigía la pueda levantar si se cuelga (herramientas/vigila-oficina.js)
  try { fs.mkdirSync(LOGS, { recursive: true }); fs.writeFileSync(path.join(LOGS, "oficina.pid"), String(process.pid)); } catch (e) {}
  // v547: cómo volvió del último estreno (relanzar-oficina.log), en su log: si fue con el arranque directo, que se sepa
  fs.promises.readFile(path.join(LOGS, "relanzar-oficina.log"), "utf8").then((t) => {
    const ls = t.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean), i = ls.map((l) => /estreno \(pid/.test(l)).lastIndexOf(true); if (i < 0) return;   // (PowerShell 5.1 pone BOM al crearlo)
    const ult = ls.slice(i), t0 = Date.parse(ult[0].slice(0, 19));
    if (Date.now() - t0 < 15 * MIN && ult.some((l) => /directa|NO VUELVE|otra vez/.test(l))) anota(`estreno: ${ult.map((l) => l.slice(20)).join(" → ").replace(/\s+/g, " ").slice(0, 300)}`);
  }).catch(() => {});
});

if (servidor) { if (RELEVO) pideRelevo().then((ok) => { if (ok) relevoDado = Date.now(); abrePuerto(); }); else abrePuerto(); }

// v159: para los tests de regresión (oficina/pruebas/correr.js)
if (PRUEBAS) module.exports = { auditaToca, temaDeIA, quienDe: (m) => quien(m), esPrueba, sinPruebas, relevoAutoTic, verRelevoReg: () => relevoReg, feedbackRuta, leeMovil, esMovil, hostOk, origenOk, postLocal, setMovil: (m) => { MOVIL = m; }, encargoComoHumano, encargoCursorComoHumano, avisoOkEscritura, ganchosEstreno, aplazoEstreno, autoActualiza, aplicadaAlArrancar, cuentaIAs, clasificaIA, iasVivas, actualizarRuta, errores, claveOficina: CLAVE, puertoOficina: PORT, DUENOS, lectorSinBloqueo, escribeSinBloquear, vueltaSinBloqueo, vigilanciaAhora, marcaHumano, apuntesVuelta, LECTOR_VUELTA, limpiaErr, cuerpoRelevo, heredaRelevo, verCodigo: () => codigo, UPD, upd, relevo, estadoUpdate, motivoArranque, estrena, repasaCodigo, verEstado: () => estado, diarioOtro, diarioHttp, informeHttp, limpiaTitulo, apuntesLimpios, leeApuntes, tituloHilo, temaDe, CANALES, REPO, horasTrabajo, enHorario, sumaHorasTrabajo, proximo805, leeOps, entreIAs, vivasEntre, cuentaCanalDia, canalHoy, ponAlDia, run, esGitRed, gitRed, analizar, bloquesDeTexto, horaBloque, opcionesDe, botonesDe, esTrabajo, gastoSesiones, setConsumo: (c) => { consumo = c; }, conTurno, sinTurno, setTurno: (t) => { turno = t; }, asuntoClaves, temasDesde, leerSemana, raices: () => raicesSemana, relanzaPendientes, sinRelanzados: () => { relanzados = []; }, lineas, rotaLogs, jiraVigia, cambioOficina, DEP_OFICINA, DEP_ESCUCHA, leerConsumo, verConsumo: () => consumo, anotados, prVigia, prCada, prs: () => prEstado, slackPost, cfg, jiraCred, huellaEstado, subeSobra, FICH_ESTADO, huellaEstadoAsync, gastoSesionesAsync, cursorApagado, grokApagado, fechaSinBloqueo, versionPagina, existeSinBloqueo, INDEX_HTML, miraInforme, quizaSubirEstado, fetchConTope, authClaude, estadoEscucha, vigilaEscucha, latidosDe, ordenLatido, turnoHuerfano, notaLatido, desdeTurno, leerTurno, verTurno: () => turno, turnoRuta, turnoAuto, decideTurnoAuto, enFranjaAuto, horarioAuto, HORARIO_AUTO, pasaTurno, escuchaVivaAqui, esperaDeFrase, iasNombradas, sinRegistroDe, turnosDe, cerrojoAuto, verErrores: () => ({ ...errores }), sinLatido: () => { latidoT = 0; }, vigiaParado, parseProcesos, hacenFaltaProcesos, miraWorktrees, avisoSucio, rescataSucio, rescataSucios, avisoRescate, sesionesPorHilo, noEnviadas, claudesColgados, transcriptDe, miraCodigo, avisoCodigo, ritmoDe, leerLogs, leerSlack, leerGit, leerProcesos, etiquetaDe, okParaClaude, esOkHumano, esCortesia, llanoS, llevarDe, quePasaDe, borradorDe, borradorCitado, chatDe, verViejos: () => slackViejos, tareaManual, hastaCuando, RETENIDO_TUYO, seguridadProd, SEG_PROD_ENTORNO, SEG_PROD_ACCION, AVISO_SEG_PROD, porEntregarDe, setOrgs: (xs) => { orgsAqui = new Set(xs); }, llevaASlack, resumenRendimiento, anotaRetraso, sinEstrenarAhora, cuerpoEstado, marcaArranque, marcaFin, enMovimiento, guionRelanzar, wmiOculto, OCULTO_JS, relacionadosDe, escribeRelacionados, quizaInforme, gastoSesionesCada, avisoGit, precargaLogs, sueltaPrecarga, lineasAsync, notaLento, vigilaFsSync, refrescaConfig, pideRefresco, avisaOyentes, verArrancando: () => arrancando,
  leeRed, leeFuente, ESPERA_FUENTE, notaPaso, resumenFuentes, trasExcepcion, tic, leerCursor, slack, setRefrescar: (f) => { refrescarDe = f; ultimoRefresco = 0; corriendo = false; },
  COORD, leeDelegados, leeJuntados, leeEnEllo, mandaEnEllo, enElloRuta, HOSTS, apuntaDelegado, coordinadores, delegarRuta, juntarRuta, trasCursor, cursorApagado, quizaCalendario, sinCalendario: () => { calT = 0; calEnCurso = false; reuniones = null; delete errores.calendario; }, verReuniones: () => reuniones, CLAVE, TEXTO_EN_ELLO, setPR: (o) => { prEstado = o || {}; }, setCorteTitulo1: (t) => { corteTitulo1 = t === null ? ARRANQUE_TIT1 : t; }, setJira: (o) => { jiraContestados = o; }, setJiraCreadas: (o) => { jiraCreadas = o; } };

module.exports.quienTrabaja = quienTrabaja;   // v723
if (PRUEBAS) module.exports.tituloHilo = tituloHilo;   // v734
if (PRUEBAS) module.exports.lineaDeHoy = lineaDeHoy;   // v799
if (PRUEBAS) Object.assign(module.exports, { anotaEscalado, hhmmSi, vigilaEscalados, limiteEscalado });   // v786 (v805: vigilaEscalados)
if (PRUEBAS) module.exports.versionAppPc = versionAppPc;   // v743
if (PRUEBAS) Object.assign(module.exports, { traerYa, traerYaRuta, traerYaHilo, TEXTO_TRAER_YA });   // v755
if (PRUEBAS) Object.assign(module.exports, { quitaRepetidos, reservaEnvio, REPETIDO_SEG });   // v779
if (PRUEBAS) Object.assign(module.exports, { cursorTeamAgotada, cursorPersonalAgotada });   // v768
if (PRUEBAS) Object.assign(module.exports, { lanzaActualizarAhora, bashDeGit });   // v785
