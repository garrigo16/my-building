// capas-quietas-refugio.js - v666 (26/11, Humano: alfombras, detalles y puertas del Refugio que parpadean o aparecen de golpe; regla del
// jefe: 0 capas rehechas). Medido contra producción (.evidencia/v666, 2560×1440 dpr 1,5): con main, en un zoom, un paseo y dos
// reordenaciones se hacían 332 capas de salas (138 rehechas: la misma capa a la misma escala, otra vez) y 176 láminas (casco, puertas y
// alfombra en un lienzo alineado con la pantalla, que se tiraba con cada zoom, paseo o reordenación). Ahora el casco, las puertas, la
// alfombra y el ascensor van en vivo (sin láminas) y las capas de las salas se preparan en reposo en 2 escalas fijas.
// Aquí, a la pantalla de Humano (3826×638 reales = 2551×425 CSS, dpr 1,5), datos inventados y la gente sin pintar: tras el reposo,
// alejar, acercar, acercar al máximo, un paseo, alejar y dos reordenaciones (temas que esperan a la IA ↔ a otro: cambia el sitio de las
// salas, no lo que pintan). No se rehace ninguna lámina; con la cámara (zoom y paseo) no se hace ninguna capa nueva; y ninguna capa
// se rehace a la misma escala (contador «rehechas» de la caché; si no existe, se cuentan todas las capas hechas tras el reposo).
// Las capas NUEVAS al reordenar (una sala que cambia de ancho) se permiten. El salto de las salas al reordenar sigue hasta v666b.
// chrome-headless-shell por CDP, perfil temporal, datos inventados. Antes: rojo. Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
function estado() {
  const e = require("./lod-suave-refugio.js").estado(), b = JSON.parse(JSON.stringify(e.hilos));
  const E = ["espera_ia", "espera_otro", "parado"];
  e.hilos = Array.from({ length: 14 }, (_, i) => { const h = JSON.parse(JSON.stringify(b[i % b.length])); h.ts = "666." + i; h.titulo = h.tema = "Tema " + i; h.estado = E[i % 3]; h.caja = "tuya"; h.enMarcha = []; h.trabajan = []; return h; });
  e.monis = []; return e;
}
const CUENTA = "(()=>{ const m=refugioVivo.motor(); return {f:m.fotogramas,h:m.capas.hechas,r:m.capas.rehechas,l:m.laminas.rehechas||0}; })()";
const REORDENA = (k) => `(async ()=>{ window.__J0=window.__J0||J; const antes=refugioVivo.salas().map(s=>s.id).join(','); let j; if(${k}%2){ j=JSON.parse(JSON.stringify(__J0)); const W={espera_ia:'espera_otro',espera_otro:'espera_ia'}; for(const h of j.hilos) if(W[h.estado]) h.estado=W[h.estado]; } else j=__J0; J=j; pintaTorre(j); await new Promise(r=>setTimeout(r,300)); return antes!==refugioVivo.salas().map(s=>s.id).join(','); })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v666: con zoom, paseo y reordenación el Refugio no rehace capas ni láminas (alfombras, detalles y puertas sin parpadeo)");
  const hay = await conNavegador("capas-quietas-refugio", estado, async ({ ev, abre, errores, manda, sesion }) => {
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    await prueba("v666: 3826×638 (dpr 1,5): tras el reposo, zoom, paseo y dos reordenaciones: 0 láminas rehechas, 0 capas hechas con la cámara y 0 capas rehechas", async () => {
      await abre(2551, 425, 1.5, false); await ev("document.getElementById('rv-lleno')&&document.getElementById('rv-lleno').click()"); await espera(1500); await fija();
      try {
        const r = await ev("(()=>{const c=document.getElementById('rv-lienzo').getBoundingClientRect();return {x:c.x+c.width*.45,y:c.y+c.height*.55}})()");
        await ev("window.RefugioPersonajes.pinta=()=>{};refugioVivo.sinGente&&refugioVivo.sinGente(true)");
        await esperaF(8000);   // reposo: caché y precarga
        const M = (type, x, y, extra) => manda("Input.dispatchMouseEvent", { type, x, y, ...extra }, sesion());
        const rueda = async (dir, k) => { for (let i = 0; i < k; i++) { await M("mouseWheel", r.x, r.y, { deltaX: 0, deltaY: 100 * dir }); await esperaF(50); } };
        const arrastra = async (dx, dy, k) => { await M("mousePressed", r.x, r.y, { button: "left", buttons: 1, clickCount: 1 }); for (let i = 1; i <= k; i++) { await M("mouseMoved", r.x + dx * i / k, r.y + dy * i / k, { button: "left", buttons: 1 }); await esperaF(33); } await M("mouseReleased", r.x + dx, r.y + dy, { button: "left", buttons: 0, clickCount: 1 }); };
        const c0 = await ev(CUENTA), conContador = typeof c0.r === "number", vista = [], malos = []; let mueve = false;
        const gesto = async (et, fn, cam) => { const a = await ev(CUENTA); const x = await fn(); await esperaF(3500); const b = await ev(CUENTA);
          const d = { capas: b.h - a.h, rehechas: conContador ? b.r - a.r : b.h - a.h, laminas: b.l - a.l }; if (x === true) mueve = true;
          vista.push(`${et}: ${d.capas} capas (${d.rehechas} rehechas), ${d.laminas} láminas`);
          if (d.laminas > 0) malos.push(`${et}: ${d.laminas} láminas rehechas`);
          if (d.rehechas > 0 && (cam || conContador)) malos.push(`${et}: ${d.rehechas} capas rehechas${conContador ? "" : " (sin contador: capas hechas)"}`);
          if (cam && d.capas > 0 && conContador) malos.push(`${et}: ${d.capas} capas nuevas con solo mover la cámara`); };
        await gesto("alejar", () => rueda(1, 5), true);
        await gesto("acercar", () => rueda(-1, 6), true);
        await gesto("acercar al máximo", () => rueda(-1, 8), true);
        await gesto("paseo", () => arrastra(-500, 60, 30), true);
        await gesto("alejar otra vez", () => rueda(1, 6), true);
        await gesto("reordenar", () => ev(REORDENA(1)), false);
        await gesto("reordenar otra vez", () => ev(REORDENA(2)), false);
        if (process.env.V666_VER) console.log("      " + vista.join(" · "));
        if (!mueve) malos.push("la reordenación no cambia el orden de las salas: no se mide");
        igual(malos, [], "capas o láminas rehechas (" + vista.join(" · ") + ")");
      } finally { await fija(false); }
    });
    await prueba("v666: el Refugio pinta sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V666_PUB || undefined);
  if (!hay) console.log("  ⚠ sin navegador headless: no se comprueba que el Refugio no rehaga capas ni láminas");
};
module.exports.estado = estado;
