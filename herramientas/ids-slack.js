// ids-slack.js - los IDs de Slack (persona, Claude, Coo, Cursor, app de la oficina) se pedían dos veces, en canal-slack.env y en
// config.local.json, y podían quedar distintos. UNA sola fuente: config.local.json
//   persona.slackId, slack.ias.claude, slack.ias.coo, slack.ias.cursor, oficina.appId
// Manda sobre las variables de canal-slack.env (SLACK_HUMANO_ID, SLACK_CLAUDE_ID, SLACK_COO_ID, SLACK_CURSOR_ID, OFICINA_APP_ID),
// que siguen valiendo como respaldo SOLO si falta la clave en config.local.json (con aviso si el fichero tiene "slack" o "persona").
// Instalaciones sin esas claves (o sin fichero): todo como antes. Los IDs de ejemplo de config.js se ignoran.
// v704: slack.cooBotId / slack.cooAppId (opcionales) son el bot y la app PROPIOS de Coo; lo que llega con ese bot_id o app_id es
// de Coo (antes Coo solo publicaba con la cuenta de Humano vía una app ajena, regla que se queda de respaldo). En shell: COO_BOT_ID / COO_APP_ID.
// P2.7: los IDs de las apps compartidas (Claude, Coo, Cursor, appId) pueden ir en ids-compartidos.json y valen si faltan en los dos sitios.
// En la beta ese fichero solo trae marcadores de ejemplo (se ignoran): cada uno pone los suyos en config.local.json.
// Uso en shell: eval "$(node ids-slack.js --sh)".
"use strict";
const fs = require("fs"), path = require("path");
const MAPA = { "persona.slackId": "SLACK_HUMANO_ID", "slack.ias.claude": "SLACK_CLAUDE_ID", "slack.ias.coo": "SLACK_COO_ID", "slack.ias.cursor": "SLACK_CURSOR_ID", "oficina.appId": "OFICINA_APP_ID", "slack.cooBotId": "COO_BOT_ID", "slack.cooAppId": "COO_APP_ID" };
// v704: ¿lo publicó el bot propio de Coo? (c con COO_BOT_ID / COO_APP_ID, como sale de aplicaIds). Sin configurar: siempre false.
const esCooBot = (m, c) => !!(m && c && ((c.COO_BOT_ID && m.bot_id === c.COO_BOT_ID) || (c.COO_APP_ID && m.app_id === c.COO_APP_ID)));
const EJEMPLO = /^(UHUMANO0001|UCLAUDE0001|UCOO0000001|UCURSOR0001|AOFICINA001)$/;
const dame = (x, ruta) => ruta.split(".").reduce((a, k) => (a && typeof a === "object" ? a[k] : undefined), x);

// IDs de las apps compartidas (Claude, Coo, Cursor, app de la oficina): vienen en ids-compartidos.json (raíz del repo) y valen
// si ni config.local.json ni el .env los traen. El ID de la persona no va ahí.
function leeCompartidos(dir = __dirname, leer = (f) => fs.readFileSync(f, "utf8")) {
  const r = {};
  try {
    const x = JSON.parse(String(leer(path.join(dir, "..", "ids-compartidos.json"))).replace(/^﻿/, ""));
    for (const [k, v] of Object.entries(MAPA)) if (k !== "persona.slackId") { const val = String(dame(x, k) == null ? "" : dame(x, k)).trim(); if (val && !EJEMPLO.test(val)) r[v] = val; }
  } catch (e) {}
  return r;
}

function leeIds({ dir = __dirname, env = process.env, leer = (f) => fs.readFileSync(f, "utf8") } = {}) {
  const cand = env.EDIFICIO_CONFIG === "ninguno" ? [] : [env.EDIFICIO_CONFIG, path.join(dir, "..", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) {
    try {
      const x = JSON.parse(String(leer(f)).replace(/^﻿/, ""));
      if (!x || typeof x !== "object") continue;
      const hay = !!((x.slack && typeof x.slack === "object") || (x.persona && typeof x.persona === "object")), ids = {};
      for (const [k, v] of Object.entries(MAPA)) { const val = String(dame(x, k) == null ? "" : dame(x, k)).trim(); if (val && !EJEMPLO.test(val)) ids[v] = val; }
      return { ids, hay, fichero: f };
    } catch (e) {}
  }
  return { ids: {}, hay: false, fichero: "" };
}

// Mezcla sobre `o` (lo del .env): config.local.json manda; el .env solo vale si falta la clave. Devuelve los avisos.
function aplicaIds(o, opc = {}) {
  const { ids, hay } = leeIds(opc), avisos = [];
  for (const [k, v] of Object.entries(ids)) {
    if (o[k] && o[k] !== v) avisos.push(`${k} difiere entre canal-slack.env y config.local.json: vale config.local.json`);
    o[k] = v;
  }
  if (hay) for (const v of Object.values(MAPA)) if (o[v] && !ids[v]) avisos.push(`${v} solo está en canal-slack.env (respaldo): ponlo en config.local.json`);
  for (const [k, v] of Object.entries(leeCompartidos(opc.dir, opc.leerCompartidos))) if (!o[k]) o[k] = v;
  return avisos;
}

module.exports = { leeIds, leeCompartidos, aplicaIds, MAPA, esCooBot, EJEMPLO };

if (require.main === module && process.argv[2] === "--sh") {
  const q = (s) => "'" + String(s).replace(/'/g, "'\''") + "'";
  const o = {}; for (const k of Object.values(MAPA)) if (process.env[k]) o[k] = process.env[k];
  const { ids } = leeIds();
  for (const a of aplicaIds(o)) process.stderr.write("ids-slack: " + a + "\n");
  for (const [k, v] of Object.entries(ids)) process.stdout.write(`export ${k}=${q(v)}\n`);
  // compartidos (ids-compartidos.json): solo los que aplicaIds ha rellenado y no venían ya del entorno
  for (const [k, v] of Object.entries(leeCompartidos())) if (!ids[k] && o[k] === v && !process.env[k]) process.stdout.write(`export ${k}=${q(v)}\n`);
  // v707 (fase 3): el nombre del coordinador para los textos que publican los .sh («Coo» por defecto)
  let nc = "Coo"; try { nc = require("./coordinador.js").nombre(); } catch (e) {}
  process.stdout.write(`export COORDINADOR_NOMBRE=${q(nc)}\n`);
}
