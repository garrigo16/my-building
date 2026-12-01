// respuesta-solicitante.js - v778: un [hecho] en un tema que pidió OTRA persona no cierra sin
// respuesta: o consta («Mensaje enviado a Marta…») o queda en «Te toca» con «¿Le contesto a X?» y el borrador exacto. Nada se envía.
// Por analizar() de verdad; caso inventado.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v778: respuesta al solicitante antes de [hecho]");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const TIT = "Marta Gómez Ruiz · permiso «Usar cualquier auth de API» para el usuario de integración (desde el Chat de esta mañana)";
  const caso = ({ titulo = TIT, origen = "", extra = [] } = {}) => {
    const r = m("10:00:00", "Coo", `*Hilo: ${titulo}*\n${origen ? origen + "\n" : ""}🎯 Objetivo: dar el permiso «Usar cualquier auth de API» al usuario de integración`);
    const msgs = [r,
      m("10:05:00", "Coo", "Propongo asignar el permission set en QA y PRODORG. [te toca: ¿OK a asignarlo?]"),
      m("10:10:00", "Humano", "@Coo ok"),
      m("10:20:00", "Coo", "Aviso enviado a Pablo por DM para que lo revise."),
      m("10:30:00", "Coo", "Marta sigue esperando respuesta en Chat."),
      ...extra,
      m("11:00:00", "Claude", "Claude: asignado y comprobado en las dos orgs. [hecho: permission set asignado en QA y PRODORG]")];
    setAhora(T("11:05:00"));
    return S.analizar([{ ts: r.ts, msgs }], L0(), null, null, []).hilos[0];
  };

  await prueba("v778: [hecho] en tema pedido por Marta sin respuesta → no cierra, «¿Le contesto a…?» con borrador", () => {
    const h = caso();
    igual(h.estado !== "cerrado", true, "no cierra (estado " + h.estado + " · " + h.motivo + ")");
    igual(h.estado, "humano", "te toca");
    igual((h.pideOk || {}).pregunta, "¿Le contesto a Marta Gómez Ruiz?", "pregunta");
    casa((h.borradorSolicitante || {}).texto || "", /^Hola Marta, ya está: .*permission set/, "borrador exacto");
    igual(h.cerradoPor, undefined, "sin cerradoPor");
  });

  await prueba("v778: si consta «Mensaje enviado a Marta» el [hecho] cierra", () => {
    const h = caso({ extra: [m("10:50:00", "Coo", "💬 Mensaje enviado a Marta por Chat.")] });
    igual(h.estado, "cerrado", "cierra (" + h.motivo + ")");
    igual(h.borradorSolicitante, undefined, "sin borrador");
  });

  await prueba("v778: lo que vio Humano («Origen: Me he dado cuenta yo») cierra", () => {
    const h = caso({ origen: "📥 Origen: Me he dado cuenta yo" });
    igual(h.estado, "cerrado", "cierra (" + h.motivo + ")");
  });

  await prueba("v778: título que no es una persona («PRJX · Jira») cierra", () => {
    const h = caso({ titulo: "PRJX · Jira" });
    igual(h.estado, "cerrado", "cierra (" + h.motivo + ")");
  });
};
