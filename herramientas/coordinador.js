// coordinador.js - v705 (fase 1): el nombre de la IA coordinadora deja de ir a fuego. config.local.json:
//   { "coordinador": { "nombre": "Nexo" } }   (sin clave, o sin fichero: «Coo», como hoy)
// Dentro de la oficina la identidad sigue siendo «Coo» (quien(), encargos, «Te toca»); esto solo cambia cómo se RECONOCE lo escrito:
// «[lo hace: Nexo — …]», «@Nexo …», «Nexo, …» valen como si dijeran Coo, y «Coo» sigue valiendo (hilos viejos).
// Mismo fichero que ids-slack.js (EDIFICIO_CONFIG manda; "ninguno" = sin config). Se relee como mucho cada 10 s.
"use strict";
const fs = require("fs"), path = require("path");
const INTERNO = "Coo";
let cache = { k: null, t: 0, n: INTERNO };

function nombre({ env = process.env, dir = __dirname } = {}) {
  const k = String(env.EDIFICIO_CONFIG || "");
  if (cache.k === k && Date.now() - cache.t < 10e3) return cache.n;
  let n = INTERNO;
  const cand = k === "ninguno" ? [] : [k, path.join(dir, "..", "config.local.json"), path.join(dir, "..", "oficina", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) {
    try {
      const x = JSON.parse(fs.readFileSync(f, "utf8").replace(/^﻿/, ""));
      if (!x || typeof x !== "object") continue;
      const v = String((x.coordinador && x.coordinador.nombre) || "").trim();
      if (/^[\p{L}\d][\p{L}\d ._-]{0,30}$/u.test(v)) n = v;
      break;
    } catch (e) {}
  }
  cache = { k, t: Date.now(), n };
  return n;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// los nombres que se reconocen: el configurado y «Coo»
const nombres = (o) => [...new Set([nombre(o), INTERNO])];
// trozo de regex «(?:Nexo|Coo)» para meter en un patrón
const alt = (o) => `(?:${nombres(o).map(esc).join("|")})`;
// el texto con el nombre configurado cambiado por «Coo» (solo para reconocer; no para enseñar)
function aCoo(t, o) {
  const n = nombre(o), s = String(t == null ? "" : t);
  if (n === INTERNO) return s;
  return s.replace(new RegExp(`(^|[^\\p{L}\\d])${esc(n)}(?![\\p{L}\\d])`, "giu"), `$1${INTERNO}`);
}
// v706 (fase 2): al revés, para ENSEÑAR (sala, «Te toca», Slack): «Coo» como palabra suelta pasa a ser el nombre configurado.
// No toca «Coordinador», «coo-…» ni ids; sin nombre configurado devuelve el texto tal cual.
function visible(t, o) {
  const n = nombre(o), s = String(t == null ? "" : t);
  if (n === INTERNO) return s;
  return s.replace(/(^|[^\p{L}\d_\-\/.])Coo(?![\p{L}\d_\-])/gu, (m, a) => a + n);
}
const reset = () => { cache = { k: null, t: 0, n: INTERNO }; };

module.exports = { nombre, nombres, alt, aCoo, visible, reset, INTERNO };
