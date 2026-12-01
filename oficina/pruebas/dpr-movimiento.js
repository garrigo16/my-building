// dpr-movimiento.js - v748. Mientras la cámara se mueve (arrastre), el lienzo del
// Refugio se pinta a 2/3 del dpr (mínimo 1): ~44 % de los píxeles por fotograma. En reposo, el lienzo es EXACTAMENTE el de siempre.
// A una pantalla ancha (2551×425 CSS, dpr 1,5), datos de capas-quietas-refugio.js, reloj de fotogramas fijo, arrastre por CDP:
//  1) durante el arrastre el lienzo es más pequeño que en reposo;
//  2) al soltar (y parar) vuelve al tamaño exacto de reposo.
// Medida (DPR_VER=1): píxeles de lienzo por fotograma pintado durante el arrastre.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const estado = require("./capas-quietas-refugio.js").estado;
const TAM = "(()=>{const l=document.getElementById('rv-lienzo');return [l.width,l.height]})()";
const GRABA = `(()=>{ window.__p={on:true,n:0,px:0,min:1e12,d0:refugioVivo.motor().dibujos};
  const tick=()=>{ if(!__p.on) return; const m=refugioVivo.motor(); if(m.dibujos!==__p.d0){ __p.d0=m.dibujos; const l=document.getElementById('rv-lienzo'), q=l.width*l.height; __p.n++; __p.px+=q; __p.min=Math.min(__p.min,q); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v748: al mover la cámara, el Refugio se pinta a menos resolución; en reposo, la de siempre");
  const hay = await conNavegador("dpr-movimiento", estado, async ({ ev, abre, manda, sesion, errores }) => {
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    await prueba("v748: 2551×425 (dpr 1,5): al arrastrar el lienzo baja de resolución y al soltar vuelve exactamente a la de reposo", async () => {
      await abre(2551, 425, 1.5, false); await ev("window.refugioVivo.lleno(true)"); await espera(1500); await fija();
      try {
        await esperaF(3000);   // reposo
        const r0 = await ev(TAM);
        const V = await ev("(()=>{const r=document.getElementById('rv-vista').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(r.height,innerHeight-r.top)/2}})()");
        const pulsa = (type, x, y) => manda("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }, sesion());
        await ev(GRABA);
        await pulsa("mousePressed", V.x, V.y); let rm = null;
        for (let i = 1; i <= 24; i++) { await pulsa("mouseMoved", V.x - 12 * i, V.y); await esperaF(16); if (i === 16) rm = await ev(TAM); }
        await pulsa("mouseReleased", V.x - 288, V.y);
        const p = await ev("__p.on=false,{n:__p.n,px:__p.px,min:__p.min}");
        await esperaF(800);
        const r1 = await ev(TAM);
        const medio = Math.round(p.px / Math.max(1, p.n));
        if (process.env.DPR_VER) console.log(`      reposo ${r0.join("×")} (${r0[0] * r0[1]} px) · arrastre ${rm.join("×")} · ${p.n} fotogramas, ${medio} px/fotograma de media · al soltar ${r1.join("×")}`);
        igual({ baja: rm[0] < r0[0] && rm[1] < r0[1], vuelve: r1.join("×") }, { baja: true, vuelve: r0.join("×") }, `lienzo reposo ${r0.join("×")}, arrastrando ${rm.join("×")}, al soltar ${r1.join("×")} (${medio} px/fotograma)`);
      } finally { await fija(false); }
    });
    await prueba("v748: el Refugio pinta sin errores al cambiar de resolución", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  });
  if (!hay) console.log("  ⚠ sin navegador headless: no se comprueba la resolución en movimiento");
};
