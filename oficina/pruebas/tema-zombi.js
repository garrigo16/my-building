// tema-zombi.js - un tema que Humano quita no vuelve a «Te toca» por un aviso que solo agradece. Antes seguía ahí porque (1) el
// servidor solo cerraba lo «resuelto», no lo «quitado» (marcaHumano:"quitado" con caja:"toca"), (2) un aviso de Charla «X ha
// contestado… Gracias. No pide nada más.» contaba como mensaje nuevo de persona, y (3) un 📌 fijado de más de 36 h no se iba aunque
// Humano lo hubiera cerrado. Caso inventado.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  const { m } = C;
  const L0 = (o) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], sfAuto: { no: {}, apagado: false }, ...(o || {}) });
  const TIT = "Marta · TCK-394, pedidos de prueba y una duda sobre el envío por lotes";
  const R = m("09:00:00", "Charla", `Hilo: ${TIT}\nObjetivo: validar TCK-394 en QA\nOrigen: Chat · Marta\nMarta pregunta por el envío por lotes.`);
  const COO = m("12:37:00", "Coo", "Coo: Recordatorio a Marta enviado por Chat (12:35), sin duplicado.");
  const GRACIAS = m("13:06:00", "Charla", "💬 Charla: Marta ha contestado al recordatorio de TCK-394 hacia las 12:51: «Perfecto, ya está, ¡gracias!». No pide nada más.");
  const PIDE = m("17:30:00", "Charla", "💬 Charla: Marta ha escrito: «¿Puedes mirar por qué falla el pedido 1234 en QA?»");
  const ver = (hms, msgs, L, extra) => { setAhora(T(hms)); return S.analizar([{ ts: R.ts, msgs: [R, COO, ...msgs], ...(extra || {}) }], L0(L), null, null, []).hilos; };
  const quitado = (hms) => ({ apuntes: { quitados: { [TIT]: { t: T(hms), caja: "cerrado" } } } });

  console.log("tema zombi: lo que Humano quita o resuelve no vuelve por un aviso que solo agradece");
  await prueba("Marta: sin marca de Humano el aviso de Charla sigue siendo un «te ha escrito» (no se toca lo demás)", () => {
    const h = ver("17:45", [GRACIAS])[0];
    igual([h.caja, h.estado], ["toca", "humano"], "sin marca: toca, como antes");
  });
  await prueba("Marta: quitado a las 17:25 (después del aviso de las 13:06) → CERRADO en el servidor, no «toca»", () => {
    const h = ver("17:45", [GRACIAS], quitado("17:25"))[0];
    igual([h.marcaHumano, h.caja, h.estado, h.pideOk, h.opciones], ["quitado", "cerrado", "cerrado", null, []], "quitado = cerrado también aquí");
  });
  await prueba("Marta: quitado a las 12:40 y el aviso «Gracias… No pide nada más» llega a las 13:06 → NO lo reabre", () => {
    const h = ver("17:45", [GRACIAS], quitado("12:40"))[0];
    igual([h.marcaHumano, h.caja, h.estado], ["quitado", "cerrado", "cerrado"], "el agradecimiento no reabre");
  });
  await prueba("Marta: resuelto a las 12:40 y llega ese mismo aviso → tampoco lo reabre", () => {
    const h = ver("17:45", [GRACIAS], { apuntes: { cerrados: { [TIT]: T("12:40") } } })[0];
    igual([h.marcaHumano, h.caja, h.estado], ["resuelto", "cerrado", "cerrado"], "resuelto sigue cerrado");
  });
  await prueba("Marta: quitado a las 12:40 y a las 17:30 Marta PIDE algo (traído por Charla) → vuelve a «Te toca»", () => {
    const h = ver("17:45", [GRACIAS, PIDE], quitado("12:40"))[0];
    igual([h.marcaHumano || "", h.caja, h.estado], ["", "toca", "humano"], "una persona que pide algo sí reabre");
  });
  await prueba("fijado >36 h: si Humano lo ha quitado se va; si solo está fijado, sigue a la vista (bug 14)", () => {
    const viejo = { viejo: true };
    const F = { fijados: [TIT] };
    const cierra = m("15:00:00", "Humano", "queda cerrado este tema");
    const solo = ver("17:45", [cierra], { apuntes: { ...F } }, viejo);
    const q = ver("17:45", [GRACIAS], { apuntes: { ...F, ...quitado("17:25").apuntes } }, viejo);
    const r = ver("17:45", [GRACIAS], { apuntes: { ...F, cerrados: { [TIT]: T("17:25") } } }, viejo);
    igual(q.length, 0, "fijado + quitado: fuera");
    igual(r.length, 0, "fijado + resuelto: fuera");
    igual(solo.length, 1, "fijado a secas (cerrado por su cuenta): sigue a la vista, como en el bug 14");
  });
};
