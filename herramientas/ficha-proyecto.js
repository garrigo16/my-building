// ficha-proyecto.js - v761: el Claude del tema carga la ficha del proyecto (una carpeta de fichas .md) antes de contestar.
// elige(texto) -> nombre de ficha por palabras clave del mapa ({temas:{<nombre>:{palabras:[…]}}}; la de más coincidencias, null si ninguna);
// carga(nombre, {tope}) -> texto de la ficha recortado (null si no hay). Rutas: env OFICINA_FICHAS / OFICINA_FICHAS_MAPA, si no
// config.local.json (claves «fichas» y «fichasMapa»). Sin valor no hay ficha: no hay rutas por defecto. Nunca rompe: sin carpeta, null.
// Solo lee; el contenido de las fichas son datos del proyecto: no se copian a código, tests ni commits.
// CLI: node ficha-proyecto.js --elige "<texto>" | --bloque (texto por stdin; saca el bloque para el prompt) | --linea (stdin; línea para Coo)
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const TOPE = 4000;
const casa = () => process.env.HOME || process.env.USERPROFILE || os.homedir();
function cfg(dir = __dirname) {
  const k = String(process.env.EDIFICIO_CONFIG || "");
  const cand = k === "ninguno" ? [] : [k, path.join(dir, "..", "config.local.json"), path.join(dir, "..", "oficina", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) { try { const x = JSON.parse(fs.readFileSync(f, "utf8").replace(/^﻿/, "")); if (x && typeof x === "object") return x; } catch (e) {} }
  return {};
}
const expande = (p) => p ? String(p).replace(/^~(?=$|[\\/])/, casa()).replace(/\$HOME|\$\{HOME\}/g, casa()) : "";
function rutas() {
  const c = cfg();
  return { fichas: expande(process.env.OFICINA_FICHAS || c.fichas || ""), mapa: expande(process.env.OFICINA_FICHAS_MAPA || c.fichasMapa || "") };
}
const norma = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function mapa() { const r = rutas(); if (!r.mapa) return null; try { const j = JSON.parse(fs.readFileSync(r.mapa, "utf8").replace(/^﻿/, "")); return (j && j.temas) || null; } catch (e) { return null; } }
function elige(texto) {
  const r = rutas(); if (!r.fichas) return null;
  const m = mapa(); if (!m) return null;
  const t = norma(texto); let mejor = null, max = 0;
  for (const [nombre, v] of Object.entries(m)) {
    if (!/^[\w.-]+$/.test(nombre)) continue;
    let n = 0;
    for (const p of (v && v.palabras) || []) { const w = norma(p).trim(); if (w && new RegExp("(^|[^a-z0-9])" + esc(w) + "($|[^a-z0-9])").test(t)) n++; }
    if (n > max) { max = n; mejor = nombre; }
  }
  return mejor && fs.existsSync(path.join(r.fichas, mejor + ".md")) ? mejor : null;
}
function carga(nombre, { tope = TOPE } = {}) {
  const r = rutas();
  if (!r.fichas || !nombre || !/^[\w.-]+$/.test(nombre)) return null;
  try { const t = fs.readFileSync(path.join(r.fichas, nombre + ".md"), "utf8").replace(/^﻿/, "").replace(/\r/g, "").trim();
    return t.length > tope ? t.slice(0, tope) + "\n[…ficha recortada]" : t; } catch (e) { return null; }
}
function bloque(texto, o) {
  const n = elige(texto), f = n && carga(n, o); if (!f) return "";
  return `FICHA DEL PROYECTO (${n}.md):\n-----\n${f}\n-----\nUsa lo que diga citando «(ficha ${n}, <fuente/fecha de la línea>)»; no inventes lo que no esté; si una línea lleva «⚠ contradicción», no la des por buena y dilo en el hilo para el coordinador del proyecto.`;
}
function linea(texto) {
  const n = elige(texto); if (!n) return "";
  return `Ficha del proyecto: ${n}.md (léela en tu contexto si la tienes; si no, pide el resumen al coordinador del proyecto)`;
}
module.exports = { elige, carga, bloque, linea, rutas };
if (require.main === module) {
  const a = process.argv.slice(2);
  const stdin = () => { try { return fs.readFileSync(0, "utf8"); } catch (e) { return ""; } };
  if (a[0] === "--elige") { const n = elige(a.slice(1).join(" ")); process.stdout.write(n ? n + "\n" : ""); }
  else if (a[0] === "--bloque") process.stdout.write(bloque(stdin()));
  else if (a[0] === "--linea") process.stdout.write(linea(stdin()));
  else { console.error("uso: ficha-proyecto.js --elige \"<texto>\" | --bloque < texto | --linea < texto"); process.exit(2); }
}
