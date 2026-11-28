// lod-suave-refugio.js - v636 (25/11, Humano: «¿no puede ser una transición suave en vez de cargar el pop-in de golpe?»). Al acercar
// el zoom, la escala nítida de cada capa y el detalle del casco (nivel z 0,62 / 1,1 / 1,75) entraban de golpe, sala a sala y a veces
// segundos después de parar: la capa nítida no estaba hecha hasta que hacía falta y se cambiaba sin transición.
// Se acerca con la rueda cruzando el umbral de z 1,1 (detalle 1 → 2 y escala 2 → 3 con dpr 2) y se mira cada fotograma pintado:
//  1) antes de acercar, las capas de lo que se verá ya están hechas a la escala de llegada (precarga en tiempo libre);
//  2) con la cámara ya quieta, ningún fotograma cambia de golpe más del X % de los píxeles (cambio de más de 32/255 en algún canal).
// X = 1 %. Lo que sí se mueve con la cámara quieta (la gente, que nunca se funde, y las animaciones) cambia en reposo como mucho un
// 0,13 % por fotograma en este estado (se mide aquí mismo como «ruido»: si pasa de X, la prueba lo dice y no cuenta). El cambio de
// detalle de golpe medido antes del arreglo: 3,8 % en un fotograma (escritorio) y 1,4 % (móvil), seguido de goteos del 0,4-0,6 % según
// llegaban las capas nítidas. X queda a ~8 veces el ruido y por debajo del menor salto real. Con el fundido de 250 ms (15 fotogramas a
// 60 Hz) cada fotograma solo cambia 1/15 de la diferencia, por debajo del umbral de 32/255 en casi todo píxel.
// Solo cuentan los fotogramas desde que se apaga el modo cámara (el gesto ha acabado) y con la cámara quieta (menos de 0,5 px).
// Tiempos con el reloj de fotogramas fijo de v626 (refugio-reloj.js). Antes: rojo. Después: verde. Edge headless por CDP, datos inventados.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
const X = 1;
const PROY = ["Salesforce", "Oficina", "Relevo", "Aely", "Datos"], IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"], ESTS = ["marcha", "humano", "parado", "espera_ia", "pausa", "humano"];
function estado() {
  const t = Real.now(), n = 10;
  const hilos = Array.from({ length: n }, (_, i) => { const est = ESTS[i % ESTS.length], ia = IAS[i % IAS.length], tit = "Tema " + i;
    return { ts: "400." + i, titulo: tit, tema: tit, proyecto: PROY[(i * 3) % PROY.length], url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 636, update: {}, rendimiento: {} };
}
// por fotograma PINTADO: % de píxeles (lienzo a 1/4, sin suavizar: cada píxel muestreado es uno real) que cambian más de 32/255 respecto
// al fotograma pintado anterior, y si la cámara estaba quieta entre los dos
const GRABA = `(()=>{ const L=document.getElementById('rv-lienzo'), r=Math.max(2,Math.ceil(L.width/400)), W=Math.round(L.width/r), H=Math.round(L.height/r), c=document.createElement('canvas'); c.width=W; c.height=H;
  const q=c.getContext('2d',{willReadFrequently:true}); q.imageSmoothingEnabled=false; window.__f={on:false,f:[],p:null,k:null}; let d0=refugioVivo.motor().dibujos;
  const tick=()=>{ const t0=performance.now(), m=refugioVivo.motor(); if(__f.on&&m.dibujos!==d0){ const k=refugioVivo.camara().cam; q.clearRect(0,0,W,H); q.drawImage(L,0,0,W,H); const px=q.getImageData(0,0,W,H).data; let n=0, n2=0;
      if(__f.p) for(let i=0;i<px.length;i+=4){ const p=__f.p; const dd=Math.max(Math.abs(px[i]-p[i]),Math.abs(px[i+1]-p[i+1]),Math.abs(px[i+2]-p[i+2])); if(dd>32) n++; if(dd>12) n2++; }
      const c=refugioVivo.camara(), mv=__f.k?Math.max(Math.abs(k.x-__f.k.x)*k.z,Math.abs(k.y-__f.k.y)*k.z,Math.abs(k.z/__f.k.z-1)*Math.max(c.vw,c.vh)/2):1e9, quieta=mv<.5; __f.f.push({z:+k.z.toFixed(4),quieta,pct:__f.p?+(100*n/(W*H)).toFixed(2):0,p12:__f.p?+(100*n2/(W*H)).toFixed(2):0,cam:m.camara,lod:m.lod}); __f.p=px; __f.k=k; __f.ms=Math.max(__f.ms||0,performance.now()-t0); }
    d0=m.dibujos; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return [W,H]; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v636: al acercar el zoom, el detalle nuevo del Refugio ya está precargado y entra fundido (sin pop-in)");
  const hay = await conNavegador("lod-suave-refugio", estado, async ({ ev, abre, errores, manda, sesion }) => {
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    for (const [q, w, h, dpr, movil, z0, z1] of [["escritorio 1400×900 (dpr 2)", 1400, 900, 2, false, .8, 1.2], ["móvil 375×812 (dpr 3)", 375, 812, 3, true, .8, 1.2]]) {
      if (process.env.V636_SOLO && !q.includes(process.env.V636_SOLO)) continue;
      await prueba(`v636: ${q}: al cruzar el umbral de detalle con la rueda, lo nuevo ya está precargado y ningún fotograma con la cámara quieta cambia más del ${X} % de golpe`, async () => {
        await abre(w, h, dpr, movil); await fija(); let etapa = "reposo";
        try { try {
          await ev(`(()=>{const c=refugioVivo.camara();refugioVivo.mira(c.cam.x,c.cam.y,${z0});document.getElementById('rv-vista').scrollIntoView({block:'start'})})()`); await espera(4000); await esperaF(4000);   // reposo: aquí se precarga
          etapa = "precarga"; const pre = await ev(`typeof refugioVivo.precargado==='function'?Object.assign(refugioVivo.precargado(${z1}),{info:refugioVivo.capas()}):null`);
          const c0 = await ev("refugioVivo.camara()"); if (Math.abs(c0.cam.z - z0) > .01) throw new Error("no se queda en z " + z0 + ": " + c0.cam.z);
          etapa = "graba"; await ev("document.getElementById('rv-vista').scrollIntoView({block:'start'})"); await espera(300); await ev(GRABA); await ev("__f.on=true"); await esperaF(700); const nBase = await ev("__f.f.length");
          const r = await ev("(()=>{const r=document.getElementById('rv-vista').getBoundingClientRect();return {x:r.left+r.width/2,y:Math.min(r.top+r.height/2,innerHeight/2)}})()");
          for (let i = 0; i < 25 && (await ev("refugioVivo.camara().obj.z")) < z1; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x, y: r.y, deltaX: 0, deltaY: -100 }, sesion()); await esperaF(50); }
          etapa = "tras el zoom"; await esperaF(3000); const f = await ev("__f.on=false,__f.f"), c1 = await ev("refugioVivo.camara()");
          if (process.env.V636_CAPTURAS) { const { data } = await manda("Page.captureScreenshot", { format: "png" }, sesion()); require("fs").writeFileSync(require("path").join(process.env.V636_CAPTURAS, `lod-${movil ? "movil" : "escritorio"}.png`), Buffer.from(data, "base64")); }
          const ultC = f.map((x) => x.cam).lastIndexOf(true), base = f.slice(1, nBase), tras = f.slice(Math.max(nBase, ultC + 1)), ruido = Math.max(0, ...base.map((x) => x.pct)), quietos = tras.filter((x) => x.quieta), peor = quietos.reduce((a, x) => (x.pct > a.pct ? x : a), { pct: 0 });
          const lods = [...new Set(tras.map((x) => x.lod))]; if (process.env.V636_VER) console.log("      todos:", tras.map((x) => (x.quieta ? "q" : "m") + (x.cam ? "c" : "") + x.pct + "/" + x.p12).join(" ").slice(0, 3000));
          if (process.env.V636_VER) console.log(`      z ${c0.cam.z.toFixed(2)}→${c1.cam.z.toFixed(2)} lod ${lods} · precarga ${JSON.stringify(pre)} · ruido en reposo ${ruido} % · peor fotograma quieto ${peor.pct} % (${quietos.length} quietos) · serie ${quietos.map((x) => x.pct+"/"+x.p12).filter((p) => p !== "0/0").slice(0,40).join(" ")}`);
          if (c1.cam.z < z1 - .02 || !lods.includes(2)) throw new Error(`la rueda no cruza el umbral (z ${c1.cam.z.toFixed(3)}, detalle ${lods})`);
          if (ruido > X) throw new Error(`no se puede medir: en reposo ya cambia un ${ruido} % por fotograma`);
          const malos = [];
          if (!pre) malos.push("no hay precarga (refugioVivo.precargado no existe)"); else if (pre.no) malos.push(`al cruzar faltaban ${pre.no} de ${pre.si + pre.no} capas a escala ${pre.S}`);
          if (peor.pct > X) malos.push(`un fotograma con la cámara quieta cambia de golpe el ${peor.pct} % de los píxeles (z ${peor.z})`);
          igual(malos, [], "transición de detalle");
        } catch (e) { if (/fotogramas/.test(e.message)) e.message += " (" + etapa + ", graba " + (await ev("window.__f?[__f.ms,__f.f.length]:''").catch(() => "?")) + ", motor " + JSON.stringify(await ev("[refugioVivo.motor().fotogramas,refugioVivo.motor().raf,document.hidden,JSON.stringify(document.getElementById('rv-vista').getBoundingClientRect()),innerHeight,scrollY]").catch(() => "?")) + ")"; throw e; } } finally { await fija(false); }
      });
    }
    await prueba("v636: el Refugio pinta sin errores al precargar y fundir", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V636_PUB || undefined);
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba la transición de detalle del Refugio");
};
module.exports.estado = estado;
