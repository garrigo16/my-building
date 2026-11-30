// escucha-slack.js - Humano habla con Claude desde Slack: "@claude-oca <lo que sea>".
// Secretos en ~/.config/canal-slack.env: SLACK_APP_TOKEN (xapp-, Socket Mode), SLACK_HUMANO_ID.
// Arranque: node escucha-slack.js   (lo deja corriendo la tarea de inicio de Windows)
// Log: ~/.canal-logs/escucha-slack.log
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
if (process.env.CANAL_PRUEBAS !== "1") try { os.setPriority(0, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch (e) {}
const fetchSinTope = global.fetch;
global.fetch = (u, o) => fetchSinTope(u, o && o.signal ? o : { ...(o || {}), signal: AbortSignal.timeout(30e3) });

// node de Windows no entiende rutas /c/...: el HOME de Git Bash no vale aquí. CANAL_HOME solo para pruebas.
const HOME = process.env.CANAL_HOME || os.homedir();
const LOGS = path.join(HOME, ".canal-logs");
fs.mkdirSync(LOGS, { recursive: true });
const LOGF = path.join(LOGS, "escucha-slack.log");
const log = (m) => fs.appendFileSync(LOGF, `${new Date().toISOString()} ${m}\n`);
const PUERTO_OFI = process.env.OFICINA_PORT || (process.env.CANAL_PRUEBAS === "1" ? "" : "4317");
function toqueOficina(datos) {
  if (!PUERTO_OFI) return;
  try { fetchSinTope(`http://127.0.0.1:${PUERTO_OFI}/api/toque`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos || {}), signal: AbortSignal.timeout(2000) }).catch(() => {}); } catch (e) {}
}
const IA_DE_SCRIPT = { "atender-slack.sh": "Claude", "atender-cursor-slack.sh": "Cursor", "atender-grok.sh": "Coo" };

