// auditor-toca.js - v661 (26/11, pedido del jefe): «Auditor de Te toca», SIN IA. Cada 5 min (temporizador dentro del servidor de la
// oficina, que ya tiene el estado; a mano: `node herramientas/auditor-toca.js [--aplica]` contra /api/estado) mira cada tema de «Te toca»
// (deTi) y comprueba cuatro cosas:
//   a) que no sea una prueba («PRUEBA-relevo automático B · parte 2», «Prueba v643 …»);
//   b) que no haya un encargo abierto a una IA («[lo hace: Coo — …]», «Encargado a Coo: …» sin cerrar);
//   c) que la última pregunta de Humano tenga respuesta final (PRJB-1483, 19:19);
//   d) que el texto no lo haya publicado la oficina con el nombre de Humano («Cierre del 26/11», 18:47: «resuelto: … la mergeó Humano»).
// Si alguna falla, lo saca de «Te toca» con el mismo mecanismo que la regla del servidor (~/.canal-logs/fuera-de-ti.json: no vuelve hasta
// que el hilo se mueva) y escribe una línea en .evidencia/auditor-toca.log (lo lee parte_jefe.py y lo marca con «!!»).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const ENC = require("./encargo-abierto.js");
// a) la regla de las pruebas es la de v659b (server.js esPrueba / sinPruebas): el servidor la pasa; aquí no se duplica. Sin ella (a mano,
// contra /api/estado, que ya sale sin pruebas), a) no se mira.

// v801b (sin romper v591): lo que una IA tiene RETENIDO esperando el OK de Humano SÍ es suyo, aunque el
// encargo siga abierto: la retención que dice «es tuyo» (v618) y el resultado de un tema con entorno (v591: Claude solo lo ha leído y
// pide su OK), salvo que Humano ya diera su OK antes de ese encargo («el OK está dado»: entonces el siguiente paso es de la IA).
const esOkJ = (t) => { try { return require("./regla-ok.js").esOk(t); } catch (e) { return false; } };
function esperaTuOk(h, e) {
  if (!h) return false;
  if (h.retenido && h.retenido.tuyo) return true;
  const d = h.dueno; if (!d || d.tipo !== "humano" || !d.entorno) return false;
  const tE = e ? +e.t || 0 : Infinity;
  return !(h.msgs || []).some((m) => m.quien === "Humano" && !ENC.esDeOficina(m) && !/^\s*\*?Hilo:/.test(String(m.texto || "")) && (+m.t || 0) <= tE && esOkJ(String(m.texto || "")));
}

