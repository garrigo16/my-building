// linea-tema.js - v799: la línea del día ponía un mensaje en el tema que sacaba el clasificador por palabras del texto, no en el
// tema del hilo (el de la sala). Ahora la línea usa el tema del hilo; el clasificador, solo si el hilo no lo tiene.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v799: la línea del día usa el tema del hilo");
  const TS = "1796037244.934139", TEMA = "Mejoras del Edificio · ideas de una compañera (9 puntos)";
  await prueba("la línea del día: el mensaje va al tema del hilo", () => {
    if (typeof S.lineaDeHoy !== "function") throw new Error("no hay lineaDeHoy: la línea se arma con el clasificador por palabras");
    const raiz = { ts: TS, quien: "Coo", texto: "*Hilo: Mejoras* Persona1 y Persona2" }, m = { ts: "1796153589.396409", quien: "Claude", texto: "Te toca (Persona1 y Persona2, no tú): …" };
    const l = S.lineaDeHoy([{ ts: TS, msgs: [raiz, m] }], [{ ts: TS, tema: TEMA }], 1796100000000);
    igual(l.map((x) => x.tema), [TEMA], "temas: " + l.map((x) => x.tema).join(" | "));
  });
  await prueba("sin tema del hilo: el del clasificador", () => {
    if (typeof S.lineaDeHoy !== "function") throw new Error("no hay lineaDeHoy");
    const raiz = { ts: TS, quien: "Coo", texto: "*Hilo: Mejoras* algo" }, m = { ts: "1796153589.396409", quien: "Claude", texto: "hola" };
    const l = S.lineaDeHoy([{ ts: TS, msgs: [raiz, m] }], [], 1796100000000);
    igual(l.length, 1, "una línea");
  });
};
