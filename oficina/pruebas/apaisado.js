// apaisado.js - v625: el móvil en HORIZONTAL (Humano, 25/11: «en horizontal el teclado tapa el chat, la cabecera del tema con
// Fijar/Slack ocupa media pantalla, el edificio queda cortado»). Con el teléfono girado (812×375 y 915×412): cabecera del tema en una
// línea (📌 y ↗ como iconos), conversación y respuesta lado a lado, la caja de escribir visible con el teclado (la pantalla encoge:
// interactive-widget=resizes-content + visualViewport) y el Refugio cabe entero. El PC (≥1024 sin táctil, aunque la ventana sea
// pequeña) no cambia. Antes: rojo. Después: verde. Navegador headless por CDP contra una oficina falsa (navegador-cdp.js).
"use strict";
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera } = require("./navegador-cdp.js");

module.exports = async ({ prueba, igual }) => {
  console.log("móvil apaisado: cabecera del tema en una línea, respuesta visible con teclado y el Refugio entero");
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el apaisado"); return; }
  const largo = "Un título de tema muy largo que antes ocupaba dos o tres líneas en la cabecera del panel del tema";
  let muchos = false;   // (un edificio alto: con 3 temas cabe entero a cualquier zoom)
  const E = () => estadoBase({ hilos: [hilo("500.1", largo), hilo("500.2", "Otro tema"), hilo("500.3", "Tercero", { caja: "esperando", estado: "espera_otro" }), ...(muchos ? Array.from({ length: 14 }, (_, i) => hilo("510." + i, "Tema de relleno " + i, { caja: "esperando", estado: "espera_otro" })) : [])], deTi: [{ hilo: "500.1" }] });
  const of = await oficinaFalsa(E);
  let N = null;
  try {
    N = await abreNavegador({ ancho: 812, alto: 375, movil: true });
    const { ev, hasta, va, pantalla } = N;
    const panel = () => ev(`(()=>{const p=document.getElementById('panel'),c=p.querySelector('.p-cab'),h=document.getElementById('p-tit'),r=p.querySelector('.p-resp'),m=document.getElementById('p-msgs'),bb=x=>x.getBoundingClientRect();
      return {apaisado:document.documentElement.classList.contains('apaisado'),cab:Math.round(bb(c).height),unaLinea:bb(h).height<30,fijar:bb(document.getElementById('p-fijar')).width<=48,slack:bb(document.getElementById('p-slack')).width<=48,
        ladoALado:bb(r).left>=bb(m).right-1&&bb(r).top<bb(m).bottom,respDentro:bb(r).bottom<=innerHeight+1&&bb(r).top>=0}})()`);
    for (const [w, h] of [[812, 375], [915, 412]]) {
      await prueba(`v625 apaisado ${w}×${h}: el tema, cabecera en una línea (📌 ↗ iconos) y la respuesta al lado, a la vista`, async () => {
        await pantalla(w, h, true); await va(of.url);
        await ev("abrir('500.1')"); await hasta("document.body.classList.contains('abierto')", "el tema"); await espera(400);
        const p = await panel(); igual(p.cab <= 56, true, "cabecera ≤ 56 px (antes ~110): " + p.cab);
        igual({ ...p, cab: 0 }, { apaisado: true, cab: 0, unaLinea: true, fijar: true, slack: true, ladoALado: true, respDentro: true }, "una línea, iconos, lado a lado, dentro de la pantalla");
      });
    }
    await prueba("v625 apaisado: con el teclado (la pantalla encoge a 170 px) la caja de escribir sigue a la vista y la cabecera se aparta", async () => {
      await pantalla(812, 375, true); await va(of.url); await ev("abrir('500.1')"); await hasta("document.body.classList.contains('abierto')", "el tema"); await espera(300);
      await ev("document.getElementById('panel').classList.add('escribiendo'); const t=document.getElementById('p-txt'); t.focus(); 1"); await espera(200);
      await pantalla(812, 170, true, 812, 375); await espera(700); await ev("oficinaPantalla.mira(); 1"); await espera(200);
      igual(await ev(`(()=>{const t=document.getElementById('p-txt').getBoundingClientRect(),c=document.querySelector('#panel .p-cab');
        return {teclado:document.documentElement.classList.contains('teclado'),visible:t.height>=40&&t.top>=0&&t.bottom<=innerHeight+1,cab:getComputedStyle(c).display}})()`),
        { teclado: true, visible: true, cab: "none" }, "teclado: caja visible, sin cabecera");
      await ev("document.activeElement.blur(); 1"); await pantalla(812, 375, true); await espera(600); await ev("oficinaPantalla.mira(); 1");
      igual(await ev("document.documentElement.classList.contains('teclado')"), false, "sin teclado, todo vuelve");
    });
    await prueba("v625 apaisado: el Refugio cabe en la pantalla y se ve el edificio entero de alto; en vertical, como siempre", async () => {
      const conRefugio = "!!(window.refugioVivo&&refugioVivo.camara&&J&&J.hilos)", lleno = async (q) => { await ev("document.getElementById('rv-lleno').click(); 1"); await hasta("refugioVivo.camara().vw>0", q); await espera(1200); };
      muchos = true; await pantalla(812, 375, true); await va(of.url, conRefugio); await lleno("el Refugio apaisado");
      const c = await ev("(()=>{const c=refugioVivo.camara(),v=document.getElementById('rv-vista').getBoundingClientRect(),b=document.querySelector('.rv-barra').getBoundingClientRect();return {zMin:c.zMin,z:c.obj.z,cabe:Math.round(v.bottom)<=innerHeight&&b.top>=0}})()");
      igual([c.zMin < 44 / 146, Math.abs(c.z - c.zMin) < 1e-6, c.cabe], [true, true, true], "apaisado: se aleja más que el tope de siempre (0,30) y encuadra el edificio entero: " + JSON.stringify(c));
      await pantalla(375, 812, true); await va(of.url, conRefugio); await lleno("el Refugio en vertical");
      igual(await ev("refugioVivo.camara().zMin>=44/146-1e-9&&!document.documentElement.classList.contains('apaisado')"), true, "vertical: el tope de siempre");
    });
    await prueba("v625 apaisado: el PC no cambia (1400×900 y también una ventana pequeña de 812×375 en una pantalla grande sin táctil)", async () => {
      for (const [w, h] of [[1400, 900], [812, 375]]) {
        await pantalla(w, h, false, 1920, 1080); await va(of.url); await ev("abrir('500.1')"); await hasta("document.body.classList.contains('abierto')", "el tema"); await espera(300);
        igual(await ev("({apaisado:document.documentElement.classList.contains('apaisado'),panel:getComputedStyle(document.getElementById('panel')).display,cab:getComputedStyle(document.querySelector('header')).position})"),
          { apaisado: false, panel: "flex", cab: "sticky" }, `PC ${w}×${h}: sin apaisado`);
      }
    });
    await prueba("v625 apaisado: sin errores en la página", async () => { igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  } finally { if (N) await N.cierra(); of.cierra(); }
};
