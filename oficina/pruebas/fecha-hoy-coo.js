// fecha-hoy-coo.js - v676 (27/11 00:05, «Marta · valor de RecordType y paso por IC»): Coo dejó el 26/11 a las 18:48
// «[lo hace: Coo — envío a Marta 27/11 08:00 vía Charla]». Pasada la medianoche la fecha ya era HOY y el lector solo aceptaba fechas
// FUTURAS (fe.f > hoy): el tema salía «parado: ⚙️ … sin movimiento desde las 19:48: mete presión a Coo» y el sillón «falta Coo».
// Regla: el mismo día, un encargo con hora que aún no ha llegado sigue «⏳ hoy toca … (a las 08:00)»; pasada la hora, como antes.
// Copia mínima ANONIMIZADA del hilo real (persona y textos cambiados). Solo se mira el estado: nada se lanza ni se envía.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, setAhora }) => {
  console.log("v676: un encargo «27/11 08:00» el mismo 27/11 antes de las 08:00 espera a la hora (⏳), sin «mete presión»");
  const F = global.FechaReal || Date;
  const T = (dia, hms) => new F(`2026-11-${dia}T${hms.length === 5 ? hms + ":00" : hms}`).getTime();
  const ts = (dia, hms) => (T(dia, hms) / 1000).toFixed(6);
  const m = (dia, hms, quien, texto) => ({ ts: ts(dia, hms), quien, texto, menc: [] });
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const hilo = () => [
    m("26", "13:35:57", "Charla", "Hilo: Persona X · valor de un campo y paso por IC\n🎯 Objetivo: Añadir un valor a un campo y pasarlo por IC cuando termine el despliegue.\n📥 Origen: Chat · Persona X\nPersona X pide añadir un valor y pasarlo por IC. Queda pendiente avisarla."),
    m("26", "18:51:52", "Humano", "@Coo preguntarle si al final se hizo y si aún se requiere que pase por ic?"),
    m("26", "18:52:21", "Coo", "Coo: Texto para Persona X por su DM de Chat: 1. «Hola, ¿al final se hizo? ¿Sigue haciendo falta pasarlo por IC?» [te toca: ¿OK a enviar ese texto tal cual?]"),
    m("26", "19:16:54", "Humano", "@Coo respuesta: mandalo esto mañana a primera hora a las 8:00 porfa vale?"),
    m("26", "19:48:04", "Coo", "Coo: Programado: mañana 27/11 a las 08:00 Charla se lo envía a Persona X por Chat, tal cual. 1. Lo doy por enviado solo con captura del chat; si no, «sin verificar». [lo hace: Coo — envío a Persona X 27/11 08:00 vía Charla]")];
  const mira = (dia, hms) => { setAhora(T(dia, hms)); const msgs = hilo(); const a = S.analizar([{ ts: msgs[0].ts, msgs }], L0(), null, null, []); return { a, h: a.hilos[0] }; };
  const delHilo = (a, h) => (a.relanzar || []).filter((r) => r.hilo === h.ts);

  await prueba("v676: el 27/11 a las 00:05 (fecha = hoy, hora aún por llegar) el tema espera a las 08:00: ⏳, sin «parado» ni «mete presión»", () => {
    const { a, h } = mira("27", "00:05");
    igual([h.estado, /^⏳/.test(h.motivo), /mete presión/.test(h.motivo), /08:00/.test(h.motivo), delHilo(a, h).length], ["espera_ia", true, false, true, 0], `estado ${h.estado}, motivo «${h.motivo}»`);
  });
  await prueba("v676: también a las 07:30 del mismo día", () => {
    const { h } = mira("27", "07:30");
    igual([h.estado, /^⏳/.test(h.motivo)], ["espera_ia", true], `estado ${h.estado}, motivo «${h.motivo}»`);
  });
  await prueba("v676: el día antes (26/11 23:00) sigue el ⏳ «para el 27/11» de v559", () => {
    const { h } = mira("26", "23:00");
    igual([h.estado, /^⏳/.test(h.motivo), /27\/11/.test(h.motivo)], ["espera_ia", true, true], `estado ${h.estado}, motivo «${h.motivo}»`);
  });
  await prueba("v676: pasada la hora (27/11 09:30) ya no es ⏳: si nadie lo hizo, se ve", () => {
    const { h } = mira("27", "09:30");
    igual(/^⏳/.test(h.motivo), false, `estado ${h.estado}, motivo «${h.motivo}»`);
  });
};
