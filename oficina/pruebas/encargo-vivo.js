// encargo-vivo.js - v630: Coo pidió el OK para mandar un texto a una persona ([te toca: …]); Humano pidió mirar antes un historial;
// Coo contestó «… 1. Charla saca el historial… no sale nada sin tu OK. [lo hace: Charla — sacar el historial]». La oficina seguía
// en «te toca a ti». Regla: si el último aviso vivo es un encargo a una IA, NO te toca hasta que vuelva el resultado o alguien
// pida tu OK con un [te toca: …] posterior. Caso inventado.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, distinto, C, T, setAhora }) => {
  console.log("v630: un encargo vivo a una IA ([lo hace: Charla…]) no es «te toca»");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const TIT = "Nora · te ha escrito por DM";
  const R = m("13:50:00", "Gus", `_Hilo: ${TIT}_\nNora te ha escrito por DM.`);
  const ver = (hms, ...msgs) => { setAhora(T(hms)); return S.analizar([{ ts: R.ts, msgs: [R, ...msgs] }], L0(), null, null, []).hilos[0]; };
  const M1 = m("14:09:33", "Coo", "@Humano ¿Doy el OK a mandarle esto a Nora por su DM de Chat?\n> Nora, he mirado CASO-1234: …\n1. Claude no encuentra …\n2. Datos de PROD según Claude, …\n[te toca: ¿OK a enviar a Nora ese texto literal?]", { menc: ["Humano"] });
  const M2 = m("15:23:14", "Humano", "@Coo sobre esto coo, puedes mirar el historial con lucía... porque es respecto a unos scripts que ejecute yo , y le pase algunos que no funcionaban... es sobre ese tema creo.... asi le das mas contexto a cursor y claude", { menc: ["Coo"] });
  const M3 = m("15:23:57", "Coo", "Coo: Busco en el chat con Nora lo de los scripts antes de tocar el texto para ella. 1. Charla saca el historial del DM con Nora sobre los scripts que ejecutaste y le pasaste, con capturas. Solo lectura. 2. Con eso dejo el contexto a Claude y Cursor en el canal git, sin datos personales. 3. El texto de las 14:09 para Nora queda en pausa. Te lo traigo reescrito y no sale nada sin tu OK. [lo hace: Charla — historial del DM con Nora sobre los scripts]");

  await prueba("Nora 15:25: [te toca] → Humano pide → Coo «[lo hace: Charla — …]»: trabajando con Charla, no «te toca»", () => {
    const h = ver("15:25", M1, M2, M3);
    distinto(h.estado, "humano", "estado (motivo: " + h.motivo + ")"); distinto(h.caja, "toca", "caja"); igual(h.pideOk, null, "sin pideOk");
    igual(/Charla/.test(h.motivo || ""), true, "el motivo nombra a Charla: " + h.motivo);
  });
  await prueba("…a los 30 min sigue siendo de Charla (en Grok): ni «te toca», ni «parado: despiértala», ni relanzo desde aquí", () => {
    setAhora(T("15:55")); const a = S.analizar([{ ts: R.ts, msgs: [R, M1, M2, M3] }], L0(), null, null, []), h = a.hilos[0];
    distinto(h.estado, "humano", "estado"); distinto(h.estado, "parado", "estado (motivo: " + h.motivo + ")");
    igual(a.relanzar.filter((r) => r.ia === "Charla").length, 0, "relanzar");
  });
  await prueba("…y después «[lo hace: Cursor y Claude — …]» también es encargo vivo", () => {
    const h = ver("15:40", M1, M2, M3, m("15:35:00", "Coo", "Coo: Charla ya trajo el historial. Se lo paso a Cursor y Claude para el texto. [lo hace: Cursor y Claude — reescribir el texto para Nora con el historial]"));
    distinto(h.estado, "humano", "estado (motivo: " + h.motivo + ")"); distinto(h.caja, "toca", "caja");
  });
  await prueba("lo contrario: un [te toca] POSTERIOR al [lo hace] sí te toca", () => {
    const h = ver("15:50", M1, M2, M3, m("15:45:00", "Coo", "Coo: Texto reescrito con el historial de Charla.\n💬 Para Nora por Chat:\nNora, he mirado los scripts…\n[te toca: ¿OK a enviar a Nora este texto?]"));
    igual([h.estado, h.caja], ["humano", "toca"], "te toca");
  });
  await prueba("lo contrario: una pregunta real a Humano sin encargo sigue siendo te toca", () => {
    const h = ver("14:15", M1);
    igual([h.estado, h.caja], ["humano", "toca"], "te toca");
  });
};
