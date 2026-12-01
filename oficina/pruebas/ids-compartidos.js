// ids-compartidos.js - P2.7: los IDs de las apps compartidas (Claude, Coo, Cursor, app de la oficina) vienen rellenos en el repo
// (ids-compartidos.json). Una instalación nueva sin IDs los tiene; lo que ponga config.local.json o el .env sigue mandando.
// El ID de la persona no está en el fichero. Valores de prueba U0TEST…, sin red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const RAIZ = path.join(__dirname, "..", ".."), HERR = path.join(RAIZ, "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("P2.7: IDs de bots compartidos ya rellenos en el repo");
  const { aplicaIds, leeCompartidos } = require(path.join(HERR, "ids-slack.js"));
  const vacia = { env: { EDIFICIO_CONFIG: "x.json" }, leer: () => JSON.stringify({ actualizar: "manual" }) };

  await prueba("P2.7-a: instalación nueva sin IDs: quedan los compartidos (Claude, Cursor, appId); Coo no (es de cada uno) y no el de la persona", () => {
    const o = {}; aplicaIds(o, vacia);
    for (const k of ["SLACK_CLAUDE_ID", "SLACK_CURSOR_ID", "OFICINA_APP_ID"]) igual(/^[UA][0-9A-Z]{8,}$/.test(o[k] || ""), true, k + " viene del repo");
    igual(o.SLACK_COO_ID, undefined, "el ID de Coo no viene del repo (Coo propio)");
    igual(o.SLACK_HUMANO_ID, undefined, "el ID de la persona no viene del repo");
    igual("persona" in JSON.parse(fs.readFileSync(path.join(RAIZ, "ids-compartidos.json"), "utf8")), false, "el fichero no tiene persona");
  });
  await prueba("P2.7-b: lo que ponga config.local.json o el .env manda sobre los compartidos", () => {
    const o = { SLACK_COO_ID: "U0TEST9" };
    aplicaIds(o, { env: { EDIFICIO_CONFIG: "x.json" }, leer: () => JSON.stringify({ slack: { ias: { claude: "U0TEST8" } } }) });
    igual(o.SLACK_CLAUDE_ID, "U0TEST8", "config.local.json"); igual(o.SLACK_COO_ID, "U0TEST9", "el .env");
  });
  await prueba("P2.7-c: sin el fichero de compartidos todo queda como antes (vacío)", () => {
    igual(Object.keys(leeCompartidos(RAIZ, () => { throw new Error("no hay"); })).length, 0, "sin fichero, sin IDs");
  });
  await prueba("P2.7-d: config.js y --sh dan los compartidos a una instalación nueva", () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "ids27-"));
    try {
      const f = path.join(T, "config.local.json"); fs.writeFileSync(f, JSON.stringify({ persona: { nombre: "X" } }));
      const env = { ...process.env, EDIFICIO_CONFIG: f, HOME: T, USERPROFILE: T };
      for (const k of ["SLACK_CLAUDE_ID", "SLACK_COO_ID", "SLACK_CURSOR_ID", "OFICINA_APP_ID"]) delete env[k];
      const r = spawnSync("node", [path.join(HERR, "ids-slack.js"), "--sh"], { windowsHide: true, encoding: "utf8", env });
      igual(/export SLACK_CLAUDE_ID='U/.test(r.stdout || ""), true, "--sh exporta Claude"); igual(/export OFICINA_APP_ID='A/.test(r.stdout || ""), true, "--sh exporta appId");
      const c = spawnSync("node", ["-e", "const c=require(process.argv[1]).config();console.log(JSON.stringify([c.slack.ias,c.oficina.appId]))", path.join(HERR, "config.js")], { windowsHide: true, encoding: "utf8", env });
      const [ias, app] = JSON.parse(c.stdout || "[{},\"\"]");
      igual(/^U0/.test(ias.claude || "") && /^U0/.test(ias.cursor || ""), true, "config() trae Claude y Cursor"); igual(ias.coo, "UCOO0000001", "Coo queda en el de ejemplo (sin Coo)"); igual(/^A0/.test(app || ""), true, "config() trae el appId");
    } finally { fs.rmSync(T, { recursive: true, force: true }); }
  });
};
