// raiz.js - P0-2 (28/11): la raíz del repo NUNCA fija en ~/.claude/relevo. Manda OFICINA_RAIZ; si no, la carpeta de
// este script (oficina/..). Si ahí no está herramientas/, error claro en vez de tareas que apuntan a ficheros que no existen.
"use strict";
const fs = require("fs"), path = require("path");
const raiz = (env = process.env) => path.resolve(env.OFICINA_RAIZ || path.join(__dirname, ".."));
const herramienta = (n, env = process.env) => path.join(raiz(env), "herramientas", n);
function compruebaRaiz(env = process.env) {
  const r = raiz(env), h = path.join(r, "herramientas");
  if (!fs.existsSync(h)) throw new Error(`no encuentro ${h} (OFICINA_RAIZ=${env.OFICINA_RAIZ || "sin poner"}): pon OFICINA_RAIZ a la carpeta del clon de Edificio-de-IAs`);
  return r;
}
module.exports = { raiz, herramienta, compruebaRaiz };
