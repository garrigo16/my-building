// servidor-final.js - v715. Lo que ve Humano sigue al estado real:
//   2) fuera de horario la revisión nunca es anterior al inicio de horario-laboral.js: «Se revisa mañana 8:30», no «a las 08:05»;
//   3) un proceso largo vivo de procesos-largos.json (OFICINA_PROCESOS_LARGOS; < 2 h y pct < 100) que casa con el tema es su dueño:
//      «Refresco UAT en curso: 56 % (hace 4 min)», fuera de «Te toca»; viejo, ausente o al 100 % no se inventa nada;
//   4) el título «X · …» de un tema que espera a X (preguntado por otro) pasa a «X · esperando su respuesta por DM».
// Textos inventados. Sin Slack ni red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js"), D = S.DUENOS;
const MIN = 60e3;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v715: revisión fuera de horario, procesos largos y título de la espera");
  const LUN_22 = new Date(2026, 10, 30, 22, 0, 0).getTime(), VIE_22 = new Date(2026, 10, 27, 22, 0, 0).getTime(), MAR_11 = new Date(2026, 11, 1, 11, 0, 0).getTime();
  const parado = (o = {}) => { const t = LUN_22 - 4 * 3600e3; return { ts: "7.15", titulo: "Asunto inventado", estado: "parado", caja: "esperando", espera: ["Claude"], enMarcha: [], ult: { t, quien: "Coo", texto: "x" }, desde: t, ...o }; };
  const fija = (h, ahora, extra = {}) => { const a = { hilos: [h], deTi: [{ hilo: h.ts }] }; const lista = D.fijaDuenos(a, { ahora, guardianActivo: true, despertados: {}, humanoActivo: false, ...extra }); return { a, h, lista }; };

  await prueba("v715 2) lunes 22:00 sin nadie: «Se revisa mañana 8:30» (el horario abre a las 8:30), nunca «a las 08:05»", () => {
    const { h } = fija(parado(), LUN_22);
    igual([h.dueno.tipo, h.dueno.etiqueta], ["otro", "Se revisa mañana 8:30"], "etiqueta");
    casa(h.dueno.texto, /se revisa mañana 8:30$/, "texto"); igual(/08:05/.test(`${h.dueno.etiqueta} ${h.dueno.texto} ${h.dueno.quien}`), false, "sin 08:05");
  });
  await prueba("v715 2) viernes 22:00: «Se revisa el lunes 8:30»", () => {
    const { h } = fija(parado({ ult: { t: VIE_22 - 3600e3, quien: "Coo", texto: "x" }, desde: VIE_22 - 3600e3 }), VIE_22);
    igual(h.dueno.etiqueta, "Se revisa el lunes 8:30", "etiqueta");
  });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v715-")), F = path.join(tmp, "procesos-largos.json"), antes = process.env.OFICINA_PROCESOS_LARGOS;
  const conFichero = (lista, fn) => { if (lista === null) { try { fs.unlinkSync(F); } catch (e) {} } else fs.writeFileSync(F, JSON.stringify(lista)); process.env.OFICINA_PROCESOS_LARGOS = F; try { return fn(); } finally { if (antes === undefined) delete process.env.OFICINA_PROCESOS_LARGOS; else process.env.OFICINA_PROCESOS_LARGOS = antes; } };
  const uat = () => parado({ ts: "7.16", titulo: "UAT · refresco del sandbox", estado: "humano", caja: "toca", teToca: true, espera: [], ult: { t: MAR_11 - 30 * MIN, quien: "Coo", texto: "x" }, desde: MAR_11 - 30 * MIN });
  const proc = (o = {}) => ({ patron: "\\bUAT\\b", nombre: "Refresco UAT", pct: 56, t: MAR_11 - 4 * MIN, id: "uat-1", ...o });
  try {
    await prueba("v715 3) procesos-largos.json fresco (hace 4 min, 56 %) que casa con el tema UAT: «Refresco UAT en curso: 56 % (hace 4 min)», fuera de Te toca", () => {
      conFichero([proc()], () => {
        const { h, a } = fija(uat(), MAR_11);
        igual([h.dueno.etiqueta, h.estado, h.caja, !!h.teToca, a.deTi.length], ["Refresco UAT en curso: 56 % (hace 4 min)", "espera_otro", "esperando", false, 0], "espera al proceso");
        igual([h.esperaA.proceso, h.esperaA.id], ["Refresco UAT", "uat-1"], "esperaA");
      });
    });
    await prueba("v725 3) el patrón se busca solo en título/tema, no en el proyecto: «Marta · valor de RecordType…» (proyecto «UAT y releases») no cambia de dueño; «UAT del proyecto» sí", () => {
      conFichero([proc()], () => {
        const marta = uat(); marta.titulo = "Marta · valor de RecordType y paso por IC"; marta.proyecto = "UAT y releases";
        const r = fija(marta, MAR_11);
        igual([/en curso/.test(`${r.h.dueno.etiqueta || ""} ${r.h.motivo || ""}`), !!(r.h.esperaA && r.h.esperaA.proceso), r.h.estado, r.h.dueno.proceso || false], [false, false, "humano", false], "Marta no es del refresco");
        const otro = uat(); otro.titulo = "UAT del proyecto"; otro.proyecto = "Otro";
        const s = fija(otro, MAR_11);
        igual([s.h.dueno.proceso, s.h.estado], [true, "espera_otro"], "UAT del proyecto sí");
      });
    });
    await prueba("v715 3) viejo (> 2 h), ausente o al 100 %: no sale nada inventado", () => {
      for (const [q, lista] of [["viejo", [proc({ t: MAR_11 - 2 * 3600e3 - MIN })]], ["ausente", null], ["100 %", [proc({ pct: 100 })]], ["otro tema", [proc({ patron: "\\bQA\\b" })]]]) conFichero(lista, () => {
        const { h } = fija(uat(), MAR_11);
        igual([/en curso/.test(`${h.dueno.etiqueta || ""} ${h.motivo || ""}`), !!(h.esperaA && h.esperaA.proceso)], [false, false], q);
      });
    });
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }

  await prueba("v715 4) «Persona A · ¿le escribo por DM…?» que ahora espera a Persona A (preguntó Coo): «Persona A · esperando su respuesta por DM»", () => {
    const t = MAR_11 - 20 * MIN;
    const h = parado({ ts: "7.17", titulo: "Persona A · ¿le escribo por DM lo del informe?", estado: "espera_otro", caja: "esperando", espera: [], esperaA: { quien: "Persona A", de: "Coo", t }, ult: { t, quien: "Coo", texto: "Le he preguntado a Persona A por DM" }, desde: t });
    fija(h, MAR_11);
    igual([h.titulo, h.tituloOriginal], ["Persona A · esperando su respuesta por DM", "Persona A · ¿le escribo por DM lo del informe?"], "título");
  });
  await prueba("v715 4) si la pregunta la hizo la propia persona, el título no cambia", () => {
    const t = MAR_11 - 20 * MIN;
    const h = parado({ ts: "7.18", titulo: "Persona A · informe", estado: "espera_otro", caja: "esperando", espera: [], esperaA: { quien: "Persona A", de: "Persona A", t }, ult: { t, quien: "Persona A", texto: "x" }, desde: t });
    fija(h, MAR_11);
    igual(h.titulo, "Persona A · informe", "igual");
  });
};
