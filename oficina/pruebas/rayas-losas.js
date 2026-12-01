// rayas-losas.js - v744: rayas blancas muy finas en la tierra que palpitan al ampliar o moverse.
// refugio-exterior.js pinta la tierra en losas de 384 de mundo; con escala fraccionaria
// (zoom × dpr 1,5) el borde de cada losa cae a medio píxel, el suavizado lo deja medio transparente en las dos losas y por la junta
// asoma lo de detrás: una raya fina clara que cambia con el subpíxel al moverse. Antes de v742 Windows estiraba la ventana entera y
// lo tapaba. Con la GPU (su app) el borde a medio píxel se suaviza; en el lienzo por software de la prueba no se ve, así que se mide la
// causa: con zoom y desplazamiento fraccionarios, cada losa y cada trozo del mapa tienen que solapar a su vecino ≥1 px de pantalla
// (no redondear a píxel entero: eso hace saltar la hierba 1 px cuando la cámara se asienta, y quieto-refugio v660 lo pilla).
"use strict";
const { conNavegador } = require("./refugio-cdp.js");

const MIDE = `(()=>{ const ext=RefugioExterior.crea({W:3000,ROCA:200,ASC:60,pisos:[],salas:[{x:300,y:0,w:600,h:400}]});
  const W=900, H=600, res=[];
  for(const [z,dpr,fx,fy] of [[1.37,1.5,.37,.61],[0.93,1.5,.5,.5],[1.71,1.25,.13,.87]]){
    const zd=z*dpr, ox=-1300*zd+fx, oy=-250*zd+fy, vx0=-ox/zd, vy0=-oy/zd, vx1=(W-ox)/zd, vy1=(H-oy)/zd;
    let malas=0, juntas=0, ej=null;
    const pinta=(t,mide)=>{ const c=document.createElement("canvas"); c.width=W; c.height=H; const g=c.getContext("2d"), di=g.drawImage.bind(g), rs=[];
      g.drawImage=function(...x){ if(mide){ const M=g.getTransform(), d=x.length>=9?x.slice(5,9):x.length>=5?x.slice(1,5):null;
          if(d) rs.push([M.a*d[0]+M.e, M.d*d[1]+M.f, M.a*(d[0]+d[2])+M.e, M.d*(d[1]+d[3])+M.f]); }
        return di(...x); };
      g.setTransform(zd,0,0,zd,ox,oy); g.imageSmoothingEnabled=true; ext.tierra(g,z,dpr,vx0,vy0,vx1,vy1,false,t);
      // dos trozos vecinos (uno empieza donde acaba el otro, con lado común): tienen que solaparse al menos 1 px de pantalla
      for(const p of rs) for(const q of rs){ if(p===q) continue;
        const h=Math.min(p[3],q[3])-Math.max(p[1],q[1]), v=Math.min(p[2],q[2])-Math.max(p[0],q[0]);
        if(h>10&&q[0]>p[0]+10&&p[2]-q[0]>-6&&p[2]-q[0]<24){ juntas++; if(p[2]-q[0]<1){ malas++; ej=ej||[p,q].map(r=>r.map(n=>+n.toFixed(2))); } }
        if(v>10&&q[1]>p[1]+10&&p[3]-q[1]>-6&&p[3]-q[1]<24){ juntas++; if(p[3]-q[1]<1){ malas++; ej=ej||[p,q].map(r=>r.map(n=>+n.toFixed(2))); } } } };
    pinta(0,true);                                  // sin losas aún: el mapa barato por trozos
    for(let i=1;i<=80;i++) pinta(1e7*i,false);      // hace todas las losas y acaba sus fundidos
    pinta(1e9,true);                                // losas hechas
    res.push({z,dpr,juntas,malas,ej}); }
  return res; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v744: la tierra del Refugio sin rayas finas entre losas (escala fraccionaria, app nítida)");
  const hay = await conNavegador("rayas-losas", () => require("./lod-suave-refugio.js").estado(), async ({ ev, abre, errores }) => {
    await abre(1200, 800, 1.5, false);
    await prueba("v744: rayas-losas: cada losa (y cada trozo del mapa) solapa a su vecina al menos 1 px de pantalla: no queda junta (zoom y dpr fraccionarios)", async () => {
      const r = await ev(MIDE);
      igual(r.filter((x) => x.malas > 0 || !x.juntas).map((x) => `z ${x.z} dpr ${x.dpr}: ${x.malas} de ${x.juntas} juntas sin solape (p. ej. ${JSON.stringify(x.ej)})`), [], "juntas entre losas sin solape (raya fina)");
    });
    await prueba("v744: rayas-losas: sin errores en la página", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  });
  if (!hay) console.log("  (sin navegador: salta)");
};
