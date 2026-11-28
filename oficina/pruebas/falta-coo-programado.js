// falta-coo-programado.js - v671 (26/11, Humano: la sala «Marta · te ha escrito por DM» enseñaba «Esperando a la fecha» y en el sillón «falta Coo»,
// pero Coo YA había contestado y dejó un envío programado para el 27/11 a las 08:00). Regla: si la IA ya contestó y hay un envío/fecha
// programado (motivo «⏳ ...»), no sale la silla vacía «falta X»: se ve como programado, esperando la fecha. El caso legítimo (IA avisada que
// aún no ha contestado, p. ej. «🔁 en el canal git ... falta Coo») sigue con su «falta Coo».
// Antes: rojo (falta ["Coo"] con el tema programado). Después: verde. Datos inventados; se lee refugioVivo.lectura (lo que pinta el sillón).
"use strict";
const { conNavegador, buscaNav } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
const T = Real.now() - 6e4;
const base = (ts, extra) => ({ ts, titulo: "Asunto inventado " + ts, tema: "Asunto inventado " + ts, proyecto: "Pruebas", url: "", estado: "espera_ia", caja: "esperando", espera: ["Coo"], enMarcha: [], trabajan: [], sinSenal: [], avisados: [], terminaron: [], esperaA: null, despertar: [], asuntoJ: [], cruzado: [], git: [], opciones: [], participan: ["Coo"], msgs: [], n: 1, desde: T, temaDesde: T, creado: T, tSlack: T, sf: {}, dueno: {}, ...extra });
function estado() {
  const t = Real.now();
  const hilos = [
    base("671.1", { motivo: "⏳ Coo — envío a Persona 27/11 08:00 vía Charla (para el 27/11)", ult: { quien: "Coo", t, texto: "Coo: Programado para mañana 27/11 a las 08:00" } }),
    base("671.2", { motivo: "🔁 en el canal git: Claude → Coo · falta Coo (bloque 3)", ult: { quien: "Claude", t, texto: "Claude: le toca a Coo" } }),
  base("671.3", { estado: "humano", caja: "toca", espera: [], motivo: "", cruzado: [], ult: { quien: "Claude", t, texto: "hola" } }),
    base("671.4", { estado: "marcha", caja: "trabajando", espera: [], motivo: "", enMarcha: ["Claude"], trabajan: [{ ia: "Claude", desde: T }], ult: { quien: "Claude", t, texto: "hola" } }),
    ...[5, 6, 7].map((i) => base("671." + i, { estado: "parado", caja: "trabajando", espera: [], motivo: "", cruzado: [], ult: { quien: "Claude", t, texto: "hola" } })),
  ];
  return { listo: true, t, hilos, monis: ["Claude", "Cursor", "Coo"].map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}
module.exports = async ({ prueba, igual }) => {
  console.log("v671: con la IA ya contestada y un envío programado no sale «falta X» en el sillón");
  if (!buscaNav()) { console.log("  ⚠ sin navegador: no se comprueba «falta X»"); return; }
  await conNavegador("falta-coo", estado, async ({ ev, abre }) => {
    await prueba("v671: tema programado (⏳, Coo ya contestó): sin «falta Coo»", async () => {
      await abre(1920, 1080, 1, false, true);
      igual(await ev("refugioVivo.lectura(J.hilos.filter(h=>h.ts==='671.1')).falta"), [], "tema programado: sin silla vacía");
    });
    await prueba("v671: IA avisada que no ha contestado: sigue «falta Coo»", async () => {
      igual(await ev("refugioVivo.lectura(J.hilos.filter(h=>h.ts==='671.2')).falta"), ["Coo"], "caso legítimo");
    });
  });
};
module.exports.estadoPrueba = estado;
