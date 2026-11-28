// mismo-bloque.js - v642 (un mismo id de bloque salió DOS veces en el canal y eran dos bloques DISTINTOS: una respuesta y una
// decisión. Dos Claude cogieron el mismo número siguiente). La guardia de v638 en publicar-canal.sh miraba solo el id: con ella, el segundo (la decisión)
// se habría dado por «YA PUBLICADO» y se habría perdido sin que nadie lo supiera. Ahora se mira también el contenido.
// Uso (publicar-canal.sh):  git show origin/<rama>:<fichero> | node mismo-bloque.js <bloque.md> <id>
//   código 0: ese mismo bloque ya está en el canal (un reintento: no se repite)
//   código 1: ningún bloque del canal lleva ese id en su cabecera (se publica)
//   código 3: el id ya lo lleva OTRO bloque, con otro contenido (no se publica: id repetido); en la salida, su título
// «Mismo» = igual quitando las horas (la de «· HORA ·» la pone publicar-canal.sh y hora-madrid.js puede corregir la del título),
// los separadores «---», los espacios y los «·».
"use strict";
const fs = require("fs");
const [, , fBloque, id] = process.argv;
if (!fBloque || !id) { console.error("uso: node mismo-bloque.js <bloque.md> <id>  (el canal por la entrada)"); process.exit(2); }
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RE_ID = new RegExp(`[|\\s]id:\\s*${esc(id)}(?=\\s|\\||-->|$)`);
const norma = (t) => String(t).replace(/\r/g, "").split("\n").filter((l) => !/^\s*-{3,}\s*$/.test(l)).join("\n")
  .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, "").replace(/\bHORA\b/g, "").replace(/[\s·]+/g, "");
const propio = norma(fs.readFileSync(fBloque, "utf8"));
const canal = fs.readFileSync(0, "utf8").replace(/\r/g, "").split("\n");
let hay = false, titulo = "";
for (let i = 0; i < canal.length; i++) {
  if (!/^<!--/.test(canal[i]) || !RE_ID.test(canal[i].replace(/-->.*$/, " -->"))) continue;
  let j = i + 1; while (j < canal.length && !/^<!-- para:/.test(canal[j])) j++;
  if (norma(canal.slice(i, j).join("\n")) === propio) process.exit(0);
  hay = true; titulo = titulo || (canal.slice(i + 1, j).find((l) => /^#/.test(l)) || "").slice(0, 140);
}
if (hay) { console.log(titulo); process.exit(3); }
process.exit(1);
