// charla-gus-nexo.js - Charla y Gus también publican con el bot de Coo (Nexo), no solo con la cuenta de Humano: el prefijo
// «💬 Charla:» / «📧 Gus:» dice quién habla (quien() de server.js y quienSlack de lleva-hilo.js). Y «[lo hace: Charla|Gus — …]»
// despierta a Coo por el webhook igual que «[lo hace: Coo — …]» (escucha-slack.js). Valores de prueba, sin red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js");
const LH = require("../../herramientas/lleva-hilo.js");
const HUMANO = "UHUMANO0001", COO = "UCOO0000001";

module.exports = async ({ prueba, igual }) => {
  console.log("Charla y Gus por el bot de Coo (Nexo); [lo hace: Charla|Gus] despierta a Coo");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "charlagus-")), antes = process.env.EDIFICIO_CONFIG;
  const usa = (slack) => { const f = path.join(T, "c" + Math.random().toString(36).slice(2) + ".json"); fs.writeFileSync(f, JSON.stringify({ slack })); process.env.EDIFICIO_CONFIG = f; };
  const BOT = { user: "U0TESTBOT", bot_id: "B0TESTCOO", app_id: "A0TESTCOO" };
  try {
    await prueba("charla-gus-a: bot de Coo con «:speech_balloon: Charla:» → Charla; «:e-mail: Gus:» → Gus; sin prefijo → Coo", () => {
      usa({ cooBotId: "B0TESTCOO" });
      igual(S.quienDe({ ...BOT, text: ":speech_balloon: Charla: La persona A contestó: vale (Google Chat, 13:24)" }), "Charla", "Charla");
      igual(S.quienDe({ ...BOT, text: ":e-mail: Gus: La persona B contestó: recibido (correo, 09:10)" }), "Gus", "Gus :e-mail:");
      igual(S.quienDe({ ...BOT, text: "📧 Gus: La persona B contestó: recibido" }), "Gus", "Gus 📧");
      igual(S.quienDe({ ...BOT, text: "Encargo a Claude: algo" }), "Coo", "sin prefijo");
    });
    await prueba("charla-gus-b: la cuenta de Humano vía app sigue igual (Charla, Gus o Coo); Humano a mano sigue siendo Humano", () => {
      usa({});
      igual(S.quienDe({ user: HUMANO, app_id: "A0AJENA", text: "💬 Charla: X contestó: sí" }), "Charla", "Charla por Humano vía app");
      igual(S.quienDe({ user: HUMANO, app_id: "A0AJENA", text: ":e-mail: Gus: X contestó: sí" }), "Gus", "Gus por Humano vía app");
      igual(S.quienDe({ user: HUMANO, app_id: "A0AJENA", text: "hola" }), "Coo", "regla vieja");
    });
    await prueba("charla-gus-c: la escucha (quienSlack) reconoce a Charla y Gus por el usuario o el bot de Coo", () => {
      const c = { SLACK_HUMANO_ID: HUMANO, SLACK_COO_ID: COO, COO_BOT_ID: "B0TESTCOO" };
      igual(LH.quienSlack({ user: COO, bot_id: "B0OTRO", text: ":speech_balloon: Charla: X contestó: ok" }, c), "Charla", "usuario de Coo, Charla");
      igual(LH.quienSlack({ ...BOT, text: ":e-mail: Gus: X contestó: ok" }, c), "Gus", "bot de Coo, Gus");
      igual(LH.quienSlack({ user: COO, text: "encargo a Claude" }, c), "Coo", "usuario de Coo sin prefijo");
      igual(LH.quienSlack({ user: HUMANO, text: "💬 Charla: no soy Charla" }, c), "Humano", "Humano a mano no es Charla");
    });
    await prueba("charla-gus-d: [lo hace: Charla|Gus — …] despierta a Coo como [lo hace: Coo — …]; con [te toca] no", () => {
      const src = fs.readFileSync(path.join(__dirname, "..", "..", "herramientas", "escucha-slack.js"), "utf8");
      const fn = src.match(/function haceIA\(t, ia\) \{[\s\S]*?\r?\n\}/); igual(!!fn, true, "haceIA en la escucha");
      const haceIA = new Function("require", fn[0] + "; return haceIA;")((m) => require(path.join(__dirname, "..", "..", "herramientas", m)));
      const ia = (src.match(/const haceCoo = haceIA\(txtM, "([^"]+)"\)/) || [])[1]; igual(!!ia, true, "la escucha usa haceCoo");
      for (const x of ["Coo", "Charla", "Gus"]) igual(haceIA(`listo [lo hace: ${x} — traer la respuesta]`, ia), true, x);
      igual(haceIA("[lo hace: Claude — algo]", ia), false, "Claude no");
      igual(haceIA("[te toca: ¿OK?] [lo hace: Charla — enviar]", ia), false, "con te toca no");
      igual(/haceCoo && !vistos\.has\(`coo:/.test(src), true, "despierta por avisar-coo.sh");
    });
  } finally {
    if (antes === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = antes;
    fs.rmSync(T, { recursive: true, force: true });
  }
};
