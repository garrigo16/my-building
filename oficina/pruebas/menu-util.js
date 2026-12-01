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
  // v728: menú útil
  const HS = [{ ts: "1", titulo: "Noemí · Accesos de Bitbucket", proyecto: "Salesforce", caja: "esperando" },
    { ts: "2", titulo: "Luis · Revisar factura", proyecto: "Odoo", caja: "trabajando" },
    { ts: "3", titulo: "Noemi · Informe mensual", proyecto: "Odoo", caja: "trabajando" },
    { ts: "4", titulo: "Sin persona aquí", persona: "Ana", proyecto: "Salesforce", caja: "esperando" }];
  await prueba("menú v728: el buscador filtra por título, persona y proyecto (sin tildes)", () => {
    igual(typeof U.filtraMenu, "function", "filtraMenu existe");
    igual(U.filtraMenu(HS, "noemi").map((h) => h.ts), ["1", "3"], "persona sin tilde");
    igual(U.filtraMenu(HS, "odoo factura").map((h) => h.ts), ["2"], "proyecto + título");
    igual(U.filtraMenu(HS, "ana").map((h) => h.ts), ["4"], "h.persona");
    igual(U.filtraMenu(HS, "").length, 4, "vacío = todo");
  });
  await prueba("menú v728: agrupar por persona/proyecto/estado cambia los grupos", () => {
    igual(typeof U.agrupaMenu, "function", "agrupaMenu existe");
    const n = (gs) => gs.map((g) => [g.nombre, g.hs.map((h) => h.ts)]);
    igual(n(U.agrupaMenu(HS, "estado")), [["Esperando a otros", ["1", "4"]], ["Trabajando", ["2", "3"]]], "estado");
    igual(n(U.agrupaMenu(HS, "proyecto")), [["Odoo", ["2", "3"]], ["Salesforce", ["1", "4"]]], "proyecto");
    igual(n(U.agrupaMenu(HS, "persona")), [["Ana", ["4"]], ["Luis", ["2"]], ["Noemi", ["3"]], ["Noemí", ["1"]]], "persona");
    igual(/data-mv-agrupa/.test(SRC) && /localStorage\.setItem\(CLAVE_AGRUPA/.test(SRC), true, "conmutador recordado");
  });
  await prueba("menú v728: «Actualizar la app» arriba solo con versión nueva; si no, al pie", () => {
    igual(typeof U.dondeActualizar, "function", "dondeActualizar existe");
    igual(U.dondeActualizar({ aplicar: true }), "arriba", "con versión");
    igual(U.dondeActualizar({ aplicar: false }), "pie", "sin versión");
    igual(U.dondeActualizar(null), "pie", "sin estado");
  });
  await prueba("menú v728: cada fila con Abrir y Contestar; Te toca con su botón principal (pintaBotones)", () => {
    igual(typeof U.accionesMenu, "function", "accionesMenu existe");
    const a = U.accionesMenu('9"9');
    igual(/data-mv-abre="9&quot;9">Abrir</.test(a) && /data-mv-contesta="9&quot;9">Contestar</.test(a), true, "botones");
    igual(/pintaBotones\(h,"okb"\)/.test(SRC), true, "botón principal en Te toca");
  });
};
