// reorden-refugio.js - v645 (26/11, Humano, vídeo del PC: «todo carga de golpe» y «las puertas parpadean»). En la oficina real los
// estados cambian sin parar y cada cambio reordena las salas (PRIO en index.html): la geometría del Refugio cambia. Hasta v645,
// sincroniza() tiraba entonces la caché de capas entera (cada sala se repintaba de golpe a escala barata, sin fundido, y se perdía la
// precarga de v636) y cerraba de golpe todas las puertas abiertas. v636 pasaba sus pruebas porque allí los datos no cambian nunca.
// Aquí, al tamaño del PC de Humano (3840×2160 al 150 % → 2560×1440, dpr 1,5), de cerca y con la cámara quieta, una IA cruza una puerta
// y a media apertura un tema pasa de «marcha» a «pausa» (las salas se reordenan):
//  1) en los 40 fotogramas siguientes no se rehacen más de 30 capas (antes: ~100 en el mismo fotograma y ~140 en 40) y la caché no se
//     vacía (los Mpx no bajan más de un 20 %);
//  2) ninguna puerta que sigue en el mismo hueco baja de golpe (más de 0,25 de apertura entre dos fotogramas pintados).
// Edge headless por CDP, datos inventados, reloj de fotogramas fijo (refugio-reloj.js). Antes: rojo. Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const base = require("./lod-suave-refugio.js").estado;
let pausa = false;
function estado() {
  const e = base(), b = base();
  e.hilos = Array.from({ length: 16 }, (_, i) => { const h = JSON.parse(JSON.stringify(b.hilos[i % 10])); h.ts = "400." + i; h.titulo = h.tema = "Tema " + i;
    // v746: los importantes (humano/parado/frenado) van solos en su planta; con «parado» en marcha sigue habiendo plantas compartidas con gente
    if (h.estado === "parado") Object.assign(h, { estado: "marcha", caja: "trabajando", enMarcha: [h.participan[0]], trabajan: [{ ia: h.participan[0], desde: h.desde }] });
    // y cada tema con su propia IA (en la base los temas i e i+10, e i e i+5, compartían IA: manda_a podía mover la copia equivocada)
    const ia = h.participan[0] + " " + i, cambia = (x) => (x === h.participan[0] ? ia : x);
    Object.assign(h, { participan: [ia], enMarcha: h.enMarcha.map(cambia), trabajan: h.trabajan.map((w) => ({ ...w, ia: cambia(w.ia) })), ult: { ...h.ult, quien: ia } }); return h; });
  e.monis = e.hilos.map((h) => ({ ...b.monis[0], id: "m" + h.participan[0], nombre: h.participan[0], ia: h.participan[0] }));
  if (pausa) Object.assign(e.hilos[0], { estado: "pausa", caja: "trabajando", enMarcha: [], trabajan: [] });
  return e;
}
// por fotograma pintado: capas hechas, Mpx de la caché, el orden de las salas (cambia = se han reordenado), las puertas (planta y bordes)
// y la apertura de cada una
const GRABA = `(()=>{ const orden=()=>refugioVivo.salas().map(s=>s.id).join(); window.__r={on:true,f:[],d0:refugioVivo.motor().dibujos,o:orden()};
  const tick=()=>{ if(!__r.on) return; const m=refugioVivo.motor(); if(m.dibujos!==__r.d0){ __r.d0=m.dibujos; const c=refugioVivo.capas(), o=orden();
      __r.f.push({hechas:c.hechas,mpx:c.mpx,cambia:o!==__r.o,nav:refugioVivo.nav().puertas.map(p=>[p.id,p.r,p.m0,p.m1]),pu:refugioVivo.puertas?refugioVivo.puertas():null}); __r.o=o; }
    requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

// v746: si la torre vieja está de «viaje» (una IA cambia de sala), pinta() deja el estado en __pendiente y lo pinta al acabar: si eso
// cae a media prueba, la geometría cambia sola (y se pierde la ruta de quien cruza). Se vuelca ya, antes de grabar y tras el cambio.
const VUELCA = "(()=>{ if(window.__pendiente){ const jj=window.__pendiente; window.__pendiente=null; ultimoSalas=\"\"; pintaTorre(jj); } viajando=false; })()";

module.exports = async ({ prueba, igual }) => {
  console.log("v645: el Refugio no repinta todo de golpe ni cierra las puertas de golpe cuando las salas se reordenan");
  const hay = await conNavegador("reorden-refugio", estado, async ({ ev, abre, errores }) => {
    const { esperaF, hastaF, fija } = require("./refugio-reloj.js").reloj(ev);
    await prueba("v645: PC 2560×1440 (dpr 1,5): al reordenarse las salas, la caché sigue y las puertas no se cierran de golpe", async () => {
      pausa = false; await abre(2560, 1440, 1.5, false); await fija();
      await ev("window.refugioVivo.lleno(true)"); await esperaF(1000);
      const conPuertas = (await ev("typeof refugioVivo.puertas")) === "function";   // antes de v645 no existía: la apertura no se puede leer
      // una puerta entre dos salas de una fila que no se mueve al reordenar (la del tema 0 se mueve), con alguien al lado para cruzarla
      // (v746: alguien que esté solo en una sala, a un lado u otro: si la misma IA está en las dos, manda_a mueve la que ya está en destino)
      const p = await ev(`(()=>{ const nav=refugioVivo.nav(), c=refugioVivo.censo(), r0=(nav.filas.findIndex(f=>(f||[]).some(s=>s.id==='t:400.0')));
        for(const pu of nav.puertas){ if(!pu.salaA||!pu.salaB||pu.r===r0) continue; for(const [de,a_] of [[pu.salaB,pu.salaA],[pu.salaA,pu.salaB]]){ const a=c.find(e=>!e.enRuta&&e.salaId===de&&c.filter(x=>x.ia===e.ia).length===1); if(a){ const s=nav.filas[pu.r].find(x=>x.id===a_); return {id:pu.id,x:pu.x,ia:a.ia,destino:a_,y:s.y+s.h/2}; } } } return null })()`);
      if (!p) throw new Error("no hay una puerta con alguien al lado para cruzarla");
      await ev(VUELCA); await esperaF(300);
      await ev(`refugioVivo.mira(${p.x},${p.y},1.3)`); await esperaF(4000);   // reposo: caché llena y precarga
      await ev(GRABA); await esperaF(200);
      if (!(await ev(`refugioVivo.manda_a(${JSON.stringify(p.ia)},${JSON.stringify(p.destino)})`))) throw new Error("no sale hacia la otra sala");
      if (conPuertas) await hastaF(`(refugioVivo.puertas().find(x=>x.id===${JSON.stringify(p.id)})||{a:0}).a>.6`, "la puerta abierta", 8000); else await esperaF(1500);
      pausa = true; await ev("carga()");
      await ev(VUELCA);
      await hastaF("__r.f.some(x=>x.cambia)", "el reorden de las salas", 4000); await esperaF(800);
      const f = await ev("__r.on=false,__r.f"), i = f.findIndex((x) => x.cambia), a = f[Math.max(0, i - 1)], c = f[Math.min(f.length - 1, i + 40)];
      const geo = (x) => new Map((x.nav || []).map((d) => [d[0], d.slice(1).join()])), navAntes = geo(a), navDesp = geo(f[i]);
      const malos = [];
      if (c.hechas - a.hechas > 30) malos.push(`se rehacen ${c.hechas - a.hechas} capas en los 40 fotogramas tras el reorden (${f[i].hechas - a.hechas} en el mismo)`);
      if (Math.min(...f.slice(i, i + 40).map((x) => x.mpx)) < a.mpx * .8) malos.push(`la caché se vacía: ${a.mpx} → ${Math.min(...f.slice(i, i + 40).map((x) => x.mpx))} Mpx`);
      const abierta = (a.pu || []).find((x) => x.id === p.id);
      if (!abierta || abierta.a < .3) malos.push("la puerta no estaba abierta al reordenar (prueba mal montada)");
      // las puertas que siguen en el mismo hueco (misma planta y mismos bordes) y la que se estaba cruzando
      const sigue = (id) => id === p.id || (navAntes.has(id) && navAntes.get(id) === navDesp.get(id));
      if (!conPuertas) malos.push("refugioVivo.puertas() no existe: no se puede leer la apertura de las puertas");
      if (navAntes.get(p.id) !== navDesp.get(p.id)) malos.push(`la puerta ${p.id} cambia de hueco al reordenar (prueba mal montada)`);
      for (let k = Math.max(1, i); k < Math.min(f.length, i + 40); k++) {
        const antes = new Map((f[k - 1].pu || []).map((x) => [x.id, x.a])), ahora = new Map((f[k].pu || []).map((x) => [x.id, x.a]));
        for (const [id, v] of antes) if (v > .3 && sigue(id) && (ahora.get(id) || 0) < v - .25) malos.push(`la puerta ${id} se cierra de golpe (${v} → ${ahora.get(id) || 0})`);
      }
      igual(malos, [], "reorden de salas");
    });
    await prueba("v645: el Refugio pinta sin errores al reordenarse", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V645_PUB || undefined);
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba el reorden del Refugio");
};
