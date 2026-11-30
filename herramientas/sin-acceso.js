// sin-acceso.js - v643 («¿cuántas Account hay en QA?»). Coo («no tengo acceso a la org de QA…») y Cursor («en esta VM no hay
// org de QA autenticada…») le devolvieron el trabajo a Humano, y el único con el sf conectado (Claude, en el PC) se quedó sin enterarse.
// Regla (formato-para-humano.txt, 9): ninguna IA contesta «no tengo acceso, hazlo tú». Y si aun así lo dice, la escucha no lo deja ahí:
// le pasa el encargo a Claude en el PC (solo lectura) y Claude le da el resultado a Coo, el coordinador, por el canal git.
"use strict";
const SIN_ACCESO = /\bno\s+(tengo|hay|tenemos|dispongo\s+de)\s+(ning[uú]n\s+|ninguna\s+)?(acceso|org|sf\b|salesforce\s+cli|cli\b|credencial)|\bsin\s+(acceso|org\b|sf\b|credenciales)|\bno\s+hay\s+(ninguna\s+)?org\b[^.\n]{0,40}\bautenticad|\bno\s+puedo\s+(darte|sacar|consultar|lanzar|medir)\b[^.\n]{0,80}\b(org|qa|uat|prod|sf|salesforce|acceso)\b/i;
const DEVUELVE = /\bsi\s+quieres\b|\blo\s+conectas\b|\bhazlo\s+t[uú]\b|\bl[aá]nzalo\s+t[uú]\b|\bhace\s+falta\s+quien\b|\bquien\s+tenga\b|\bte\s+lo\s+sacan\b|\bp[aá]same\b|\bc[oó]rrelo\s+t[uú]\b|\bnecesito\s+que\s+(t[uú]|humano)\b|\bno\s+puedo\s+darte\b/i;
// ¿Este texto de una IA dice que no tiene acceso a una org y le devuelve el trabajo a Humano?
function devuelveSinAcceso(texto) {
  const t = String(texto || "").replace(/<@[A-Z0-9]+>/g, "@").replace(/[`*_]/g, "");
  return SIN_ACCESO.test(t) && DEVUELVE.test(t);
}
// ¿Qué hace la escucha con este evento? null o { ia, encargo } (encargo para Claude en el PC)
function encargoSinAcceso(e, c) {
  if (!e || !c || e.type !== "message" || (e.subtype && e.subtype !== "bot_message" && e.subtype !== "thread_broadcast")) return null;
  if (!e.thread_ts) return null;
  const COO = c.SLACK_COO_ID || "UCOO0000001", CUR = c.SLACK_CURSOR_ID || "UCURSOR0001", APP_OFI = c.OFICINA_APP_ID || "AOFICINA001";
  const ia = e.user === COO || require("./ids-slack.js").esCooBot(e, c) ? "Coo" : e.user === CUR ? "Cursor" : (e.user === c.SLACK_HUMANO_ID && e.app_id && e.app_id !== APP_OFI) ? "Coo" : null;
  if (!ia || !devuelveSinAcceso(e.text)) return null;
  return { ia, encargo: `[La oficina (v643): ${ia} dice en este hilo que no tiene acceso a la org y se lo devuelve a Humano. Tú estás en el PC de Humano, con su sf conectado: hazlo TÚ, SOLO LECTURA (consultas, nada de deploy ni escrituras), comprobando antes el alias con «sf org display -o <alias>». Lee el hilo, saca el dato y pásaselo a Coo por el canal git (bloque «para: Coo», con NOTA= un fichero de nota) para que dé la respuesta. Si tú tampoco puedes, dilo en UNA línea en ese bloque para Coo, sin devolvérselo a Humano.]` };
}
module.exports = { devuelveSinAcceso, encargoSinAcceso };
