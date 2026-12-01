// estado-etag.js - v717 (/api/estado son 250 KB y la página lo pide y repinta entero cada 15 s).
// Servidor: cuerpoEstado da un ETag (hash del cuerpo sin la hora «t»): igual si solo cambia t, distinto si cambia algo, y el
// handler de /api/estado contesta 304 con If-None-Match igual. Página: con 304 carga() vuelve sin llamar a pinta().
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const S = require("../server.js");
const SRC = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
module.exports = async ({ prueba, igual }) => {
  console.log("v717: /api/estado con ETag y 304; la página no repinta con 304");
  const est = (t, x) => ({ listo: true, t, hilos: [{ ts: "1.1", titulo: "a" }], deTi: [], ...(x || {}) });
  const et = (e, acepta) => S.cuerpoEstado(e, 7, acepta || "", zlib, 1e12).etag;
  await prueba("v717: cuerpoEstado da ETag; igual si solo cambia la hora t, distinto si cambia el estado; gzip aparte", async () => {
    const a = et(est(1000)); igual(typeof a === "string" && a.length > 4, true, "hay ETag");
    igual(et(est(2000)), a, "solo cambia t: mismo ETag");
    igual(et(est(1000, { hilos: [{ ts: "1.1", titulo: "b" }] })) !== a, true, "cambia el estado: otro ETag");
    igual(et(est(1000), "gzip") !== a, true, "gzip es otra representación");
  });
  await prueba("v717: /api/estado contesta 304 con If-None-Match igual (y 200 con ETag si no)", async () => {
    igual(/res\.writeHead\(304,\s*\{\s*ETag:\s*c\.etag/.test(SRC) && /if-none-match/.test(SRC), true, "304 en el handler");
    igual(/\.\.\.\(c\.etag \? \{ ETag: c\.etag \}/.test(SRC), true, "ETag en el 200");
  });
  await prueba("v717: la página, con 304, no llama a pinta()", async () => {
    const i = HTML.indexOf("carga=async function(){"), k = HTML.indexOf("pinta(j)", i);
    const trozo = HTML.slice(i, k);
    igual(/If-None-Match/.test(trozo) && /r\.status===304\)\{[\s\S]{0,200}?\}\s*return;\s*\}/.test(trozo), true, "304 vuelve antes de pinta");
  });
};
