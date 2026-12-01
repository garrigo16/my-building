// ok-tras-comprobar.js - v703: «Te toca» pedía OK al criterio Shop y al rebase con la respuesta conjunta
// prometida «hacia las 16:56» sin llegar). Con una comprobación pendiente (conjunta prometida o [lo hace: Claude/Cursor]) el OK sale sin
// botones: antes de la hora + 10 min el hilo espera a la IA; pasado eso, «⚠ comprobación sin llegar» sin botones. Sin Slack ni red.
"use strict";
const path = require("path");
const S = require(process.env.V661_SERVER || "../server.js"), D = S.DUENOS;
const ENC = require(path.join(__dirname, "..", "..", "herramientas", "encargo-abierto.js"));
const MIN = 60e3, T0 = Date.UTC(2026, 10, 30, 15, 30, 0);   // 16:30 Madrid
const at = (hhmm) => { const [h, mi] = hhmm.split(":").map(Number); return T0 + ((h - 16) * 60 + mi - 30) * MIN; };
const m = (hhmm, quien, texto, o = {}) => ({ quien, t: at(hhmm), texto, ...o });
const BDXN = "1796048000.417000", TITULO = "BDXN-417 · criterio Shop y rebase";
const msgs = () => [
  m("16:30", "Humano", "@Coo @Claude @Cursor ¿criterio Shop y rebase? ¿lo vemos?", { ofi: true }),
  m("16:36", "Humano", "🤖 Oficina: Claude y Cursor están en ello, respuesta conjunta hacia las 16:56 [lo hace: Coo — juntar la respuesta]", { ofi: true }),
  m("16:38", "Coo", "Les paso a Claude y Cursor que comprueben el criterio Shop y el rebase.\n[lo hace: Claude y Cursor — comprobar]"),
  m("16:45", "Coo", "Junto lo que traigan. [lo hace: Coo — juntar]"),
  m("16:48", "Coo", "Propuesta: criterio Shop por cuenta y rebase sobre main.\n[te toca: ¿OK al criterio Shop y al rebase?]"),
];
const hilo = (o = {}) => { const ms = o.msgs || msgs(), u = ms[ms.length - 1];
  return { ts: BDXN, titulo: TITULO, estado: "humano", espera: [], motivo: "Coo pide OK", msgs: ms, git: [], ult: { quien: u.quien, t: u.t, texto: u.texto }, desde: u.t, ...o }; };
const deTi = () => [{ tipo: "hilo", hilo: BDXN, titulo: TITULO, pideOk: { pregunta: "¿OK al criterio Shop y al rebase?" }, opciones: [{ l: "a", t: "OK" }] }];
const ctx = (hhmm, o = {}) => ({ ahora: at(hhmm), guardianActivo: true, despertados: {}, humanoActivo: true, ...o });
const corre = (hhmm, h = hilo(), o = {}) => { const a = { hilos: [h], deTi: deTi() }; D.fijaDuenos(a, ctx(hhmm, o)); return a; };

module.exports = async ({ prueba, igual }) => {
  console.log("v703: el OK con botones espera a la comprobación; «⚠ comprobación sin llegar» a la hora prometida + 10 min");

  await prueba("v703 (1) BDXN-417 a las 17:07 con las partes sin llegar: sin botón OK y con «⚠ comprobación sin llegar»", () => {
    const c = ENC.comprobacionPendiente(hilo(), { ahora: at("17:07") });
    igual([c && c.falta.sort(), c && c.hora, c && c.vencida], [["Claude", "Cursor"], at("16:56"), true], "pendiente y vencida (16:56 + 10 min)");
    const a = corre("17:07"), h = a.hilos[0];
    // (v774: que una IA no entregue su comprobación no es de Humano: sale de «Te toca» y se escala al coordinador, como v772)
    igual(a.deTi.length, 0, "fuera de «Te toca» (v774; antes, el aviso en «Te toca»)");
    igual([h.caja, h.pideOk || null], ["esperando", null], "sin botones ni OK");
    igual(/^⏫ La comprobación de (Claude y Cursor|Cursor y Claude) no ha llegado \(era para las 16:56\) · escalado al coordinador/.test(h.cajaPor || ""), true, "el aviso: " + h.cajaPor);
  });
  await prueba("v729 (1b) el aviso no repite el título del tema (el menú y las salas ya lo muestran al lado)", () => {
    const a = corre("17:07"), c = a.hilos[0].cajaPor || "";
    igual([c.includes("BDXN-417"), c.includes("criterio Shop")], [false, false], "sin título: " + c);
  });
  await prueba("v703 (2) a las 17:03 (pasada la hora pero dentro de los 10 min): sin botón OK y sin aviso; el hilo espera a la IA", () => {
    igual(ENC.comprobacionPendiente(hilo(), { ahora: at("17:03") }).vencida, false, "no vencida");
    igual(ENC.AVISO_COMPROBACION, 10 * MIN, "constante de 10 min");
    const a = corre("17:03");
    igual(a.deTi.length, 0, "fuera de «Te toca»");
    igual([a.hilos[0].estado, a.hilos[0].caja, /Esperando la comprobación de/.test(a.hilos[0].cajaPor)], ["espera_ia", "esperando", true], "espera a Claude y Cursor");
  });
  await prueba("v703 (3) llegada la respuesta conjunta (partes de Claude y Cursor y la conjunta de Coo): OK normal con botones", () => {
    const ms = msgs(); ms.splice(4, 0, m("16:52", "Claude", "Criterio Shop: por cuenta, con la regla de BDXN-417 aplicada en el trigger; el rebase sobre main no choca."),
      m("16:54", "Cursor", "Confirmo: el rebase sobre main pasa limpio y el criterio Shop por cuenta cuadra con los datos de QA."),
      m("16:55", "Coo", "Respuesta conjunta: criterio Shop por cuenta y rebase sobre main, cruzado 3/3."));
    const h = hilo({ msgs: ms, git: [{ id: "g1", t: at("16:51"), de: "Claude" }, { id: "g2", t: at("16:53"), de: "Cursor" }] });
    igual(ENC.comprobacionPendiente(h, { ahora: at("17:07") }), null, "nada pendiente");
    const a = corre("17:07", h), x = a.deTi[0];
    igual([a.deTi.length, x && x.opciones.length, !!(x && x.pideOk), /⚠/.test((x && x.texto) || "")], [1, 1, true, false], "OK con botones");
  });
  await prueba("v703 (4) hilo sin encargo de comprobación ni línea de conjunta: OK normal", () => {
    const ms = [m("16:30", "Humano", "@Coo ¿subimos el criterio Shop?", { ofi: true }), m("16:40", "Coo", "Está listo en QA.\n[te toca: ¿OK a subirlo?]")];
    const h = hilo({ msgs: ms });
    igual(ENC.comprobacionPendiente(h, { ahora: at("17:07") }), null, "sin comprobación");
    const a = corre("17:07", h);
    igual([a.deTi.length, a.deTi[0].opciones.length, !!a.deTi[0].pideOk], [1, 1, true], "OK intacto");
  });
  await prueba("v703 (5) el aviso sobrevive aunque el hilo siga con el encargo abierto a Coo (noTuyo de v661 no lo quita)", () => {
    const h = hilo({ msgs: msgs().slice(0, 4) }), a = corre("17:07", h);
    igual([h.dueno && h.dueno.quien, !!(h.dueno && h.dueno.encargo)], ["Coo", true], "encargo abierto a Coo");
    igual([a.deTi.length, /^⏫ La comprobación de .* no ha llegado/.test(h.cajaPor || "")], [0, true], "v774: escalado, no en «Te toca»");
  });
};
