// luz-encargo-cerrado.js - v763: quienTrabaja (v723)
// encendía 10 min la luz de la IA de un «[lo hace: X]» aunque después otra IA cerrara ese encargo con «[espera: …]»/«[hecho]»
// (y ese cierre, que vuelve a nombrar a X, abría otro encargo), y un mensaje solo con imagen (texto vacío) contaba 3 min como trabajo.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, C, T }) => {
  console.log("v763: un encargo cerrado o un mensaje solo con imagen no encienden luz");
  const { m } = C;
  const R = m("13:50:00", "Humano", "🎯 Objetivo: preguntar a Persona1 por el envío");
  // caso: Coo encarga a Charla, a los 3 min Coo cierra con [espera: Persona1] nombrando a Charla, y sube una captura
  const enc = m("14:04:55", "Coo", "Charla, mándale a Persona1 el resumen por su DM [lo hace: Charla — mandar el resumen a Persona1]");
  const cierra = m("14:07:58", "Coo", "Enviado a Persona1 a las 14:06; Charla lo trae cuando conteste [espera: Persona1]");
  const imagen = m("14:07:59", "Coo", "");
  const ias = (msgs, hhmm) => S.quienTrabaja({ ts: R.ts, msgs: [R, ...msgs] }, { ahora: T(hhmm) }).map((x) => x.ia).sort();

  await prueba("v763: caso 14:10 (encargo, [espera] que nombra a Charla, solo imagen) → nadie trabaja", () => {
    igual(ias([enc, cierra, imagen], "14:10"), [], "ni Charla ni Coo");
  });

  await prueba("v763: el [espera]/[hecho] de otra IA cierra el encargo de antes", () => {
    igual(ias([enc, cierra], "14:09"), [], "con [espera], Charla apagada");
    igual(ias([enc, m("14:07:00", "Claude", "Ya está mandado, Charla no tiene que hacer nada [hecho]")], "14:08"), [], "con [hecho] de otra IA, también");
  });

  await prueba("v763: un mensaje solo con imagen no cuenta como «publica»", () => {
    igual(ias([imagen], "14:09"), [], "Coo apagada");
  });

  await prueba("v763: sigue encendida si el encargo sigue abierto o se renueva", () => {
    igual(ias([enc], "14:08"), ["Charla"], "encargo sin cerrar → Charla");
    igual(ias([enc, m("14:07:00", "Coo", "Sigue tú, Charla [espera: Persona1] [lo hace: Charla — traer la respuesta]")], "14:08"), ["Charla"], "cierre que vuelve a encargarle → Charla");
    igual(ias([m("14:07:00", "Coo", "Mirando el hilo de Persona1")], "14:08"), ["Coo"], "Coo con texto, <3 min → Coo");
  });
};
