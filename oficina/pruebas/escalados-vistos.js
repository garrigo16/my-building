// escalados-vistos.js - v799: en escalados.log los mismos escalados (comprobaciones de Cursor vencidas) salían otra vez en cada
// reinicio de la oficina: lo ya escalado solo se recordaba en memoria. Ahora se guarda en disco y tras un reinicio no se repite.
// El reinicio es otro proceso de node.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "escalados-vistos-")), LOG = path.join(DIR, "escalados.log");
const LOG0 = process.env.OFICINA_ESCALADOS_LOG;
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js");
const T0 = Date.UTC(2026, 11, 1, 18, 34, 59);
const CASOS = [["1796040430.342789", "PRJB-101 · flujo bloqueado", "comp:14:04"], ["1795536597.280859", "Persona1 · ofertas ganadas sin pedido", "comp:17:33"],
  ["1796133921.546949", "Persona2 · espacio de integración y reunión el jueves", "comp:17:17"], ["1795511321.673729", "Persona3 · renombrar y refrescar el entorno de pruebas", "comp:12:46"]];
const guion = `const S = require(${JSON.stringify(path.join(__dirname, "..", "server.js"))}); const C = ${JSON.stringify(CASOS)};
for (const [ts, tema, desde] of C) S.anotaEscalado({ ts, titulo: tema, escalado: { ia: "Cursor", a: "coord-proyecto", t: ${T0} + 600000, desde, n: 1, tema } });
process.exit(0);`;

module.exports = async ({ prueba, igual }) => {
  console.log("v799 #27: un escalado ya anotado no se repite tras reiniciar la oficina");
  process.env.OFICINA_ESCALADOS_LOG = LOG;
  const lineas = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean) : []);
  try {
    await prueba("los 4 escalados: una línea cada uno", () => {
      for (const [ts, tema, desde] of CASOS) S.anotaEscalado({ ts, titulo: tema, escalado: { ia: "Cursor", a: "coord-proyecto", t: T0, desde, n: 1, tema } });
      igual(lineas().length, 4, "líneas: " + lineas().length);
    });
    await prueba("dos reinicios (otro proceso de node, como tras una subida): siguen 4 líneas, sin repetir", () => {
      for (let i = 0; i < 2; i++) execFileSync(process.execPath, ["-e", guion], { env: { ...process.env, OFICINA_ESCALADOS_LOG: LOG }, windowsHide: true, stdio: "ignore", timeout: 60e3 });
      igual(lineas().length, 4, "líneas tras 2 reinicios: " + lineas().length);
    });
    await prueba("un atasco nuevo (otro desde) sí se anota", () => {
      S.anotaEscalado({ ts: CASOS[0][0], titulo: CASOS[0][1], escalado: { ia: "Cursor", a: "coord-proyecto", t: T0, desde: "comp:21:30", n: 1, tema: CASOS[0][1] } });
      igual(lineas().length, 5, "líneas: " + lineas().length);
    });
  } finally {
    if (LOG0 === undefined) delete process.env.OFICINA_ESCALADOS_LOG; else process.env.OFICINA_ESCALADOS_LOG = LOG0;
    fs.rmSync(DIR, { recursive: true, force: true });
  }
};
