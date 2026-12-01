// nombre-coordinador-5.js - v708: con el coordinador llamado «Atlas», server.js ENSEÑA Atlas
// (etiquetas del permiso, aviso de permiso, respuesta conjunta, «cuando Coo se lo pide», la placa de la oficina) y sus regex de
// decisión RECONOCEN «siguiente: Atlas», «@Atlas», «[lo hace: Atlas — …]», «Encargo a Atlas», «falta Atlas». Sin config, como hoy.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const HERR = path.join(__dirname, "..", "..", "herramientas"), SRV = path.join(__dirname, "..", "server.js");
const CO = require(path.join(HERR, "coordinador.js"));

function conConfig(cfg, f) {
  const ant = process.env.EDIFICIO_CONFIG;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nombre-coord5-")), fi = path.join(dir, "config.local.json");
  if (cfg) fs.writeFileSync(fi, JSON.stringify(cfg));
  process.env.EDIFICIO_CONFIG = cfg ? fi : "ninguno";
  if (CO.reset) CO.reset();
  try { return f(fi); } finally {
    if (ant === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = ant;
    if (CO.reset) CO.reset();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
}
const ATLAS = { coordinador: { nombre: "Atlas" } };
const src = fs.readFileSync(SRV, "utf8");
const tiene = (re) => re.test(src);
// las regex tal cual están en server.js
const SIG = /siguiente:?\s*[*_]*\s*(Claude|Cursor|Coo)\b|le toca a (Claude|Cursor|Coo)\b|(?:^|[\s(*_])@(claude|cursor|coo)\b/gi;
const sig = (t) => [...CO.aCoo(t).matchAll(SIG)].map((m) => (m[1] || m[2] || m[3]).toLowerCase());
const loHace = (v) => (CO.aCoo(v).match(/^(Claude|Cursor|Coo|Charla|Gus)\b/i) || [])[1];
const encargo = (l) => /^\s*(?:\d{1,2}[.)]\s*|[-•]\s*)?(?:#+\s*)?Encargos?\s+(?:a|para)\s+(?:Claude|Cursor|Coo|Grok|Criba)\b/i.test(CO.aCoo(l));
const falta = (t) => ((CO.aCoo(t).match(/falta (?:el CONFORME de )?(Claude|Cursor|Coo|Grok)/i)) || [])[1] || "";

module.exports = async ({ prueba, igual }) => {
  console.log("v707b: nombre del coordinador configurable (fase 3b B: textos y regex de server.js)");

  await prueba("a) los textos visibles de server.js pasan por COORDV", () => {
    igual(tiene(/etiqueta: COORDV\.visible\(pe\.grok \? "Mira si Coo contestó" : "Aprueba el permiso de Coo"\)/), true, "etiquetas del permiso");
    igual(tiene(/`\$\{COORDV\.visible\("Coo"\)\} \(Grok\) no ha contestado/), true, "aviso de permiso (Grok)");
    igual(tiene(/respuesta conjunta de \$\{COORDV\.visible\("Coo"\)\} hacia las/), true, "respuesta conjunta");
    igual(tiene(/solo envía cuando \$\{COORDV\.visible\("Coo"\)\} se lo pide/), true, "Charla/Gus");
    igual(tiene(/id: "coo", nombre: COORDV\.nombre\(\), rol/), true, "placa de la oficina");
    igual(conConfig(ATLAS, () => CO.visible("Mira si Coo contestó")), "Mira si Atlas contestó", "sale Atlas");
  });
  await prueba("b) las regex de decisión pasan el texto por COORDV.aCoo", () => {
    igual(tiene(/\[\.\.\.COORDV\.aCoo\(plano\)\.matchAll\(SIG\)\]/), true, "SIG");
    igual(tiene(/COORDV\.visible\(\(COORDV\.aCoo\(plano\)/), true, "sigFrase");
    igual(tiene(/@coo\\b\/i\.test\(COORDV\.aCoo\(ult\.texto/), true, "@coo del aviso Grok");
    igual(tiene(/COORDV\.aCoo\(ultB\.tit\)/), true, "falta Coo");
    igual(tiene(/COORDV\.aCoo\(m\.text \|\| ""\)\.matchAll/), true, "menciones de métricas");
    igual(tiene(/const va = COORDV\.aCoo\(v\)/), true, "lo hace");
    igual(tiene(/\.test\(COORDV\.aCoo\(l\)\)\) \{ dentro = true/), true, "Encargos a");
    igual(tiene(/COORDV\.aCoo\(x\)\.matchAll\(\/\\b\(Claude\|Cursor\|Coo\)/), true, "porEntregarDe");
  });
  await prueba("c) con «Atlas» se reconoce como Coo", () => conConfig(ATLAS, () => {
    igual(sig("Siguiente: Atlas junta la respuesta").join(","), "coo", "siguiente: Atlas");
    igual(sig("vale @Atlas adelante").join(","), "coo", "@Atlas");
    igual(loHace("Atlas — juntar la respuesta"), "Coo", "lo hace: Atlas");
    igual(encargo("3. Encargo a Atlas: revisar"), true, "Encargo a Atlas");
    igual(falta("CONFORME — falta Atlas"), "Coo", "falta Atlas");
    igual(sig("Siguiente: Coo junta").join(","), "coo", "Coo sigue valiendo");
  }));
  await prueba("d) sin config, todo como hoy", () => conConfig(null, () => {
    igual(CO.visible("respuesta conjunta de Coo"), "respuesta conjunta de Coo", "texto igual");
    igual(sig("Siguiente: Atlas junta").length, 0, "Atlas no es nadie");
    igual(loHace("Coo — juntar"), "Coo", "lo hace: Coo");
  }));
};
