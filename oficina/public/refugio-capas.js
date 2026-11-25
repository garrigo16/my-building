// v601: la caja 3D falsa de cada sala y la caché de capas. Nada de arte aquí.
// Un plano a profundidad p (0 = boca de la sala, 1 = pared de fondo, <0 = primer plano) se escala k(p) alrededor del punto de fuga.
(function(){
"use strict";
/* v622: UNA cámara en perspectiva para todo el edificio. El ojo está delante del centro de la pantalla (cam.x, cam.y) a una distancia
   que baja al acercar: la boca de cada sala (p=0) se ve a la escala del zoom y un plano a profundidad p, a D/(D+p·fondo) de ella,
   escalado alrededor del ojo. FUGA = fondo/D crece con el zoom: de lejos las salas son poco hondas, de cerca la sala se abre. */
let FUGA=.35; const cl=(v,a,b)=>Math.max(a,Math.min(b,v)), K=p=>1/(1+FUGA*p);
const PROF=.3, PMIN=.08, PMAX=1.35;
const ponCamara=z=>{ FUGA=cl(PROF*z,PMIN,PMAX); return FUGA; }, prof=()=>FUGA;
// El punto de fuga es el ojo, el mismo para todas las salas: las de su izquierda enseñan la pared izquierda, las de arriba el techo…
const fuga=(s,cam)=>({x:cam.x,y:cam.y});
const proy=(s,v,lx,ly,p)=>{ const k=K(p); return [v.x+(s.x+lx-v.x)*k,v.y+(s.y+ly-v.y)*k]; };
// Punto del suelo de la sala para una x de mundo y una profundidad
const pie=(s,v,x,p)=>{ const k=K(p); return {x:v.x+(x-v.x)*k,y:v.y+(s.y+s.h-5-v.y)*k,k}; };
const plano=(g,s,v,p,bmp,vis)=>{ const k=K(p), dx=v.x+(s.x-v.x)*k, dy=v.y+(s.y-v.y)*k, dw=s.w*k, dh=s.h*k; if(!vis){ g.drawImage(bmp,dx,dy,dw,dh); return; }
  // v607: solo la parte que se ve: con varias capas por sala es donde más píxeles se ahorran
  const bb=bmp._bb||CAJA_LLENA; if(bb.vacia) return;
  const a=Math.max(dx+bb.x*dw,vis.x0,s.x), b=Math.max(dy+bb.y*dh,vis.y0,s.y), c=Math.min(dx+(bb.x+bb.w)*dw,vis.x1,s.x+s.w), d=Math.min(dy+(bb.y+bb.h)*dh,vis.y1,s.y+s.h); if(c<=a||d<=b) return;
  const fx=bmp.width/dw, fy=bmp.height/dh; g.drawImage(bmp,(a-dx)*fx,(b-dy)*fy,(c-a)*fx,(d-b)*fy,a,b,c-a,d-b); };
/* v623 (Humano: «las luces no están bien puestas»): el cono de luz de una lámpara va de la lámpara (en el primer plano, pA) al suelo
   (a la profundidad de su capa, pB). Pintado entero a pB, con un ojo común y la hondura de cerca, el cono se separaba de su lámpara.
   Cada cono (una «punta» de la capa) se pinta con UNA transformación afín: la punta, a la escala y en el sitio de la lámpara; la base, a
   los de su capa; en medio, lineal. Sin franjas (daban dientes de sierra y muchos drawImage). */
function planoInclinado(g,s,v,pA,pB,bmp){
  // v624: si el lienzo sabe dónde nace cada cono y a qué profundidad está su lámpara (kit.cono lo apunta al pintarlo), se cuelga de ahí,
  // sin medir píxeles (getImageData espera a la GPU) y sin aproximar la punta por la caja medida en miniatura (se iba hasta 40 px al acercar).
  const co=bmp._conos; if(co&&co.length) return conosColgados(g,s,v,pA,pB,bmp,co);
  // v623: las puntas hacen falta YA: una capa hecha en marcha aún no tenía su caja medida y el cono iba entero desde el centro (se separaba)
  const bb=bmp._bb||(bmp._bb=cajaUtil(bmp)); if(bb.vacia) return; const fy=bmp.height/s.h, fx=bmp.width/s.w;
  const a=bb.y*s.h, b=Math.min((bb.y+bb.h)*s.h,s.h); if(b-a<1) return;
  const kT=K(pA), kB=K(pB), kM=(kT+kB)/2, YT=v.y+(s.y+a-v.y)*kT, YB=v.y+(s.y+b-v.y)*kB, dY=(YB-YT)/(b-a);
  const pu=bb.puntas&&bb.puntas.length?bb.puntas:[[bb.x,bb.x+bb.w]], L=bb.x*s.w, R=(bb.x+bb.w)*s.w;
  for(let i=0;i<pu.length;i++){
    const xc=(pu[i][0]+pu[i][1])/2*s.w, c0=i?(pu[i-1][1]+pu[i][0])/2*s.w:L, c1=i<pu.length-1?(pu[i][1]+pu[i+1][0])/2*s.w:R; if(c1-c0<.5) continue;
    const ox=s.x+xc-v.x, cx=ox*(kB-kT)/(b-a);
    g.save(); g.transform(kM,0,cx,dY,v.x+ox*kT-cx*a-xc*kM,YT-dY*a);
    g.drawImage(bmp,c0*fx,a*fy,(c1-c0)*fx,(b-a)*fy,c0,a,c1-c0,b-a); g.restore(); }
}
function conosColgados(g,s,v,pA,pB,bmp,co){
  const fy=bmp.height/s.h, fx=bmp.width/s.w, bb=bmp._bb, kB=K(pB);
  const top=bb?Math.max(0,bb.y*s.h-1):0, b=bb?Math.min(s.h,(bb.y+bb.h)*s.h+1):s.h, L=bb?bb.x*s.w:0, R=bb?(bb.x+bb.w)*s.w:s.w;
  const xs=co.length>1?[...co].sort((u,w)=>u.x-w.x||u.y-w.y).filter((k,i,a)=>!i||k.x-a[i-1].x>=1):co;   // (misma x: el que nace más arriba)
  for(let i=0;i<xs.length;i++){
    const k=xs[i], a=Math.min(k.y,b-1), kT=K(k.p==null?pA:k.p), kM=(kT+kB)/2, YT=v.y+(s.y+a-v.y)*kT, YB=v.y+(s.y+b-v.y)*kB, dY=(YB-YT)/(b-a);
    const c0=Math.max(L,i?(xs[i-1].x+k.x)/2:0), c1=Math.min(R,i<xs.length-1?(k.x+xs[i+1].x)/2:s.w); if(c1-c0<.5||b-top<1) continue;
    const ox=s.x+k.x-v.x, cx=ox*(kB-kT)/(b-a);
    g.save(); g.transform(kM,0,cx,dY,v.x+ox*kT-cx*a-k.x*kM,YT-dY*a);
    g.drawImage(bmp,c0*fx,top*fy,(c1-c0)*fx,(b-top)*fy,c0,top,c1-c0,b-top); g.restore(); }
}
const enPlano=(g,s,v,p,f)=>{ const k=K(p); g.save(); g.translate(v.x+(s.x-v.x)*k,v.y+(s.y-v.y)*k); g.scale(k,k); f(); g.restore(); };

// v607: la caja con algo pintado de cada capa, medida una vez en miniatura: casi todas son transparentes en buena parte
const CAJA_LLENA={x:0,y:0,w:1,h:1}; let sonda=null;
function cajaUtil(c){
  const W=Math.min(64,c.width), Hh=Math.min(40,c.height); if(!sonda){ const n=document.createElement("canvas"); n.width=64; n.height=40; sonda=n.getContext("2d",{willReadFrequently:true}); }
  sonda.clearRect(0,0,64,40); sonda.drawImage(c,0,0,W,Hh); const d=sonda.getImageData(0,0,W,Hh).data; let x0=W, y0=Hh, x1=-1, y1=-1;
  for(let y=0,i=3;y<Hh;y++) for(let x=0;x<W;x++,i+=4) if(d[i]>0){ if(x<x0) x0=x; if(x>x1) x1=x; if(y<y0) y0=y; if(y>y1) y1=y; }
  if(x1<0) return {x:0,y:0,w:0,h:0,vacia:true};
  // v623: las «puntas» (tramos de columnas con algo pintado en la parte de arriba): en una capa de luz, una por lámpara
  const ya=y0+Math.max(1,Math.round((y1-y0)*.25)), puntas=[]; let ini=-1;
  for(let x=x0;x<=x1+1;x++){ let on=false; if(x<=x1) for(let y=y0;y<=ya&&!on;y++) on=d[(y*W+x)*4+3]>0; if(on&&ini<0) ini=x; else if(!on&&ini>=0){ puntas.push([ini/W,(x)/W]); ini=-1; } }
  x0=Math.max(0,x0-1); y0=Math.max(0,y0-1); x1=Math.min(W-1,x1+1); y1=Math.min(Hh-1,y1+1); return {x:x0/W,y:y0/Hh,w:(x1-x0+1)/W,h:(y1-y0+1)/Hh,puntas};
}
// Niveles de detalle por tamaño real en pantalla
const nivel=z=>z<.62?0:z<1.1?1:z<1.75?2:3;
const ESCALAS=[.5,.75,1,1.5,2,3,4,5,6,8];
const escala=zd=>ESCALAS.find(e=>e>=zd-.02)||8;

// Caché por sala, capa, estado y escala. Si falta la nítida se pinta la mejor que haya y se rehace con presupuesto, sin tirones.
function creaCache({maxPx=46e6,maxLado=4096}={}){
  const m=new Map(), cola=new Map(), porBase=new Map(), sinCaja=new Map(), cajas=new Map(); let px=0, tic=0, hechas=0, lecturas=0;
  // v623: la caja útil de cada base@escala se guarda aunque se tire el lienzo: al rehacerlo (la caché va llena al acercar) se pinta lo
  // mismo y la caja es la misma, sin volver a leer píxeles (cada lectura espera a la GPU: con CPU lenta, tirones al hacer zoom).
  const midela=(c,k)=>{ let bb=cajas.get(k); if(!bb){ bb=cajaUtil(c); lecturas++; if(cajas.size>=4000) cajas.clear(); cajas.set(k,bb); } c._bb=bb; };
  const area=c=>c.width*c.height;
  const borra=k=>{ const e=m.get(k); if(e){ sinCaja.delete(e.c); px-=area(e.c); e.c.width=e.c.height=0; m.delete(k); const b=porBase.get(e.base); if(b){ b.delete(e); if(!b.size) porBase.delete(e.base); } } };
  // v617: nunca se tira lo pintado en el fotograma anterior (t>=tic-1): trabaja() sube tic antes de pintar, y con «=== tic» se iban las capas
  // de la sala que está en pantalla; el siguiente fotograma la pintaba con otra escala (borrosa) hasta rehacerla. El tope pasa a ser blando.
  const recorta=()=>{ if(px<=maxPx) return; [...m.entries()].sort((a,b)=>a[1].t-b[1].t).some(([k,e])=>{ if(e.t>=tic-1) return true; borra(k); return px<=maxPx; }); };
  function hace(base,S,w,h,pinta){
    const Sr=Math.min(S,maxLado/Math.max(w,h)), c=document.createElement("canvas"); c.width=Math.ceil(w*Sr); c.height=Math.ceil(h*Sr);
    const q=c.getContext("2d"); q.scale(Sr,Sr); pinta(q); hechas++;   /* v609: la caja útil obliga a leer píxeles: se mide luego, en reposo */
    const k=base+"@"+S; if(cajas.has(k)) c._bb=cajas.get(k); else sinCaja.set(c,k); borra(k); const en={c,base,S,t:tic}; m.set(k,en); if(!porBase.has(base)) porBase.set(base,new Set()); porBase.get(base).add(en); px+=area(c); recorta(); return c;
  }
  function pide(base,S,w,h,pinta,enMovimiento){
    const k=base+"@"+S, e=m.get(k); if(e){ e.t=tic; return e.c; }
    let mejor=null; for(const v of porBase.get(base)||[]) if(!mejor||Math.abs(v.S-S)<Math.abs(mejor.S-S)) mejor=v;
    if(!mejor) return hace(base,Math.min(S,1.5),w,h,pinta);   // primera vez: una versión barata ya
    mejor.t=tic; if(!enMovimiento) cola.set(k,{base,S,w,h,pinta}); return mejor.c;
  }
  // v609: el modo cámara solo usa lo que ya está hecho; en reposo se deja encargado, sin pintar nada en este fotograma
  const tiene=base=>porBase.has(base);
  // v617: siCabe = solo si entra sin tirar nada (lo de reserva, de salas que no se ven): si no, hacerlo tiraba otra y se volvía a encargar
  function prepara(base,S,w,h,pinta,siCabe){ const k=base+"@"+S, e=m.get(k); if(e){ e.t=tic; return; } if(!cola.has(k)) cola.set(k,{base,S,w,h,pinta,siCabe}); }
  // Rehace lo pendiente sin pasarse de presupuesto en este fotograma
  function trabaja(ms=3){ tic++; if(ms<=0) return; const t0=performance.now(); for(const [c,k] of sinCaja){ sinCaja.delete(c); midela(c,k); if(performance.now()-t0>1) break; } for(const [k,j] of cola){ cola.delete(k); if(m.has(k)) continue; if(j.siCabe){ const Sr=Math.min(j.S,maxLado/Math.max(j.w,j.h)); if(px+Math.ceil(j.w*Sr)*Math.ceil(j.h*Sr)>maxPx) continue; } hace(j.base,j.S,j.w,j.h,j.pinta); if(performance.now()-t0>ms) break; } }
  const vacia=()=>{ [...m.keys()].forEach(borra); cola.clear(); cajas.clear(); px=0; };
  const olvida=pre=>{ [...m.keys()].filter(k=>k.startsWith(pre)).forEach(borra); for(const k of [...cajas.keys()]) if(k.startsWith(pre)) cajas.delete(k); };
  return {pide,tiene,prepara,trabaja,vacia,olvida,info:()=>({capas:m.size,mpx:+(px/1e6).toFixed(1),pendientes:cola.size,hechas,lecturas})};
}
/* v615: láminas. Lo que cambia poco y se dibujaba pieza a pieza en cada fotograma (el casco y las puertas de cada sala, el ascensor parado)
   se pinta una vez en un lienzo alineado con los píxeles de la pantalla y se copia entero con un solo drawImage.
   - Cámara quieta: copia exacta (misma escala y misma fase de subpíxel; desplazamiento entero), el resultado es el de pintar en vivo.
   - Cámara en marcha: se reutiliza la lámina movida o escalada mientras su error (p. ej. el punto de fuga que se ha corrido) no pase de
     TOL px; si pasa, se rehace con presupuesto de unas pocas por fotograma, y si no cabe se pinta en vivo (o movida, con error hasta tolMax).
   Tope de memoria: píxeles totales (LRU) y las que llevan un rato sin usarse se sueltan. */
function creaLaminas({maxPx=12e6,margen=.2,tol=.75,tolMax=2.5}={}){
  const m=new Map(); let px=0, tic=0, cupo=Infinity, rehechas=0, exactas=0, movidas=0, vivas=0;
  const suelta=id=>{ const e=m.get(id); if(!e) return; px-=e.c.width*e.c.height; e.c.width=e.c.height=0; m.delete(id); };
  const recorta=()=>{ if(px<=maxPx) return; for(const [id,e] of [...m.entries()].sort((a,b)=>a[1].t-b[1].t)){ if(e.t>=tic) break; suelta(id); if(px<=maxPx) break; } };
  function fotograma(presupuesto){ tic++; cupo=presupuesto; if(tic%240===0) for(const [id,e] of [...m]) if(tic-e.t>600) suelta(id); }
  const cubre=(e,X0,Y0,X1,Y1,dx,dy,r)=>X0>=dx-.01&&Y0>=dy-.01&&X1<=dx+e.c.width*r+.01&&Y1<=dy+e.c.height*r+.01;
  // T: {a,ox,oy,W,H} (mundo→pantalla y tamaño del lienzo). R: rectángulo de mundo que encierra todo lo que pinta dib(q), en coordenadas de mundo.
  function pinta(g,T,id,fam,clave,meta,R,dib,o={}){
    const X0=Math.max(0,T.ox+R.x*T.a), Y0=Math.max(0,T.oy+R.y*T.a), X1=Math.min(T.W,T.ox+(R.x+R.w)*T.a), Y1=Math.min(T.H,T.oy+(R.y+R.h)*T.a);
    if(X1<=X0||Y1<=Y0) return;
    let e=m.get(id);
    if(e&&e.fam===fam){ e.t=tic;
      if(e.clave===clave&&e.a===T.a){ const ddx=T.ox-e.ox, ddy=T.oy-e.oy, rx=Math.round(ddx), ry=Math.round(ddy);
        if(Math.abs(ddx-rx)<1e-6&&Math.abs(ddy-ry)<1e-6&&cubre(e,X0,Y0,X1,Y1,e.ix+rx,e.iy+ry,1)){ exactas++; g.save(); g.setTransform(1,0,0,1,0,0); g.drawImage(e.c,e.ix+rx,e.iy+ry); g.restore(); return; } }
      if(o.moviendo){ const r=T.a/e.a, dx=T.ox+(e.ix-e.ox)*r, dy=T.oy+(e.iy-e.oy)*r, err=e.clave===clave?0:(o.err?o.err(e.meta):1e9);
        if(r>.75&&r<1.34&&cubre(e,X0,Y0,X1,Y1,dx,dy,r)&&(err<=tol||(cupo<=0&&err<=tolMax))){ movidas++; g.save(); g.setTransform(1,0,0,1,0,0); g.drawImage(e.c,dx,dy,e.c.width*r,e.c.height*r); g.restore(); return; } } }
    if(cupo<=0){ vivas++; dib(g); return; }   // sin presupuesto: en vivo (v623: también en reposo, para no rehacerlas todas en un fotograma)
    cupo--; rehechas++;
    const mx=(X1-X0)*margen+T.W*margen*.5, my=(Y1-Y0)*margen+T.H*margen*.5;
    const ix=Math.floor(Math.max(T.ox+R.x*T.a,X0-mx)), iy=Math.floor(Math.max(T.oy+R.y*T.a,Y0-my)), iw=Math.ceil(Math.min(T.ox+(R.x+R.w)*T.a,X1+mx))-ix, ih=Math.ceil(Math.min(T.oy+(R.y+R.h)*T.a,Y1+my))-iy;
    if(!e){ e={c:document.createElement("canvas")}; e.c.width=e.c.height=0; m.set(id,e); }
    const q=e.c.getContext("2d"); px-=e.c.width*e.c.height;
    if(e.c.width!==iw||e.c.height!==ih){ e.c.width=iw; e.c.height=ih; } else { q.setTransform(1,0,0,1,0,0); q.clearRect(0,0,iw,ih); }
    px+=iw*ih; q.setTransform(T.a,0,0,T.a,T.ox-ix,T.oy-iy); q.imageSmoothingEnabled=true; dib(q);
    Object.assign(e,{fam,clave,meta,a:T.a,ox:T.ox,oy:T.oy,ix,iy,t:tic});
    g.save(); g.setTransform(1,0,0,1,0,0); g.drawImage(e.c,ix,iy); g.restore(); recorta();
  }
  const vacia=()=>{ [...m.keys()].forEach(suelta); px=0; };
  return {pinta,fotograma,vacia,info:()=>({laminas:m.size,mpx:+(px/1e6).toFixed(2),tope:maxPx/1e6,rehechas,exactas,movidas,vivas})};
}
window.RefugioCapas={planoInclinado,K,get FUGA(){ return FUGA; },ponCamara,prof,fuga,proy,pie,plano,enPlano,nivel,escala,creaCache,creaLaminas};
})();
