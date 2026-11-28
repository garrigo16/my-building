// movil-a-chat.js - v633: el móvil sale en la vista A (Burbuja) y su CHAT (el hilo abierto) deja de ir apretado. Humano (25/11): «La A
// sin lugar a dudas […] el chat aún un poco apretado, eso habría que repensarlo». Con sus capturas («Cierre del día… Coo», «Ofertas
// SGAG»): la conversación quedaba en una franja de ~2 líneas entre la cabecera (título + Fijar/Slack/✕ + «Gestionar el tema») y la
// tarjeta de acción (OK, adelante / No / Cámbialo). Ahora: cabecera de una línea que se pliega al subir por la conversación, burbujas
// casi a todo el ancho (texto ≥ 90 % de la pantalla, 16 px), la caja de escribir abajo sin tapar el último mensaje, la tarjeta de
// acción en una línea (se despliega tocando la pregunta) y la conversación ≥ 55 % del alto con la tarjeta. El PC no cambia.
// Antes: rojo. Después: verde. Navegador headless por CDP, en emulación móvil y con TOQUES de verdad (Input.dispatchTouchEvent),
// contra una oficina falsa (navegador-cdp.js): no toca el 4317 ni ~/.oficina.
"use strict";
const fs = require("fs"), path = require("path");
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera, PUB } = require("./navegador-cdp.js");

