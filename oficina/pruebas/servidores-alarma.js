// servidores-alarma.js - v736: la sala «Servidores · bloques entre IAs (canal git) —» salía
// entera en rojo sin explicación y con el título acabado en «—». El rojo es una alarma real de la oficina (errores.turno: «Nadie
// atiende Slack», ALARMA_SALA → servidores), pero el rótulo decía «sin agentes». Ahora el rótulo dice la alarma, y el título de
// una sala sin motivo («… (canal git) — ») no arrastra el «—». Lo carga correr.js.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual, casa }) => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
  const ini = src.indexOf("const nombre="), fin = src.indexOf("/* ---------- geometría");
  const win = { __temas: [] };
  const mod = new Function("window", "estDe", "EQUIPO", "alarmasDeSala", src.slice(ini, fin) + "\nreturn {lectura, tituloSala: typeof tituloSala === 'function' ? tituloSala : null};")(
    win, () => "", ["Claude", "Cursor", "Charla", "Gus"], (k) => (k === "servidores" ? ["Nadie atiende Slack"] : []));
  const salas = [{ id: "servidores", kind: "servidores" }];

  await prueba("v736: los servidores en rojo por una alarma dicen cuál («Nadie atiende Slack»), no «sin agentes»", () => {
    const L = mod.lectura({ t: Date.now(), deTi: [], monis: [], hilos: [] }, salas).servidores;
    igual(L.vis, "fallo", "sigue en rojo: la alarma es real");
    casa(L.chip || "", /Nadie atiende Slack/, "el rótulo dice la alarma");
  });
  await prueba("v736: el título de una sala sin motivo no acaba en «—»", () => {
    igual(typeof mod.tituloSala, "function", "hay tituloSala");
    igual(mod.tituloSala("Servidores · bloques entre IAs (canal git) —"), "Servidores · bloques entre IAs (canal git)", "sin «—»");
    igual(mod.tituloSala("Marta · BDXN-417 — esperando a Claude"), "Marta · BDXN-417", "con motivo, como antes");
  });
};
