// lleva-hilo.js - v632 (P1, decisión de Humano del 25/11 noche, «P1 = SÍ»): cuando Humano contesta EN UN HILO sin nombrar a
// ninguna IA, lo coge la IA que llevaba ese hilo. Sustituye su regla del 16/11 («que solo te actives cuando te mencione») SOLO en
// ese caso; un mensaje suyo nuevo, fuera de un hilo, sigue igual (no despierta a nadie). UNA regla para la escucha
// (escucha-slack.js, al momento) y la oficina (server.js, el relanzo si la escucha no lo recogió). Sin dependencias.
// Quién lleva el hilo: el último mensaje de una IA antes del de Humano. Si deja el paso con «[lo hace: X — …]» a UNA IA, X; si no
// (trabajo, una pregunta con [te toca], un aviso), quien lo escribió. Sin ninguna IA en el hilo, o con el paso a dos IAs, nadie:
// nunca se despierta a dos a la vez. Charla y Gus (en Grok) y Coo (ya oye a Humano él solo) no se despiertan desde aquí.
"use strict";
const IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"];
const DESPIERTA = ["Claude", "Cursor"];   // a quién despierta P1 (los demás: su propio camino o ninguno)
// v706 (fase 2): el coordinador puede llamarse de otra forma (config.local.json -> coordinador.nombre); para reconocer vale por «Coo»
const aCoo = (() => { try { return require("./coordinador.js").aCoo; } catch (e) { return (s) => String(s == null ? "" : s); } })();

// ¿nombra Humano a alguna IA? (por su nombre o con una mención a su usuario de Slack). Entonces no es P1: va a la nombrada.
const NOMBRE = /(^|[^\p{L}\d])@?(claude|cursor|coo|grok|charla|gus)(?![\p{L}\d])/iu;
function nombraIA(texto, idsIA) {
  const t = String(texto || "").replace(/[*_]*Enviado usando[*_]*\s*<@U[A-Z0-9]+>/gi, "");
  if (NOMBRE.test(aCoo(t).replace(/<@[A-Z0-9]+>/g, " "))) return true;
  return (idsIA || []).some((id) => id && t.includes(`<@${id}>`));
}

// «[lo hace: Claude — …]», «[lo hace: Cursor y Claude — …]» → ["Claude"], ["Cursor", "Claude"]; sin etiqueta → null
function haceDe(texto) {
  const ms = [...aCoo(String(texto || "")).matchAll(/\[\s*lo hace\s*:?\s*[*_]*([^\]—–\-:]{1,80})/gi)];
  if (!ms.length) return null;
  const q = ms[ms.length - 1][1];
  return IAS.filter((ia) => new RegExp(`(^|[^\\p{L}])${ia}(?![\\p{L}])`, "iu").test(q));
}

// msgs: los mensajes del hilo ANTES del de Humano, en orden, como { quien, texto } (quien: Claude, Cursor, Coo, Charla, Gus,
// Humano, Sistema u otra persona). Devuelve la IA que lleva el hilo o null.
function llevaHilo(msgs) {
  const ult = (msgs || []).filter((m) => m && IAS.includes(m.quien)).pop();
  if (!ult) return null;
  const h = haceDe(ult.texto);
  if (h === null) return ult.quien;
  return h.length === 1 ? h[0] : h.length ? null : ult.quien;   // a una IA: esa; a dos: nadie; a una persona: quien lo escribió
}

// La decisión entera: { texto, enHilo, msgs, idsIA } → "Claude" | "Cursor" | null
function despiertaP1({ texto, enHilo, msgs, idsIA }) {
  if (!enHilo || nombraIA(texto, idsIA)) return null;
  const ia = llevaHilo(msgs);
  return DESPIERTA.includes(ia) ? ia : null;
}

// «💬 Charla: …» / «📧 Gus: …» (o «Origen: Chat/Correo») → "Charla" / "Gus"; si no, null. Lo usan quienSlack y quien() de server.js
const RE_CHARLA = /^\s*(?:💬|:speech_balloon:)?\s*\*?Charla\*?\s*:/i;
const RE_GUS = /^\s*(?:✉️?|📧|📨|:email:|:e-mail:|:envelope:|:incoming_envelope:)?\s*\*?Gus\*?\s*:/i;
function grokDe(texto) {
  const t = String(texto || "");
  if (RE_CHARLA.test(t) || /Origen:\s*\*?Chat\b/i.test(t)) return "Charla";
  if (RE_GUS.test(t) || /Origen:\s*\*?(Correo|Email|Mail)\b/i.test(t)) return "Gus";
  return null;
}

// Para la escucha: un mensaje crudo de Slack → quién lo escribió (la misma regla que quien() de server.js)
function quienSlack(m, c) {
  const t = String((m && m.text) || ""), J = c.SLACK_HUMANO_ID, APP_OFI = c.OFICINA_APP_ID || "AOFICINA001";
  const YO = c.SLACK_CLAUDE_ID || "UCLAUDE0001", COO = c.SLACK_COO_ID || "UCOO0000001", CUR = c.SLACK_CURSOR_ID || "UCURSOR0001";
  if (/^\s*\*?Cursor \(v[ií]a API\)/.test(t)) return "Cursor";
  // Charla y Gus publican con la cuenta de Humano o con el bot de Coo (Nexo): el prefijo dice quién habla
  const deCoo = require("./ids-slack.js").esCooBot(m, c) || m.user === COO;   // v704: bot propio de Coo
  if (deCoo || (m.user === J && (m.app_id || m.bot_id) && m.app_id !== APP_OFI)) return grokDe(t) || "Coo";
  if (m.user === J) return "Humano";
  return { [YO]: "Claude", [COO]: "Coo", [CUR]: "Cursor" }[m.user] || (m.bot_id ? "Sistema" : "otra");
}

module.exports = { nombraIA, haceDe, llevaHilo, despiertaP1, quienSlack, grokDe, IAS, DESPIERTA };
