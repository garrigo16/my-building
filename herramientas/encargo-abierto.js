// encargo-abierto.js - v661 (26/11, Humano en PRJB-1483, 1795688198.900003: «¿por qué me toca si no me toca realmente?»). A las 19:19
// preguntó a Coo, Claude y Cursor; la oficina puso «Claude y Cursor están en ello… [lo hace: Coo — juntar la respuesta]» y, mientras Coo
// no daba la respuesta conjunta, el tema salió en «Te toca» con «Claude ya dijo que lo suyo está hecho y nadie tiene el siguiente paso».
// Falso: el siguiente paso era de Coo. Reglas (puras, sin Slack ni disco; las usan server.js y auditor-toca.js):
//   - un hilo con un encargo abierto a una IA («[lo hace: Coo — …]», «Encargado a Coo: …») sin cerrar, o cuya última pregunta de Humano
//     no tiene todavía respuesta final, NUNCA va a «Te toca»;
//   - lo que la oficina publica sola no cuenta como de Humano (ni como pregunta suya ni como respuesta de nadie).
"use strict";
const IAS = ["Coo", "Claude", "Cursor", "Grok"];
const MIN = 60e3, PLAZO_ENCARGO = 15 * MIN;
const RE_LINEA = /respuesta conjunta hacia las \d{1,2}:\d{2}/i;
const PREFIJO_OFICINA = "🤖 Oficina:";
const RE_PREFIJO = /^\s*(?:🤖|:robot_face:)\s*\*?Oficina\*?\s*:/i;
// «[lo hace: Coo — …]» o «Encargado a Coo: …» / «Encargo a Coo: …»
const reEncargo = (ia) => new RegExp(`\\[\\s*lo hace\\s*:?\\s*[*_]*${ia}\\b|\\bEncarga(?:do|o)\\s+a\\s+[*_]*${ia}\\b`, "i");
// acuse: «lo miro», «te traigo una sola respuesta», «están en ello»… sin resultado. Un [hecho] o un [te toca] ya es respuesta.
const RE_ACUSE = /\b(lo miro|lo miramos|lo reviso|te traigo|os traigo|traigo una|en ello|estoy con ello|respuesta (?:conjunta|única)|cuando lo crucemos|ahora te digo|enseguida)\b/i;
const RE_FINAL = /\[\s*(hecho|te toca|espera)\b/i;

const txt = (m) => String((m && m.texto) || "");
// v705: el coordinador puede llamarse de otra forma (config.local.json → coordinador.nombre); para RECONOCER, su nombre vale por «Coo»
const aCoo = (() => { try { return require("./coordinador.js").aCoo; } catch (e) { return (s) => String(s == null ? "" : s); } })();
const rtxt = (m) => aCoo(txt(m));
// v706 (fase 2): para enseñar, «Coo» con el nombre configurado
const vis = (() => { try { return require("./coordinador.js").visible; } catch (e) { return (s) => String(s == null ? "" : s); } })();
// ¿lo publicó la oficina sola? Con el prefijo (v661), o la línea de la respuesta conjunta, o con la cuenta de Humano desde la app de la
// oficina hablando de «Humano» en tercera persona (el «resuelto: … la mergeó Humano» del cierre del 26/11 18:47 no lo escribió él).
function esDeOficina(m) {
  const t = txt(m);
  if (RE_PREFIJO.test(t)) return true;
  if (m && m.quien === "la oficina") return true;
  if (m && m.quien === "Humano" && RE_LINEA.test(t)) return true;
  if (m && m.quien === "Humano" && m.ofi && /\bHumano\b/.test(t.replace(/^\s*\*?Hilo:[^\n]*\n?/, ""))) return true;
  return false;
}
const esCabecera = (m) => /^\s*\*?Hilo:/.test(txt(m));
const deHumano = (m) => m && m.quien === "Humano" && !esDeOficina(m) && !esCabecera(m);
const esAcuse = (m) => !RE_FINAL.test(txt(m)) && (RE_ACUSE.test(txt(m)) || RE_LINEA.test(txt(m))) && txt(m).length < 900;
const deIA = (m) => m && IAS.includes(m.quien) && !esDeOficina(m);
const tDe = (m) => +(m && m.t) || 0;

// v710: «Encargo a Claude: sin novedad» o «rebase tras OK de Humano» sin ese OK contaban como espera a Claude.
// Un encargo que dice «sin novedad», lleva «[espera: <persona>]» o es «tras (el) OK de <X>» sin un OK de X después
// (mensaje suyo, no de la oficina, con «OK»/«adelante»/«dale») espera a esa persona, no a la IA. Pura: devuelve la persona o null.
const RE_OK_DADO = /\b(ok|adelante|dale|aprobado|conforme)\b/i;
function esperaPersona(texto, despues = []) {
  const t = String(texto || "");
  const esp = /\[\s*espera\s*:\s*[*_]*([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)/i.exec(t);
  if (esp && !IAS.some((x) => x.toLowerCase() === esp[1].toLowerCase())) return esp[1];
  if (/\bsin novedad\b/i.test(t)) return "Humano";
  const ok = /\btras\s+(?:el\s+)?OK\s+(?:de\s+)?[*_]*([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)/i.exec(t);
  if (ok && !IAS.includes(ok[1])) {
    const quien = ok[1];
    if (!(despues || []).some((x) => x && x.quien === quien && !esDeOficina(x) && RE_OK_DADO.test(txt(x)))) return quien;
  }
  return null;
}
// El último encargo abierto: { ia, t, texto } o null. Se cierra cuando esa IA escribe después algo que no es un acuse.
// v669: «cierran» = otras respuestas de las IAs que solo sirven para cerrar (los bloques del canal git del hilo, h.git): no abren nada.
const tras = (ms, i, cierran) => ms.slice(i + 1).concat((cierran || []).filter((x) => tDe(x) > tDe(ms[i])));
function encargoAbierto(msgs, cierran = []) {
  const ms = (msgs || []).slice().sort((a, b) => tDe(a) - tDe(b));
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i];
    if (RE_FINAL.test(txt(m)) && /\[\s*hecho\b/i.test(txt(m)) && !/\[\s*lo hace\b/i.test(txt(m))) return null;   // lo último cierra
    const ia = IAS.find((x) => reEncargo(x).test(rtxt(m)));
    if (!ia) continue;
    // v696 (RFO 30/11): «[lo hace: Claude]» de Claude es su estado; antes se saltaba y mandaba el encargo anterior a Cursor (10:02 pisaba
    // el 10:07). El [lo hace: X] más reciente gana: es lo abierto, a nombre de X (se cierra igual, cuando X escribe algo que no es acuse)
    // Solo cuando antes hay un encargo a OTRA IA (si no, sigue siendo su estado y se salta: v661, v686).
    const propio = m.quien === ia && !esDeOficina(m);
    if (propio && !ms.slice(0, i).some((x) => IAS.some((o) => o !== ia && x.quien !== o && reEncargo(o).test(rtxt(x))))) continue;
    const cerrado = tras(ms, i, cierran).some((x) => x.quien === ia && !esDeOficina(x) && !esAcuse(x));
    if (!cerrado && esperaPersona(txt(m), ms.slice(i + 1))) return null;   // v710: espera a una persona, no a la IA
    return cerrado ? null : { ia, t: tDe(m), texto: txt(m).slice(0, 200), ...(propio ? { propio: true } : {}) };
  }
  return null;
}
// La última pregunta de Humano sin respuesta final: { t, texto, a } o null. Pregunta = mensaje suyo (no de la oficina) que nombra a
// una IA. Respuesta final = cualquier mensaje posterior de una IA que no sea un acuse.
function preguntaSinRespuesta(msgs, cierran = []) {
  const ms = (msgs || []).slice().sort((a, b) => tDe(a) - tDe(b));
  let i = ms.length - 1;
  for (; i >= 0; i--) if (deHumano(ms[i])) break;
  if (i < 0) return null;
  const q = ms[i], t = txt(q);
  const a = IAS.filter((x) => new RegExp(`\\b${x}\\b`, "i").test(aCoo(t)));
  if (!a.length) return null;   // a una persona («Eva, ¿…?») no: eso no lo contesta una IA
  if (tras(ms, i, cierran).some((x) => deIA(x) && !esAcuse(x))) return null;
  return { t: tDe(q), texto: t.slice(0, 200), a };
}
// ¿Bloquea «Te toca»? { ia, causa, texto, encargo, pregunta } o null
function bloqueaTeToca(h) {
  const msgs = (h && h.msgs) || [];
  // v669: lo que una IA ya contestó en el canal git del hilo («Revisado.» de Claude a las 12:52) también cierra el encargo o la pregunta
  const git = ((h && h.git) || []).map((b) => ({ quien: b && b.de, t: +(b && b.t) || 0, texto: String((b && (b.cuerpo || b.tit)) || "") }));
  const e = encargoAbierto(msgs, git), p = preguntaSinRespuesta(msgs, git);
  if (!e && !p) return null;
  // v669: lo más nuevo manda (PRJB-1483 21:51: el «@Coo respuesta: OK, adelante» es posterior al «[lo hace: Claude — publicar…]» de las 21:29)
  const deP = p && (p.a.find((x) => x === "Coo") || p.a[0]);
  const ia = (p && (!e || p.t >= e.t) && deP) || (e && e.ia) || deP || "Coo";
  const causa = e ? `encargo abierto a ${e.ia}` : "pregunta de Humano sin respuesta";
  return { ia, causa, texto: e ? `Encargado a ${e.ia}: falta su respuesta` : `Falta la respuesta a la pregunta de Humano (le toca a ${ia})`, encargo: e, pregunta: p };
}
// v661 b) Un encargo a Coo de más de 15 min sin cerrar: la oficina lo despierta UNA vez; si a los 15 min siguientes sigue igual, lo marca
// «Coo no ha contestado» (para las IAs: en el estado y en temas-sin-dueno.json; a Humano no se le enseña ni se escribe en Slack).
// mem: { "<hilo>|<t encargo>": { fase: "redespertado"|"sin-respuesta", t } }. Devuelve { despertar: [h], marcar: [h], mem }.
function vigilaEncargos(hilos, { ahora = Date.now(), mem = {}, plazo = PLAZO_ENCARGO } = {}) {
  const out = { despertar: [], marcar: [], mem: {} };
  for (const h of hilos || []) {
    const b = bloqueaTeToca(h), e = b && b.encargo;
    if (!e || e.ia !== "Coo" || !e.t) continue;
    const k = `${h.ts}|${e.t}`, r = mem[k];
    if (!r) { if (ahora - e.t > plazo) { out.despertar.push(h); out.mem[k] = { fase: "redespertado", t: ahora }; } continue; }
    out.mem[k] = r;
    if (r.fase === "redespertado" && ahora - r.t > plazo) { out.marcar.push(h); out.mem[k] = { fase: "sin-respuesta", t: ahora }; }
    else if (r.fase === "sin-respuesta") out.marcar.push(h);
  }
  return out;
}
// v669 (PRJB-1483, 26/11 21:51: Humano «@Coo respuesta: OK, adelante»; la oficina despertó a Coo, webhook 200, y Coo no contestó: llevaba
// desde las 21:52 esperando una aprobación de permiso en la app de Claude, «¿Permitir que Coo · Coordinador envíe desde Slack?»). La oficina
// no puede ver ese permiso (ni la routine ni la app de Claude dan su estado): HEURÍSTICA, Coo despertado de verdad (h.cooAvisado: el aviso
// por webhook salió bien, actividad.json) y más de 3 min sin escribir nada en el hilo -> es una acción de Humano: aprobar el permiso.
// { ia, t, texto } o null.
const PLAZO_PERMISO = 3 * MIN, PERMISO_MAX = 2 * 3600e3;
const TEXTO_PERMISO = "Coo puede estar esperando tu permiso en la app de Claude (Slack): apruébalo allí";
// v677 (27/11 11:20, portátil, hilo DA-CL-020: «¿por qué sale lo del candado? y Coo ya ha acabado»): con Grok Bot (sin herramientas/grok-apagado,
// v580) Coo no corre en la app de Claude: no hay permiso que aprobar allí. Puede pedirlo en Grok o haber contestado fuera del hilo.
const TEXTO_PERMISO_GROK = "Coo (Grok) no ha contestado en el hilo: mira si te pide permiso en Grok o si contestó fuera del hilo";
function esperaPermiso(h, ahora = Date.now(), plazo = PLAZO_PERMISO, cooEnGrok = false) {
  const av = h && h.cooAvisado, t = +(av && av.t) || 0;
  if (!t || ahora - t <= plazo || ahora - t > PERMISO_MAX) return null;
  if (((h && h.msgs) || []).some((m) => m.quien === "Coo" && !esDeOficina(m) && tDe(m) > t - 5e3)) return null;   // ya contestó
  return { ia: "Coo", t, texto: vis(cooEnGrok ? TEXTO_PERMISO_GROK : TEXTO_PERMISO), grok: !!cooEnGrok };
}
// v703 (BDIN-417, 30/11 17:03: «Te toca» pedía OK al criterio Shop y al rebase con la conjunta prometida «hacia las 16:56» sin
// llegar; el [lo hace: Claude y Cursor] de Coo lo pisaba su propio [lo hace: Coo] y lo cerraba su petición de OK). Comprobación pendiente:
// conjunta prometida (conjunta.json o la línea «respuesta conjunta hacia las HH:MM») sin respuesta conjunta dada y con alguna parte sin
// llegar (bloque git o mensaje de esa IA tras t0), o un [lo hace: Claude/Cursor] de otro sin respuesta (no acuse) de esa IA. Pura.
// { falta: [ias], hora: ms, vencida } o null. vencida = pasados AVISO_COMPROBACION (10 min) de la hora prometida (o de t0 + 20 min sin
// hora): así lo pidió el jefe; antes de eso el OK sigue sin botones (el hilo espera a la IA).
const AVISO_COMPROBACION = 10 * MIN;
const HORA_CONJUNTA = 20 * MIN;   // (de v689: sin hora prometida, t0 + 20 min)
const RE_CONJUNTA_DADA = /respuesta conjunta(?! hacia las)|lo junta claude/i;   // (de v689)
const horaEn = (t0, hhmm) => {
  const x = /(\d{1,2}):(\d{2})/.exec(String(hhmm || "")); if (!x) return t0 + HORA_CONJUNTA;
  const [h, mi] = new Date(t0).toLocaleTimeString("en-GB", { timeZone: "Europe/Madrid", hour12: false }).split(":").map(Number);
  let d = (+x[1] * 60 + +x[2]) - (h * 60 + mi); if (d < -720) d += 1440;
  return Math.floor(t0 / MIN) * MIN + d * MIN;
};
function comprobacionPendiente(h, { ahora = Date.now(), conj = {} } = {}) {
  const msgs = ((h && h.msgs) || []).slice().sort((a, b) => tDe(a) - tDe(b)), git = (h && h.git) || [];
  const parte = (ia, t0) => git.some((g) => +g.t > t0 && String(g.de || "").startsWith(ia)) || msgs.some((x) => x.quien === ia && !esDeOficina(x) && tDe(x) > t0 && !esAcuse(x));
  const falta = new Set(); let hora = 0;
  const v = conj && h && conj[h.ts], lin = msgs.filter((x) => RE_LINEA.test(txt(x))).pop();
  const t0 = +(v && v.t) || tDe(lin);
  // v767: Coo dio la conjunta «… (3/3). … Según Cursor…» sin decir «respuesta conjunta»
  // y salía «⚠ comprobación sin llegar: falta Claude y Cursor» para siempre): un mensaje de Coo tras t0, no acuse, que cruza
  // las partes («(n/n)», «n/n», «según Claude/Cursor», «cruzado») cuenta como conjunta dada (como respaldoConjunta). Una propuesta de Coo
  // sin cruce (v703) no cuenta.
  const cooConjunta = (x) => x.quien === "Coo" && !esAcuse(x) && /\(\s*\d\s*\/\s*\d\s*\)|\b\d\/\d\b|seg[uú]n (?:claude|cursor)\b|\bcruzad[oa]\b/i.test(txt(x));
  if (t0 && !msgs.some((x) => tDe(x) > t0 && !esDeOficina(x) && (RE_CONJUNTA_DADA.test(txt(x)) || cooConjunta(x)))) {
    const ias = (v && v.ias && v.ias.length) ? v.ias : IAS.filter((x) => x !== "Coo" && new RegExp(`\\b${x}\\b`).test(txt(lin).split(/están en ello/i)[0]));
    for (const ia of (ias.length ? ias : ["Claude", "Cursor"])) if (!parte(ia, t0)) falta.add(ia);
    if (falta.size) hora = horaEn(t0, (v && v.hora) || (/hacia las (\d{1,2}:\d{2})/i.exec(txt(lin)) || [])[1]);
  }
  for (const m of msgs) for (const ia of ["Claude", "Cursor"]) {
    if (m.quien === ia || !new RegExp(`\\[\\s*lo hace\\s*:?\\s*[*_]*(?:[^\\]]*\\by\\s+)?${ia}\\b`, "i").test(txt(m))) continue;
    if (!parte(ia, tDe(m))) { falta.add(ia); hora = hora || tDe(m) + HORA_CONJUNTA; }
  }
  if (!falta.size) return null;
  return { falta: [...falta], hora, vencida: ahora > hora + AVISO_COMPROBACION };
}
const conPrefijo = (t) => RE_PREFIJO.test(String(t || "")) ? String(t) : `${PREFIJO_OFICINA} ${t}`;
module.exports = { encargoAbierto, esperaPersona, preguntaSinRespuesta, bloqueaTeToca, comprobacionPendiente, AVISO_COMPROBACION, vigilaEncargos, esperaPermiso, TEXTO_PERMISO, TEXTO_PERMISO_GROK, PLAZO_PERMISO, esDeOficina, conPrefijo, PREFIJO_OFICINA, RE_PREFIJO, RE_LINEA, PLAZO_ENCARGO };
