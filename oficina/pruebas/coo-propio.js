// coo-propio.js - Coo propio por usuario (parte A): el repo ya no trae el ID del bot Coo compartido (ids-compartidos.json);
// cada uno pone el de su Coo en config.local.json (slack.ias.coo). Sin él, todo va como «sin Coo» (marcador UCOO0000001).
// salud.js avisa (sin mostrar valores): Coo apuntando al bot compartido, webhook de Grok sin ID de Coo, ID de Coo sin webhook.
// Valores de prueba U0TEST…, sin red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const RAIZ = path.join(__dirname, "..", ".."), HERR = path.join(RAIZ, "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("Coo propio por usuario: sin ID de Coo compartido y avisos de salud.js");
  const { aplicaIds, leeCompartidos } = require(path.join(HERR, "ids-slack.js"));
  const { avisosCoo, avisosEjemplo } = require(path.join(HERR, "salud.js")), COO_COMPARTIDO = "U0TESTCOMP";

  await prueba("coo-a: ids-compartidos.json no trae Coo (ni el ID del bot compartido); Claude y Cursor siguen", () => {
    const txt = fs.readFileSync(path.join(RAIZ, "ids-compartidos.json"), "utf8"), x = JSON.parse(txt);
    igual("coo" in ((x.slack || {}).ias || {}), false, "sin slack.ias.coo"); igual(/U0[0-9A-Z]{8,}/.test(txt), false, "sin IDs reales (solo marcadores)");
    const c = leeCompartidos(); igual([c.SLACK_CLAUDE_ID, c.SLACK_CURSOR_ID, c.SLACK_COO_ID], [undefined, undefined, undefined], "los marcadores se ignoran");
  });
  await prueba("coo-b: sin Coo configurado queda sin Coo; con slack.ias.coo en config.local.json vale el tuyo", () => {
    const o = {}; aplicaIds(o, { env: { EDIFICIO_CONFIG: "x.json" }, leer: () => JSON.stringify({ actualizar: "manual" }) });
    igual(o.SLACK_COO_ID, undefined, "sin Coo");
    const p = {}; aplicaIds(p, { env: { EDIFICIO_CONFIG: "x.json" }, leer: () => JSON.stringify({ slack: { ias: { coo: "U0TESTCOO" } } }) });
    igual(p.SLACK_COO_ID, "U0TESTCOO", "el de tu Coo");
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "coopropio-"));
    try {
      const f = path.join(T, "config.local.json"); fs.writeFileSync(f, JSON.stringify({ persona: { nombre: "X" } }));
      const env = { ...process.env, EDIFICIO_CONFIG: f, HOME: T, USERPROFILE: T }; delete env.SLACK_COO_ID;
      const r = spawnSync("node", [path.join(HERR, "ids-slack.js"), "--sh"], { windowsHide: true, encoding: "utf8", env });
      igual(/SLACK_COO_ID/.test(r.stdout || ""), false, "--sh no exporta Coo");
    } finally { fs.rmSync(T, { recursive: true, force: true }); }
  });
  await prueba("coo-c: salud.js avisa del bot compartido, del webhook sin ID y del ID sin webhook (sin mostrar valores)", () => {
    const a = avisosCoo({ cooId: COO_COMPARTIDO, webhook: true, compartido: COO_COMPARTIDO });
    igual(avisosCoo({ cooId: "U0TESTCOO", webhook: true, compartido: "" }).length, 0, "sin cooCompartido en la config: no hay compartido que avisar");
    igual(avisosEjemplo({ slack: { espacio: "https://tuempresa.slack.com", ias: { claude: "UCLAUDE0001", cursor: "UCURSOR0001" } }, salesforce: { orgProd: "PRODORG" }, jira: { sitio: "https://tuempresa.atlassian.net" } }).length, 4, "con los ejemplos: 4 avisos sin valores");
    igual(avisosEjemplo({ slack: { espacio: "https://x.slack.com", ias: { claude: "U0TEST1", cursor: "U0TEST2" } }, salesforce: { orgProd: "XPROD" }, jira: { sitio: "https://x.atlassian.net" } }).length, 0, "lo tuyo puesto: nada");
    igual(a.length, 1, "un aviso"); igual(/bot compartido de otra persona.*slack\.ias\.coo/.test(a[0].texto), true, "texto (a)");
    igual(a.some((x) => (x.texto + x.que).includes(COO_COMPARTIDO)), false, "no muestra el ID");
    igual(/webhook de Grok pero falta el ID/.test((avisosCoo({ cooId: "", webhook: true })[0] || {}).texto || ""), true, "(b) webhook sin ID");
    igual(/webhook de Grok pero falta el ID/.test((avisosCoo({ cooId: "UCOO0000001", webhook: true })[0] || {}).texto || ""), true, "(b) el de ejemplo cuenta como sin ID");
    const c = avisosCoo({ cooId: "U0TESTCOO", webhook: false });
    igual([c.length, /ID de Coo pero no webhook/.test((c[0] || {}).texto || ""), c[0].texto.includes("U0TESTCOO")], [1, true, false], "(c) ID sin webhook");
    igual([avisosCoo({ cooId: "U0TESTCOO", webhook: true }).length, avisosCoo({}).length], [0, 0], "bien configurado o sin Coo: nada");
  });
};
