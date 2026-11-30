// coo-bot-propio.js - v704: Coo con bot y app PROPIOS. config.local.json → slack.cooBotId / cooAppId: lo que llega
// con ese bot_id o app_id es de Coo; sin configurar, todo como antes (Coo = cuenta de Humano vía app ajena). Valores de prueba, sin red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js");
const HUMANO = "UHUMANO0001", APP_OFI = process.env.OFICINA_APP_ID || "AOFICINA001";

module.exports = async ({ prueba, igual }) => {
  console.log("v704: Coo con bot propio (slack.cooBotId / cooAppId en config.local.json)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "coobot-")), antes = process.env.EDIFICIO_CONFIG;
  const usa = (slack) => { const f = path.join(T, "c" + Math.random().toString(36).slice(2) + ".json"); fs.writeFileSync(f, JSON.stringify(slack ? { slack } : { actualizar: "manual" })); process.env.EDIFICIO_CONFIG = f; };
  const BOT = { user: "U0TESTBOT", bot_id: "B0TESTCOO", app_id: "A0TESTCOO", text: "hola, soy Coo" };
  try {
    await prueba("v704-a: mensaje con el bot_id propio de Coo → Coo (y con su app_id)", () => {
      usa({ cooBotId: "B0TESTCOO" }); igual(S.quienDe(BOT), "Coo", "por bot_id");
      usa({ cooAppId: "A0TESTCOO" }); igual(S.quienDe({ ...BOT, bot_id: "B0OTRO" }), "Coo", "por app_id");
    });
    await prueba("v704-b: sin cooBotId configurado, como hoy (bot desconocido = Sistema; Humano vía app ajena = Coo)", () => {
      usa(null);
      igual(S.quienDe(BOT), "Sistema", "bot ajeno");
      igual(S.quienDe({ user: HUMANO, app_id: "A0AJENA", text: "x" }), "Coo", "regla vieja de respaldo");
    });
    await prueba("v704-c: lo de la oficina sigue siendo la oficina aunque haya bot de Coo", () => {
      usa({ cooBotId: "B0TESTCOO", cooAppId: "A0TESTCOO" });
      igual(S.quienDe({ user: HUMANO, app_id: APP_OFI, bot_id: "B0TESTCOO", text: "🤖 Oficina: aviso" }), "la oficina", "prefijo de la oficina");
    });
    await prueba("v704-d: Humano por la app de la oficina sigue siendo Humano", () => {
      usa({ cooBotId: "B0TESTCOO", cooAppId: "A0TESTCOO" });
      igual(S.quienDe({ user: HUMANO, app_id: APP_OFI, bot_id: "B0OFI", text: "vale" }), "Humano", "app oficina");
    });
  } finally {
    if (antes === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = antes;
    fs.rmSync(T, { recursive: true, force: true });
  }
};
