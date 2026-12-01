// luces-hdr.js - v741: capa WebGPU HDR para las luces de las salas del edificio.
// Solo con navigator.gpu y pantalla HDR ((dynamic-range: high)) se crea un canvas WebGPU (rgba16float, toneMapping extended) encima de
// #rv-lienzo con los halos de las salas encendidas a brillo >1. Sin GPU o sin HDR no se hace nada (queda v730). El texto no pasa por la
// capa (brillo de texto = 1 siempre). Los tests headless no tienen WebGPU: aquí se prueba la parte pura y el fallback. Lo carga correr.js.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual, casa }) => {
  const fich = path.join(__dirname, "..", "public", "luces-hdr.js");
  const L = fs.existsSync(fich) ? require(fich) : {};

  await prueba("v741: la capa HDR solo se activa con navigator.gpu Y pantalla HDR", () => {
    igual(typeof L.activar, "function", "hay activar()");
    igual(L.activar({ gpu: true, hdr: true }), true, "GPU y HDR: sí");
    igual(L.activar({ gpu: true, hdr: false }), false, "SDR: no");
    igual(L.activar({ gpu: false, hdr: true }), false, "sin GPU: no");
    igual(L.activar({}), false, "nada: no");
  });
  await prueba("v741: detecta() lee navigator.gpu y matchMedia('(dynamic-range: high)')", () => {
    igual(typeof L.detecta, "function", "hay detecta()");
    const mm = (on) => (q) => ({ matches: on && q === "(dynamic-range: high)" });
    igual(JSON.stringify(L.detecta({ navigator: { gpu: {} }, matchMedia: mm(true) })), '{"gpu":true,"hdr":true}', "HDR con GPU");
    igual(JSON.stringify(L.detecta({ navigator: {}, matchMedia: mm(true) })), '{"gpu":false,"hdr":true}', "sin GPU");
    igual(JSON.stringify(L.detecta({ navigator: { gpu: {} }, matchMedia: mm(false) })), '{"gpu":true,"hdr":false}', "SDR");
    igual(JSON.stringify(L.detecta({})), '{"gpu":false,"hdr":false}', "sin navegador (node)");
  });
  await prueba("v741: brillo de la luz: 1 en SDR, >1 y con tope 2,5 en HDR, 0 apagada, y el texto siempre 1", () => {
    igual(typeof L.brillo, "function", "hay brillo()");
    igual(L.brillo({ hdr: false, est: "persona" }), 1, "SDR: como hoy");
    const h = ["fija", "trabaja", "persona", "fallo"].map((est) => L.brillo({ hdr: true, est }));
    igual(h.every((b) => b > 1 && b <= 2.5), true, "HDR: más que el blanco, con tope 2,5 (" + h + ")");
    igual(L.brillo({ hdr: true, est: "persona" }) >= L.brillo({ hdr: true, est: "fija" }), true, "te toca brilla más que una sala quieta");
    igual(L.brillo({ hdr: true, est: "cerrado" }), 0, "cerrada: sin luz");
    igual(L.brillo({ hdr: true, est: "apagada" }), 0, "apagada: sin luz");
    igual(L.brillo({ hdr: true, est: "persona", texto: true }), 1, "texto: nunca por encima del blanco");
  });
  await prueba("v741: halos() pasa las luces del mundo a píxeles con la transform de la cámara", () => {
    igual(typeof L.halos, "function", "hay halos()");
    const hs = L.halos([{ x: 10, y: 20, r: 5, est: "trabaja" }, { x: 0, y: 0, r: 5, est: "cerrado" }], { a: 2, ox: 3, oy: 4 }, { hdr: true, alfa: 1 });
    igual(hs.length, 1, "la cerrada no da halo");
    igual([hs[0].x, hs[0].y, hs[0].r].join(","), "23,44,10", "x·a+ox, y·a+oy, r·a");
    igual(hs[0].i > 1, true, "intensidad HDR >1");
  });
  await prueba("v741: sin GPU o sin HDR, instala() no crea nada ni toca el lienzo", async () => {
    igual(typeof L.instala, "function", "hay instala()");
    let creados = 0;
    const doc = { createElement: () => (creados++, {}) };
    const capa = L.instala({ lienzo: { parentNode: { insertBefore() { creados++; } } }, win: { navigator: {}, matchMedia: () => ({ matches: true, addEventListener() {} }), document: doc } });
    igual(typeof capa.pinta, "function", "devuelve pinta() aunque no haga nada");
    capa.pinta([{ x: 1, y: 1, r: 1, est: "trabaja" }], { a: 1, ox: 0, oy: 0, W: 10, H: 10 });
    igual(creados, 0, "sin GPU: ni canvas ni cambios en la página");
    igual(capa.activa(), false, "inactiva");
  });
  await prueba("v741: la página carga luces-hdr.js antes de refugio-vivo.js y el edificio le pasa las luces al pintar", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
    const a = html.indexOf('<script src="luces-hdr.js"></script>'), b = html.indexOf('<script src="refugio-vivo.js"></script>');
    igual(a >= 0 && a < b, true, "script cargado antes");
    const rv = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
    casa(rv, /LucesHDR\.instala\(/, "se instala sobre el lienzo");
    casa(rv, /lucesHdr\.pinta\(/, "se pinta en cada dibujo");
  });
};
