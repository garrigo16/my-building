// tema-limpio.js - v665: la vista de un tema sin «spaguetti». Humano (26/11, con una captura): «que no vuelva a aparecer el formato
// spaguetti ese y porfavor refactorizamelo y hazmelo mas Util que se note un diseño bueno». Entre la cabecera y la conversación había
// hasta 5 franjas apiladas (las otras conversaciones del tema, «¿Ya está?», Salesforce, notas, relevo) más el cuadro grande del principio.
// Ahora: arriba, UNA línea con el estado y LA acción siguiente (un solo botón principal); la gestión, en el menú «⋯ Más» (cerrado
// por defecto y sin empujar el hilo); las plantillas, en un desplegable. Falla si entre la cabecera y el primer mensaje hay más de
// 2 bloques visibles, si falta en «Más» alguna función de las franjas antiguas o si hay más de un botón principal arriba.
// PC 1920×1080 y móvil 375×812 (vista A). Antes: rojo. Después: verde. Headless contra una oficina falsa (navegador-cdp.js).
"use strict";
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera } = require("./navegador-cdp.js");

module.exports = async ({ prueba, igual }) => {
  console.log("vista de un tema: cabecera, una línea de estado y el hilo (la gestión en «⋯ Más»)");
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba la vista del tema"); return; }
  const Real = global.FechaReal || Date, t = Real.now();
  const txt = ["PRUEBA v665: revisad el proceso de citas de prueba.", "Hay 23 citas de prueba creadas el 19/11; el tope es 40.", "Decisión pendiente: ¿borramos las 23 y relanzamos acotado a 10?"];
  const msgs = Array.from({ length: 6 }, (_, i) => ({ quien: ["Humano", "Claude", "Coo"][i % 3], texto: txt[i % 3], t: t - (7 - i) * 6e4 }));
  const E = () => estadoBase({ hilos: [
    hilo("1764665000.000100", "PRUEBA v665 · citas de prueba que no llegan", { tema: "PRUEBA v665 · Revisión de citas", estado: "espera_otro", caja: "trabajando", msgs, n: 70, sf: { modo: "apagado", por: ["Salesforce"] }, ult: msgs[5] }),
    hilo("1764665000.000200", "PRUEBA v665 · otra conversación del mismo tema", { tema: "PRUEBA v665 · Revisión de citas", msgs: msgs.slice(0, 2), n: 2 }),
  ] });
  const of = await oficinaFalsa(E);
  let N = null;
  // bloques visibles (≥ 24 px de alto) entre la cabecera y el primer mensaje: hijos de #panel y de #p-msgs antes del 1er .msg
  const mide = `(()=>{const p=document.getElementById('panel'),cab=p.querySelector('.p-cab'),ms=document.getElementById('p-msgs');
    const vis=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.height>=24&&r.width>0&&s.position!=='absolute'&&s.position!=='fixed'};
    const bl=[];let e=cab.nextElementSibling;while(e&&e!==ms){if(vis(e))bl.push(e.id||e.className);e=e.nextElementSibling;}
    if(ms)for(const c of ms.children){if(c.matches('.msg')||c.querySelector('.msg'))break;if(vis(c))bl.push('msgs>'+(c.id||c.className||c.tagName));}
    const mas=document.getElementById('p-mas'),en=id=>!!(mas&&mas.querySelector('#'+id));
    const sig=document.getElementById('p-sig'),pl=document.querySelector('#p-plantillas details');
    return {bloques:bl.length,cuales:bl.join(' | '),masCerrado:!mas||!mas.open,boton:!!document.getElementById('p-mas-btn'),
      enMas:['p-marca','p-apuntes','p-relevo'].filter(en),sf:!!(mas&&/Salesforce/.test(mas.textContent)),
      otros:!!document.getElementById('p-otros')&&/Revisión de citas/.test(document.getElementById('p-otros').textContent),
      pri:sig?sig.querySelectorAll('.btn.pri').length:-1,sigBoton:sig?sig.querySelectorAll('button').length:0,plantillasCerradas:!!pl&&!pl.open}})()`;
  try {
    for (const [nom, w, h, movil] of [["PC 1920×1080", 1920, 1080, false], ["móvil 375×812", 375, 812, true]]) {
      await prueba(`v665 tema limpio en ${nom}: como mucho 2 bloques entre la cabecera y el hilo, la gestión en «⋯ Más», un solo botón principal`, async () => {
        if (N) { await N.cierra(); N = null; }
        N = await abreNavegador({ ancho: w, alto: h, movil });
        await N.va(of.url + (movil ? "?movil=a" : ""), "!!(typeof J!=='undefined'&&J&&J.hilos&&J.hilos.length)");
        await N.ev("localStorage.setItem('oficina-p-mas','1')");   // antes «Gestionar el tema» se recordaba abierto: no debe quedarse abierto
        await N.ev("abrir('1764665000.000100')"); await espera(900);
        const m = await N.ev(mide); console.log("    " + JSON.stringify(m));
        igual({ bloques: m.bloques <= 2, masCerrado: m.masCerrado, boton: m.boton, enMas: m.enMas, sf: m.sf, otros: m.otros, pri: m.pri <= 1 && m.sigBoton === 1, plantillas: m.plantillasCerradas },
          { bloques: true, masCerrado: true, boton: true, enMas: ["p-marca", "p-apuntes", "p-relevo"], sf: true, otros: true, pri: true, plantillas: true },
          `${m.bloques} bloques entre la cabecera y el hilo: ${m.cuales}`);
        // «Más» se abre con su botón y se cierra con Esc, sin errores
        const ab = await N.ev("(()=>{document.getElementById('p-mas-btn').click();return document.getElementById('p-mas').open})()");
        await N.ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await espera(100);
        igual([ab, await N.ev("document.getElementById('p-mas').open"), await N.ev("document.body.classList.contains('abierto')")], [true, false, true], "«Más» abre y Esc lo cierra sin cerrar el tema");
        igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 3), [], "errores");
      });
    }
  } finally { if (N) await N.cierra(); of.cierra(); }
};
