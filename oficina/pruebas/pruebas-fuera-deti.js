// pruebas-fuera-deti.js - v659b (26/11, coordinador): las pruebas nunca están en «Te toca» (deTi), ni en el servidor (cuerpoEstado)
// ni en la página (quitaPruebasDeTi en pinta). Caso real: 1795715579.633369 «PRUEBA-relevo automático B — parte 2» salía en deTi.
// Es prueba el título o tema que empieza por «PRUEBA» o «Prueba v», y cuenta también para los sinDueno de un hilo de prueba.
// Antes: rojo (las 3 entradas de prueba siguen en deTi). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const S = require("../server.js");
const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
function funcion(nombre) {
  const i = HTML.indexOf(`function ${nombre}(`); if (i < 0) return "";
  let p = 0, k = HTML.indexOf("{", i); for (let j = k; j < HTML.length; j++) { if (HTML[j] === "{") p++; else if (HTML[j] === "}" && --p === 0) return HTML.slice(i, j + 1); }
  return "";
}
const T = Date.parse("2026-11-26T10:00:00+01:00");   // jueves, dentro de tu horario (v635)
const h = (ts, titulo) => ({ ts, titulo, tema: titulo, estado: "humano", caja: "toca", desde: T - 6e4, ult: { quien: "Coo", texto: "¿OK?", t: T - 6e4 }, url: "https://x/" + ts });
const estado = () => {
  const hilos = [h("1795715579.633369", "PRUEBA-relevo automático B — parte 2"), h("100.1", "Prueba v655 · el OK una vez"), h("200.1", "PRJX · Jira"), h("300.1", "Hilo sin título de prueba")];
  hilos[3].tema = "PRUEBA de relevo";
  const deTi = [...hilos.map((x) => ({ tipo: "hilo", hilo: x.ts, titulo: x.titulo, quien: "Coo", texto: "¿OK?", url: x.url, t: x.desde })),
    { tipo: "sinDueno", hilo: "1795715579.633369", titulo: "Nadie lleva «PRUEBA-relevo…»", texto: "sin dueño", t: T },
    { tipo: "sinDueno", hilo: "200.1", titulo: "Nadie lleva «PRJX · Jira»", texto: "sin dueño", t: T },
    { tipo: "aviso", titulo: "PRUEBA de aviso suelto", texto: "x", t: T }];
  return { listo: true, t: T, hilos, deTi, coordinacion: { equipo: true, piden: [] } };
};
const quedan = (d) => d.map((x) => x.tipo + ":" + (x.hilo || x.titulo)).sort();
const ESPERA = ["hilo:200.1", "sinDueno:200.1"];

module.exports = async ({ prueba, igual }) => {
  console.log("v659b: las pruebas nunca te tocan (servidor y página)");
  await prueba("v659b: /api/estado (cuerpoEstado) no trae pruebas en deTi (PRUEBA-… parte N, Prueba v…, tema PRUEBA, sinDueno de un hilo de prueba)", async () => {
    const j = JSON.parse(S.cuerpoEstado(estado(), 7, "", zlib, T).buf.toString());
    igual(quedan(j.deTi || []), ESPERA, "deTi del servidor");
    igual(j.hilos.length, 4, "los hilos siguen (solo salen de «Te toca»)");
  });
  await prueba("v659b: la página tampoco las pone en «Te toca» (quitaPruebasDeTi)", async () => {
    const src = funcion("quitaPruebasDeTi"); if (!src) throw new Error("no hay quitaPruebasDeTi en index.html");
    if (!/quitaPruebasDeTi\(j\);/.test(funcion("pinta"))) throw new Error("pinta() no llama a quitaPruebasDeTi");
    const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx); const j = estado(); ctx.quitaPruebasDeTi(j);
    igual(quedan(j.deTi), ESPERA, "deTi de la página");
  });
};
