// boton-actualizar.js - v780 (#309): PROD solo se reinicia con el botón «Actualizar ahora». sube.sh integra en main y deja la
// versión preparada (sin matar ni lanzar procesos); la marca fuerza «manual» aunque la config diga «auto»; el clic lanza
// herramientas/actualizar-ahora.sh, que reinicia y corre humo, f2 («toca»), f3 (cierres) y la vuelta atrás.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const R = path.join(__dirname, "..", ".."), lee = (f) => { try { return fs.readFileSync(path.join(R, f), "utf8"); } catch (e) { return ""; } };
const si = (c, m) => { if (!c) throw new Error(m); };
// Con el arnés (correr.js) como los demás ficheros; no sale del proceso, para que corran los que vienen detrás.
module.exports = async ({ prueba }) => {
console.log("v780: PROD solo se reinicia con el botón «Actualizar ahora»");
const sube = lee("herramientas/sube.sh"), ahora = lee("herramientas/actualizar-ahora.sh");
await prueba("sube.sh no mata ni lanza procesos de PROD (ni reinicia-oficina.ps1 ni reinicio) y deja la versión preparada", () => {
  si(!/reinicia-oficina\.ps1|\bmato\b|\blanzo\b|^\s*reinicio\(\)|[;\s]reinicio[;\s]/m.test(sube.replace(/^#.*$/gm, "")), "sube.sh aún reinicia");
  si(/version-preparada\.json/.test(sube) && /PREPARADA/.test(sube), "sube.sh no deja la marca");
});
await prueba("actualizar-ahora.sh reinicia y corre humo, f2, f3 y la vuelta atrás", () => {
  si(/reinicia-oficina\.ps1/.test(ahora) && /\bhumo\b/.test(ahora) && /toca_espera/.test(ahora) && /guardia-cierres\.js/.test(ahora) && /atras "\$ANTES"/.test(ahora), "falta algún paso");
});
await prueba("la marca fuerza «manual» aunque config diga «auto» (y OFICINA_ACTUALIZAR=auto); sin marca, lo de siempre", () => {
  const U = require(path.join(R, "oficina", "update.js")), d = fs.mkdtempSync(path.join(os.tmpdir(), "v780-")), of = path.join(d, "oficina");
  try {
  fs.mkdirSync(of); fs.writeFileSync(path.join(d, "config.local.json"), JSON.stringify({ actualizar: "auto" }));
  const env = { OFICINA_ACTUALIZAR: "auto" };
  si(U.leeConfig({ dir: of, env }).actualizar === "auto", "sin marca debía ser auto");
  fs.mkdirSync(path.join(d, ".evidencia")); fs.writeFileSync(path.join(d, ".evidencia", "version-preparada.json"), "{}");
  si(U.leeConfig({ dir: of, env }).actualizar === "manual", "con marca debía ser manual");
  const L = U.lineaUpdate({ modo: "manual", lista: { version: "780", trae: "" }, cocina: [] });
  si(L.texto === "⬆ Versión nueva lista: v780" && L.botones.includes("ahora"), "sin botón «Actualizar ahora»");
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
await prueba("el clic («Actualizar ahora») con versión preparada lanza herramientas/actualizar-ahora.sh", () => {
  si(/marcaPreparada[\s\S]{0,400}actualizar-ahora\.sh/.test(lee("oficina/server.js")), "server.js no lanza el script");
});
};
