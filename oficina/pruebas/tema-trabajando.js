// tema-trabajando.js - v693 (jefe 12:35): crear-tema.js --trabajando abre el tema y le pone el latido (trabajando.js) con el mismo
// nombre, para que salga «Trabajando» desde el inicio. Sin Slack ni latidos de verdad: el lanzador se sustituye.
"use strict";
const path = require("path");
const CT = require("../../herramientas/crear-tema.js");
module.exports = async ({ prueba, igual }) => {
  console.log("v693: crear-tema.js --trabajando");
  await prueba("v693: --trabajando con texto, sin texto (el objetivo) y sin la opción; --quien y los posicionales no se mezclan", () => {
    igual(typeof CT.opciones, "function", "crear-tema.js exporta opciones");
    if (typeof CT.opciones !== "function") return;
    const o1 = CT.opciones(["Odoo · plan B", "análisis para las 10:30", "--quien", "Claude (jefe, casa)", "--trabajando", "comparo opciones"]);
    igual([o1.titulo, o1.objetivo, o1.quien, o1.trabajando], ["Odoo · plan B", "análisis para las 10:30", "Claude (jefe, casa)", "comparo opciones"], "con texto");
    const o2 = CT.opciones(["Odoo · plan B", "análisis para las 10:30", "--trabajando", "--quien", "Claude (jefe, casa)"]);
    igual([o2.titulo, o2.objetivo, o2.trabajando, o2.quien], ["Odoo · plan B", "análisis para las 10:30", "análisis para las 10:30", "Claude (jefe, casa)"], "sin texto: el objetivo");
    igual(CT.opciones(["Solo título", "--trabajando"]).trabajando, "Solo título", "sin objetivo: el título");
    igual(CT.opciones(["Odoo", "obj", "--quien", "X"]).trabajando, null, "sin la opción: sin latido");
  });
  await prueba("v693: el latido llama a trabajando.js con el ts del tema nuevo, el qué y el mismo --quien", () => {
    igual(typeof CT.latido, "function", "crear-tema.js exporta latido");
    if (typeof CT.latido !== "function") return;
    const llamadas = [];
    const run = (exe, args) => { llamadas.push(args.map((x, i) => (i === 0 ? path.basename(x) : x))); return { status: 0, stdout: "latido 1796000000.000100 · X" }; };
    igual(CT.latido("1796000000.000100", "Claude (jefe, casa)", "comparo opciones", run), [true, "latido 1796000000.000100 · X"], "ok");
    igual(llamadas[0], ["trabajando.js", "1796000000.000100", "comparo opciones", "--quien", "Claude (jefe, casa)"], "argumentos");
    CT.latido("1796000000.000100", "", "algo", run);
    igual(llamadas[1], ["trabajando.js", "1796000000.000100", "algo"], "sin --quien, el de trabajando.js");
    igual(CT.latido("1", "", "x", () => ({ status: 2, stderr: "uso" }))[0], false, "si falla, lo dice (el tema ya está abierto)");
  });
};
