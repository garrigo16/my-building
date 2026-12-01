// actualizar-app.js - v625: ↻ «Actualizar la app» (Humano, 25/11, con la oficina instalada como app en el móvil: «un botón para
// updatear desde la app»). Un botón pequeño en la cabecera abre una hoja: «Recargar la app» recarga a la última versión sin cerrar
// la app (service worker al día, sin caché); si la oficina tiene una versión LISTA, «Aplicar la versión nueva…» pide confirmación
// (dice que reinicia la oficina y si hay IAs trabajando) y usa el «Actualizar ahora» de siempre (POST /api/actualizar
// {k, que:"ahora"}); lo «en cocina» solo se informa. Antes: rojo (no hay botón). Después: verde.
// Navegador headless por CDP contra una oficina FALSA (navegador-cdp.js): los POST se apuntan, no van a ninguna parte.
"use strict";
const fs = require("fs"), path = require("path");
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera, PUB } = require("./navegador-cdp.js");

module.exports = async ({ prueba, igual }) => {
  console.log("↻ Actualizar la app: recargar sin cerrar y aplicar la versión lista (con confirmación)");
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  await prueba("v625 Actualizar: el botón usa el mecanismo de siempre (/api/actualizar que:ahora) y recarga con el service worker al día", async () => {
    igual(/id="act-btn"/.test(html), true, "botón ↻ en la cabecera");
    igual([/async function pideUpdate\(que(,extra)?\)/.test(html), /pideUpdate\("ahora"\)/.test(html), /getRegistration\(\)/.test(html) && /\.update\(\)/.test(html), /caches\.delete/.test(html)], [true, true, true, true], "una sola función de envío; SW al día y sin caché");
    igual((html.match(/fetch\("\/api\/actualizar"/g) || []).length, 1, "un solo sitio que llama a /api/actualizar");
  });
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba en la página"); return; }
  let modo = "cocina";
  const E = () => estadoBase({ hilos: [hilo("400.1", "Tema con una IA", { estado: "marcha", caja: "trabajando", trabajan: [{ ia: "Claude", desde: Date.now() - 6e4 }] })],
    update: modo === "lista" ? { modo: "manual", lista: { sha: "abc", n: 2, version: "626", trae: "algo nuevo" }, cocina: [], linea: { que: "lista", texto: "⬆ Versión nueva lista: v626", botones: ["ahora", "posponer"] } }
      : { modo: "auto", lista: null, cocina: [{ tipo: "rama", nombre: "rama-a-medias", autor: "Juan", commits: 1, t: Date.now() - 6e4 }], linea: { que: "cocina", texto: "🍳 Update en cocina: rama rama-a-medias", botones: [] } } });
  const of = await oficinaFalsa(E, (r) => r === "/api/actualizar" ? { ok: true, que: "actualizado", version: "626", ofi: true } : { ok: true });
  let N = null;
  try {
    N = await abreNavegador({ ancho: 375, alto: 812, movil: true });
    const { ev, hasta, va, toca, atras } = N;
    await va(of.url + "?movil=clasico");   // v633: el ↻ de la cabecera clásica (el móvil sale ya en la A; su ↻, en movil-vistas.js)
    // v659 (e3cc5b8): por defecto solo el Refugio; la cabecera (con el ↻) sale al desplegar el icono pequeño
    await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click()");
    await prueba("v625 Actualizar (móvil): «en cocina» solo informa; no hay nada que aplicar", async () => {
      await hasta("!!document.getElementById('act-btn')&&document.getElementById('act-btn').getClientRects().length>0", "el botón ↻ visible");
      await toca("#act-btn"); await hasta("document.getElementById('act-hoja')&&!document.getElementById('act-hoja').hidden", "la hoja");
      igual(await ev("({cocina:/En cocina/.test(document.getElementById('act-hoja').textContent),aplicar:!!document.querySelector('#act-hoja [data-act=aplicar]'),recargar:!!document.querySelector('#act-hoja [data-act=recargar]'),punto:!!document.querySelector('#act-btn .act-punto'),abajo:Math.round(document.getElementById('act-hoja').getBoundingClientRect().bottom)===innerHeight})"),
        { cocina: true, aplicar: false, recargar: true, punto: false, abajo: true }, "cocina, sin aplicar, recargar; hoja abajo en el móvil");
      await atras(); igual(await ev("({hoja:document.getElementById('act-hoja').hidden,pagina:window.__marca===1})"), { hoja: true, pagina: true }, "ATRÁS cierra la hoja sin salir");
    });
    await prueba("v625 Actualizar (móvil): con versión lista, punto en ↻, confirmación que avisa del reinicio y de la IA trabajando, y un solo POST", async () => {
      modo = "lista"; await ev("carga()"); await hasta("!!document.querySelector('#act-btn .act-punto')", "el punto de versión lista");
      await toca("#act-btn"); await toca("#act-hoja [data-act=aplicar]");
      const t = await ev("document.getElementById('act-hoja').textContent");
      igual([/reinicia la oficina/.test(t), /IA trabajando/.test(t), of.posts.length], [true, true, 0], "confirmación antes de nada");
      await toca("#act-hoja [data-act=no]"); igual(await ev("!!document.querySelector('#act-hoja [data-act=aplicar]')"), true, "Cancelar vuelve atrás");
      await toca("#act-hoja [data-act=aplicar]"); await toca("#act-hoja [data-act=si]"); await espera(600);
      igual(of.posts.filter((p) => p.ruta === "/api/actualizar").map((p) => p.cuerpo), [{ k: "clave-de-prueba", que: "ahora" }], "POST /api/actualizar {k, que:ahora}, una vez");
      igual(await ev("document.getElementById('act-hoja').hidden"), true, "la hoja se cierra al ir bien");
    });
    await prueba("v625 Actualizar: «Recargar la app» recarga la página de verdad (sin cerrar)", async () => {
      await toca("#act-btn"); await toca("#act-hoja [data-act=recargar]");
      await hasta("window.__marca!==1&&typeof J!=='undefined'&&!!J", "la página recargada", 120);
      igual(await ev("location.pathname"), "/", "misma dirección");
    });
    await prueba("v625 Actualizar (PC 1400×900): hoja flotante arriba a la derecha, no a pantalla completa", async () => {
      await N.pantalla(1400, 900, false); await va(of.url); await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click()"); await toca("#act-btn");
      igual(await ev("(()=>{const b=document.getElementById('act-hoja').getBoundingClientRect();return {arriba:b.top<120,derecha:innerWidth-b.right<40,ancho:b.width<=400}})()"), { arriba: true, derecha: true, ancho: true }, "popover");
    });
    await prueba("v625 Actualizar: sin errores en la página", async () => { igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally { if (N) await N.cierra(); of.cierra(); }
};
