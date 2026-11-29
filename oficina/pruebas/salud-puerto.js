// salud-puerto.js - ensayo del lunes (29/11): salud.js leía siempre http://127.0.0.1:4317, así que una oficina de ensayo
// (OFICINA_PORT=4399) veía los avisos de la de PRODUCCIÓN. Debe respetar OFICINA_PORT, como server.js, con 4317 por defecto. Sin red.
"use strict";
const fs = require("fs"), path = require("path");

module.exports = async ({ prueba, igual }) => {
  console.log("salud.js: el puerto de la oficina sale de OFICINA_PORT (4317 si no está)");
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "herramientas", "salud.js"), "utf8");
  prueba("no queda ningún 127.0.0.1:4317 fijo", () => igual((src.match(/127\.0\.0\.1:4317/g) || []).length, 0));
  prueba("lee OFICINA_PORT con 4317 por defecto", () => igual(/process\.env\.OFICINA_PORT\s*\|\|\s*4317/.test(src), true));
  prueba("las URL de la oficina usan ese puerto", () => igual((src.match(/127\.0\.0\.1:\$\{PUERTO\w*\}/g) || []).length >= 3, true));
};
