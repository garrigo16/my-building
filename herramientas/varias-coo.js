// varias-coo.js - v643 (reprueba de v638, 26/11 08:31): Humano escribió EN SLACK «@Coo @Claude @Cursor miradlo: ¿cuántas cuentas
// hay en QA?». Coo contestó con su app (despierta sola con la mención de Humano) sin la orden de v638 («Claude y Cursor están en ello,
// respuesta conjunta hacia las HH:MM»): esa orden solo iba por avisar-coo.sh y solo la mandaba la oficina (mensajes escritos DESDE la
// oficina); la escucha no llamaba a avisar-coo.sh con un mensaje de Humano (avisar-coo.log: nada el 26/11). Ahora la escucha también
// la manda: un mensaje de Humano, a mano, que nombra a Coo y a otra IA (Claude o Cursor), sin ser un OK ni un agradecimiento.
// Devuelve la lista de las OTRAS IAs («Claude,Cursor», para el 5.º argumento de avisar-coo.sh) o null si no toca.
"use strict";
function variasParaCoo(e, c, esOk) {
  if (!e || !c) return null;
  if (!(e.type === "message" || e.type === "app_mention")) return null;
  if (e.subtype && e.subtype !== "thread_broadcast") return null;
  if (e.user !== c.SLACK_HUMANO_ID || e.app_id || e.bot_id) return null;   // solo Humano a mano (la routine de Coo usa su cuenta vía app)
  const COO = c.SLACK_COO_ID || "UCOO0000001", YO = c.SLACK_CLAUDE_ID || "UCLAUDE0001", CUR = c.SLACK_CURSOR_ID || "UCURSOR0001";
  const t = String(e.text || "");
  const coo = t.includes(`<@${COO}>`) || /(^|[\s(])@coo(-coordinador)?\b/i.test(t);
  if (!coo) return null;
  const otras = [];
  if (t.includes(`<@${YO}>`) || /(^|[\s(])@?claude\b/i.test(t.replace(/<@[A-Z0-9]+>/g, " "))) otras.push("Claude");
  if (t.includes(`<@${CUR}>`) || /(^|[\s(])@cursor\b/i.test(t)) otras.push("Cursor");
  if (!otras.length) return null;
  const limpio = t.replace(/<@[A-Z0-9]+>/g, "").trim();
  if (typeof esOk === "function" && esOk(limpio)) return null;   // un OK no pide respuesta conjunta (lo mismo que atender-slack.sh)
  if (/^\s*(gracias|mil gracias|genial|perfecto)[\s!.,]*$/i.test(limpio)) return null;
  return otras.join(",");
}
module.exports = { variasParaCoo };
