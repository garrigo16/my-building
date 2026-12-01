// sin-notificar-humano.js - v762: cero notificaciones de IAs en el Slack del humano.
// Lo que la oficina publica por su cuenta (temas, Jira, relevo automático) va con el BOT: con la cuenta de Humano Slack le suscribe al
// hilo y cada respuesta de IA le notifica. Ningún texto de la oficina ni instrucción de IA menciona <@Humano>. /api/enviar (lo que él
// escribe) sigue con su cuenta. Lee el código fuente (OFICINA_SRC_DIR permite pasar otra copia, p. ej. la de main, para el «antes»).
"use strict";
const fs = require("fs"), path = require("path");
const RAIZ = process.env.OFICINA_SRC_DIR || path.join(__dirname, "..", "..");
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
const trozo = (s, desde, n = 4000) => { const i = s.indexOf(desde); return i < 0 ? "" : s.slice(i, i + n); };
module.exports = async ({ prueba, igual }) => {
  console.log("la oficina no notifica a Humano con mensajes de IAs");
  const S = lee("oficina/server.js");
  await prueba("crearTema publica siempre con el bot y lo dice («🤖 Oficina: tema de Humano»)", async () => {
    const c = trozo(S, "function crearTema(", 6000);
    igual(/const tok = cfg\(\)\.SLACK_BOT_TOKEN;/.test(c), true, "token del bot");
    igual(/tokenHumano\(\)/.test(c), false, "sin token de Humano");
    igual(/🤖 Oficina: tema de Humano/.test(c), true, "prefijo de la oficina");
  });
  await prueba("Jira y el relevo automático publican con el bot", async () => {
    const j = trozo(S, "for (const n of nuevos.slice(0, 5))", 1500), r = trozo(S, "publica: async ({ titulo, detalle, viejo })", 800);
    igual([/tokenHumano\(\)/.test(j), /SLACK_BOT_TOKEN/.test(j)], [false, true], "Jira");
    igual([/tokenHumano\(\)/.test(r), /SLACK_BOT_TOKEN/.test(r)], [false, true], "relevo automático");
  });
  await prueba("ningún texto saliente menciona <@Humano>", async () => {
    igual(/📋 <@\$\{HUMANO\}>/.test(S), false, "llevar al hilo (v500) sin mención");
    const sh = lee("herramientas/atender-slack.sh") + lee("herramientas/avisar-coo.sh");
    igual(/No menciones a Humano con @/.test(lee("herramientas/atender-slack.sh")), true, "instrucción en atender-slack.sh");
    igual(/No menciones a Humano con @/.test(lee("herramientas/avisar-coo.sh")), true, "instrucción en avisar-coo.sh");
    igual(/<@UHUMANO0001>/.test(sh), false, "los prompts no llevan su id");
  });
  await prueba("/api/enviar (lo que escribe Humano) sigue con su cuenta", async () => {
    const e = trozo(S, "const texto = require(path.join(__dirname, \"..\", \"herramientas\", \"regla-ok.js\")).okDeCambialo(escrito)", 1200);
    igual(/const tok = tokenHumano\(\);/.test(e), true, "su token");
  });
};
