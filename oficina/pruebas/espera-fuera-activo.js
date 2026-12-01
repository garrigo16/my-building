// espera-fuera-activo.js - v594: con Humano activo fuera de horario, una espera sin despertar llega al guardián en vez de irse a «Te toca»
// con una causa engañosa o de enseñar «a las 08:05». La oficina solo clasifica: no lanza a nadie por esto. Textos inventados.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("../server.js"), D = S.DUENOS;

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v594: espera fuera de horario con Humano activo");
  const { m } = C;
  const L0 = (o = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], ...o });
  const hilo = (hm) => [m("06:30:00", "Claude", "*Hilo: Asunto inventado de prueba*"), m(`${hm}:00`, "Coo", "Va para Claude.\n[lo hace: Claude — repasar el asunto inventado]")];
  const mira = (msgs, hm, L = {}, ctx = {}) => {
    setAhora(T(hm));
    const a = S.analizar([{ ts: msgs[0].ts, msgs }], L0({ desdeAqui: T("19:03"), ...L }), null, null, []), h = a.hilos[0];
    const lista = D.fijaDuenos(a, { ahora: T(hm), guardianActivo: true, despertados: {}, humanoActivo: !!L.humanoActivo, ...ctx });
    return { a, h, lista, lanzaria: (a.relanzar || []).filter((r) => r.proceso || parseFloat(r.ts) * 1000 > T("19:03")) };
  };

  await prueba("v594: activo a las 22:00, espera anterior al arranque: va al guardián, sin lanzar nada ni decir 08:05", () => {
    const x = mira(hilo("17:39"), "22:00", { humanoActivo: true });
    igual([x.h.esperaPerdida, x.h.despertando, x.h.caja, x.h.dueno.tipo, x.h.dueno.pendiente, x.lista.length, x.lanzaria.length], [true, false, "esperando", "ia", true, 1, 0], "señal al guardián");
    igual(/08:05/.test(x.h.cajaPor), false, "no promete las 08:05");
  });
  await prueba("v594: activo, una espera de hace más de 30 min no sale como «el guardián no lo ha recogido»", () => {
    const x = mira(hilo("17:39"), "22:00", { humanoActivo: true });
    igual(x.h.estado === "humano" || x.h.dueno.tipo === "humano", false, "no va a Te toca");
    igual(/no lo ha recogido/.test(`${x.h.cajaPor} ${x.h.dueno.causa || ""}`), false, "sin la causa engañosa");
  });
  await prueba("v594: activo, con más de 12 h pasa a Humano con la causa (el límite del guardián sigue)", () => {
    const t = T("22:00") - 13 * 3600e3, h = { ts: "3.3", titulo: "Asunto inventado", estado: "parado", caja: "esperando", espera: ["Claude"], enMarcha: [], esperaPerdida: true, esperaFuera: true, ult: { t, quien: "Coo", texto: "x" }, desde: t };
    const lista = D.fijaDuenos({ hilos: [h], deTi: [] }, { ahora: T("22:00"), guardianActivo: true, despertados: {}, humanoActivo: true });
    igual([h.dueno.tipo, lista.length], ["humano", 0], "a Humano"); igual(/fuera de horario y ya tiene más de 12 h/.test(h.dueno.causa), true, "con la causa");
  });
  await prueba("v594: sin actividad de noche sigue igual: nadie despierta y se revisa a las 08:05", () => {
    const x = mira(hilo("17:39"), "22:00");
    igual([x.h.esperaPerdida, x.h.despertando, x.lista.length, x.lanzaria.length, x.h.dueno.tipo], [false, false, 0, 0, "otro"], "en reposo");
    igual(/mañana 8:30/.test(x.h.cajaPor), true, "dice cuándo (v715: el inicio de horario-laboral.js, no las 08:05)");
  });
  await prueba("v594: en horario no cambia: lo de este turno lo sigue despertando la oficina", () => {
    const x = mira(hilo("19:10"), "19:33", { humanoActivo: true });
    igual([x.h.despertando, x.h.esperaPerdida, x.lista.length], [true, false, 0], "como siempre");
  });
  await prueba("v594: un tema retenido no llega al guardián ni con Humano activo", () => {
    const msgs = hilo("17:39"), x = mira(msgs, "22:00", { humanoActivo: true, retenidos: new Map([[msgs[0].ts, { motivo: "motivo inventado", t: T("19:20") }]]) });
    igual([x.h.esperaPerdida, x.lista.length, x.lanzaria.length], [false, 0, 0], "retenido");
  });
  await prueba("v594: la vuelta de la oficina le pasa a analizar la misma señal que usan guardián y vigía", () => {
    igual(/L\.humanoActivo = vigilanciaAhora\((LOGS, Date\.now\(\), true)?\)\.causa === "humano-activo"/.test(fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8")), true, "cableado (v628: la misma señal, sin bloquear)");
  });
};
