// nada-te-toca.js - v598 (captura del 23/11 a las 19:30): «Nada te toca» con 13 peticiones en «Lo que te piden»; y «OK enviado: Claude
// hace lo que propuso» aunque ese OK no abra escritura por no decir el entorno (v589c). Lo carga correr.js.
"use strict";
const S = require("../server.js");
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v598: «Nada te toca» no tapa lo que te piden, y el aviso del OK no promete lo que no abre");
  const pide = (id) => ({ id, de: "coord-salesforce", t: T("19:00"), prioridad: "normal", texto: "Pega el mensaje a Eva" });
  const vacio = (piden, extra) => { setAhora(T("19:30"));
    const estado = { listo: true, t: T("19:30"), monis: [], hilos: [], deTi: [], coordinacion: { equipo: true, t: T("19:30"), piden, lista: [] }, escucha: { viva: true }, freno: { ultimaHora: 0, max: 40 }, errores: {}, git: [], ...(extra || {}) };
    const P = cargaPagina({ estado: { listo: false } });
    try { P.ctx.pinta(JSON.parse(JSON.stringify(estado))); return P.el("deti-lista").innerHTML; } finally { P.suelta(); } };

  await prueba("v598: con peticiones para Humano no sale «Nada te toca» y se dice cuántas hay", () => {
    const h = vacio([pide("a"), pide("b"), pide("c")]);
    igual(/Nada te toca/.test(h), false, `no dice «Nada te toca» (sale «${h.slice(0, 120)}»)`); casa(h, /3 peticiones/, "dice cuántas");
  });
  await prueba("v598: una sola petición, en singular; y con temas en pausa también se dice", () => {
    casa(vacio([pide("a")]), /1 petición/, "singular");
    const h = vacio([pide("a")], { detiPausados: { n: 2, proximo: T("20:00") } });
    igual(/Nada te toca/.test(h), false, "tampoco con pausas"); casa(h, /data-ver-pausas/, "sigue el botón de las pausas");
  });
  await prueba("v598: sin peticiones, sigue «Nada te toca»", () => casa(vacio([]), /Nada te toca ahora/, "vacío de verdad"));

  await prueba("v598: el aviso del OK solo afirma que Claude lo hace si el OK abre un entorno", () => {
    igual(S.avisoOkEscritura("@Claude ok en QA"), "✍️ OK enviado: Claude hace lo que propuso.", "con entorno");
    casa(S.avisoOkEscritura("@Claude ok"), /solo escribirá si la pregunta/, "sin entorno: depende de la pregunta");
    igual(/hace lo que propuso/.test(S.avisoOkEscritura("@Claude ok")), false, "sin entorno no lo afirma");
    casa(S.avisoOkEscritura("@Claude ok en QA y UAT"), /no escribirá.*varios entornos/, "dos entornos");
    casa(S.avisoOkEscritura("@Claude ok, opción A: desplegar en PROD"), /no escribirá.*PROD/, "PROD por botón");
  });
};
