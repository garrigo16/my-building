// v751: el Claude del tema no veía lo que dijo el coordinador en el hilo.
// Causa: en un turno REANUDADO el prompt solo llevaba el mensaje nuevo («ya tienes el contexto, relee si hace falta») y Claude
// contestaba sin leer; lo que escribió un coordinador o un bot entre turnos no estaba en su sesión. Aquí se arma el contexto del
// hilo (últimos mensajes, también de bots y coordinadores, y los encargos / «te toca» abiertos, primero los de Humano) para
// pegarlo en el prompt. Uso: node contexto-hilo.js <canal> <hilo>  (lee conversations.replies; solo lectura, nunca publica).
"use strict";
const TOPE = 6000, TOPE_MSG = 1200, ULTIMOS = 12;
const RE_TOCA = /te toca|\bencargo\b|lo hace:|pendiente de humano|humano[,:]?\s+(tienes|debes|haz|revisa|configura)/i;
function quien(m, o) {
  const app = (m.bot_profile && m.bot_profile.name) || m.username || "";
  const ia = (m.text || "").match(/^\s*\*?(Coo|Cursor|Grok)\b[^:\n]{0,20}:/); // Coo/Cursor publican con su prefijo (a veces con el usuario de Humano)
  if (ia) return ia[1] + " (coordinador/IA)";
  // Humano escribe desde la app «Oficina Humano» (user = Humano + bot_id): es él, no un bot
  if (o.humanoId && m.user === o.humanoId && (!m.bot_id || /humano/i.test(app))) return "Humano";
  if (/^claude\b/i.test(app)) return app + " (app: el Claude del tema o un coordinador, mismo bot)";
  const n = app || (m.user === o.yo ? "Claude" : "") || m.bot_id || m.user || "?";
  return m.bot_id || m.app_id ? n + " (app/coordinador)" : n;
}
const esHumano = (m, o) => quien(m, o) === "Humano";
const recorta = (t, n) => (t.length > n ? t.slice(0, n) + " […]" : t);
function arma(mensajes, o = {}) {
  const ms = (mensajes || []).filter((m) => m && (m.text || "").trim() && !/^\s*(?:🤖|:robot_face:)\s*\*?Oficina\*?\s*:/i.test(m.text));
  if (!ms.length) return "";
  const raiz = ms[0], ult = ms.slice(-ULTIMOS);
  const linea = (m) => `- ${quien(m, o)}: ${recorta(m.text.replace(/\s+\n/g, "\n").trim(), TOPE_MSG)}`;
  const tocas = ms.filter((m) => RE_TOCA.test(m.text) && !esHumano(m, o));
  const aHumano = tocas.filter((m) => /humano|te toca/i.test(m.text));
  const abiertos = [...aHumano, ...tocas.filter((m) => !aHumano.includes(m))].slice(-4).reverse();
  let txt = "CONTEXTO DEL HILO (v751; lo que se ha dicho aquí, también lo de coordinadores y apps; léelo ANTES de contestar):\n";
  if (!ult.includes(raiz)) txt += "Tema: " + recorta(raiz.text.trim(), 400) + "\n";
  if (abiertos.length) txt += "ENCARGOS / «TE TOCA» ABIERTOS (primero lo que se le pidió a Humano):\n" + abiertos.map(linea).join("\n") + "\n";
  txt += "Últimos mensajes:\n";
  let cuerpo = ult.map(linea).join("\n");
  const fijo = txt.length + 600;
  if (fijo + cuerpo.length > TOPE) cuerpo = "[…]\n" + cuerpo.slice(cuerpo.length - (TOPE - fijo));
  txt += cuerpo + "\n";
  txt += "SI LA PREGUNTA ES AMBIGUA (p. ej. «¿dónde están los settings?») y en este hilo hay un «te toca» o un encargo reciente a Humano, tómalo como referencia y responde sobre ESO (con los pasos concretos que se le dieron), en vez de devolverle la pregunta.";
  return txt;
}
// v753: devuelve el primer mensaje de coordinador POSTERIOR a la última respuesta propia del Claude del tema (o null). Un coordinador puede usar el MISMO
// bot, así que «propio» = ts apuntado por responder-slack.sh en bot-publicados.log. Coordinador = prefijo Coo/Cursor/Grok,
// o bot/app que no es Humano, ni aviso «Oficina:», ni propio. Sin respuesta propia apuntada en el hilo, solo cuenta lo firmado
// (prefijo, o nombre de app con «coord»), para no bloquear los hilos de antes del registro.
// v760: un coordinador de proyecto puede publicar con el MISMO bot y por responder-slack.sh, así que su mensaje quedaba en
// bot-publicados.log como «propio». Firma de coordinador = una línea que es solo «Claude (<Proyecto>)», «coord-…» o «Coordinador…», o el texto empieza «<eso>:». El Claude del
// tema no firma así («sin firmas»; la nota del canal «— Claude (lo publica la oficina…)» se excluye). Cuenta también en hilos viejos.
const FIRMA_COORD = /^[ \t]*[*_]*(?:[—–-][ \t]*)?[*_]*(?:Claude \((?!lo publica)[^()\n]{2,40}\)|coord-[\w-]+|Coordinador\b[^\n:]{0,40})[*_]*[ \t]*[.·]?[ \t]*$/im;
const PREFIJO_COORD = /^\s*[*_]*(?:Claude \((?!lo publica)[^()\n]{2,40}\)|coord-[\w-]+|Coordinador\b[^:\n]{0,30})[*_]*\s*:/i;
function firmaCoordinador(t) { return FIRMA_COORD.test(t || "") || PREFIJO_COORD.test(t || ""); }
function coordinadorDespues(mensajes, o = {}) {
  const ms = (mensajes || []).filter((m) => m && m.ts && m.ts !== o.ts);
  const propios = o.propios || new Set();
  let i = -1; ms.forEach((m, k) => { if (propios.has(m.ts) && !firmaCoordinador(m.text)) i = k; });   // v760: firmado por coordinador no es propio
  for (const m of ms.slice(i + 1)) {
    const t = m.text || "", app = (m.bot_profile && m.bot_profile.name) || m.username || "";
    if (/^\s*(?:🤖|:robot_face:)\s*\*?Oficina\*?\s*:/i.test(t)) continue;
    if (/^\s*\*?(Coo|Cursor|Grok)\b[^:\n]{0,20}:/.test(t) || /coord/i.test(app) || firmaCoordinador(t)) return m;   // v760
    if (i < 0 || !(m.bot_id || m.app_id)) continue;
    if (o.humanoId && m.user === o.humanoId && (!m.bot_id || /humano/i.test(app))) continue;
    return m;
  }
  return null;
}
module.exports = { arma, coordinadorDespues };
if (require.main === module) {
  const COO = process.argv[2] === "--coordinador-despues";   // v753: --coordinador-despues <canal> <hilo> [ts]: «ts autor: texto» o nada
  const [canal, hilo, tsAct] = process.argv.slice(COO ? 3 : 2);
  const fs = require("fs"), path = require("path"), os = require("os");
  const env = {}; try { fs.readFileSync(path.join(os.homedir(), ".config", "canal-slack.env"), "utf8").split(/\r?\n/).forEach((l) => { const m = l.match(/^(\w+)=["']?(.*?)["']?\s*$/); if (m) env[m[1]] = m[2]; }); } catch (e) {}
  const tok = process.env.SLACK_BOT_TOKEN || env.SLACK_BOT_TOKEN;
  if (!canal || !hilo || !tok) process.exit(0);
  fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: canal, ts: hilo, limit: "200" }), { headers: { Authorization: "Bearer " + tok } })
    .then((r) => r.json()).then((j) => {
      if (j.ok && COO) {
        const propios = new Set(); try { fs.readFileSync(path.join(os.homedir(), ".canal-logs", "bot-publicados.log"), "utf8").split(/\r?\n/).forEach((l) => { const p = l.split(" "); if (p[0] === canal && p[1] === hilo && p[2]) propios.add(p[2]); }); } catch (e) {}
        const m = coordinadorDespues(j.messages, { propios, ts: tsAct, humanoId: process.env.SLACK_HUMANO_ID || env.SLACK_HUMANO_ID });
        if (m) process.stdout.write(m.ts + " " + quien(m, {}) + ": " + recorta((m.text || "").replace(/\s+/g, " "), 200));
        return;
      }
      if (j.ok) process.stdout.write(arma(j.messages, { humanoId: process.env.SLACK_HUMANO_ID || env.SLACK_HUMANO_ID })); })
    .catch(() => {});
}