const AVISADOS = new Set();
function cfg() {  // se relee en cada conexión: si Humano cambia un token, no hace falta reiniciar
  const f = path.join(HOME, ".config", "canal-slack.env");
  const o = {};
  for (const l of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) o[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  try { for (const a of require("./ids-slack.js").aplicaIds(o)) if (!AVISADOS.has(a)) { AVISADOS.add(a); console.error("ids-slack: " + a); } } catch (e) {}   // config.local.json manda sobre el .env
  return o;
}

const AQUI = __dirname;
const BASH = require("./git-bash.js").gitBash() || "bash";
const OPEN_URL = process.env.CANAL_PRUEBAS === "1" && process.env.SLACK_OPEN_URL
  ? process.env.SLACK_OPEN_URL : "https://slack.com/api/apps.connections.open";
// Tema retenido (~/.canal-logs/retenidos.txt, «<ts del hilo> — <motivo>»): lo que escriba una IA o una app no despierta a nadie.
// Un mensaje escrito a mano por Humano sí: es una orden humana. Sin dependencias: esta escucha se copia y arranca sola.
const retenido = (hilo) => { try { return fs.readFileSync(path.join(LOGS, "retenidos.txt"), "utf8").replace(/^﻿/, "").split(/\r?\n/).some((l) => { const m = l.trim().match(/^(\d{9,}\.\d{6})\s+[—-]\s+\S/); return !!m && m[1] === hilo; }); } catch (e) { return false; } };
const vistos = new Set();
const activos = new Map();
const cursorNativo = new Map();
const cooPreguntaACursor = new Map();
const sinAccesoHilo = new Map();  // v643: hilo -> ms de la última vez que un «no tengo acceso» se le pasó a Claude
setInterval(() => {
  if (vistos.size > 5000) for (const k of vistos) { vistos.delete(k); if (vistos.size <= 4000) break; }
  const viejo = Date.now() - 2 * 3600e3;
  for (const m of [cursorNativo, cooPreguntaACursor]) for (const [k, t] of m) if (t < viejo) m.delete(k);
}, 30 * 60e3).unref();

const EQUIPO = (() => { try { return fs.readFileSync(path.join(HOME, ".config", "oficina-equipo.txt"), "utf8").trim().toLowerCase(); } catch (e) { return ""; } })();
let wsActual = null;
let turnoEnVuelo = null;
function turnoActual() {
  if (turnoEnVuelo) return turnoEnVuelo;
  turnoEnVuelo = new Promise((res) => {
    const cp = require("child_process");
    let tarde = false;
    const p = cp.execFile("git", ["-C", path.join(AQUI, ".."), "ls-remote", "origin", "refs/tags/turno-*"],
      { windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" } }, (err, out) => {
        clearTimeout(t);
        if (err || tarde) return res(null);
        const m = (out || "").match(/refs\/tags\/turno-([\w-]+)/);
        res(m ? m[1].toLowerCase() : null);
      });
    const t = setTimeout(() => {
      tarde = true;
      if (process.platform === "win32" && p.pid) cp.execFile("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true }, () => {});
      else { try { p.kill("SIGKILL"); } catch (e) {} }
    }, 30000);
  }).finally(() => { turnoEnVuelo = null; });
  return turnoEnVuelo;
}
if (EQUIPO) setInterval(async () => {
  const t = await turnoActual();
  if (t && t !== EQUIPO && wsActual) { log(`el turno es de «${t}»: dejo de escuchar`); try { wsActual.close(); } catch (e) {} }
}, 60000);

const DESPIERTA_MS = +process.env.ESCUCHA_DESPIERTA_MS || 20e3;
const REFRESCO_MAX_MS = +process.env.ESCUCHA_REFRESCO_MAX_MS || 5.25 * 3600e3;
let tictac = Date.now(), conectadoEn = 0;
setInterval(() => {
  const ahora = Date.now(), hueco = ahora - tictac; tictac = ahora;
  const w = wsActual;
  if (!w || w.readyState > 1) return;
  let por = "";
  if (hueco >= DESPIERTA_MS + 90e3) por = `el equipo ha estado dormido (${Math.round(hueco / 60e3)} min sin dar señales)`;
  else if (w.readyState === 1 && conectadoEn && ahora - conectadoEn > REFRESCO_MAX_MS)
    por = `Slack no ha renovado la conexión en ${Math.round((ahora - conectadoEn) / 60e3)} min (lo hace cada 5 h): puede haberse quedado muerta`;
  if (!por) return;
  log(`${por}: suelto la conexión y abro otra`);
  wsActual = null; w.onclose = null; w.onmessage = null; w.onerror = null; try { w.close(); } catch (e) {}
  conectar();
}, DESPIERTA_MS);

async function conectar() {
  if (EQUIPO) {
    const t = await turnoActual();
    if (t && t !== EQUIPO) { log(`turno de «${t}», no de «${EQUIPO}»: no escucho; lo vuelvo a mirar en 60 s`); return setTimeout(conectar, 60000); }
  }
  const c = cfg();
  if (!c.SLACK_APP_TOKEN || !c.SLACK_HUMANO_ID) { log("FALTA SLACK_APP_TOKEN o SLACK_HUMANO_ID; reintento en 60 s"); return setTimeout(conectar, 60000); }
  let url;
  try {
    const r = await fetch(OPEN_URL, { method: "POST", headers: { Authorization: `Bearer ${c.SLACK_APP_TOKEN}` } });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "sin url");
    url = j.url;
  } catch (e) { log(`no abre la conexión: ${e.message}; reintento en 30 s`); return setTimeout(conectar, 30000); }

  const ws = new WebSocket(url); wsActual = ws;
  ws.onopen = () => { conectadoEn = Date.now(); log("conectado"); };
  ws.onclose = (ev) => { log(`cerrado (${ev.code}); reconecto en 5 s`); setTimeout(conectar, 5000); };
  ws.onerror = (ev) => log(`error de socket: ${ev.message || "?"}`);
  ws.onmessage = (ev) => {
    let env; try { env = JSON.parse(ev.data); } catch { return; }
    if (env.envelope_id) ws.send(JSON.stringify({ envelope_id: env.envelope_id }));  // acuse en < 3 s
    if (env.type === "disconnect") { log("Slack pide reconectar"); try { ws.close(); } catch {} return; }
    if (env.type !== "events_api") return;
    const e = env.payload && env.payload.event;
    if (!e) return;
    // v690 (feedback de Miquel, punto 2): solo se atiende el canal de las IAs (SLACK_CANAL_ID; sin él, slack.canalId de config.js) y, si
    // está configurado, el canal de pruebas (CANAL_PRUEBAS_ID). Un mensaje en otro canal o en un DM no despierta a nadie ni cuenta
    // como «persona activa»: la app está en más canales (avisos, pruebas) y nada de ahí debe poder lanzar una IA. No hay DMs
    // atendidos a propósito (la respuesta privada sale de la oficina, no de aquí).
    const canalesOk = [c.SLACK_CANAL_ID || (() => { try { return require("./config.js").config().slack.canalId; } catch (err) { return ""; } })(), c.CANAL_PRUEBAS_ID].filter(Boolean);
    if (!canalesOk.includes(e.channel)) { if (e.type === "message" || e.type === "app_mention") log(`evento ${e.type} de ${e.user || e.bot_id} en ${e.channel || "?"}: no es el canal de las IAs, lo ignoro`); return; }
    const YO = c.SLACK_CLAUDE_ID || "UCLAUDE0001";
    const COO = c.SLACK_COO_ID || "UCOO0000001", CURSOR = c.SLACK_CURSOR_ID || "UCURSOR0001";
    const IAS = { [COO]: "Coo", [CURSOR]: "Cursor" };
    const txt = e.text || "";
    // v592: Humano escribe a mano (por su ID, sin app ni bot): guardián y vigía siguen despiertos 90 min. Solo la hora, nunca el texto.
    try { const A = require("./humano-activo.js"); if (A.esMensajeHumano(e, c.SLACK_HUMANO_ID)) A.marca(LOGS, parseFloat(e.ts) * 1000); } catch (x) {}
    if (e.type === "message") { log(`evento message de ${e.user || e.bot_id} (${e.subtype || "normal"}) en ${e.channel}`); toqueOficina({}); }   // v506
    const hilo = e.thread_ts || e.ts;
    // v661: lo que publica la oficina sola («🤖 Oficina: …», con su bot) no despierta a nadie (lleva «[lo hace: Coo]» solo como estado)
    if (/^\s*(?:🤖|:robot_face:)\s*\*?Oficina\*?\s*:/i.test(txt)) { log(`mensaje de la oficina en ${hilo}: no despierta a nadie`); return; }
    if (e.user === CURSOR) cursorNativo.set(hilo, Date.now());
    if (!(e.user === c.SLACK_HUMANO_ID && !e.app_id) && retenido(hilo)) { log(`tema retenido ${hilo}: el mensaje de ${e.user || e.bot_id} no despierta a nadie`); return; }   // v591
    const txtM = txt.replace(/[*_]*Enviado usando[*_]*\s*<@U[A-Z0-9]+>/gi, "");
    const meNombra = txtM.includes(`<@${YO}>`);
    const nombraCursor = txtM.includes(`<@${CURSOR}>`);
    const normal = e.type === "message" && (!e.subtype || e.subtype === "thread_broadcast" || e.subtype === "bot_message");
    const llamaACoo = txt.includes(`<@${COO}>`) || /(^|[\s(])@coo(-coordinador)?\b/i.test(txt);
    if (false && (e.user === YO || e.user === CURSOR) && normal && llamaACoo
        && !txt.includes(`<@${c.SLACK_HUMANO_ID}>`) && !vistos.has(`coo:${e.ts}`)) {
      vistos.add(`coo:${e.ts}`);
      log(`${IAS[e.user] || "Claude"} menciona a Coo en ${e.channel} (${e.ts}): aviso a Coo por webhook (Humano solo si falla)`);
      spawn(BASH, [path.join(AQUI, "avisar-coo.sh"), e.channel, e.thread_ts || e.ts, e.user === YO ? "Claude" : "Cursor", e.ts],
        { detached: true, stdio: "ignore", windowsHide: true }).unref();
      toqueOficina({ hilo: e.thread_ts || e.ts, ia: "Coo" });   // v506
    }
    const esCoo = e.user === COO || (e.user === c.SLACK_HUMANO_ID && e.app_id);
    if (esCoo && nombraCursor && normal) cooPreguntaACursor.set(hilo, Date.now());
    if (false && e.user === CURSOR && normal && !llamaACoo && e.thread_ts
        && Date.now() - (cooPreguntaACursor.get(hilo) || 0) < 30 * 60000 && !vistos.has(`coo:${e.ts}`)) {
      vistos.add(`coo:${e.ts}`); cooPreguntaACursor.delete(hilo);  // una vez por pregunta de Coo
      log(`Cursor (app) contesta a Coo en el hilo ${hilo}: aviso a Coo por webhook`);
      spawn(BASH, [path.join(AQUI, "avisar-coo.sh"), e.channel, hilo, "Cursor", e.ts],
        { detached: true, stdio: "ignore", windowsHide: true }).unref();
      toqueOficina({ hilo, ia: "Coo" });   // v506
    }
    // v643 (reprueba de v638, 26/11 08:31): Humano, a mano en Slack, a Coo y a otra IA a la vez → a Coo le llega la misma orden que desde
    // la oficina (avisar-coo.sh con «varias»: decir YA quién está en ello y la hora de la respuesta conjunta, y luego darla él)
    let varias = null; try { varias = require(path.join(AQUI, "varias-coo.js")).variasParaCoo(e, c, esOkCorto); } catch (x) {}
    if (varias && !vistos.has(`varias:${e.ts}`)) {
      vistos.add(`varias:${e.ts}`);
      log(`Humano escribe a Coo y a ${varias} en el hilo ${hilo}: aviso a Coo por webhook (respuesta conjunta)`);
      spawn(BASH, [path.join(AQUI, "avisar-coo.sh"), e.channel, hilo, "Humano", e.ts, varias], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      toqueOficina({ hilo, ia: "Coo" });   // v506, como los otros avisos a Coo
    }
    // v643 (26/11 08:31): Coo o Cursor dicen «no tengo acceso a la org» y se lo devuelven a Humano → el encargo va a Claude en el PC
    // (sf de Humano, solo lectura), que le pasa el dato a Coo por el canal. Una vez por hilo cada 30 min, y no si ya hay un Claude en él.
    let sinAcc = null; try { sinAcc = require(path.join(AQUI, "sin-acceso.js")).encargoSinAcceso(e, c); } catch (x) {}
    if (sinAcc && !vistos.has(`sinacceso:${e.ts}`)) {
      vistos.add(`sinacceso:${e.ts}`);
      if (activos.has(`atender-slack.sh:${hilo}`)) log(`${sinAcc.ia} dice que no tiene acceso en el hilo ${hilo}: ya hay un Claude en él, no abro otro`);
      else if (Date.now() - (sinAccesoHilo.get(hilo) || 0) < 30 * 60000) log(`${sinAcc.ia} dice que no tiene acceso en el hilo ${hilo}: ya se le pasó a Claude hace poco`);
      else { sinAccesoHilo.set(hilo, Date.now()); log(`${sinAcc.ia} dice que no tiene acceso en el hilo ${hilo}: se lo paso a Claude (PC, solo lectura)`); lanzar(e, "atender-slack.sh", "Coo", sinAcc.encargo); }
      return;
    }
    let script = null, quien = null;
    const APP_OFI = c.OFICINA_APP_ID || (() => { try { return require("./config.js").config().oficina.appId; } catch (err) { return ""; } })() || "AOFICINA001";
    const meNombraTxt = /(^|[\s(*_])@claude\b|siguiente:?\s*[*_]*\s*claude\b|le toca a claude\b|(p[ií]do|p[ií]dele|encargo)\s+a\s+claude\b|\[\s*lo hace\s*:?\s*[*_]*claude\b|(^|\n)\s*[*_>]*\s*claude\s*[:—–]|\bpara claude\b/i.test(txtM)
      && !/\[\s*te toca\b/i.test(txtM);   // si además te pide un OK, Claude espera a tu OK (te llega a él, abajo)
    const esCooMsg = e.user === COO || (e.user === c.SLACK_HUMANO_ID && e.app_id && e.app_id !== APP_OFI);
    const haceCursor = normal && esCooMsg && haceIA(txtM, "cursor");
    if (haceCursor) lanzar(e, "atender-cursor-slack.sh", "Coo", txt);
    if (normal && (e.user === YO || e.user === CURSOR) && haceIA(txtM, "coo") && !vistos.has(`coo:${e.ts}`) && !yaRelanzado(hilo, e.ts)) {
      vistos.add(`coo:${e.ts}`);
      const de = e.user === CURSOR || /^\s*[*_]*Cursor \(v[ií]a API\)/.test(txtM) ? "Cursor" : "Claude";
      log(`${de} deja [lo hace: Coo] en el hilo ${hilo}: despierto a Coo por webhook`);
      spawn(BASH, [path.join(AQUI, "avisar-coo.sh"), e.channel, hilo, de, e.ts], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      toqueOficina({ hilo, ia: "Coo" });   // v506
    }
    if (esCooMsg && ((nombraCursor && !haceCursor) || meNombra || meNombraTxt) && normal) {
      quien = "Coo"; script = "atender-slack.sh";
    } else if (e.user === YO) {
      return;
    } else if (e.user === c.SLACK_HUMANO_ID && e.app_id) {
      if (meNombra && normal) { quien = "Coo"; script = "atender-slack.sh"; }
      else { log(`mensaje con la cuenta de Humano vía app ${e.app_id}: no es Humano, lo ignoro`); return; }
    } else if (e.user === c.SLACK_HUMANO_ID) {
      quien = "Humano";
      if (e.type === "app_mention") script = "atender-slack.sh";
      else if (normal && /(^|\s)@grok\b/i.test(txt)) script = "atender-grok.sh";
      else if (normal && /\bclaude\b/i.test(txt)) script = "atender-slack.sh";
      else if (normal && e.thread_ts) {
        // v632 (P1, Humano 25/11 noche: «P1 = SÍ»): si no, tu respuesta en un hilo SIN nombrar a ninguna IA la coge la IA que
        // llevaba ese hilo (lleva-hilo.js: Claude o Cursor; Coo ya te oye solo; Charla y Gus, en Grok, no). Un tema retenido, no.
        const ok = esOkCorto(txtM), vk = `${ok ? "okclaude" : "p1"}:${e.ts}`; if (vistos.has(vk)) return; vistos.add(vk);
        let LH = null; try { LH = require("./lleva-hilo.js"); } catch (x) {}
        if (!ok && (!LH || LH.nombraIA(txtM, [YO, COO, CURSOR]))) return;
        leeHilo(c, e).then(async (msgs) => {
          const pre = ok && msgs ? await okParaClaudeEnHilo(c, e, msgs) : null;
          if (pre) {
            log(`OK de Humano (${e.ts}) a una pregunta de ${pre.quien} que hace Claude: se lo paso a Claude`);
            return lanzar(e, "atender-slack.sh", "Humano", `${txt}\n(Es el OK de Humano a lo que propuso ${pre.quien} en este hilo: «${pre.texto}». Lo haces tú, Claude.)`, { ok_reenviado: true });
          }
          if (!LH || !msgs) return;
          const previos = msgs.filter((m) => parseFloat(m.ts) < parseFloat(e.ts)).map((m) => ({ quien: LH.quienSlack(m, c), texto: m.text || "" }));
          const ia = LH.despiertaP1({ texto: txtM, enHilo: true, msgs: previos, idsIA: [YO, COO, CURSOR] });
          if (!ia) return log(`Humano contesta en el hilo ${hilo} sin nombrar a nadie y ninguna IA lo lleva (Claude o Cursor): no despierto a nadie`);
          if (retenido(hilo)) return log(`tema retenido ${hilo}: tu respuesta sin nombrar a nadie no despierta a ${ia} (nómbrala para despertarla)`);
          log(`Humano contesta en el hilo ${hilo} sin nombrar a nadie: lo lleva ${ia}, se lo paso (P1)`);
          lanzar(e, ia === "Cursor" ? "atender-cursor-slack.sh" : "atender-slack.sh", "Humano", txt, { p1: ia });
        }).catch((x) => log(`no he podido mirar el hilo ${hilo}: ${x.message}`));
        return;
      }
    } else if (IAS[e.user] && meNombra && (e.type === "app_mention" || normal)) {
      quien = IAS[e.user]; script = "atender-slack.sh";
    }
    if (!script) { if (e.type === "app_mention") log(`mención de ${e.user} ignorada (no es Humano, Coo ni Cursor)`); return; }
    // v589: Coo reenvía un OK con el enlace al mensaje de Humano: se comprueba en Slack antes de lanzar. Si falla, va sin escritura.
    if (quien === "Coo" && script === "atender-slack.sh" && /archives\/[A-Z0-9]+\/p\d{16}/.test(txtM)) {
      okReenviadoPorCoo(c, e, txtM).then((x) => lanzar(e, script, quien, txt, x))
        .catch((x) => { log(`no he podido comprobar el OK reenviado: ${x.message}`); lanzar(e, script, quien, txt, { ok_ref_fallida: "no he podido leer el hilo" }); });
      return;
    }
    lanzar(e, script, quien, txt);
  };
  // (v155: el lanzamiento, en una función para poder usarlo también desde el OK pasado a Claude)
  function lanzar(e, script, quien, txt, extra) {
    const hilo = e.thread_ts || e.ts;
    const id = `${script}:${e.channel}:${e.ts}`;  // app_mention y message del mismo mensaje: una sola vez
    if (vistos.has(id)) return; vistos.add(id);
    if (yaRelanzado(hilo, e.ts)) { log(`la oficina ya relanzó el mensaje ${e.ts} del hilo ${hilo}: no lo lanzo otra vez`); return; }   // v224
    const clave = `${script}:${hilo}`;
    // (v632: con P1 no: tu respuesta sin mención no la oye la app de Cursor, así que no hay duplicado)
    if (script === "atender-cursor-slack.sh" && !(extra && extra.p1) && Date.now() - (cursorNativo.get(hilo) || 0) < 15 * 60000) {
      log(`Cursor ya está en el hilo ${hilo} con su app: no lo lanzo por API`); return;
    }
    if (script !== "atender-grok.sh" && activos.has(clave)) {
      if (quien !== "Humano") { log(`ya hay un ${script} trabajando en el hilo ${hilo}: no abro otro (releerá el hilo al terminar)`); return; }
      log(`ya hay un ${script} trabajando en el hilo ${hilo}: el mensaje de Humano espera su turno`);
    }
    const f = path.join(os.tmpdir(), `slack-mencion-${Date.now()}-${script.slice(8, 14)}.json`);
    fs.writeFileSync(f, JSON.stringify({ text: txt, channel: e.channel, ts: e.ts, thread_ts: e.thread_ts || e.ts, quien, autor_id: e.user || "", app_id: e.app_id || "", ...(extra || {}) }));
    log(`mensaje de ${quien} en ${e.channel} (${e.ts}) para ${script}: lo atiendo`);
    const p = spawn(BASH, [path.join(AQUI, script), f], { detached: true, stdio: "ignore", windowsHide: true });
    toqueOficina({ hilo, ia: IA_DE_SCRIPT[script], lanzador: true });
    activos.set(clave, (activos.get(clave) || 0) + 1);
    let suelto = false;
    const suelta = () => { if (suelto) return; suelto = true; const n = (activos.get(clave) || 1) - 1; if (n > 0) activos.set(clave, n); else activos.delete(clave); };
    p.once("exit", (rc) => { suelta(); toqueOficina({ hilo, ia: IA_DE_SCRIPT[script], fin: true, rc }); });   // v508: y la oficina sabe que acabó
    p.once("error", (x) => { log(`no he podido lanzar ${script} (${BASH}): ${x.message}`); suelta(); toqueOficina({ hilo, ia: IA_DE_SCRIPT[script], fin: true, rc: -1 }); });   // v276: antes, en silencio
    p.unref();
  };
}

function yaRelanzado(hilo, ts, f = path.join(LOGS, "traspasos.log")) {
  let t = ""; try { t = fs.readFileSync(f, "utf8").slice(-200000); } catch (e) { return false; }
  const clave = `slack:${hilo}:${ts}`;   // línea: <iso> RELANZO <IA> slack <clave> <qué>, separada por tabuladores
  return t.split("\n").some((l) => { const c = l.split("\t"); return c[1] === "RELANZO" && c[3] === "slack" && c[4] === clave; });
}
function esOkCorto(t) { return require(path.join(AQUI, "regla-ok.js")).esOk(t); }
function haceIA(t, ia) {
  return new RegExp(`\\[\\s*lo hace\\s*:?\\s*[*_]*${ia}\\b`, "i").test(String(t || "")) && !/\[\s*te toca\b/i.test(String(t || ""));
}
// v155: el último mensaje de una IA antes de este en el hilo, si pide un OK para algo que hace CLAUDE → {quien, texto}
// v632: el hilo se lee UNA vez para las dos preguntas (el OK para Claude y P1). Sin token, null.
async function leeHilo(c, e) {
  if (!c.SLACK_BOT_TOKEN) return null;
  const r = await fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: e.channel, ts: e.thread_ts, limit: "200" }), { headers: { Authorization: "Bearer " + c.SLACK_BOT_TOKEN } });
  const j = await r.json(); if (!j.ok) throw new Error(j.error);
  return j.messages || [];
}
async function okParaClaudeEnHilo(c, e, mensajes) {
  if (!mensajes) {   // (v632: si no le pasan el hilo ya leído, lo lee)
    if (!c.SLACK_BOT_TOKEN) return null;
    const r = await fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: e.channel, ts: e.thread_ts, limit: "200" }), { headers: { Authorization: "Bearer " + c.SLACK_BOT_TOKEN } });
    const j = await r.json(); if (!j.ok) throw new Error(j.error);
    mensajes = j.messages || [];
  }
  const COO = c.SLACK_COO_ID || "UCOO0000001", YO = c.SLACK_CLAUDE_ID || "UCLAUDE0001", CUR = c.SLACK_CURSOR_ID || "UCURSOR0001";
  const ant = mensajes.filter((m) => parseFloat(m.ts) < parseFloat(e.ts) && !(m.user === c.SLACK_HUMANO_ID && !m.app_id)).pop();
  if (!ant) return null;
  const t = String(ant.text || "");
  const etq = /\[\s*lo hace\s*:?\s*[*_]*claude\b/i.test(t), sinEtq = !/\[\s*(te toca|lo hace|hecho|espera)\b/i.test(t);   // v399: + [espera]
  if (!(etq || (sinEtq && /\b(ok|okey)\b/i.test(t) && /\?/.test(t) && /\bclaude\b/i.test(t)))) return null;
  const quien = ant.user === YO ? "Claude" : ant.user === CUR ? "Cursor" : (ant.user === COO || ant.app_id) ? "Coo" : "una IA";
  return { quien, texto: t.replace(/<@[A-Z0-9]+>/g, "@").replace(/\s+/g, " ").slice(0, 400) };
}

// v589: lee SOLO este hilo; la regla (mensaje real, de Humano, de este tema y alcance) está en regla-ok.js
async function okReenviadoPorCoo(c, e, texto) {
  if (!c.SLACK_BOT_TOKEN) return { ok_ref_fallida: "no puedo leer el hilo" };
  const r = await fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: e.channel, ts: e.thread_ts || e.ts, limit: "200" }), { headers: { Authorization: "Bearer " + c.SLACK_BOT_TOKEN } });
  const j = await r.json(); if (!j.ok) throw new Error(j.error);
  const v = require(path.join(AQUI, "regla-ok.js")).okHeredado({ encargo: texto, canal: e.channel, ts: e.ts, mensajes: j.messages || [], humanoId: c.SLACK_HUMANO_ID });
  return v.verificado ? { ok_heredado: true, ok_ref: v.ref, ok_alcance: v.alcance.join(",") } : { ok_ref_fallida: v.causa };
}

process.on("uncaughtException", (e) => log(`excepción: ${e.stack || e}`));
// v565: y una promesa sin recoger (un manejador async de un evento de Slack, el minuto del turno): Node cerraba la escucha y los
// mensajes de Humano no despertaban a nadie hasta que la oficina la levantaba. Se apunta y sigue escuchando.
process.on("unhandledRejection", (e) => log(`excepción (promesa sin recoger): ${(e && e.stack) || e}`));
log(`arranco (pid ${process.pid})`);
conectar();