// estado = lo que da /api/estado ({ hilos, deTi }). Devuelve [{ hilo, titulo, causas: [..] }]
function audita(estado, { esPrueba = null } = {}) {
  const hilos = new Map(((estado && estado.hilos) || []).map((h) => [h.ts, h]));
  const out = [];
  for (const d of (estado && estado.deTi) || []) {
    if (d.tipo && d.tipo !== "hilo") continue;
    const h = hilos.get(d.hilo) || { ts: d.hilo, titulo: d.titulo, msgs: [] }, msgs = h.msgs || [], causas = [];
    const titulo = String(h.titulo || d.titulo || "");
    const primero = msgs[0] ? String(msgs[0].texto || "") : "";
    if (esPrueba && (esPrueba(titulo) || esPrueba(h.tema) || esPrueba(d.titulo) || esPrueba(primero.replace(/^\s*\*?Hilo:\s*/, "")))) causas.push("a) es una prueba");
    // v686: lo contestado en el canal git del hilo también cierra (la misma regla que bloqueaTeToca, v669)
    const git = (h.git || []).map((b) => ({ quien: b && b.de, t: +(b && b.t) || 0, texto: String((b && (b.cuerpo || b.tit)) || "") }));
    const e = ENC.encargoAbierto(msgs, git);
    if (esperaTuOk(h, e)) { if (causas.length) out.push({ hilo: d.hilo, titulo: titulo.slice(0, 120), causas, ultT: (h.ult && h.ult.t) || (msgs.length ? msgs[msgs.length - 1].t : 0) || 0 }); continue; }   // v801b: espera su OK (solo a) lo saca)
    if (e) causas.push(`b) encargo abierto a ${e.ia}`);
    const p = ENC.preguntaSinRespuesta(msgs, git); if (p) causas.push("c) la última pregunta de Humano no tiene respuesta");
    const ofi = msgs.filter((m) => m.quien === "Humano" && ENC.esDeOficina(m) && !/^\s*(?:🤖|:robot_face:)/.test(String(m.texto || "")));
    // (sin un mensaje de Humano de verdad después: si escribió él luego, «Te toca» puede ser por lo suyo)
    const tJ = Math.max(0, ...msgs.filter((m) => m.quien === "Humano" && !ENC.esDeOficina(m) && !/^\s*\*?Hilo:/.test(String(m.texto || ""))).map((m) => +m.t || 0));
    // (salvo que después una IA le pida algo a Humano de verdad con «[te toca: …]»: eso sí es suyo)
    const tOfi = Math.max(0, ...ofi.map((m) => +m.t || 0));
    const pideIA = msgs.some((m) => (+m.t || 0) > tOfi && ["Coo", "Claude", "Cursor", "Grok"].includes(m.quien) && /\[\s*te toca\b/i.test(String(m.texto || "")));
    if (tOfi > tJ && !pideIA) causas.push("d) lo publicó la oficina con el nombre de Humano");
    if (causas.length) out.push({ hilo: d.hilo, titulo: titulo.slice(0, 120), causas, ultT: (h.ult && h.ult.t) || (msgs.length ? msgs[msgs.length - 1].t : 0) || 0 });
  }
  return out;
}
const hora = (t) => new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" });
// Apunta en fuera-de-ti.json (el servidor lo lee en DUENOS) y en el log. Una línea por hilo y por movimiento (no repite cada 5 min).
function aplica(fallos, { logs = path.join(os.homedir(), ".canal-logs"), log = path.join(__dirname, "..", ".evidencia", "auditor-toca.log"), ahora = Date.now() } = {}) {
  if (!fallos.length) return 0;
  const f = path.join(logs, "fuera-de-ti.json");
  let m = {}; try { m = JSON.parse(fs.readFileSync(f, "utf8")) || {}; } catch (e) {}
  for (const [k, v] of Object.entries(m)) if (!(v && ahora - (+v.t || 0) < 7 * 86400e3)) delete m[k];   // lo de hace una semana se va
  const lineas = [];
  for (const x of fallos) {
    const ya = m[x.hilo] && +m[x.hilo].ultT === +x.ultT;
    m[x.hilo] = { t: ahora, ultT: x.ultT, causa: x.causas.join("; "), titulo: x.titulo };
    if (!ya) lineas.push(`${hora(ahora)} | fuera de Te toca | ${x.hilo} | ${x.titulo} | ${x.causas.join("; ")}`);
  }
  fs.mkdirSync(logs, { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(m)); fs.renameSync(f + ".tmp", f);
  if (lineas.length) { fs.mkdirSync(path.dirname(log), { recursive: true }); fs.appendFileSync(log, lineas.join("\n") + "\n"); }
  return lineas.length;
}
// v776: a Humano le llegaban a «Actividad» las respuestas de Claude y Coo en hilos de #canal-humano sin «Te toca»:
// los padres «_Hilo: …_» los publicaba con SU cuenta (user UHUMANO0001, sin bot_id) la app ACONECTOR01 (el conector Slack de Coo) y Slack
// le suscribe a todo hilo que «abre». Esto los detecta (no borra nada en Slack): padre (sin thread_ts o thread_ts === ts) con la cuenta de
// Humano, con app_id que no es la de la oficina (AOFICINA001: lo que él escribe desde su página) y texto que empieza por «_Hilo:»/«*Hilo:».
// Lo que Humano escribe a mano no lleva app_id. Los temas de las IAs se abren con herramientas/crear-tema.js (bot).
const PADRE_HUMANO = { humano: "UHUMANO0001", appOfi: "AOFICINA001" };
function padresComoHumano(mensajes, ids = {}) {
  const c = { ...PADRE_HUMANO, ...ids };
  return (mensajes || []).filter((m) => m && (!m.thread_ts || m.thread_ts === m.ts) && m.user === c.humano && !m.bot_id
    && m.app_id && m.app_id !== c.appOfi && /^\s*[_*]Hilo:/.test(String(m.text || "")))
    .map((m) => ({ ts: m.ts, app: m.app_id, titulo: String(m.text).replace(/^\s*[_*]Hilo:\s*/, "").split(/\r?\n/)[0].replace(/[_*]\s*$/, "").slice(0, 120),
      causa: "e) tema abierto con la cuenta de Humano por una app (le suscribe al hilo): ábrelo con crear-tema.js" }));
}
module.exports = { audita, aplica, padresComoHumano, esperaTuOk };
if (require.main === module) {
  // v808: actualizar-ahora.sh lo corre justo tras estrenar un deshecho («--aplica --espera N»): con --espera, tras
  // apuntar, mira /api/estado hasta que ningún hilo sacado siga en «Te toca» (el servidor lee fuera-de-ti.json en cada vuelta) o N s.
  // AUDITOR_LOGS / AUDITOR_LOG: carpeta de fuera-de-ti.json y log (pruebas); sin ellas, ~/.canal-logs y .evidencia/auditor-toca.log.
  const URL_EST = process.env.OFICINA_URL || "http://127.0.0.1:4317/api/estado";
  const lee = async () => (await fetch(URL_EST, { signal: AbortSignal.timeout(20e3) })).json();
  (async () => {
    const fallos = audita(await lee());
    for (const x of fallos) console.log(`${x.hilo} · ${x.titulo} · ${x.causas.join("; ")}`);
    if (!fallos.length) console.log("«Te toca» limpio");
    if (process.argv.includes("--aplica")) {
      const op = {}; if (process.env.AUDITOR_LOGS) op.logs = process.env.AUDITOR_LOGS; if (process.env.AUDITOR_LOG) op.log = process.env.AUDITOR_LOG;
      console.log(`apuntadas: ${aplica(fallos, op)}`);
      const i = process.argv.indexOf("--espera"), seg = i > 0 ? Number(process.argv[i + 1]) || 0 : 0;
      if (seg > 0 && fallos.length) {
        const sacar = new Set(fallos.map((x) => x.hilo)), fin = Date.now() + seg * 1e3;
        let quedan = sacar.size;
        while (Date.now() < fin) {
          try { const j = await lee(); quedan = ((j && j.deTi) || []).filter((d) => (!d.tipo || d.tipo === "hilo") && sacar.has(d.hilo)).length; } catch (e) {}
          if (!quedan) break;
          await new Promise((ok) => setTimeout(ok, 2e3));
        }
        console.log(quedan ? `siguen en «Te toca» tras ${seg} s: ${quedan}` : `fuera de «Te toca»: ${sacar.size}`);
      }
    }
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
