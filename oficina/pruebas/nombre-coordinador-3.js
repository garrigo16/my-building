// nombre-coordinador-3.js - v707 (fase 3): con el coordinador llamado «Nexo» los textos visibles lo dicen:
// /api/estado lleva coordinador:"Nexo" (para index.html), «Coo no ha contestado» sale como «Nexo no ha contestado» y
// `ids-slack.js --sh` exporta COORDINADOR_NOMBRE (para los .sh). Sin config, todo «Coo». Sin Slack ni red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas"), SRV = path.join(__dirname, "..", "server.js");
const CO = require(path.join(HERR, "coordinador.js"));

function conConfig(cfg, f) {
  const ant = process.env.EDIFICIO_CONFIG;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nombre-coord3-")), fi = path.join(dir, "config.local.json");
  if (cfg) fs.writeFileSync(fi, JSON.stringify(cfg));
  process.env.EDIFICIO_CONFIG = cfg ? fi : "ninguno";
  if (CO.reset) CO.reset();
  try { return f(fi); } finally {
    if (ant === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = ant;
    if (CO.reset) CO.reset();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
}
const NEXO = { coordinador: { nombre: "Nexo" } };
const fuente = () => fs.readFileSync(SRV, "utf8");
const sh = () => { try { return cp.execFileSync(process.execPath, [path.join(HERR, "ids-slack.js"), "--sh"], { windowsHide: true, env: process.env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { return ""; } };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v707: nombre del coordinador configurable (fase 3: textos visibles, /api/estado y .sh)");

  await prueba("a) el estado que da /api/estado lleva «coordinador» con el nombre configurado", () => {
    igual(/coordinador:\s*COORDV\.nombre\(\)/.test(fuente()), true, "campo coordinador en el estado");
    igual(conConfig(NEXO, () => CO.nombre()), "Nexo", "con config: Nexo");
  });
  await prueba("b) «Coo no ha contestado» se enseña con el nombre configurado", () => {
    igual(/texto:\s*COORDV\.visible\("Coo no ha contestado"\)/.test(fuente()), true, "pasa por visible()");
    igual(conConfig(NEXO, () => CO.visible("Coo no ha contestado")), "Nexo no ha contestado", "dice Nexo");
  });
  await prueba("c) `ids-slack.js --sh` exporta COORDINADOR_NOMBRE", () => {
    casa(conConfig(NEXO, () => sh()), /export COORDINADOR_NOMBRE='Nexo'/, "con Nexo");
    casa(conConfig(null, () => sh()), /export COORDINADOR_NOMBRE='Coo'/, "sin config: Coo");
  });
  await prueba("d) sin config, todo «Coo»", () => conConfig(null, () => {
    igual(CO.nombre(), "Coo", "nombre Coo");
    igual(CO.visible("Coo no ha contestado"), "Coo no ha contestado", "texto igual");
  }));
};
