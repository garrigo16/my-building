// no-como-humano.js - v754: la oficina no publica como Humano lo que no hace él.
// Lo que no pulsa Humano en la página (campo «autor» de una IA, o llamada de script) se marca como IA: bot y «🤖 Oficina:».
"use strict";
const S = require("../server.js");
module.exports = async ({ prueba, igual }) => {
  console.log("la oficina no publica como Humano lo que no hace él");
  const req = (ua) => ({ headers: ua ? { "user-agent": ua } : {} });
  const NAV = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36";
  await prueba("v754: la página de Humano sigue como Humano", async () => {
    igual(typeof S.temaDeIA, "function", "existe la regla");
    igual([S.temaDeIA(req(NAV), { titulo: "x" }), S.temaDeIA(req(NAV), { titulo: "x", autor: "Humano" })], [false, false], "navegador, sin autor o autor Humano: suyo");
  });
  await prueba("v754: una IA o un script (curl, node, python, autor ≠ Humano) sale como IA", async () => {
    igual(typeof S.temaDeIA, "function", "existe la regla");
    igual([S.temaDeIA(req("curl/8.4.0"), {}), S.temaDeIA(req("node"), {}), S.temaDeIA(req("python-requests/2.31"), {}), S.temaDeIA(req(NAV), { autor: "Claude" })],
      [true, true, true, true], "todos como IA");
  });
};
