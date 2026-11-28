// quieto-refugio.js - v660 (26/11, Humano, vídeo de las 19:22 en su PC, 4K al 150 %, ya con v654: «me temo que no se ha corregido» y «el
// parpadeo de las hierbas no sé si se arregló, pero también sigue»). Con la cámara quieta, el Refugio no puede cambiar de golpe:
//  1) la hierba y las matas de la superficie parpadeaban en fotogramas sueltos, en reposo y al acabar el zoom. refugio-exterior.js pinta
//     el terreno con un mapa barato (borroso) y losas nítidas; si faltaba UNA losa pintaba el mapa debajo de TODA la vista (sus matas
//     borrosas asomaban por detrás de las nítidas), solo cabían 34 losas y en una pantalla ancha (3826 px) se ven más: se tiraban y
//     rehacían sin parar, y el mapa entraba y salía. Además la hierba de cada losa salía con otra semilla que la del mapa.
//  2) al parar el zoom, las capas de las salas (cartel, tazas, azulejos...) se cambiaban por las del detalle nuevo: si llegaba otra
//     capa a media transición, el fundido empezaba de nuevo desde la última y se veía un salto.
// Aquí, a la pantalla de Humano (3826×638 reales = 2551×425 CSS, dpr 1,5), con la gente quieta (sin nadie andando: lo que se mueve en
// reposo son los pilotos y el agua de los tubos) y el reloj de fotogramas fijo de 60 Hz: reposo, rueda para alejar y acercar, y después
// de cada gesto 3 s quietos. En cada fotograma pintado con la cámara quieta, el % de píxeles que cambian más de 24/255 respecto al anterior
// no puede pasar de X; y en reposo no se rehace ninguna losa del terreno.
// chrome-headless-shell por CDP, perfil temporal, datos inventados. Antes: rojo. Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const X = 0.5, XS = 0.1;   // % de todo el lienzo / % de la franja de la superficie (hierba, matas, árboles: a la derecha del pozo)
function estado() {
  const e = require("./lod-suave-refugio.js").estado(), b = JSON.parse(JSON.stringify(e.hilos));
  // 14 salas (como en producción: más que la pantalla) y nadie trabajando: la gente queda quieta en su sitio
  e.hilos = Array.from({ length: 14 }, (_, i) => { const h = JSON.parse(JSON.stringify(b[i % b.length])); h.ts = "660." + i; h.titulo = h.tema = "Tema " + i; h.estado = i % 3 ? "parado" : "humano"; h.caja = "tuya"; h.enMarcha = []; h.trabajan = []; return h; });
  e.monis = []; return e;
}
const GRABA = `(()=>{ const L=document.getElementById('rv-lienzo'), r=3, W=Math.round(L.width/r), H=Math.round(L.height/r), c=document.createElement('canvas'); c.width=W; c.height=H;
  const q=c.getContext('2d',{willReadFrequently:true}); q.imageSmoothingEnabled=false; window.__q={f:[],p:null,k:null,x0:Math.min(...refugioVivo.nav().filas.flat().filter(s=>s&&s.w>0).map(s=>s.x))}; let d0=refugioVivo.motor().dibujos;
  const tick=()=>{ if(!__q) return; const m=refugioVivo.motor(); if(m.dibujos!==d0){ const k=refugioVivo.camara().cam; q.clearRect(0,0,W,H); q.drawImage(L,0,0,W,H); const px=q.getImageData(0,0,W,H).data; let n=0, ns=0, na=0; const c=refugioVivo.camara(), ex=refugioVivo.exterior(), dp=L.width/c.vw, sx=wx=>((wx-k.x)*k.z+c.vw/2)*dp/r, sy=wy=>((wy-k.y)*k.z+c.vh/2)*dp/r, xa=Math.max(0,Math.ceil(sx(__q.x0))), yb=Math.min(H,Math.floor(sy(ex.Y+4)));
      if(__q.p) for(let i=0;i<px.length;i+=4){ const p=__q.p; if(Math.max(Math.abs(px[i]-p[i]),Math.abs(px[i+1]-p[i+1]),Math.abs(px[i+2]-p[i+2]))>24){ n++; const j=i/4, x=j%W, y=(j-x)/W; if(x>=xa&&y<yb) ns++; } } na=Math.max(1,(W-xa)*Math.max(0,yb));
      const mv=__q.k?Math.max(Math.abs(k.x-__q.k.x)*k.z,Math.abs(k.y-__q.k.y)*k.z,Math.abs(k.z/__q.k.z-1)*Math.max(c.vw,c.vh)/2):1e9;
      __q.f.push({n:m.fotogramas,z:+k.z.toFixed(3),q:mv<.3?1:0,cam:m.camara?1:0,pct:__q.p?+(100*n/(W*H)).toFixed(3):0,sup:__q.p&&yb>0?+(100*ns/na).toFixed(3):0,losas:ex?ex.hechas||0:0}); if(${!!process.env.V660_DUMP}){ const u=L.toDataURL('image/jpeg',.92); if(__q.p&&yb>0&&ns/na*100>0.05&&mv<.3&&!m.camara) (__q.im=__q.im||[]).push({n:m.fotogramas,a:__q.u,b:u}); __q.u=u; } __q.p=px; __q.k=k; }
    d0=m.dibujos; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v660: con la cámara quieta el Refugio no cambia de golpe (la hierba no parpadea y las capas del detalle nuevo entran sin salto)");
  const hay = await conNavegador("quieto-refugio", estado, async ({ ev, abre, errores, manda, sesion }) => {
    const { esperaF, fija } = require("./refugio-reloj.js").reloj(ev);
    await prueba(`v660: 3826×638 (dpr 1,5): en reposo y tras alejar y acercar, la hierba no cambia más del ${XS} % ni el lienzo más del ${X} % en ningún fotograma con la cámara quieta, y en reposo no se rehace ninguna losa`, async () => {
      await abre(2551, 425, 1.5, false); await ev("document.getElementById('rv-lleno')&&document.getElementById('rv-lleno').click()"); await espera(1500); await fija();
      try {
        const r = await ev("(()=>{const c=document.getElementById('rv-lienzo').getBoundingClientRect();return {x:c.x+c.width*.45,y:c.y+c.height*.55}})()");
        // la gente anda y abre puertas: no se pinta (lo que se mide es lo quieto: terreno, hierba, casco y capas)
        await ev("window.RefugioPersonajes.pinta=()=>{}");
        await esperaF(6000);   // reposo: caché, precarga y losas
        await ev(GRABA); await esperaF(2000);
        const tramos = [["reposo", 0, 0]], rueda = async (dir, k) => { for (let i = 0; i < k; i++) { await manda("Input.dispatchMouseEvent", { type: "mouseWheel", x: r.x, y: r.y, deltaX: 0, deltaY: 100 * dir }, sesion()); await esperaF(50); } };
        for (const [et, dir, k] of [["alejar", 1, 5], ["acercar", -1, 6], ["alejar otra vez", 1, 6], ["acercar otra vez", -1, 4]]) { const n0 = await ev("refugioVivo.motor().fotogramas"); await rueda(dir, k); tramos.push([et, n0, await ev("refugioVivo.motor().fotogramas")]); await esperaF(3000); }
        if (process.env.V660_DUMP) { const n = await ev("(__q.im||[]).length"); for (let i = 0; i < Math.min(n, 12); i++) { const x = await ev(`__q.im[${i}]`); for (const k of ["a", "b"]) require("fs").writeFileSync(require("path").join(process.env.V660_DUMP, x.n + k + ".jpg"), Buffer.from(x[k].split(",")[1], "base64")); } }
        const f = await ev("(()=>{const f=__q.f; window.__q=null; return f})()"), malos = [], vista = [];
        for (let t = 0; t < tramos.length; t++) {
          const [et, , fin] = tramos[t], hasta = tramos[t + 1] ? tramos[t + 1][1] : 1e12, sel = f.filter((x) => x.n > fin && x.n < hasta);
          const ult = sel.map((x) => x.cam).lastIndexOf(1), qs = sel.slice(ult + 1).filter((x) => x.q).slice(t ? 0 : 1);
          const peor = qs.reduce((a, x) => (x.pct > a.pct ? x : a), { pct: 0 }), peorS = qs.reduce((a, x) => (x.sup > a.sup ? x : a), { sup: 0 }); vista.push(`${et}: z ${sel.length ? sel[sel.length - 1].z : "?"}, ${qs.length} quietos, peor ${peor.pct} % (superficie ${peorS.sup} %)`);
          if (qs.length < 40) malos.push(`${et}: solo ${qs.length} fotogramas quietos (no se puede medir)`);
          if (peorS.sup > XS) malos.push(`${et}: la hierba de la superficie cambia de golpe el ${peorS.sup} % en un fotograma con la cámara quieta (z ${peorS.z})`);
          if (peor.pct > X) malos.push(`${et}: un fotograma con la cámara quieta cambia el ${peor.pct} % (z ${peor.z})`);
          if (!t && qs.length) { const d = qs[qs.length - 1].losas - qs[0].losas; if (d > 0) malos.push(`reposo: se rehacen ${d} losas del terreno sin mover la cámara`); }
        }
        if (process.env.V660_VER) console.log("      " + vista.join(" · "));
        igual(malos, [], "cambios de golpe con la cámara quieta (" + vista.join(" · ") + ")");
      } finally { await fija(false); }
    });
    await prueba("v660: el Refugio pinta sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V660_PUB || undefined);
  if (!hay) console.log("  ⚠ sin navegador headless: no se comprueba que el Refugio quieto no cambie de golpe");
};
module.exports.estado = estado;
