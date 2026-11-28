// cursor-sin-cuota.js - v648 (26/11): la API de Cloud Agents rechaza por cuota (402/429, o un cuerpo con usage/limit/quota).
// Antes: lanzar-cursor.sh salía con 10 sin desviar y atender-cursor-slack.sh llamaba a la API en cada recado y avisaba en el hilo cada vez.
// Ahora el primer rechazo por cuota deja un freno POR CUENTA en ~/.canal-logs/cursor-sin-cuota.json y, mientras dure, nada llama a la API
// con esa cuenta: el encargo pasa a Claude (el PC, con sf) y en el hilo sale UNA línea, una sola vez por hilo.
//   - cuenta «team»: hasta el 2026-12-07 (cuando reinicia la cuota). cuenta «personal»: solo hoy (revisión diaria).
//   - v649 (Humano: «prioridad 1 cuentas de la empresa»): Team va SIEMPRE primero (cursor_elegir, cursor-cuenta.sh); la personal solo si
//     Team está frenado, y si ambas lo están el trabajo pasa a Claude. El freno de Team NO dura fijo hasta el 7/12: se reprueba cada
//     hora (una llamada real); si Team acepta, el freno se borra (libera) y se vuelve a Team.
// CLI: libera <cuenta> | activo <cuenta> | marca <cuenta> "<info>" | es <http> "<cuerpo>" | aviso <hilo>   (exit 0 = sí)
//      linea <cuenta> imprime la línea para el hilo
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const HASTA_TEAM = "2026-12-07";
const dir = () => path.join(process.env.HOME || os.homedir(), ".canal-logs");
const fichero = () => process.env.CURSOR_SIN_CUOTA_FILE || path.join(dir(), "cursor-sin-cuota.json");
const HORA = 3600e3;
const ahora = () => +process.env.CURSOR_AHORA_MS || Date.now();
const hoy = () => process.env.CURSOR_HOY || new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const cuentaOk = (c) => (c === "personal" ? "personal" : "team");
const linea = (c) => c === "personal"
  ? "Cursor (cuenta personal) sin cuota por hoy: la consulta la hace Claude desde el PC"
  : "Cursor sin cuota (Team se vuelve a probar cada hora): la consulta la hace Claude desde el PC";

// ¿Esta respuesta de la API es un rechazo por cuota? (402, 429, o un 4xx con usage/limit/quota/spend/billing en el cuerpo)
function esCuota(codigo, cuerpo) {
  const c = String(codigo || "").trim();
  if (c === "402" || c === "429") return true;
  return /^4\d\d$/.test(c) && /\b(usage|quota|spend(ing)?\s+limit|rate[-_ ]limit|billing|out of credits|limit (reached|exceeded))\b|cuota/i.test(String(cuerpo || ""));
}
function leer() { try { return JSON.parse(fs.readFileSync(fichero(), "utf8")) || {}; } catch (e) { return {}; } }
// ¿Hay freno hoy para esta cuenta? Vale hasta su fecha «hasta» (exclusiva); pasada, no cuenta.
// Team, además, solo cuenta una hora desde que se puso (o se renovó): pasada, la siguiente llamada vuelve a probar Team.
function activo(cuenta) { const c = cuentaOk(cuenta), j = leer()[c];
  if (!(j && j.hasta && hoy() < j.hasta)) return false;
  return c === "team" ? ahora() - (+j.ts || 0) < HORA : true; }
function libera(cuenta) { const c = cuentaOk(cuenta), j = leer(); if (!j[c]) return false; delete j[c];
  fs.writeFileSync(fichero(), JSON.stringify(j) + String.fromCharCode(10));
  return true; }
function manana() { const d = new Date(hoy() + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
function marca(cuenta, info) {
  const c = cuentaOk(cuenta), j = leer();
  j[c] = { desde: hoy(), hasta: c === "team" ? HASTA_TEAM : manana(), ts: ahora(), motivo: String(info || "").replace(/\s+/g, " ").slice(0, 200) };
  fs.mkdirSync(path.dirname(fichero()), { recursive: true }); fs.writeFileSync(fichero(), JSON.stringify(j) + "\n"); return j[c];
}
// UNA línea por hilo: true la primera vez (deja la marca), false las siguientes
function primerAviso(hilo) {
  const m = path.join(dir(), "cursor-sin-cuota-avisado-" + String(hilo || "x").replace(/[^\w.-]/g, "_"));
  if (fs.existsSync(m)) return false;
  fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(m, hoy() + "\n"); return true;
}
module.exports = { esCuota, activo, libera, marca, primerAviso, linea, HASTA_TEAM };
if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "linea") { process.stdout.write(linea(a)); process.exit(0); }
  const ok = cmd === "activo" ? activo(a) : cmd === "es" ? esCuota(a, b) : cmd === "aviso" ? primerAviso(a) : cmd === "marca" ? (marca(a, b), true) : cmd === "libera" ? (libera(a), true) : false;
  process.exit(ok ? 0 : 1);
}
