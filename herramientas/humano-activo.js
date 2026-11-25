// humano-activo.js - v592: ¿está Humano trabajando ahora? Una sola respuesta para guardián, vigía y oficina, sin dependencias.
// La señal es ~/.canal-logs/humano-activo.json = { t } (solo la hora, nunca texto). La escriben dos sitios y solo por un acto humano:
//   - escucha-slack.js: un mensaje de Humano verificado por su ID y sin app ni bot (Coo escribe con su cuenta, pero con app_id);
//   - la oficina: un POST de la página con un gesto real (clic o tecla). GET /api/estado, /api/eventos o una pestaña abierta, no.
// Sin señal, ilegible o con fecha futura = sin actividad: se mantiene el corte L-V 8-20.
// Desde bash: node humano-activo.js --puede [--logs <dir>] → sale con 0 solo si Humano está activo (el horario lo mira el script);
// escribe el problema de la señal si lo hay.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const VENTANA = 90 * 60e3, FICH = "humano-activo.json";
const RUTAS_HUMANAS = new Set(["/api/enviar", "/api/tema", "/api/juntar", "/api/estoy-en-ello", "/api/delegar", "/api/abrir", "/api/privado", "/api/actualizar", "/api/apuntes"]);
const logsPorDefecto = () => process.env.CANAL_LOGS || path.join(process.env.HOME || os.homedir(), ".canal-logs");
const enHorario = (t) => { const d = new Date(t); return d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() >= 8 && d.getHours() < 20; };
const hhmm = (t) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

// { t } si la señal vale; { t: 0, problema: "ilegible" | "futura" } si no; { t: 0 } si aún no hay ninguna
// v628: `lectura` = la lectura ya hecha por quien llama ({ txt } o { error: código }), para que la oficina no lea en síncrono en
// cada vuelta. Sin ella (guardián, vigía, --puede), se lee del disco en el momento, como siempre.
function lee(logs, ahora = Date.now(), lectura) {
  let txt;
  if (lectura) { if (lectura.txt == null) return lectura.error === "ENOENT" ? { t: 0 } : { t: 0, problema: "ilegible" }; txt = lectura.txt; }
  else try { txt = fs.readFileSync(path.join(logs, FICH), "utf8"); } catch (e) { return e.code === "ENOENT" ? { t: 0 } : { t: 0, problema: "ilegible" }; }
  let t; try { t = JSON.parse(txt).t; } catch (e) { return { t: 0, problema: "ilegible" }; }
  if (typeof t !== "number" || !Number.isFinite(t) || t <= 0) return { t: 0, problema: "ilegible" };
  return t > ahora ? { t: 0, problema: "futura" } : { t };
}
// Nunca retrocede (Slack repite eventos) ni apunta al futuro (el ts de Slack puede ir unos segundos por delante)
function marca(logs, t, ahora = Date.now()) {
  const nueva = Math.min(t, ahora); if (!Number.isFinite(nueva) || nueva <= 0 || nueva <= lee(logs, ahora).t) return false;
  const f = path.join(logs, FICH), tmp = `${f}.${process.pid}.tmp`;
  try { fs.mkdirSync(logs, { recursive: true }); fs.writeFileSync(tmp, JSON.stringify({ t: nueva })); fs.renameSync(tmp, f); return true; }
  catch (e) { try { fs.unlinkSync(tmp); } catch (x) {} return false; }
}
// Mensaje escrito por Humano a mano. Lo que va por una app con su cuenta (Coo, reenvíos) lleva app_id o bot_id y no cuenta.
function esMensajeHumano(e, idHumano) {
  if (!e || !idHumano || e.type !== "message" || e.user !== idHumano) return false;
  if (e.app_id || e.bot_id || e.bot_profile || e.hidden) return false;
  return !e.subtype || e.subtype === "thread_broadcast" || e.subtype === "file_share";
}
// POST de la página con un gesto real (la cabecera solo la pone la página tras un clic o una tecla de verdad)
function esPostHumano(req) {
  return !!req && req.method === "POST" && req.headers["x-oficina-gesto"] === "1" && RUTAS_HUMANAS.has(String(req.url || "").split("?")[0]);
}
// Lo que enseña la oficina y decide guardián y vigía
function vigilancia({ logs = logsPorDefecto(), ahora = Date.now(), lectura } = {}) {
  const s = lee(logs, ahora, lectura), activo = !!s.t && ahora - s.t < VENTANA, horario = enHorario(ahora), base = { ultima: s.t || 0, ...(s.problema ? { problema: s.problema } : {}) };
  if (activo) { const min = Math.floor((ahora - s.t) / 60e3); return { despiertos: true, causa: "humano-activo", texto: `Despiertos: Humano activo hace ${min} min`, ...base }; }
  if (horario) return { despiertos: true, causa: "horario", texto: "Despiertos: en horario", ...base };
  return { despiertos: false, causa: "fuera-de-horario", texto: s.t ? `En reposo: fuera de horario, sin actividad desde las ${hhmm(s.t)}` : "En reposo: fuera de horario, sin actividad de Humano", ...base };
}

module.exports = { VENTANA, FICH, lee, marca, esMensajeHumano, esPostHumano, vigilancia, enHorario };

if (require.main === module) {
  const i = process.argv.indexOf("--logs"), logs = i > 0 ? process.argv[i + 1] : logsPorDefecto();
  const v = vigilancia({ logs });
  if (v.problema) console.log(v.problema);
  process.exit(v.causa === "humano-activo" ? 0 : 1);
}
