// comprobacion-coo-conjunta.js - v767: Coo juntó la respuesta conjunta («(3/3) … según Cursor»)
// sin cuerpo de Claude/Cursor en el hilo; la alerta «⚠ comprobación sin llegar: falta Claude y Cursor» seguía saliendo. Un mensaje de Coo
// que cruza las partes cuenta como conjunta dada; una propuesta sin cruce (v703) no. Sin Slack ni red.
"use strict";
const path = require("path");
const ENC = require(path.join(__dirname, "..", "..", "herramientas", "encargo-abierto.js"));
const MIN = 60e3, T0 = Date.UTC(2026, 11, 1, 11, 0, 0);   // 12:00 Madrid
const at = (hhmm) => { const [h, mi] = hhmm.split(":").map(Number); return T0 + ((h - 12) * 60 + mi) * MIN; };
const m = (hhmm, quien, texto, o = {}) => ({ quien, t: at(hhmm), texto, ...o });
const hilo = (ms) => { const u = ms[ms.length - 1];
  return { ts: "1796125184.097589", titulo: "Tema de prueba", estado: "humano", espera: [], motivo: "Coo pide OK", msgs: ms, git: [], ult: { quien: u.quien, t: u.t, texto: u.texto }, desde: u.t }; };
const aviso = m("12:45", "Humano", "🤖 Oficina: Claude y Cursor están en ello, respuesta conjunta hacia las 13:04 [lo hace: Coo — juntar la respuesta]", { ofi: true });

module.exports = async ({ prueba, igual }) => {
  console.log("v767: una respuesta de Coo que cruza las partes da la conjunta por dada");
  await prueba("v767 (1) caso: Coo 12:47 «(3/3) … Según Cursor», OK 14:04, Coo 14:24 [te toca]: sin «comprobación sin llegar»", () => {
    const h = hilo([aviso,
      m("12:47", "Coo", "Sí, hace falta revisarlo (3/3). Según Cursor el cambio es pequeño."),
      m("14:04", "Humano", "ok"),
      m("14:24", "Coo", "Hecho lo anterior.\n[te toca: ¿Se lo envío a X tal cual?]")]);
    igual(ENC.comprobacionPendiente(h, { ahora: at("14:30") }), null, "nada pendiente");
  });
  await prueba("v767 (2) sin cruce, una propuesta de Coo sigue sin contar (v703)", () => {
    const h = hilo([aviso, m("12:47", "Coo", "Propuesta: lo hacemos así.\n[te toca: ¿OK?]")]);
    const c = ENC.comprobacionPendiente(h, { ahora: at("14:30") });
    igual([!!c, c && c.vencida], [true, true], "pendiente y vencida");
  });
};
