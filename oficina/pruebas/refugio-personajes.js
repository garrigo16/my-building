// refugio-personajes.js - v606: el gesto lo manda el estado (solo teclea quien trabaja) y cada personaje sale siempre igual a partir de su nombre.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

function carga() {
  const window = {}, ctx = vm.createContext({ window, performance: { now: () => 0 }, innerWidth: 1200, document: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "public", "refugio-personajes.js"), "utf8"), ctx);
  return window.RefugioPersonajes;
}

module.exports = async ({ prueba, igual }) => {
  console.log("v606: personajes del Refugio");
  const R = carga(), ESTADOS = ["trabaja", "avisada", "arranca", "espera", "sinsenal", "libre", "camilla", "sale", undefined], POSES = ["walk", "stand", "sit", "bench", "wave"];
  const NOMBRES = ["Claude", "Cursor", "Coo", "Grok", "Charla", "Gus", "Marta", "Iker", "Noa", "Tomás"];

  await prueba("v606: solo teclea quien trabaja, en cualquier pose y personaje", async () => {
    for (const ia of NOMBRES) for (const est of ESTADOS) for (const pose of POSES) for (const habla of [false, true]) for (const enAsc of [false, true]) {
      const g = R.gestoDe(pose, { est, habla, enAsc }, R.figura(ia));
      igual(g === "teclea", pose === "sit" && est === "trabaja", `${ia} ${est} ${pose}`);
    }
  });

  await prueba("v606: avisada, despertando y en espera aguardan de pie mirando el reloj", async () => {
    for (const ia of NOMBRES) for (const est of ["avisada", "arranca", "espera", "sinsenal"]) igual(R.gestoDe("stand", { est }, R.figura(ia)), "reloj", `${ia} ${est}`);
  });

  await prueba("v606: cada IA tiene silueta propia", async () => {
    const ias = NOMBRES.slice(0, 6).map((n) => R.figura(n));
    igual(new Set(ias.map((f) => f.torso)).size, 6, "torsos");
    igual(new Set(ias.map((f) => f.peinado)).size, 6, "cabezas");
  });

  await prueba("v606: una persona sale igual siempre y el reparto es variado", async () => {
    const otra = carga(), campos = (f) => [f.L, f.bw, f.piel, f.pelo, f.top, f.torso, f.peinado, f.acc.join()].join("|");
    const gente = Array.from({ length: 60 }, (_, i) => "Persona " + i);
    for (const n of gente) igual(campos(R.figura(n)), campos(otra.figura(n)), n);
    for (const k of ["torso", "peinado", "piel", "top"]) { const v = new Set(gente.map((n) => R.figura(n)[k])); if (v.size < 5) throw new Error(`poca variedad en ${k}: ${v.size}`); }
  });
};
