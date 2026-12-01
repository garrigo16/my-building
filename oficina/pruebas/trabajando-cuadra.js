// trabajando-cuadra.js - v735: la vista clásica decía «⚙️ Trabajando · 1» y debajo
// «Nadie · Claude, Cursor, Coo, Charla y Gus, libres». La cifra contaba los hilos con h.trabajan, también la luz de un encargo
// entre IAs (v723 soloLuz: Charla avisada por Coo) y las de Grok sin su señal, que las filas no cuentan como trabajando.
// Ahora la cifra son los temas de las filas que trabajan de verdad, y una IA con un encargo entre IAs sale en su fila como
// avisada (no en «libres»), igual que en el edificio («Charla avisada»). Lo carga correr.js.
"use strict";
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  const monis = [{ id: "coo", ia: "Coo", estado: "libre" }, { id: "claude-portero", ia: "Claude", estado: "libre" }, { id: "cursor", ia: "Cursor", estado: "libre" }];
  const hilo = (ts, o) => ({ ts, titulo: `Tema ${ts}`, tema: `Tema ${ts}`, caja: "esperando", cajaPor: "", estado: "espera_ia", enMarcha: [], trabajan: [], espera: [], msgs: [], ...o });
  const pinta = (hilos) => { setAhora(T("08:10"));
    const j = { listo: true, t: T("08:10"), monis, hilos }, P = cargaPagina({ estado: { listo: false } });
    try { P.ctx.pintaEquipo(j); return { cab: P.el("equipo-h").innerHTML, cuerpo: P.el("equipo").innerHTML }; } finally { P.suelta(); } };

  await prueba("v735: Charla con un encargo entre IAs (soloLuz) no suma «Trabajando · 1» con «Nadie» debajo", () => {
    const r = pinta([hilo("6.1", { titulo: "Marta · BDXN-417", tema: "Marta · BDXN-417", trabajan: [{ ia: "Charla", desde: T("08:06"), soloLuz: true }] })]);
    const cifra = /sec-n/.test(r.cab), nadie = /<b>Nadie<\/b>/.test(r.cuerpo);
    igual(cifra && nadie, false, `cabecera «${r.cab}» y cuerpo con Nadie: no cuadran`);
    igual(/eq-Charla [^"]*"/.test(r.cuerpo) && !/libres[^<]*Charla|Charla[^<]*libres/.test(r.cuerpo.replace(/<[^>]+>/g, "")), true, "Charla tiene su fila (avisada), no está entre las libres");
    casa(r.cuerpo, /Marta · BDXN-417/, "y se ve en qué tema");
  });
  await prueba("v735: con una IA trabajando de verdad, la cifra sigue contando ese tema", () => {
    const r = pinta([hilo("7.1", { estado: "marcha", enMarcha: ["Claude"], trabajan: [{ ia: "Claude", desde: T("08:00") }] })]);
    casa(r.cab, /· 1</, "un tema trabajando");
  });
};
