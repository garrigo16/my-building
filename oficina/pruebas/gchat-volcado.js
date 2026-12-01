// gchat-volcado.js - v789 (#317): el lector de Google Chat sacaba 0 de 75 con un espacio sin leer en «Inicio» (volcado real,
// recortado y anónimo en gchat-volcado.html). Ahora lee N de N, sin las leídas, con hora estable, y solo desde «Inicio» (nunca
// abre una conversación: Humano no pierde sus no leídos). Todo falso: Chrome headless con perfil temporal, sin Google.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { conNavegador } = require("./refugio-cdp.js");
const G = require("../../herramientas/gchat-leer.js");
const FIX = fs.readFileSync(path.join(__dirname, "gchat-volcado.html"), "utf8");
// con la hora REAL (la de la página): en la suite otra prueba puede dejar el reloj falso en otro día y «hoy» no casaría
const hora = (ts) => (typeof G.horaDe === "function" ? G.horaDe(ts, (global.FechaReal || Date).now()) : "sin horaDe");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v789: el lector de Google Chat con la página real de «Inicio» (anónima)");
  await prueba("v789: solo lectura: lee en «Inicio» (/app/home), sin clics ni foco, y el volcado queda en %TEMP%", () => {
    casa(String(G.URL_LEER || ""), /chat\.google\.com\/app\/home$/);
    const v = typeof G.VOLCADO === "function" ? G.VOLCADO() : "";
    igual(!process.env.GCHAT_VOLCADO && v.startsWith(os.tmpdir()), true, "volcado en " + v);
    igual(/\.click\(|\.focus\(|Input\.dispatch/.test(fs.readFileSync(require.resolve("../../herramientas/gchat-leer.js"), "utf8")), false, "sin clics");
  });
  const hay = await conNavegador("gchat-volcado", () => ({}), async ({ ev }) => {
    const lee = (antes = "") => ev(`(()=>{ document.open(); document.write(${JSON.stringify(FIX)}); document.close(); ${antes}; return ${G.EXTRACTOR}; })()`);
    await prueba("v789: el volcado real (anónimo): 3 sin leer de 3, con nombre, hora y texto, y ninguna leída", async () => {
      const r = await lee();
      igual([r.sesion, r.candidatos], [true, 10]);
      igual(r.items, [{ nombre: "Espacio 1", texto: "Persona B: texto 1", hora: hora(1796146824879) },
        { nombre: "Persona F", texto: "texto 5", hora: hora(1796138100000) },
        { nombre: "Espacio 3", texto: "sin vista previa", hora: hora(1796050000000) }], "los 3 sin leer");
    });
    await prueba("v789: la hora no cambia de una lectura a otra («14 min» → «15 min») y las menciones salen en una línea", async () => {
      const r = await lee(`document.querySelectorAll('[data-is-unread=true] [role=presentation]')[0].textContent='15 min'`);
      igual(r.items[0].hora, hora(1796146824879));
      const m = await lee(`document.querySelector('[data-group-id="space/AAAAsp00005"][data-is-unread]').setAttribute('data-is-unread','true')`);
      igual((m.items.find((i) => i.nombre === "Espacio 2") || {}).texto, "Persona C: texto 2, @Persona D @Persona E texto 3");
    });
  });
  if (!hay) console.log("  ⚠ sin Chrome: no se comprueba el lector con la página");
};
