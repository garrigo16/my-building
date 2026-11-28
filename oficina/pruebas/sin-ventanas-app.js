// sin-ventanas-app.js - v649 (26/11 16:30, Humano ve ~30 entradas «Oficina de las IAs» / «(3) …» / «(5) …» en Alt+Tab, en blanco y
// con icono genérico, sin haber abierto la oficina en todo el día; EnumWindows solo ve 1 ventana real, la suya). Las pruebas que
// abren la oficina COMO APP instalada (PWA.launch) necesitan un navegador entero (Brave/Chrome), y su ventana de app, aunque sea
// --headless=new, es una ventana de nivel superior con título «Oficina de las IAs» en el escritorio de Humano. Desde v649 esa parte
// solo corre si se pide: OFICINA_PRUEBAS_APP=1 (fuera del PC de Humano o con él delante). Por defecto, la suite no lanza ningún
// navegador entero.
// (1) Ninguna prueba hace PWA.launch sin la puerta OFICINA_PRUEBAS_APP. (2) pwa-una-ventana.js, corrida sin la variable, no lanza
// ningún proceso (spawn espiado; no se abre nada). Antes: rojo. Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");

module.exports = async ({ prueba, igual }) => {
  console.log("🪟 v649: la suite no abre la oficina como app (ventanas «Oficina de las IAs» en el Alt+Tab de Humano)");
  await prueba("v649 ventanas: ninguna prueba hace PWA.launch sin la puerta OFICINA_PRUEBAS_APP", async () => {
    const sin = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js") && f !== "sin-ventanas-app.js")
      .filter((f) => { const t = fs.readFileSync(path.join(__dirname, f), "utf8"); return /PWA\.launch/.test(t) && !/OFICINA_PRUEBAS_APP/.test(t); });
    igual(sin, [], "pruebas que abren la app sin puerta");
  });
  // v649 (integración con v648): un navegador ENTERO (Chrome for Testing, Brave) aunque vaya --headless=new deja una ventana de nivel
  // superior (invisible) «… Oficina de las IAs - Google Chrome for Testing». Solo chrome-headless-shell no deja ninguna: ninguna prueba
  // usa navegadorCompleto() sin la puerta OFICINA_PRUEBAS_APP.
  await prueba("v649 ventanas: ninguna prueba lanza un navegador entero (navegadorCompleto) sin la puerta OFICINA_PRUEBAS_APP", async () => {
    const sin = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js") && !["sin-ventanas-app.js", "navegadores.js"].includes(f))
      .filter((f) => { const t = fs.readFileSync(path.join(__dirname, f), "utf8"); return /navegadorCompleto\(\)/.test(t) && !/OFICINA_PRUEBAS_APP/.test(t); });
    igual(sin, [], "pruebas que lanzan un navegador entero sin puerta");
  });
  await prueba("v649 ventanas: pwa-una-ventana.js sin OFICINA_PRUEBAS_APP no lanza ningún navegador", async () => {
    const antes = process.env.OFICINA_PRUEBAS_APP, orig = { spawn: cp.spawn, spawnSync: cp.spawnSync, execFile: cp.execFile }, lanzados = [];
    delete process.env.OFICINA_PRUEBAS_APP;
    // espía: no lanza nada, solo apunta (y devuelve un proceso de mentira que no sirve, para que falle pronto si llega a usarse)
    const falso = (que) => (exe, ...r) => { lanzados.push(que + " " + path.basename(String(exe))); throw new Error("v649: lanzado " + exe); };
    cp.spawn = falso("spawn"); cp.spawnSync = falso("spawnSync"); cp.execFile = falso("execFile");
    const ruta = require.resolve("./pwa-una-ventana.js"); delete require.cache[ruta];
    try {
      const mod = require(ruta);
      await mod({ prueba: async (n, fn) => { try { await fn(); } catch (e) {} }, igual: () => {} }).catch(() => {});
    } finally {
      Object.assign(cp, orig); delete require.cache[ruta];
      if (antes === undefined) delete process.env.OFICINA_PRUEBAS_APP; else process.env.OFICINA_PRUEBAS_APP = antes;
    }
    igual(lanzados, [], "procesos lanzados");
  });
};
