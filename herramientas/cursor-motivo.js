// cursor-motivo.js - v599 (bug 5 del informe del 23/11): por qué no ha arrancado Cursor, según lo que contestó su API. Lo usan la
// oficina (lee «http NNN cuerpo» de cursor-arranques.log) y atender-cursor-slack.sh (CURSOR_INFO=... node cursor-motivo.js).
"use strict";
const RAMA = /failed to verify existence of branch/i;
function motivoCursor(info) {
  const s = String(info || ""), c = (s.match(/\bhttp\s+(\S+)/i) || [])[1] || "?";
  if (RAMA.test(s)) return "el repositorio no está accesible para Cursor";
  if (c === "401" || c === "403") return `Cursor rechaza la clave o el permiso (http ${c})`;
  if (c === "429") return `Cursor ha llegado a su límite (http ${c})`;
  if (/^4/.test(c)) return `Cursor rechaza la petición (http ${c})`;
  return `la API de Cursor no responde (http ${c})`;
}
module.exports = { motivoCursor };
if (require.main === module) process.stdout.write(motivoCursor(process.env.CURSOR_INFO));
