// escalado-hora.js - v786: «Cursor parado en «Persona2 · espacio Integración CRM ERP…»:
// relanzado por la oficina a las Invalid Date y sigue sin bloque ni latido». Las líneas venían de la comprobación vencida de v774, que
// guarda desde = "comp:<hora>" (texto, no una hora). Ahora: la hora sale bien (HH:MM, en ms o en segundos) y, si no se sabe, no se
// inventa: sin «a las …». Nunca «Invalid Date». Sin Slack ni red; datos con alias.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "escalado-hora-")), LOG = path.join(DIR, "escalados.log");
const LOG0 = process.env.OFICINA_ESCALADOS_LOG;
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js"), D = S.DUENOS;
const MIN = 60e3, T0 = Date.UTC(2026, 11, 1, 15, 30, 0);   // 16:30 Madrid
const at = (hhmm) => { const [h, mi] = hhmm.split(":").map(Number); return T0 + ((h - 16) * 60 + mi - 30) * MIN; };
const hh = (t) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

module.exports = async ({ prueba, igual }) => {
  console.log("v786: en escalados.log la hora del relanzamiento sale bien o no sale (nunca «Invalid Date»)");
  process.env.OFICINA_ESCALADOS_LOG = LOG;
  const lineas = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean) : []);
  try {
    await prueba("caso real: comprobación de Cursor vencida (desde = «comp:<hora>»): sin «Invalid Date» y dice qué falta", () => {
      const TS = "1700000000.000072", TIT = "Persona2 · espacio Integración CRM ERP y reunión el jueves";
      const m = (hhmm, quien, texto, o = {}) => ({ quien, t: at(hhmm), texto, ...o });
      const ms = [m("16:30", "Humano", "@Coo @Claude @Cursor ¿preparamos el espacio de la integración CRM ERP?", { ofi: true }),
        m("16:36", "Humano", "🤖 Oficina: Claude y Cursor están en ello, respuesta conjunta hacia las 16:56 [lo hace: Coo — juntar la respuesta]", { ofi: true }),
        m("16:38", "Coo", "Les paso a Claude y Cursor que lo comprueben.\n[lo hace: Claude y Cursor — comprobar]"),
        m("16:48", "Coo", "Propuesta: crear el espacio y citar el jueves.\n[te toca: ¿OK a crear el espacio en el CRM?]")];
      const u = ms[ms.length - 1];
      const a = { hilos: [{ ts: TS, titulo: TIT, estado: "humano", espera: [], motivo: "", msgs: ms, git: [], ult: { quien: u.quien, t: u.t, texto: u.texto }, desde: u.t, sf: { por: ["«salesforce»"], modo: "decide" } }],
        deTi: [{ tipo: "hilo", hilo: TS, titulo: TIT, pideOk: { pregunta: "¿OK?" }, opciones: [{ l: "a", t: "OK" }] }] };
      D.fijaDuenos(a, { ahora: at("17:54"), guardianActivo: true, despertados: {}, humanoActivo: true });
      const l = lineas().filter((x) => x.includes(TS));
      igual(l.length, 1, "una línea: " + lineas().join(" / "));
      igual(/Invalid Date/.test(l[0]), false, "sin Invalid Date: " + l[0]);
      igual(/no ha llegado \(era para las 16:56\)/.test(l[0]), true, "dice qué falta y para cuándo era: " + l[0]);
    });
    await prueba("sin marca de relanzamiento: no se inventa la hora (sin «a las …»)", () => {
      if (typeof S.anotaEscalado !== "function") throw new Error("anotaEscalado no está a mano en las pruebas");
      for (const [ts, desde] of [["1.1", undefined], ["1.2", null], ["1.3", ""], ["1.4", "texto"], ["1.5", NaN]]) {
        S.anotaEscalado({ ts, titulo: "Tema " + ts, escalado: { ia: "Cursor", a: "el jefe", t: at("18:39"), desde, n: 1, tema: "Tema " + ts } });
        const l = lineas().find((x) => x.includes(`| ${ts} |`)) || "";
        igual([/Invalid Date/.test(l), / a las /.test(l), /Cursor parado en «Tema [\d.]+»: relanzado por la oficina y sigue sin bloque ni latido/.test(l)], [false, false, true], `desde=${String(desde)}: ${l}`);
      }
    });
    await prueba("marca en segundos, en ms o como texto numérico: la hora HH:MM correcta", () => {
      if (typeof S.anotaEscalado !== "function") throw new Error("anotaEscalado no está a mano en las pruebas");
      const t = at("18:21");
      for (const [ts, desde] of [["2.1", Math.floor(t / 1000)], ["2.2", t], ["2.3", String(t)], ["2.4", String(t / 1000)]]) {
        S.anotaEscalado({ ts, titulo: "Tema", escalado: { ia: "Claude", a: "coord-salesforce", t: at("18:39"), desde, n: 2, tema: "Tema" } });
        const l = lineas().find((x) => x.includes(`| ${ts} |`)) || "";
        igual([/Invalid Date/.test(l), l.includes(`relanzado por la oficina a las ${hh(t)} y sigue`)], [false, true], `desde=${desde}: ${l}`);
      }
    });
  } finally {
    if (LOG0 === undefined) delete process.env.OFICINA_ESCALADOS_LOG; else process.env.OFICINA_ESCALADOS_LOG = LOG0;
    fs.rmSync(DIR, { recursive: true, force: true });
  }
};