module.exports = async ({ prueba, igual }) => {
  console.log("móvil: por defecto la vista A y su chat sin apretar (vertical y horizontal)");
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  await prueba("v633 móvil: MOVIL_POR_DEFECTO es «a» (Humano eligió la A)", async () => {
    igual((html.match(/const MOVIL_POR_DEFECTO="(\w+)"/) || [])[1], "a", "por defecto, la A");
  });
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el chat en la página"); return; }
  const Real = global.FechaReal || Date, t = Real.now();
  const largo = "Te cuento cómo va: he revisado el flujo de oportunidades y hay dos validaciones que chocan cuando el comercial cambia la fase sin rellenar el importe. Propongo quitar la segunda y dejar un aviso. ¿Te parece bien que lo suba así?";
  const msgs = Array.from({ length: 8 }, (_, i) => ({ quien: ["Coo", "Humano", "Claude"][i % 3], texto: (i % 2 ? "Vale, adelante con eso." : largo) + " (" + (i + 1) + ")", t: t - (9 - i) * 6e4 }));
  const E = () => estadoBase({ hilos: [
    hilo("633.1", "Validaciones de oportunidades en Salesforce que chocan al cambiar la fase", { msgs, n: msgs.length }),
    hilo("633.2", "Cierre del día: lo que queda pendiente para mañana", { msgs, n: msgs.length, pideOk: { de: "Coo", pregunta: "¿Subo las validaciones así a producción mañana a primera hora?" } }),
  ], deTi: [{ hilo: "633.1" }, { hilo: "633.2" }] });
  const of = await oficinaFalsa(E);
  let N = null;
  try {
    N = await abreNavegador({ ancho: 375, alto: 812, movil: true });
    const { ev, hasta, va, pantalla, manda, S, atras } = N;
    const listo = "!!(window.mvVistas&&mvVistas.listo()&&J&&J.hilos)";
    // un toque de verdad con el dedo (touchStart/touchEnd): el navegador emulado hace el clic él solo
    const dedo = async (sel) => {
      const r = await ev(`(()=>{document.getAnimations().forEach(a=>{try{if(isFinite(a.effect.getComputedTiming().endTime))a.finish()}catch(e){}});const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()`);
      if (!r) throw new Error("no está: " + sel);
      await manda("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r[0], y: r[1] }] }, S); await espera(40);
      await manda("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, S); await espera(300);
    };
    const abreConDedo = async (ts) => {
      await dedo("#mv-a-burbuja"); await hasta("!document.getElementById('mv-a-hoja').hidden", "la hoja de «te toca»"); await espera(350);
      await dedo(`#mv-a-lista [data-mv-hilo='${ts}']`); await hasta(`document.body.classList.contains('abierto')&&abierto==='${ts}'`, "el hilo " + ts); await espera(500);
    };
    // las medidas del chat (con el último mensaje abajo del todo, como al abrir)
    const mide = () => ev(`(()=>{document.getAnimations().forEach(a=>{try{if(isFinite(a.effect.getComputedTiming().endTime))a.finish()}catch(e){}});
      const p=document.getElementById('panel'),ms=document.getElementById('p-msgs'),rs=p.querySelector('.p-resp'),cab=p.querySelector('.p-cab'),b=x=>x.getBoundingClientRect();
      ms.scrollTop=ms.scrollHeight; const L=[...ms.querySelectorAll('.msg')], mb=b(ms), rb=b(rs), ult=b(L[L.length-1]);
      const tapa=rb.left<ult.right-1&&rb.right>ult.left+1&&rb.top<ult.bottom-1;   // la caja de escribir encima del último
      const texto=Math.max(...L.map(x=>b(x.querySelector('.c')).width));
      const vis=x=>{const r=b(x),s=getComputedStyle(x);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&r.bottom>0&&r.top<innerHeight};
      const peq=[...p.querySelectorAll('.p-cab button,.p-cab a.btn,#p-mas>summary,.p-resp button,.p-resp a.btn')].filter(x=>vis(x)&&!x.closest('.pl-chip')&&b(x).height<43.5).map(x=>(x.id||x.textContent.trim().slice(0,16))+':'+Math.round(b(x).height));
      return {vw:innerWidth,vh:innerHeight,texto:Math.round(texto),columna:Math.round(mb.width),fuente:parseFloat(getComputedStyle(L[0].querySelector('.c')).fontSize),
        cab:Math.round(b(cab).height),msgsAlto:Math.round(Math.min(mb.bottom,rb.left<mb.right-1?rb.top:mb.bottom)-mb.top),tapa,
        hscroll:document.documentElement.scrollWidth>innerWidth||document.body.scrollWidth>innerWidth||p.scrollWidth>p.clientWidth+1||ms.scrollWidth>ms.clientWidth+1,
        dentro:rb.bottom<=innerHeight+1&&b(p).right<=innerWidth+1,peq}})()`);

    await prueba("v633 por defecto: un móvil sin elección guardada sale en la A (y ?movil=clasico sigue volviendo atrás)", async () => {
      await va(of.url, listo);
      igual(await ev("[document.documentElement.classList.contains('mv-a'),document.body.classList.contains('rv-lleno'),localStorage.getItem('oficina-movil')]"), [true, true, null], "A sin elegir nada");
      await va(of.url + "?movil=clasico"); igual(await ev("document.documentElement.className.includes('mv-')"), false, "clásica");
      await va(of.url + "?movil=defecto", listo); igual(await ev("document.documentElement.classList.contains('mv-a')"), true, "defecto = A");
    });

    for (const [w, h] of [[375, 812], [412, 915]]) {
      await prueba(`v633 chat de la A en ${w}×${h}: se abre con el dedo, texto ≥ 90 % del ancho, la caja no tapa el último, sin scroll de lado`, async () => {
        await pantalla(w, h, true); await va(of.url, listo); await abreConDedo("633.1");
        const m = await mide(); console.log("    " + JSON.stringify(m));
        igual({ ancho: m.texto >= 0.9 * m.vw, fuente: m.fuente >= 15 && m.fuente <= 16.5, cab: m.cab <= 56, tapa: m.tapa, hscroll: m.hscroll, dentro: m.dentro, peq: m.peq },
          { ancho: true, fuente: true, cab: true, tapa: false, hscroll: false, dentro: true, peq: [] }, `texto ${m.texto}/${m.vw} px, cabecera ${m.cab} px`);
        igual(m.msgsAlto >= 0.55 * m.vh, true, `la conversación ocupa ${m.msgsAlto}/${m.vh} px`);
        await atras(); igual(await ev("document.body.classList.contains('abierto')"), false, "ATRÁS cierra el hilo");
      });
    }

    await prueba("v633 con la tarjeta de acción (OK / No / Cámbialo) en 375×812: en una línea y la conversación ≥ 55 % del alto", async () => {
      await pantalla(375, 812, true); await va(of.url, listo); await abreConDedo("633.2");
      const m = await mide(); console.log("    " + JSON.stringify(m));
      const t = await ev(`(()=>{const d=document.querySelector('#p-bots .dec-j'),bs=[...d.querySelectorAll('.dec-fila .btn')].map(x=>x.getBoundingClientRect());return {botones:bs.length,unaLinea:bs.every(r=>Math.abs(r.top-bs[0].top)<2),alto:Math.round(d.getBoundingClientRect().height)}})()`);
      igual({ ...t, alto: t.alto <= 64 }, { botones: 3, unaLinea: true, alto: true }, "tarjeta de una línea: " + JSON.stringify(t));
      igual([m.msgsAlto >= 0.55 * m.vh, m.tapa, m.hscroll, m.peq], [true, false, false, []], `la conversación ocupa ${m.msgsAlto}/${m.vh} px`);
      await dedo("#p-bots .dec-j .dec-t"); await espera(200);
      igual(await ev("document.getElementById('panel').classList.contains('mv-dec-abierta')"), true, "tocar la pregunta la despliega");
      await dedo("#p-bots .dec-j .dec-t"); await espera(200);
      igual(await ev("document.getElementById('panel').classList.contains('mv-dec-abierta')"), false, "y otra vez la pliega");
    });

    await prueba("v633 la cabecera se pliega al subir por la conversación y vuelve al bajar", async () => {
      const cab = () => ev("Math.round(document.querySelector('#panel .p-cab').getBoundingClientRect().height)");
      igual((await cab()) > 0, true, "abajo del todo, con cabecera");
      await ev("(()=>{const m=document.getElementById('p-msgs');m.scrollTop=m.scrollHeight-m.clientHeight-300;m.dispatchEvent(new Event('scroll'));})()"); await espera(250);
      igual(await cab(), 0, "subiendo: plegada");
      await ev("(()=>{const m=document.getElementById('p-msgs');m.scrollTop=m.scrollHeight;m.dispatchEvent(new Event('scroll'));})()"); await espera(250);
      igual((await cab()) > 0, true, "abajo: otra vez");
    });

    for (const [w, h] of [[812, 375], [915, 412]]) {
      await prueba(`v633 chat de la A en horizontal ${w}×${h}: la caja al lado, no tapa el último y sin scroll de lado`, async () => {
        await pantalla(w, h, true); await va(of.url, listo); await abreConDedo("633.1");
        const m = await mide(); console.log("    " + JSON.stringify(m));
        igual({ ancho: m.texto >= 0.9 * m.columna, fuente: m.fuente >= 15, cab: m.cab <= 56, tapa: m.tapa, hscroll: m.hscroll, dentro: m.dentro, peq: m.peq },
          { ancho: true, fuente: true, cab: true, tapa: false, hscroll: false, dentro: true, peq: [] }, `texto ${m.texto}/${m.columna} px de la columna`);
        await atras();
      });
    }

    await prueba("v633 el PC no cambia: sin vista del móvil ni sus estilos, el panel de siempre", async () => {
      await pantalla(1400, 900, false, 1920, 1080); await va(of.url); await ev("abrir('633.1')"); await espera(500);
      igual(await ev("[document.documentElement.className.includes('mv-'),!!document.getElementById('movil-vistas'),getComputedStyle(document.querySelector('#p-msgs .msg .c')).fontSize]"), [false, true, "14.5px"], "PC: letra de siempre (var(--t-m))");
      // (v664: en el PC movil-vistas.js pone el «Menú» sobre el Refugio, así que sus estilos sí están; el PC sigue sin html.mv-* y con su letra)
    });
    await prueba("v633 sin errores en la página", async () => { igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 3), [], "errores"); });
  } finally { if (N) await N.cierra(); of.cierra(); }
};
