// movil-vistas.js - v625: las tres VISTAS DEL MÓVIL de producción (A Burbuja, B Cinta, C Faros; del prototipo v623). Humano (24/11):
// «el objetivo es que esté mi edificio de IAs, no mirar texto». La pantalla es el Refugio a pantalla completa y encima lo mínimo de
// «Te toca». Se elige con un solo ajuste: MOVIL_POR_DEFECTO en index.html («clasico» = la oficina de siempre) o, por dispositivo,
// /?movil=a|b|c|clasico (y /movil-propuestas para comparar). Escrituras DE VERDAD con lo de siempre: el hilo es el panel de
// index.html (responder → POST /api/enviar; 📌 → fijar(); ↻ → abreActualizar()). ATRÁS cierra de una en una; también en horizontal.
// Antes: rojo (no hay vistas del móvil en la app). Después: verde. Navegador headless contra una oficina FALSA (navegador-cdp.js):
// los POST se apuntan y no salen de la prueba.
"use strict";
const fs = require("fs"), path = require("path");
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera, PUB } = require("./navegador-cdp.js");

module.exports = async ({ prueba, igual }) => {
  console.log("vistas del móvil (A Burbuja, B Cinta, C Faros): el edificio es la pantalla, escrituras de verdad");
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  await prueba("v625 vistas del móvil: un solo ajuste (MOVIL_POR_DEFECTO, desde v633 «a») y el fichero de las vistas, sin envíos propios", async () => {
    igual((html.match(/const MOVIL_POR_DEFECTO="(\w+)"/) || [])[1], "a", "por defecto, la A (v633: Humano la eligió)");
    let js = ""; try { js = fs.readFileSync(path.join(PUB, "movil-vistas.js"), "utf8"); } catch (e) {}
    igual([!!js, /<script src="movil-vistas\.js"><\/script>/.test(html), fs.existsSync(path.join(PUB, "movil-propuestas.html"))], [true, true, true], "movil-vistas.js cargado y /movil-propuestas");
    igual([/fetch\(/.test(js), /\/api\//.test(js)], [false, false], "las vistas no envían nada por su cuenta: usan las funciones de index.html");
  });
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueban las vistas en la página"); return; }
  const E = () => estadoBase({ hilos: [hilo("600.1", "Primer tema que te toca"), hilo("600.2", "Segundo tema que te toca"), hilo("600.3", "Tercer tema que te toca"),
    hilo("600.4", "Tema en marcha", { caja: "trabajando", estado: "marcha", cajaPor: "Claude trabajando", trabajan: [{ ia: "Claude", desde: Date.now() - 6e4 }] }),
    hilo("600.5", "Tema esperando", { caja: "esperando", estado: "espera_otro", cajaPor: "esperando a Eva" })], deTi: [{ hilo: "600.2" }, { hilo: "600.1" }, { hilo: "600.3" }] });
  const of = await oficinaFalsa(E);
  let N = null;
  try {
    N = await abreNavegador({ ancho: 375, alto: 812, movil: true });
    const { ev, hasta, va, toca, atras, pantalla } = N;
    const listo = "!!(window.mvVistas&&mvVistas.listo()&&J&&J.hilos)";
    const estado = () => ev("({mv:document.documentElement.className.match(/mv-[abc]/)?.[0]||'',lleno:document.body.classList.contains('rv-lleno'),tema:document.body.classList.contains('abierto')?abierto:null,cab:!!document.querySelector('header')&&getComputedStyle(document.querySelector('header')).display!=='none',pagina:window.__marca===1})");
    const enviados = () => of.posts.filter((p) => p.ruta === "/api/enviar").map((p) => ({ k: p.cuerpo.k, hilo: p.cuerpo.hilo, texto: p.cuerpo.texto }));
    // responder de verdad desde el panel abierto: escribir y «Enviar»
    const responde = async (texto) => {
      await ev(`(()=>{document.getElementById('panel').classList.add('escribiendo');const t=document.getElementById('p-txt');t.value=${JSON.stringify(texto)};return 1})()`);
      await toca("#p-enviar"); await hasta("/Enviado/.test(document.getElementById('p-res').textContent)", "enviado");
    };

    await prueba("v625 vistas: sin elegir nada, el móvil sale en la A (v633; antes, la clásica)", async () => {
      await va(of.url, listo); igual(await estado(), { mv: "mv-a", lleno: true, tema: null, cab: false, pagina: true }, "la A");
    });

    await prueba("v625 A · Burbuja: ?movil=a se guarda, el Refugio es la pantalla y la burbuja cuenta lo que te toca", async () => {
      await va(of.url + "?movil=a", listo);
      igual([await ev("location.search"), await ev("localStorage.getItem('oficina-movil')")], ["", "a"], "se guarda en el dispositivo y se limpia la dirección");
      igual(await estado(), { mv: "mv-a", lleno: true, tema: null, cab: false, pagina: true }, "edificio a pantalla completa, sin cabecera");
      igual(await ev("document.getElementById('mv-a-n').textContent"), "3", "3 te tocan");
    });
    await prueba("v625 A · Burbuja: la hoja de «Te toca» (ATRÁS la cierra) y un tema abre el panel de siempre; responder envía de verdad", async () => {
      await toca("#mv-a-burbuja"); await hasta("!document.getElementById('mv-a-hoja').hidden", "la hoja"); await espera(400);
      igual(await ev("[...document.querySelectorAll('#mv-a-lista [data-mv-hilo]')].map(b=>b.dataset.mvHilo)"), ["600.2", "600.1", "600.3"], "en el orden de «Te toca»");
      await atras(); igual([await ev("document.getElementById('mv-a-hoja').hidden"), (await estado()).pagina], [true, true], "ATRÁS cierra la hoja");
      await toca("#mv-a-burbuja"); await espera(400); await toca("#mv-a-lista [data-mv-hilo='600.1']"); await hasta("document.body.classList.contains('abierto')", "el panel");
      igual([(await estado()).tema, await ev("document.getElementById('mv-a-hoja').hidden")], ["600.1", true], "panel del tema 600.1");
      await responde("respuesta de prueba A");
      igual(enviados().slice(-1), [{ k: "clave-de-prueba", hilo: "600.1", texto: "@Coo respuesta de prueba A" }], "POST /api/enviar del panel de siempre (con su @ a quien habló, como siempre)");
      await atras(); igual(await estado(), { mv: "mv-a", lleno: true, tema: null, cab: false, pagina: true }, "ATRÁS: de vuelta al edificio");
    });
    await prueba("v625 A · Burbuja: tocar una sala del edificio abre su hilo; ≡ abre lo demás con ↻ Actualizar", async () => {
      await ev("abrir('600.3')"); await hasta("document.body.classList.contains('abierto')", "el panel"); igual((await estado()).tema, "600.3", "la sala abre el tema");
      await atras(); await toca("#mv-a-menu"); await hasta("!document.getElementById('mv-demas').hidden", "lo demás"); await espera(400);
      igual(await ev("({tra:/Tema en marcha/.test(document.getElementById('mv-demas-cuerpo').textContent),esp:/Tema esperando/.test(document.getElementById('mv-demas-cuerpo').textContent)})"), { tra: true, esp: true }, "trabajando y esperando");
      await toca("#mv-demas [data-abre-actualizar]"); await hasta("!document.getElementById('act-hoja').hidden", "la hoja de actualizar");
      await atras(); igual([await ev("document.getElementById('act-hoja').hidden"), await ev("document.getElementById('mv-demas').hidden")], [true, false], "ATRÁS: primero ↻");
      await atras(); igual([await ev("document.getElementById('mv-demas').hidden"), (await estado()).lleno], [true, true], "luego lo demás");
    });
    await prueba("v625 A: «La oficina entera» enseña la clásica un momento y ATRÁS vuelve al edificio", async () => {
      await toca("#mv-a-menu"); await espera(400); await toca("#mv-entera"); await espera(300);
      igual([(await estado()).mv, (await estado()).cab, await ev("!document.getElementById('mv-volver').hidden")], ["", true, true], "la clásica con «Volver al edificio»");
      await atras(); await hasta("document.body.classList.contains('rv-lleno')", "el edificio otra vez");
      igual(await estado(), { mv: "mv-a", lleno: true, tema: null, cab: false, pagina: true }, "de vuelta");
    });

    await prueba("v625 B · Cinta: tarjetas arriba; tocar una asoma su resumen (📌 fija con lo de siempre) y «Leer y contestar» abre el panel", async () => {
      await va(of.url + "?movil=b", listo);
      igual(await ev("[...document.querySelectorAll('#mv-b-cinta .mv-chip[data-ts]')].map(c=>c.dataset.ts)"), ["600.2", "600.1", "600.3"], "cinta");
      igual(await ev("document.getElementById('mv-b-txt').textContent"), "3 te tocan · 1 trabajando · 1 esperando", "la barra de abajo");
      await toca("#mv-b-cinta .mv-chip[data-ts='600.2']"); await hasta("!document.getElementById('mv-b-asoma').hidden", "asoma"); await espera(400);
      await toca("#mv-b-fija"); await espera(300);
      igual(await ev("fijados().includes(claveNota(J.hilos.find(h=>h.ts==='600.2')))"), true, "fijado con fijar() de index.html");
      await toca("#mv-b-leer"); await hasta("document.body.classList.contains('abierto')", "el panel");
      igual([(await estado()).tema, await ev("document.getElementById('mv-b-asoma').hidden")], ["600.2", true], "panel del 600.2");
      await responde("respuesta de prueba B"); igual(enviados().slice(-1)[0].hilo, "600.2", "enviado al 600.2");
      await atras(); igual((await estado()).tema, null, "ATRÁS cierra el panel");
      await ev("abrir('600.1')"); await espera(300);
      igual([await ev("document.getElementById('mv-b-asoma').hidden"), (await estado()).tema], [false, null], "tocar una sala asoma su resumen (no abre el panel)");
      await atras(); igual(await ev("document.getElementById('mv-b-asoma').hidden"), true, "ATRÁS cierra el resumen");
    });

    await prueba("v625 C · Faros: un faro por tema; tocar uno abre el panel en la mitad de abajo con el edificio a la vista", async () => {
      await va(of.url + "?movil=c", listo);
      igual(await ev("document.querySelectorAll('#mv-c-faros .mv-faro[data-ts]').length"), 3, "3 faros");
      await toca("#mv-c-faros .mv-faro[data-ts='600.1']"); await hasta("document.body.classList.contains('abierto')", "el panel"); await espera(500);
      const p = await ev("(()=>{document.getAnimations().forEach(a=>{try{if(isFinite(a.effect.getComputedTiming().endTime))a.finish()}catch(e){}});const b=document.getElementById('panel').getBoundingClientRect();return {arriba:Math.round(b.top),alto:innerHeight,velo:getComputedStyle(document.getElementById('velo')).opacity}})()");
      igual([p.arriba > p.alto * 0.35, p.arriba < p.alto * 0.55, p.velo], [true, true, "0"], "mitad de abajo, sin velo sobre el edificio: " + JSON.stringify(p));
      await responde("respuesta de prueba C"); igual(enviados().slice(-1)[0].hilo, "600.1", "enviado al 600.1");
      await atras(); igual((await estado()).tema, null, "ATRÁS cierra el hilo");
    });

    await prueba("v625 vistas en horizontal (812×375): edificio entero y lo abierto a la derecha", async () => {
      await pantalla(812, 375, true);
      for (const v of ["a", "b", "c"]) {
        await va(of.url + "?movil=" + v, listo);
        igual(await ev("document.documentElement.classList.contains('apaisado')&&document.documentElement.classList.contains('mv-" + v + "')&&document.body.classList.contains('rv-lleno')"), true, v + ": apaisado con el edificio");
        await ev("abrir('600.1')"); await espera(500);
        const sel = v === "b" ? "#mv-b-asoma" : "#panel";
        const d = await ev(`(()=>{document.getAnimations().forEach(a=>{try{if(isFinite(a.effect.getComputedTiming().endTime))a.finish()}catch(e){}});const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {derecha:Math.round(b.right)>=innerWidth-14,cabe:b.top>=0&&b.bottom<=innerHeight+1}})()`);
        igual(d, { derecha: true, cabe: true }, v + ": lo abierto a la derecha y dentro de la pantalla");
        await atras();
      }
      await pantalla(375, 812, true);
    });

    await prueba("v625 /movil-propuestas compara las tres y ?movil=clasico / defecto vuelven a la de siempre", async () => {
      await va(of.url + "movil-propuestas", "!!document.querySelector('a.op')");
      igual(await ev("[...document.querySelectorAll('a.op')].map(a=>a.getAttribute('href'))"), ["/?movil=a", "/?movil=b", "/?movil=c", "/?movil=clasico"], "enlaces");
      igual(await ev("document.getElementById('ahora-v').textContent"), "C · Faros", "dice la de este dispositivo");
      await va(of.url + "?movil=clasico"); igual([(await estado()).mv, await ev("localStorage.getItem('oficina-movil')")], ["", "clasico"], "clásica elegida");
      await va(of.url + "?movil=defecto", listo); igual([(await estado()).mv, await ev("localStorage.getItem('oficina-movil')")], ["mv-a", null], "por defecto (la A)");
    });

    await prueba("v625 vistas: el PC, sin elegir nada, nunca la cambia", async () => {
      await pantalla(1400, 900, false, 1920, 1080); await va(of.url); igual((await estado()).mv, "", "PC clásico");
    });
    await prueba("v625 vistas: sin errores en la página", async () => { igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 3), [], "errores"); });
  } finally { if (N) await N.cierra(); of.cierra(); }
};
