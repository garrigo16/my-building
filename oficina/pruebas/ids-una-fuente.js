// ids-una-fuente.js - los IDs de Slack se pedían en canal-slack.env y en config.local.json y podían quedar distintos. Ahora hay
// una sola fuente: config.local.json manda; el .env solo vale como respaldo si falta la clave (con aviso).
// Valores de prueba (U0TEST…), sin red y sin tocar ninguna configuración real.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("P1.5: IDs de Slack, una sola fuente (config.local.json manda, canal-slack.env respaldo)");
  const { aplicaIds } = require(path.join(HERR, "ids-slack.js"));
  const conf = (obj) => ({ env: { EDIFICIO_CONFIG: "x.json" }, leer: () => JSON.stringify(obj) });

  await prueba("P1.5-a: valores distintos en .env y config.local.json: vale config.local.json y se avisa", () => {
    const o = { SLACK_HUMANO_ID: "U0TEST1" };
    const av = aplicaIds(o, conf({ persona: { slackId: "U0TEST2" } }));
    igual(o.SLACK_HUMANO_ID, "U0TEST2", "manda config.local.json");
    igual(av.length, 1, "un aviso de diferencia");
  });
  await prueba("P1.5-b: falta la clave en config.local.json: respaldo del .env, con aviso", () => {
    const o = { SLACK_HUMANO_ID: "U0TEST1", SLACK_COO_ID: "U0TEST3" };
    const av = aplicaIds(o, conf({ persona: { slackId: "U0TEST1" } }));
    igual(o.SLACK_COO_ID, "U0TEST3", "el .env sigue valiendo");
    igual(av.length, 1, "aviso del respaldo");
  });
  await prueba("P1.5-c: instalación sin «slack» ni «persona» en config.local.json: todo como antes", () => {
    const o = { SLACK_HUMANO_ID: "U0TEST1" };
    const av = aplicaIds(o, conf({ actualizar: "manual" }));
    igual(o.SLACK_HUMANO_ID, "U0TEST1", "sin cambios"); igual(av.length, 0, "sin avisos");
  });
  await prueba("P1.5-d: los scripts .sh reciben el ID de config.local.json (ids-slack.js --sh)", () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "ids-"));
    try {
      const f = path.join(T, "config.local.json"); fs.writeFileSync(f, JSON.stringify({ persona: { slackId: "U0TEST2" } }));
      const r = spawnSync("node", [path.join(HERR, "ids-slack.js"), "--sh"], { windowsHide: true, encoding: "utf8", env: { ...process.env, EDIFICIO_CONFIG: f, SLACK_HUMANO_ID: "U0TEST1" } });
      igual(/export SLACK_HUMANO_ID='U0TEST2'/.test(r.stdout || ""), true, "exporta el de config.local.json");
    } finally { fs.rmSync(T, { recursive: true, force: true }); }
  });
};
