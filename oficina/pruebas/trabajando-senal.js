// trabajando-senal.js - v596 (bug 2 del informe del 23/11; captura de las 19:30): «⚙️ Trabajando · 1» con «Nadie» debajo. La cifra
// contaba los temas con caja «trabajando», y en esa caja también está lo avisado («despertando a Claude ahora») y lo delegado a mano.
// «Trabajando · N» cuenta solo los temas con una IA con señal real: los mismos que salen en las filas de las IAs. Lo carga correr.js.
"use strict";
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v596: «avisado» no es «trabajando»");
  const monis = [{ id: "coo", ia: "Coo", estado: "libre" }, { id: "claude-portero", ia: "Claude", estado: "libre" }, { id: "cursor", ia: "Cursor", estado: "libre" }];
  const hilo = (ts, o) => ({ ts, titulo: `Tema ${ts}`, tema: `Tema ${ts}`, caja: "trabajando", cajaPor: "", estado: "espera_ia", enMarcha: [], trabajan: [], espera: [], msgs: [], ...o });
  const cabecera = (hilos, extra) => { setAhora(T("19:30"));
    const j = { listo: true, t: T("19:30"), monis, hilos, ...(extra || {}) }, P = cargaPagina({ estado: { listo: false } });
    try { P.ctx.pintaEquipo(j); return { cab: P.el("equipo-h").innerHTML, cuerpo: P.el("equipo").innerHTML }; } finally { P.suelta(); } };

  await prueba("v596: un tema «despertando a Claude ahora» sin nadie trabajando: «Trabajando» sin cifra, con «Nadie» y la fila ⏳", () => {
    const r = cabecera([hilo("100.1", { cajaPor: "despertando a Claude ahora" })]);
    igual(/sec-n/.test(r.cab), false, `la cabecera no lleva cifra (sale «${r.cab}»)`);
    casa(r.cuerpo, /<b>Nadie<\/b>/, "sigue diciendo Nadie"); casa(r.cuerpo, /despertando a Claude ahora/, "y enseña el aviso");
  });
  await prueba("v596: un tema delegado a mano tampoco cuenta como IA trabajando", () => {
    const r = cabecera([hilo("100.2", { cajaPor: "lo lleva coord-salesforce", delegado: { quien: "coord-salesforce" } })]);
    igual(/sec-n/.test(r.cab), false, `sin cifra (sale «${r.cab}»)`);
  });
  await prueba("v596: Coo solo avisado (en trabajan, sin señal) no cuenta", () => {
    const r = cabecera([hilo("100.3", { enMarcha: ["Coo"], trabajan: [{ ia: "Coo", desde: T("19:20") }] })]);
    igual(/sec-n/.test(r.cab), false, `sin cifra (sale «${r.cab}»)`);
  });
  await prueba("v596: con señal real sí cuenta, un tema una vez, y lo avisado de al lado no suma", () => {
    const r = cabecera([hilo("100.4", { enMarcha: ["Claude", "Cursor"], trabajan: [{ ia: "Claude", desde: T("19:10") }, { ia: "Cursor", desde: T("19:12") }] }), hilo("100.5", { cajaPor: "despertando a Claude ahora" })]);
    casa(r.cab, /· 1</, "un tema trabajando"); igual(/<b>Nadie<\/b>/.test(r.cuerpo), false, "y no dice Nadie");
  });
  await prueba("v596: Coo con señal («⚙️ con ello») sí cuenta", () => {
    const r = cabecera([hilo("100.6", { enMarcha: ["Coo"], trabajan: [{ ia: "Coo", desde: T("19:20"), senal: true, ult: T("19:25") }] })]);
    casa(r.cab, /· 1</, "un tema trabajando");
  });
};
