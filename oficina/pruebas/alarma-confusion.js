// alarma-confusion.js - v783: «un humano confundido es una alarma para el coordinador, no para Humano». Caso: un compañero
// responde en un hilo de la oficina «WTF? XDDDD… diré que sí, porque no entiendo qué me dice la oficina» y nadie lo ve
// hasta que Humano lo lee. Ahora: en cuanto la oficina analiza el hilo, una línea «!! confusión HH:MM <persona> en «tema»: …» en
// escalados.log (la que lee el parte del jefe), una sola por mensaje aunque se vuelva a analizar. «ok, gracias» no salta; una IA o un
// bot que dice «fallo» tampoco. Nada en Slack. Datos inventados (en el día fijo de las pruebas).
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "confusion-")), LOG = path.join(DIR, "escalados.log");
const LOG0 = process.env.OFICINA_ESCALADOS_LOG;
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v783: confusión o fallo de un humano en un hilo → una alarma (una) para el coordinador en escalados.log; IAs y bots no");
  process.env.OFICINA_ESCALADOS_LOG = LOG;
  const { m } = C;
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "",
    traspasos: [], desdeAqui: T("08:00"), sfAuto: { no: {} }, ...x });
  const lineas = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean) : []);
  const ver = (hms, hs) => { setAhora(T(hms)); return S.analizar(hs, L0(), null, null, []); };
  const R = m("17:30:00", "Charla", "_Hilo: Recetas de la semana_\nOrdenar las recetas de la semana en la carpeta compartida.");
  const D = m("17:46:00", "Pablo", "WTF? XDDDD… diré que sí, porque no entiendo qué me dice la oficina");
  const hilo = [{ ts: R.ts, titulo: "Recetas de la semana", msgs: [R, D] }];

  await prueba("Pablo (humano) 17:46 «WTF? … no entiendo qué me dice la oficina»: una línea «!! confusión 17:46 Pablo en «tema»: …»", () => {
    ver("17:50", hilo);
    const ls = lineas();
    igual(ls.length, 1, "líneas del log: " + ls.join(" / "));
    igual(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \| confusión \| [\d.]+ \| el jefe \| !! confusión 17:46 Pablo en «Recetas de la semana»: WTF\? XDDDD… diré que sí, porque no entiendo qué me dice la oficina$/.test(ls[0] || ""), true, "línea: " + ls[0]);
  });
  await prueba("se vuelve a analizar (17:55 y 18:10): la alarma no se repite, sigue UNA línea", () => {
    ver("17:55", hilo); ver("18:10", hilo);
    igual(lineas().length, 1, "líneas del log: " + lineas().join(" / "));
  });
  await prueba("«ok, gracias» de un humano: no salta", () => {
    const R2 = m("16:00:00", "Charla", "_Hilo: Carpeta de fotos_\nOrdenar la carpeta de fotos."), O = m("17:47:00", "Pablo", "ok, gracias");
    ver("17:50", [{ ts: R2.ts, titulo: "Carpeta de fotos", msgs: [R2, O] }]);
    igual(lineas().length, 1, "líneas del log: " + lineas().join(" / "));
  });
  await prueba("una IA (Claude) o un bot (Sistema) que dice «fallo»: no salta", () => {
    const R3 = m("16:10:00", "Charla", "_Hilo: Copias de seguridad_\nRevisar las copias de seguridad."),
      I = m("17:40:00", "Claude", "Hay un fallo en la copia de las 17:00: la repito."), B = m("17:41:00", "Sistema", "fallo al subir la copia, otra vez ??");
    ver("17:50", [{ ts: R3.ts, titulo: "Copias de seguridad", msgs: [R3, I, B] }]);
    igual(lineas().length, 1, "líneas del log: " + lineas().join(" / "));
  });
  if (LOG0 === undefined) delete process.env.OFICINA_ESCALADOS_LOG; else process.env.OFICINA_ESCALADOS_LOG = LOG0;
  fs.rmSync(DIR, { recursive: true, force: true });
};
