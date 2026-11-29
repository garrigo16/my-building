// sin-users-read.js - P1.6 de Dani (punto 6): el token del bot no tiene users:read y users.list falla con missing_scope.
// Debe no caerse, usar los IDs de config.local.json (persona.slackId, slack.ias.*), no repetir la llamada y avisar UNA vez. Slack de mentira.
"use strict";
const P = require("../privados.js");

module.exports = async ({ prueba, igual }) => {
  console.log("P1.6: sin users:read (missing_scope) nada se rompe: se usa config.local.json");
  const cfgIds = { SLACK_HUMANO_ID: "U0TESTH", SLACK_COO_ID: "U0TESTC" };
  const mk = () => {
    const llamadas = [];
    const llama = async (met) => {
      llamadas.push(met);
      if (met === "users.list" || met === "users.info") { const e = new Error(met + ": missing_scope (falta el permiso users:read)"); e.slack = "missing_scope"; throw e; }
      if (met === "conversations.list") return { channels: [] };
      return { messages: [] };
    };
    return { llamadas, llama };
  };

  await prueba("P1.6-a: listaUsuarios con missing_scope devuelve los IDs de config.local.json, no lanza", async () => {
    const { llama } = mk(), avisos = [];
    const us = await P.listaUsuarios(llama, "x", { estado: { falloT: 0, avisado: false }, cfgIds, avisa: (m) => avisos.push(m) });
    igual(us.map((u) => u.id).sort(), ["U0TESTC", "U0TESTH"], "usuarios de config");
    igual(avisos.length, 1, "un aviso");
    igual(/falta users:read.*config\.local\.json/.test(avisos[0]), true, "texto del aviso");
  });
  await prueba("P1.6-b: el fallo se recuerda: vueltas siguientes sin llamar a users.list y sin repetir el aviso", async () => {
    const { llama, llamadas } = mk(), avisos = [], estado = { falloT: 0, avisado: false };
    for (let i = 0; i < 3; i++) await P.listaUsuarios(llama, "x", { estado, cfgIds, avisa: (m) => avisos.push(m), ahora: 1e12 + i * 1000 });
    igual(llamadas.filter((m) => m === "users.list").length, 1, "una sola llamada");
    igual(avisos.length, 1, "un solo aviso");
  });
  await prueba("P1.6-c: esperas() con missing_scope no se cae y devuelve vacío", async () => {
    const { llama } = mk(), mem = { usuarios: null, usuariosT: 0, imDe: null, imT: 0 };
    const o = await P.esperas([{ hilo: "H1", quien: "Victoria", desde: 1 }], { tokUser: "x", HUMANO: "U0TESTH", llama, mem, disco: () => ({}), lectura: { estado: { falloT: 0, avisado: false }, cfgIds, avisa: () => {} } });
    igual(o, {}, "sin resultados pero sin error");
  });
  await prueba("P1.6-d: con el permiso todo igual que antes (members de users.list, sin bots)", async () => {
    const llama = async () => ({ members: [{ id: "UVIC", real_name: "Victoria", name: "v" }, { id: "UB", is_bot: true }] });
    const us = await P.listaUsuarios(llama, "x", { estado: { falloT: 0, avisado: false }, cfgIds });
    igual(us.map((u) => u.id), ["UVIC"], "filtra bots");
  });
};
