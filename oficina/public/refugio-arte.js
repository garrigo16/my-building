// v601: registro de salas y kit de dibujo. Para añadir una sala: un fichero refugio-sala-X.js que llama a RefugioArte.registra("tipo",{...}).
// Una sala declara: tono (paredes, suelo, techo), capas [{id,p,pinta(q,c)}], puestos(s), luces(s), suelo(g,...) y vivas(g,c).
// Todo se dibuja en coordenadas de la sala (0..w, 0..h) con el suelo en c.H: la profundidad la pone el plano. c.lod: 0 lejos … 3 zoom máximo.
(function(){
"use strict";
const {K,proy}=window.RefugioCapas, tipos=new Map();
const kit={
  R:(q,c,x,y,w,h)=>{ q.fillStyle=c; q.fillRect(x,y,w,h); },
  B:(q,c,x,y,w,h,r=1.5,b=null,bw=1)=>{ q.beginPath(); q.roundRect(x,y,w,h,r); q.fillStyle=c; q.fill(); if(b){ q.strokeStyle=b; q.lineWidth=bw; q.stroke(); } },
  L:(q,c,w,a,b,d,e)=>{ q.strokeStyle=c; q.lineWidth=w; q.lineCap="round"; q.beginPath(); q.moveTo(a,b); q.lineTo(d,e); q.stroke(); },
  O:(q,c,x,y,r)=>{ q.fillStyle=c; q.beginPath(); q.arc(x,y,r,0,7); q.fill(); },
  P:(q,c,p)=>{ q.fillStyle=c; q.beginPath(); q.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.closePath(); q.fill(); },
  V:(q,c0,c1,x,y,w,h)=>{ const g=q.createLinearGradient(0,y,0,y+h); g.addColorStop(0,c0); g.addColorStop(1,c1); q.fillStyle=g; q.fillRect(x,y,w,h); },
  azar:s=>{ let k=7; for(const ch of String(s)) k=(k*31+ch.charCodeAt(0))%2147483646+1; return ()=>{ k=k*16807%2147483647; return k/2147483647; }; },
  // cono de luz suave desde una lámpara; va en una capa con luz:true
  // v624: cada cono apunta en su lienzo dónde nace y a qué profundidad está su lámpara (p; sin p, la del primer plano, donde cuelgan las
  // de techo). Así el Refugio lo cuelga de SU lámpara aunque sea un flexo de la mesa o una ventana del fondo (antes, todos del primer plano).
  nace:(q,x,y,p)=>{ if(q.canvas) (q.canvas._conos||(q.canvas._conos=[])).push({x,y,p}); },   // (para la luz que no es un cono: el haz de un proyector)
  cono:(q,x,y0,y1,a0,a1,col,al,p)=>{ kit.nace(q,x,y0,p); const g=q.createLinearGradient(0,y0,0,y1); g.addColorStop(0,`rgba(${col},${al})`); g.addColorStop(1,`rgba(${col},0)`); q.fillStyle=g; q.beginPath(); q.moveTo(x-a0,y0); q.lineTo(x+a0,y0); q.lineTo(x+a1,y1); q.lineTo(x-a1,y1); q.closePath(); q.fill(); },
  tornillos:(q,x,y,w,h,c="#14110f")=>{ for(const [a,b] of [[x+2,y+2],[x+w-2,y+2],[x+2,y+h-2],[x+w-2,y+h-2]]) kit.O(q,c,a,b,.7); }
};
const cuad=(g,c,s,v,a,b,d,e)=>{ const A=proy(s,v,a[0],a[1],a[2]), B=proy(s,v,b[0],b[1],b[2]), D=proy(s,v,d[0],d[1],d[2]), E=proy(s,v,e[0],e[1],e[2]); g.fillStyle=c; g.beginPath(); g.moveTo(A[0],A[1]); g.lineTo(B[0],B[1]); g.lineTo(D[0],D[1]); g.lineTo(E[0],E[1]); g.closePath(); g.fill(); };
// Paredes, techo y suelo convergen al punto de fuga; se dibujan en vivo porque cambian con la cámara.
function casco(g,s,v,t,lod){
  const {w,h}=s, H=h-5;
  cuad(g,t.techo,s,v,[0,0,0],[w,0,0],[w,0,1],[0,0,1]);
  cuad(g,t.lado,s,v,[0,0,0],[0,0,1],[0,H,1],[0,H,0]);
  cuad(g,t.lado2||t.lado,s,v,[w,0,0],[w,0,1],[w,H,1],[w,H,0]);
  cuad(g,t.suelo,s,v,[0,H,0],[w,H,0],[w,H,1],[0,H,1]);
  // sombra de encuentro: da volumen sin gradientes por fotograma
  cuad(g,"rgba(8,6,5,.3)",s,v,[0,H,.82],[w,H,.82],[w,H,1],[0,H,1]);
  cuad(g,"rgba(8,6,5,.26)",s,v,[0,0,.72],[0,0,1],[0,H,1],[0,H,.72]);
  cuad(g,"rgba(8,6,5,.26)",s,v,[w,0,.72],[w,0,1],[w,H,1],[w,H,.72]);
  cuad(g,"rgba(255,240,210,.07)",s,v,[0,H,0],[w,H,0],[w,H,.34],[0,H,.34]);
  // v654 (Humano, 26/11: «las puertas, las alfombras y el pop-in»): el casco y las puertas ya no cambian con el nivel de detalle. Son pocos
  // trazos y van en una lámina por sala; antes, al parar el zoom y cruzar z 1,1, las juntas, el brillo y el pomo de las puertas cambiaban de golpe.
  // juntas del suelo y paneles laterales, en un solo trazo
  g.beginPath();
  const paso=t.junta||30;
  for(let x=0;x<=w;x+=paso){ const a=proy(s,v,x,H,0), b=proy(s,v,x,H,1); g.moveTo(a[0],a[1]); g.lineTo(b[0],b[1]); }
  for(const p of [.14,.3,.5,.74]){ const a=proy(s,v,0,H,p), b=proy(s,v,w,H,p); g.moveTo(a[0],a[1]); g.lineTo(b[0],b[1]); }
  for(const p of [.25,.5,.75]) for(const x of [0,w]){ const a=proy(s,v,x,0,p), b=proy(s,v,x,H,p); g.moveTo(a[0],a[1]); g.lineTo(b[0],b[1]); }
  g.strokeStyle=t.linea||"rgba(20,14,10,.3)"; g.lineWidth=.7; g.stroke();
}
// Puerta lateral vista en perspectiva sobre el muro de la sala. lado: 0 izquierda, 1 derecha. a: apertura 0..1
const PUERTA={p0:.4,p1:.74,alto:66};
function puertaLateral(g,s,v,lado,a,t,lod){
  const X=lado?s.w:0, H=s.h-5, Y=H-PUERTA.alto, {p0,p1}=PUERTA;
  cuad(g,"#0c0a09",s,v,[X,Y-3,p0-.03],[X,Y-3,p1+.03],[X,H,p1+.03],[X,H,p0-.03]);
  if(a>.02){ const c=`rgba(255,226,170,${(.28+.5*a).toFixed(3)})`; cuad(g,c,s,v,[X,Y,p0],[X,Y,p1],[X,H,p1],[X,H,p0]); }
  const pm=p1-(p1-p0)*(1-a*.86);   // la hoja gira hacia el fondo
  cuad(g,t.puerta||"#6a5340",s,v,[X,Y,pm],[X,Y,p1],[X,H,p1],[X,H,pm]);
  { const q=(pm+p1)/2; cuad(g,"rgba(255,255,255,.1)",s,v,[X,Y+6,q],[X,Y+6,p1-.02],[X,Y+24,p1-.02],[X,Y+24,q]); const m=proy(s,v,X,H-30,pm+.03); kit.O(g,"#d8c49a",m[0],m[1],1.3); }
  cuad(g,t.marco||"#2b2320",s,v,[X,Y-3,p1],[X,Y-3,p1+.03],[X,H,p1+.03],[X,H,p1]);
  // luz que cae por el umbral al abrirse
  if(a>.02){ const d=lado?-1:1; cuad(g,`rgba(255,220,150,${(.24*a).toFixed(3)})`,s,v,[X,H,p0],[X,H,p1],[X+d*46,H,p1-.12],[X+d*46,H,p0+.08]); }
}
// El marco de delante de la puerta: se pinta DESPUÉS del personaje que la cruza, para que pase por dentro.
function jamba(g,s,v,lado,t){ const X=lado?s.w:0, H=s.h-5, Y=H-PUERTA.alto, {p0}=PUERTA; cuad(g,t.marco||"#2b2320",s,v,[X,Y-3,p0-.03],[X,Y-3,p0],[X,H,p0],[X,H,p0-.03]); }

const registra=(tipo,def)=>{ tipos.set(tipo,def); };
window.RefugioArte={registra,de:t=>tipos.get(t)||null,tipos:()=>[...tipos.keys()],kit,casco,cuad,puertaLateral,jamba,PUERTA,K};
})();
