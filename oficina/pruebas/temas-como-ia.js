// temas-como-ia.js - v685: un tema que abre una IA nunca sale con el nombre de la persona (herramientas/crear-tema.js). Sin Slack.
// Datos inventados.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual, casa }) => {
  console.log("v685: los temas que abre una IA se publican como la IA, nunca con la cuenta de la persona");
  const CT = require("../../herramientas/crear-tema.js");
  await prueba("v685: el texto dice que lo abrió una IA y mantiene el título que lee la oficina", () => {
    const t = CT.texto({ titulo: "Ana · revisión del proveedor de correo", objetivo: "resumen para las 12:00", quien: "Claude (portátil)", persona: "Humano" });
    casa(t, /^\*Hilo: Ana · revisión del proveedor de correo\*/, "título");
    casa(t, /🎯 Objetivo: resumen para las 12:00/, "objetivo");
    casa(t, /🤖 Tema abierto por Claude \(portátil\) \(una IA, no Humano\)/, "firma de IA");
  });
  await prueba("v685: el token sale SOLO de SLACK_BOT_TOKEN; sin él no hay token (nunca el de la persona)", () => {
    const leidos = [], leer = (f) => { leidos.push(path.basename(f)); return f.endsWith("canal-slack.env") ? "SLACK_BOT_TOKEN=xoxb-prueba\nSLACK_USER_TOKEN=xoxp-persona" : "SLACK_USER_TOKEN=xoxp-persona"; };
    igual(CT.tokenIA(leer, "/casa"), "xoxb-prueba", "el del bot");
    igual(leidos.includes("oficina-slack.env"), false, "ni abre el fichero de la persona");
    igual(CT.tokenIA(() => "SLACK_USER_TOKEN=xoxp-persona", "/casa"), "", "sin bot, vacío (no publica)");
  });
  await prueba("v685: el canal sale de la configuración (SLACK_CANAL_ID o config), no va escrito en el código", () => {
    igual(CT.canal({ SLACK_CANAL_ID: "CPRUEBA0001" }), "CPRUEBA0001", "del entorno");
    igual(CT.canal({}, { slack: { canalId: "CCANAL00001" } }), "CCANAL00001", "de config");
    const src = fs.readFileSync(path.join(__dirname, "..", "..", "herramientas", "crear-tema.js"), "utf8").replace(/^\/\/.*$/gm, "");
    igual(/["']C[0-9A-Z]{8,}["']/.test(src), false, "sin ID de canal en el código");
  });
  await prueba("v685: crear-tema.js no lee nunca SLACK_USER_TOKEN ni oficina-slack.env", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "..", "herramientas", "crear-tema.js"), "utf8").replace(/^\/\/.*$/gm, "");
    igual(/SLACK_USER_TOKEN|oficina-slack\.env/.test(src), false, "en el código (sin comentarios)");
  });
};
