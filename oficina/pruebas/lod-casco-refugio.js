// lod-casco-refugio.js - v654 (26/11, Humano, vídeos de las 18:39 y 18:42 en su PC, 4K al 150 %, después de v645: «el bug de las puertas,
// las alfombras y el popin masivo»). Mientras dura el zoom, el detalle se queda en el nivel del principio. Al parar se pasa al nivel nuevo
// (umbral z 1,1) y el casco de TODAS las salas cambiaba de dibujo a la vez: la alfombra solo se pintaba con detalle 2 (aparecía o
// desaparecía de golpe, por ejemplo la azul de PRJK-101 en el vídeo de las 18:42, fotogramas 150→160), y el brillo y el pomo de las
// puertas y las juntas del suelo también dependían del detalle. Ahora el casco, las puertas y la alfombra no cambian con el nivel de detalle.
// Aquí, a la pantalla de Humano (3826×638 reales = 2551×425 CSS, dpr 1,5), se pinta el casco y las dos puertas (cerradas y abiertas) de
// cada sala con el arte real de la página en los niveles 0, 1, 2 y 3: los píxeles tienen que ser los mismos.
// chrome-headless-shell por CDP, perfil temporal y datos inventados. Antes: rojo. Después: verde.
"use strict";
const { conNavegador } = require("./refugio-cdp.js");
const base = require("./lod-suave-refugio.js").estado;
function estado() {
  const e = base(), b = base();
  e.hilos = Array.from({ length: 16 }, (_, i) => { const h = JSON.parse(JSON.stringify(b.hilos[i % b.hilos.length])); h.ts = "500." + i; h.titulo = h.tema = "Tema " + i; return h; });
  return e;
}
const MIDE = `(()=>{ const A=window.RefugioArte, salas=refugioVivo.nav().filas.flat().filter(s=>s&&s.w>0), K=1.5, malos=[];
  const pinta=(s,lod)=>{ const c=document.createElement("canvas"); c.width=Math.ceil(s.w*K); c.height=Math.ceil(s.h*K); const q=c.getContext("2d");
    q.scale(K,K); q.translate(-s.x,-s.y); const t=(A.de(s.tipo)||{}).tono||{techo:"#3a3029",lado:"#4a3d33",lado2:"#463a30",suelo:"#94805f",junta:34}, v={x:s.x+s.w/2,y:s.y+s.h*.4};
    A.casco(q,s,v,t,lod); A.puertaLateral(q,s,v,0,0,t,lod); A.puertaLateral(q,s,v,1,1,t,lod); return q.getImageData(0,0,c.width,c.height).data; };
  for(const s of salas){ const d=[0,1,2,3].map(l=>pinta(s,l)); const dif=[1,2,3].map(l=>{ let n=0; for(let i=0;i<d[0].length;i+=4) if(Math.abs(d[0][i]-d[l][i])+Math.abs(d[0][i+1]-d[l][i+1])+Math.abs(d[0][i+2]-d[l][i+2])>24) n++; return n; });
    if(dif.some(n=>n>0)) malos.push(s.tipo+" "+String(s.id).slice(0,14)+": "+dif.join("/")+" px distintos (detalle 1/2/3 frente a 0)"); }
  return {salas:salas.length,tipos:[...new Set(salas.map(s=>s.tipo))].length,malos}; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v654: al cambiar el nivel de detalle (al parar el zoom) el casco, las puertas y las alfombras del Refugio no cambian de golpe");
  const hay = await conNavegador("lod-casco-refugio", estado, async ({ ev, abre, errores }) => {
    await prueba("v654: 3826×638 (dpr 1,5): el casco, las puertas y la alfombra de cada sala se pintan igual en los niveles de detalle 0 a 3", async () => {
      await abre(2551, 425, 1.5, false);
      const r = await ev(MIDE);
      if (r.salas < 8) throw new Error(`solo ${r.salas} salas: la prueba no mide nada`);
      igual(r.malos.slice(0, 6), [], `salas cuyo casco cambia con el nivel de detalle (de ${r.salas}, ${r.tipos} tipos)`);
    });
    await prueba("v654: el Refugio pinta sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, process.env.V654_PUB || undefined);
  if (!hay) console.log("  ⚠ sin navegador headless: no se comprueba el casco del Refugio");
};
