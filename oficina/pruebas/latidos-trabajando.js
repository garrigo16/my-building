// latidos-trabajando.js - v681: cualquier Claude marca «trabajo en el tema X» con herramientas/trabajando.js (una línea en el hilo
// fijo «🫀 Latidos de las IAs»); con un latido de menos de 60 min la sala sale en «Trabajando» con quién y qué. Datos inventados.
"use strict";
const S = require("../server.js");
const TR = require("../../herramientas/trabajando.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v681: latidos de trabajo (herramientas/trabajando.js) → la sala sale en «Trabajando» con quién y qué");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], delegados: {} });
  const R = m("09:00:00", "Humano", "*Hilo: Proyecto Uno · integración de ejemplo*\n🎯 Objetivo: análisis del plan B");
  const tema = { ts: R.ts, msgs: [R] };
  const lat = (msgs) => ({ ts: msgs[0].ts, msgs });
  const RL = m("08:00:00", "Claude", "🫀 Latidos de las IAs (no contestar: los escribe herramientas/trabajando.js)");
  const linea = (hms, que, fin) => m(hms, "Claude", TR.linea(R.ts, "Claude (casa)", que, fin));
  const ver = (hilos, hora = "10:40") => { setAhora(T(hora)); return S.analizar(hilos, L0(), null, null, []); };
  const de = (a) => a.hilos.find((h) => h.ts === R.ts);

  await prueba("v681: sin latido, el tema recién abierto no sale en «Trabajando» (como antes)", () => {
    const h = de(ver([tema]));
    igual(h.caja === "trabajando", false, "caja");
  });

  await prueba("v681: con un latido de hace 5 min, «Trabajando» con quién y qué, sin despertar a nadie ni «Te toca»", () => {
    const a = ver([tema, lat([RL, linea("10:35:00", "análisis del plan B, entrega 10:00")])]), h = de(a);
    igual([h.caja, h.estado, h.despertar.length, h.pideOk], ["trabajando", "pausa", 0, null], "caja, estado, despertar y pregunta");
    casa(h.motivo, /^⚙️ Claude \(casa\) trabajando: análisis del plan B, entrega 10:00 \(latido 10:35\)/, "motivo");
    casa(h.cajaPor, /Claude \(casa\)/, "cajaPor dice quién");
    igual(a.deTi.filter((d) => d.hilo === R.ts).length, 0, "ni tarjeta en «Te toca»");
  });

  await prueba("v682b: el reparto de dueños (DUENOS.fijaDuenos) no devuelve a «Esperando» una sala con latido vivo", () => {
    const a = ver([tema, lat([RL, linea("10:35:00", "análisis del plan B")])]);
    S.DUENOS.fijaDuenos(a, { ahora: T("10:40"), guardianActivo: true, despertados: {}, humanoActivo: true, juanjoActivo: true });
    igual(de(a).caja, "trabajando", "caja tras fijaDuenos");
  });

  await prueba("v681: el hilo de latidos no es un tema", () => {
    igual(ver([tema, lat([RL, linea("10:35:00", "x")])]).hilos.some((h) => h.ts === RL.ts), false, "fuera de la lista");
  });

  await prueba("v681: el latido caduca solo: con más de 60 min, la sala vuelve a lo que diga el hilo", () => {
    igual(de(ver([tema, lat([RL, linea("09:30:00", "análisis")])])).caja === "trabajando", false, "caducado a las 10:40");
  });

  await prueba("v681: «--fin» (línea FIN) deja de marcarla en el acto", () => {
    igual(de(ver([tema, lat([RL, linea("10:30:00", "análisis"), linea("10:38:00", "", true)])])).caja === "trabajando", false, "tras FIN");
  });

  await prueba("v681: el último latido manda (qué hace ahora)", () => {
    casa(de(ver([tema, lat([RL, linea("10:20:00", "leer el plan"), linea("10:36:00", "escribir el análisis")])])).motivo, /escribir el análisis \(latido 10:36\)/, "motivo");
  });

  await prueba("v681: si después del latido una IA pregunta a la persona, gana la pregunta («Te toca»)", () => {
    const P = m("10:39:00", "Claude", "Análisis listo. [te toca: ¿lo presento así?]");
    igual(de(ver([{ ts: R.ts, msgs: [R, P] }, lat([RL, linea("10:35:00", "análisis")])])).caja, "toca", "caja");
  });

  await prueba("v681: trabajando.js: la línea y su lectura van y vuelven (y con FIN)", () => {
    igual(TR.lee(TR.linea("1795000009.000009", "Claude (otro equipo)", "juntar temas | paso 2")), { hilo: "1795000009.000009", quien: "Claude (otro equipo)", que: "juntar temas / paso 2", fin: false }, "latido");
    igual(TR.lee(TR.linea("1795000009.000009", "Claude (otro equipo)", "", true)).fin, true, "fin");
    igual(TR.lee("hola"), null, "otra cosa");
  });

  await prueba("v681: trabajando.js elige el tema por ts o por un trozo único del título", () => {
    const hs = [{ ts: "1795000001.000001", titulo: "Pruebas del ejemplo", estado: "toca" }, { ts: "1795000002.000002", titulo: "Proyecto Dos · subidas", estado: "toca" },
      { ts: "1795000003.000003", titulo: "Proyecto Dos viejo", estado: "cerrado" }];
    igual(TR.eligeTema("1795000002.000002", hs), { ts: "1795000002.000002" }, "por ts");
    igual(TR.eligeTema("pruebas", hs), { ts: "1795000001.000001", titulo: "Pruebas del ejemplo" }, "por título");
    igual(TR.eligeTema("proyecto dos", hs).ts, "1795000002.000002", "los cerrados no cuentan");
    casa(TR.eligeTema("o", hs).error, /varios/, "ambiguo");
    casa(TR.eligeTema("nada", hs).error, /ningún/, "sin tema");
  });
};
