// menu-util.js - v724 (menú coherente): las reglas puras del menú de movil-vistas.js (window.menuUtil), sin DOM.
// Para el rojo contra otra copia: MV_FICHERO=<ruta de movil-vistas.js> node pruebas/correr.js
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

module.exports = async ({ prueba, igual }) => {
  const FICH = process.env.MV_FICHERO || path.join(__dirname, "..", "public", "movil-vistas.js");
  const SRC = fs.readFileSync(FICH, "utf8");
  const carga = () => { const window = {}; const ctx = { window, document: { documentElement: {} }, console };
    try { vm.runInNewContext(SRC, ctx); } catch (e) {} return window.menuUtil || {}; };
  const U = carga();
  const hoy = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };

  await prueba("menú: aparcado que te toca sin esperar a nadie va a Te toca «a las HH:MM»; si espera a alguien, su caja", () => {
    igual(typeof U.cajaMenu, "function", "cajaMenu existe");
    igual(U.cajaMenu({ caja: "esperando", aparcado: { caja: "toca", hasta: hoy(8, 30) } }), { caja: "toca", et: "a las 08:30" }, "aparcado");
    igual(U.cajaMenu({ caja: "esperando", aparcado: { caja: "toca", abreTxt: "mañana 09:15" } }).et, "a las 09:15", "abreTxt");
    igual(U.cajaMenu({ caja: "esperando", aparcado: { caja: "toca", hasta: hoy(8, 30) }, esperaA: { quien: "Persona A" } }).caja, "esperando", "espera a persona");
    igual(U.cajaMenu({ caja: "trabajando" }).caja, "trabajando", "sin aparcar");
  });
  await prueba("menú: sin duplicados por título+proyecto (queda el más reciente, ×N)", () => {
    igual(typeof U.dedupMenu, "function", "dedupMenu existe");
    const r = U.dedupMenu([{ ts: "1", titulo: "Tema X", proyecto: "P", tSlack: 10 }, { ts: "2", titulo: "tema  x", proyecto: "P", tSlack: 30 },
      { ts: "3", titulo: "Tema X", proyecto: "Q", tSlack: 20 }, { ts: "4", titulo: "Tema X", proyecto: "P", t: 5 }]);
    igual(r.map((h) => [h.ts, h.n || 1]), [["2", 3], ["3", 1]], "deduplicados");
  });
  await prueba("menú: fuera los cerrados y los informes internos de coordinación de los canales", () => {
    igual(typeof U.fueraDelMenu, "function", "fueraDelMenu existe");
    igual(U.fueraDelMenu({ estado: "cerrado", titulo: "Algo" }), true, "cerrado");
    igual(U.fueraDelMenu({ proyecto: "Canal principal", titulo: "Informe de cierre de coordinación" }), true, "informe canal");
    igual(U.fueraDelMenu({ proyecto: "Canal principal", titulo: "Revisar la clase de prueba" }), false, "tema normal del canal");
    igual(U.fueraDelMenu({ proyecto: "Proyecto Z", titulo: "Resumen de coordinación" }), false, "no es canal");
  });
  await prueba("menú: títulos en 2 líneas (line-clamp) con el título completo en title", () => {
    const css = (SRC.match(/\.mv-fila b\{[^}]*\}/) || [""])[0];
    igual(/-webkit-line-clamp:2/.test(css) && !/nowrap/.test(css), true, "CSS .mv-fila b");
    igual(/<b title="\$\{escH\(titulo\(h\)\)\}">/.test(SRC), true, "title en filaTema");
  });
};
