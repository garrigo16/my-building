// tetoca-contestado.js - v674 (26/11 22:32, tema «<persona> · inventario de URLs»: salía «1 te toca» aunque lo último del hilo era Coo
// «Programado: mañana 27/11 a las 08:00 … [lo hace: Coo — envío a <persona> por Charla mañana 08:00]»). Los «[te toca: …]» de Coo ya los
// había contestado Humano; el «te toca» venía del guardián: el encargo con fecha «mañana» no se leía como fecha (fechaEnTexto solo
// entendía «27/11» o «el lunes»), el tema quedaba «⚙️ … (se lo ha quedado Coo)», pasados 10 min sin señal se lo daba a Claude (solo
// lectura) y su «siguiente paso» («no hace falta que nadie haga nada») acababa en «Te toca revisarlo». Copia mínima del hilo real con
// textos anonimizados. Por analizar() de verdad y el invariante de DUENOS (server.js).
"use strict";
const S = require("../server.js"), D = S.DUENOS;

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v674: un «te toca» contestado o seguido de un encargo con fecha no cuenta");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const hilo = (ultimo) => {
    const R = m("19:40:00", "Humano", "*Hilo: Persona A · inventario de URLs*\nPersona A pide un inventario de URLs de integración. ¿Lo hacemos?");
    return [R,
      m("22:20:00", "Humano", "@Coo ok"),
      m("22:20:40", "Coo", "Recibido: Claude sube el inventario a su rama, sin PR.\n1. Cursor cruza la subida y te doy el resultado aquí.\n[lo hace: Claude — subir el inventario]"),
      m("22:29:30", "Coo", "Coo: Inventario subido (3/3). 1. Falta un apartado.\n[te toca: ¿Le mando el texto a Persona A?]"),
      m("22:29:55", "Humano", "@Coo respuesta: OK, adelante"),
      m("22:30:35", "Coo", "Coo: Corrijo: Persona A no está en Slack. 1. No envío nada hasta que confirmes.\n[te toca: ¿Se lo mando por Charla, en su DM?]"),
      m("22:31:48", "Humano", "@Coo ok"),
      m("22:32:06", "Humano", "@Coo mandaselo como a las 8 de la mañana porfavor programalo !"),
      m("22:32:32", "Coo", ultimo)];
  };
  const caso = (ultimo, hm = "22:45") => { const msgs = hilo(ultimo); setAhora(T(hm)); return S.analizar([{ ts: msgs[0].ts, msgs }], L0(), null, null, []); };
  // el guardián activo y Claude (solo lectura) ya dejó su siguiente paso: lo que pasó de verdad a las 22:43
  const ctx = (a, hm = "22:45") => ({ ahora: T(hm), guardianActivo: true, humanoActivo: true, despertados: { [D.claveDe(a.hilos[0])]: { fase: "paso", t: T("22:43"), ruta: "x/siguiente-paso.md" } } });
  const PROG = "Coo: Programado: mañana a las 08:00 Charla se lo envía a Persona A por su DM, con ese texto tal cual. 1. Lo doy por enviado solo con captura.\n[lo hace: Coo — envío a Persona A por Charla mañana 08:00]";

  await prueba("v674: lo último es Coo con el envío programado para «mañana 08:00»: espera a la fecha, sin «Te toca»", () => {
    const a = caso(PROG), h = a.hilos[0]; D.fijaDuenos(a, ctx(a));
    igual([h.estado, /^⏳/.test(h.motivo), h.dueno.tipo, h.caja === "toca", a.deTi.filter((d) => d.hilo === h.ts).length], ["espera_ia", true, "otro", false, 0], `motivo «${h.motivo}», causa «${h.dueno.causa || ""}»`);
  });
  await prueba("v674: «a las 8 de la mañana» no es una fecha: el encargo sin fecha sigue su camino de siempre", () => {
    const a = caso("Coo: Lo preparo.\n[lo hace: Coo — preparar el envío a las 8 de la mañana]"), h = a.hilos[0];
    igual([h.estado, /^⏳/.test(h.motivo)], ["espera_ia", false], `motivo «${h.motivo}»`);
  });
  await prueba("v674: «pasado mañana» también es fecha; y al día siguiente, «mañana» (dicho ayer) ya no es futuro", () => {
    const a = caso("Coo: Hecho.\n[lo hace: Coo — envío pasado mañana]"); igual(/^⏳/.test(a.hilos[0].motivo), true, `motivo «${a.hilos[0].motivo}»`);
    const msgs = hilo(PROG); setAhora(T("22:45") + 86400e3);
    const b = S.analizar([{ ts: msgs[0].ts, msgs }], L0(), null, null, []); igual(/\(para el/.test(b.hilos[0].motivo), false, `motivo «${b.hilos[0].motivo}»`);
  });
};
