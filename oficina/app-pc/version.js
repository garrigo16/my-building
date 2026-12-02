// version.js - v828: una sola cuenta de la versión de la app de escritorio (Oficina.exe). La usan server.js (versionAppPc: si no
// coincide con la del exe, la hoja ↻ avisa de que hay una nueva) y el instalador (instalar-oficina.cmd la mete en el exe como app.txt).
// Versión = sha256 de las fuentes seguidas, sin retornos de carro (byte 13: igual con CRLF o LF en el disco), 12 primeras.
// CLI: node version.js --app-txt <ruta>  -> escribe "<versión>\n<carpeta app-pc>" en UTF-8 sin BOM (lo lee la app: línea 2 = de dónde
// se instaló, para decir dónde está el instalador).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const FUENTES = ["OficinaApp.cs", "OficinaVentana.cs", "espera.html", "oficina.ico", "instalar-oficina.cmd"];

function version(dir = __dirname) {
  const h = crypto.createHash("sha256");
  for (const f of FUENTES) h.update(Buffer.from(fs.readFileSync(path.join(dir, f)).filter((b) => b !== 13)));
  return h.digest("hex").slice(0, 12);
}

module.exports = { FUENTES, version };

if (require.main === module) {
  const i = process.argv.indexOf("--app-txt");
  if (i < 0 || !process.argv[i + 1]) { console.log(version()); process.exit(0); }
  fs.writeFileSync(process.argv[i + 1], version() + "\n" + __dirname, "utf8");
}
