// f-diseno.js - v732 (tarea F, diseño: «práctica, útil, sencilla, pero bonita»). Dos mejoras de los rótulos de las salas del Refugio:
// 1) jerarquía del chip: «Te toca…» con el acento de Humano (relleno, texto blanco) y «Esperando…/Falta…» neutro; ambos con contraste >= 4.5:1.
// 2) rótulos alineados: en la placa, nombre y chip arriba (align-items:flex-start), así los chips de un mismo piso quedan a la misma altura
//    aunque el nombre ocupe dos líneas. Comprobación estática sobre public/refugio-vivo.js (sin navegador).
"use strict";
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
const lum = hex => { const v = hex.replace("#", ""), n = v.length === 3 ? v.split("").map(c => c + c).join("") : v;
  return [0, 2, 4].map(i => parseInt(n.substr(i, 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const regla = sel => { const m = new RegExp(sel.replace(/[.]/g, "\\.") + "\\{([^}]*)\\}").exec(src); return m ? m[1] : ""; };
// color: hex directo o el fallback de var(--x,#hex)
const color = (decl, prop) => { const m = new RegExp("(?:^|;)" + prop + ":(?:var\\(--[\\w-]+,)?(#[0-9a-fA-F]{3,6})").exec(decl); return m ? m[1] : ""; };
const sat = hex => { const n = hex.replace("#", ""), c = [0, 2, 4].map(i => parseInt(n.substr(i, 2), 16)); return Math.max(...c) - Math.min(...c); };

module.exports = async ({ prueba }) => {
  console.log("v732: diseño de los rótulos: «Te toca» con acento, «Esperando» neutro, chips alineados arriba");
  const toca = regla(".rv-est.toca"), espera = regla(".rv-est.espera");
  await prueba("v732: «Te toca» lleva el acento de Humano (--humano, #c2410c) de fondo y su texto tiene contraste >= 4.5:1", async () => {
    const bg = color(toca, "background"), fg = color(toca, "color");
    if (!/var\(--humano,#c2410c\)/.test(toca) || !bg || !fg) throw new Error("sin regla .rv-est.toca con var(--humano,#c2410c): " + toca);
    const r = contraste(bg, fg); if (r < 4.5) throw new Error("contraste " + r.toFixed(2));
  });
  await prueba("v732: «Esperando» es neutro (gris piedra, sin tono) y legible (>= 4.5:1) y distinto de «Te toca»", async () => {
    const bg = color(espera, "background"), fg = color(espera, "color");
    if (!bg || !fg) throw new Error("sin regla .rv-est.espera: " + espera);
    if (sat(bg) > 12) throw new Error("fondo con tono: " + bg);
    const r = contraste(bg, fg); if (r < 4.5) throw new Error("contraste " + r.toFixed(2));
    if (bg === color(toca, "background")) throw new Error("mismo fondo que Te toca");
  });
  await prueba("v732: cada chip recibe su clase por lo que dice (Te toca / te esperan -> toca; Esperando / Falta -> espera; resto sin clase)", async () => {
    const m = /const tonoChip=(.*?);\s*\/\/ v732/.exec(src); if (!m) throw new Error("no hay tonoChip");
    const f = new Function("return " + m[1])();
    const casos = [["Te toca a las 08:30", false, " toca"], ["te esperan 3", true, " toca"], ["Esperando a Claude — falta Cursor", false, " espera"],
      ["Esperando a Marta", true, " espera"], ["Falta Cursor", false, " espera"], ["Claude trabajando", false, ""], ["Nadie trabajando", false, ""], ["Se revisa hoy 8:30", false, ""]];
    const mal = casos.filter(([c, t, e]) => f(c, t) !== e); if (mal.length) throw new Error(JSON.stringify(mal));
    if (!/class="rv-est\$\{tonoChip\(d\.chip,d\.toca\)\}"/.test(src)) throw new Error("el chip no usa tonoChip");
  });
  await prueba("v732: nombre y chip alineados arriba en la placa (chips del mismo piso a la misma altura)", async () => {
    if (!/align-items:flex-start/.test(regla(".rv-placa"))) throw new Error(regla(".rv-placa"));
  });
};
