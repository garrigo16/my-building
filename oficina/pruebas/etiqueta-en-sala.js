// etiqueta-en-sala.js - v737: en una sala asomaban «Cla…» y «Gus» encima de la
// franja del título y por la derecha, pisando la sala de al lado. Eran los nombres de Claude, Cursor y Gus, que están en el
// comedor (la planta de arriba): el nombre va debajo de los pies, y etiqueta() lo subía por debajo de la franja pero no lo
// limitaba por abajo, así que caía en la franja de la sala de abajo. Ahora sitioEtiqueta() deja la etiqueta entera dentro de su sala.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual }) => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
  const i = src.indexOf("function sitioEtiqueta(");
  const sitio = i < 0 ? null : new Function("franjaTitulo", src.slice(i, src.indexOf("\n", i)) + "\nreturn sitioEtiqueta;")(() => 43);
  const comedor = { x: 633, y: 180, w: 394, h: 105 };   // planta de arriba; la sala de abajo empieza en y=292
  const dentro = (p, w, e, s) => p.x - w / 2 >= s.x && p.x + w / 2 <= s.x + s.w && p.y - 6 * e >= s.y && p.y + 4.5 * e <= s.y + s.h;

  await prueba("v737: el nombre de quien está en el comedor no cae en la franja de la sala de abajo", () => {
    igual(typeof sitio, "function", "hay sitioEtiqueta");
    const e = 1, w = 34, p = sitio(860, 285 + 7, w, e, comedor, 1);   // los pies en el suelo del comedor; el nombre, 7 más abajo
    igual(dentro(p, w, e, comedor), true, "la etiqueta queda entera en el comedor: " + JSON.stringify(p));
  });
  await prueba("v737: y tampoco se sale por la derecha a la sala de al lado", () => {
    const e = 1, w = 40, p = sitio(comedor.x + comedor.w + 10, 250, w, e, comedor, 1);
    igual(p.x + w / 2 <= comedor.x + comedor.w, true, "dentro por la derecha: " + JSON.stringify(p));
  });
  await prueba("v737: lo de antes sigue: debajo de la franja del título", () => {
    const e = 1, w = 30, p = sitio(700, comedor.y + 5, w, e, comedor, 1);
    igual(p.y >= comedor.y + 43 + 6 * e, true, "bajo la franja: " + JSON.stringify(p));
  });
};
