// desliza-refugio.js - v666b (27/11, lista de Humano: al cambiar el estado de un tema las salas del Refugio se reordenan y SALTAN de golpe
// a su sitio nuevo; v666 quitó el parpadeo de capas y dejó anotado «el salto de salas al reordenar sigue hasta v666b»). Ahora cada sala
// que cambia de sitio se desliza del viejo al nuevo (~420 ms), sin rehacer capas ni láminas.
// Aquí, a la pantalla de Humano (3826×638 reales = 2551×425 CSS, dpr 1,5), datos inventados (los de capas-quietas-refugio.js), reloj de
// fotogramas fijo (refugio-reloj.js) y la cámara quieta: tras el reposo, dos reordenaciones (temas que esperan a la IA ↔ a otro). En cada
// fotograma pintado se lee dónde está el rótulo de cada sala (en coordenadas del mundo, con la cámara de ese fotograma):
//  1) alguna sala cambia de sitio (si no, la prueba no mide nada);
//  2) cada sala que cambia de sitio pasa por fotogramas intermedios (entre el sitio viejo y el nuevo, ni en uno ni en otro) y avanza sin
//     volver atrás: no salta;
//  3) llega a su sitio nuevo y se queda;
//  4) en la reordenación no se rehace ninguna capa (contador «rehechas» de la caché) ni ninguna lámina.
// chrome-headless-shell por CDP, perfil temporal. Antes: rojo. Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const estado = require("./capas-quietas-refugio.js").estado;
const CUENTA = "(()=>{ const m=refugioVivo.motor(); return {h:m.capas.hechas,r:m.capas.rehechas||0,l:m.laminas.rehechas||0}; })()";
const REORDENA = (k) => `(()=>{ window.__J0=window.__J0||J; let j; if(${k}%2){ j=JSON.parse(JSON.stringify(__J0)); const W={espera_ia:'espera_otro',espera_otro:'espera_ia'}; for(const h of j.hilos) if(W[h.estado]) h.estado=W[h.estado]; } else j=__J0; J=j; pintaTorre(j); return true; })()`;
// por fotograma pintado: el sitio (mundo) de cada rótulo de sala
const GRABA = `(()=>{ window.__d={on:true,f:[],d0:refugioVivo.motor().dibujos};
  const lee=()=>{ const c=refugioVivo.camara(), o={}; for(const b of document.querySelectorAll('#rv-salas .rv-sala, .rv-sala')){ const m=/translate\\(([-\\d.]+)px,\\s*([-\\d.]+)px\\)/.exec(b.style.transform||''); if(!m||o[b.dataset.id]) continue;
      o[b.dataset.id]=[c.cam.x+(+m[1]-c.vw/2)/c.cam.z, c.cam.y+(+m[2]-c.vh/2)/c.cam.z]; } return o; };
  const tick=()=>{ if(!__d.on) return; const m=refugioVivo.motor(); if(m.dibujos!==__d.d0){ __d.d0=m.dibujos; __d.f.push(lee()); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v666b: al reordenarse, las salas del Refugio se deslizan a su sitio nuevo (no saltan) sin rehacer capas ni láminas");
  const hay = await conNavegador("desliza-refugio", estado, async ({ ev, abre, errores }) => {
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    await prueba("v666b: 3826×638 (dpr 1,5): al reordenar, cada sala que se mueve pasa por sitios intermedios, llega al nuevo, y 0 capas rehechas y 0 láminas", async () => {
      await abre(2551, 425, 1.5, false); await ev("document.getElementById('rv-lleno')&&document.getElementById('rv-lleno').click()"); await espera(1500); await fija();
      try {
        await ev("window.RefugioPersonajes.pinta=()=>{};refugioVivo.sinGente&&refugioVivo.sinGente(true)");
        await esperaF(8000);   // reposo: caché y precarga
        const malos = [], vista = [];
        for (const k of [1, 2]) {
          const a = await ev(CUENTA);
          await ev(GRABA); await esperaF(150);
          await ev(REORDENA(k)); await esperaF(1500);
          const f = await ev("__d.on=false,__d.f"), b = await ev(CUENTA);
          if (b.r - a.r > 0) malos.push(`reordenar ${k}: ${b.r - a.r} capas rehechas`);
          if (b.l - a.l > 0) malos.push(`reordenar ${k}: ${b.l - a.l} láminas rehechas`);
          if (f.length < 20) { malos.push(`reordenar ${k}: solo ${f.length} fotogramas grabados`); continue; }
          const ini = f[0], fin = f[f.length - 1]; let mueven = 0, saltan = 0;
          for (const id of Object.keys(fin)) {
            const p0 = ini[id], p1 = fin[id]; if (!p0) continue;
            const D = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (D < 4) continue; mueven++;
            // avance de 0 (sitio viejo) a 1 (nuevo) en cada fotograma, proyectado sobre el camino
            const u = f.filter((x) => x[id]).map((x) => ((x[id][0] - p0[0]) * (p1[0] - p0[0]) + (x[id][1] - p0[1]) * (p1[1] - p0[1])) / (D * D));
            const medio = u.filter((v) => v > .05 && v < .95).length;
            let atras = 0, salto = 0; for (let i = 1; i < u.length; i++) { if (u[i] < u[i - 1] - .02) atras++; salto = Math.max(salto, u[i] - u[i - 1]); }
            if (medio < 3 || salto > .6) { saltan++; if (saltan <= 3) malos.push(`reordenar ${k}: ${id} salta (${medio} fotogramas a medio camino, mayor paso ${(salto * 100).toFixed(0)} % de ${D.toFixed(0)} px)`); }
            if (atras) malos.push(`reordenar ${k}: ${id} vuelve atrás ${atras} veces`);
            const ult = f.slice(-10).map((x) => x[id]).filter(Boolean);
            if (ult.some((q) => Math.hypot(q[0] - p1[0], q[1] - p1[1]) > .6)) malos.push(`reordenar ${k}: ${id} no se queda en su sitio nuevo`);
          }
          vista.push(`reordenar ${k}: ${mueven} salas se mueven, ${saltan} saltan, ${f.length} fotogramas, ${b.h - a.h} capas hechas (${b.r - a.r} rehechas), ${b.l - a.l} láminas`);
          if (!mueven) malos.push(`reordenar ${k}: ninguna sala cambia de sitio (no se mide)`);
        }
        if (process.env.V666B_VER) console.log("      " + vista.join(" · "));
        igual(malos, [], "reordenación (" + vista.join(" · ") + ")");
      } finally { await fija(false); }
    });
    await prueba("v666b: el Refugio pinta sin errores al deslizar las salas", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V666B_PUB || undefined);
  if (!hay) console.log("  ⚠ sin navegador headless: no se comprueba que las salas se deslicen al reordenar");
};
