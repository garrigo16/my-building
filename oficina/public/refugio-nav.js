// v601: grafo de circulación del Refugio. Sin dibujo ni DOM: se prueba en Node (pruebas/refugio-grafo.js).
// Cada planta es una fila de zonas (rellano, sala, sala...) separadas por muros; solo se cruza un muro por su puerta.
// Entre plantas solo se pasa por el ascensor o por las escaleras.
// v602: la planta -1 es el exterior: zona 0 el sendero, zona 1 el vestíbulo de la entrada; se baja por el mismo ascensor o por un tramo de escalera.
(function(raiz){
"use strict";
const MARGEN=14, VEL=46;
function crea({salas,pisos,ROCA,ASC,exterior=null}){
  const LX=ROCA+ASC/2, ESC0=14, ESC1=ROCA-14, RELLANO=ROCA-24, puertas=[], porId=new Map(), nodos=new Map();
  const filas=pisos.map((_,r)=>salas.filter(s=>s.r===r).sort((a,b)=>a.x-b.x));
  const nodo=(id,r,x,zona)=>{ const n={id,r,x,zona,ar:[]}; nodos.set(id,n); return n; };
  const une=(a,b,coste,tipo,extra={})=>{ a.ar.push({a:b,coste,tipo,...extra}); b.ar.push({a,coste,tipo,...extra}); };
  filas.forEach((ss,r)=>{
    nodo(`A:${r}`,r,LX,0); nodo(`E0:${r}`,r,ESC0,0); nodo(`E1:${r}`,r,ESC1,0);
    ss.forEach((s,i)=>{
      const ant=ss[i-1], m0=ant?ant.x+ant.w:ROCA+ASC, m1=s.x, id=`p${r}.${i}`;
      const p={id,r,x:(m0+m1)/2,m0,m1,xa:m0-MARGEN,xb:m1+MARGEN,salaA:ant?ant.id:null,salaB:s.id};
      puertas.push(p); porId.set(id,p); une(nodo(id+"a",r,p.xa,i),nodo(id+"b",r,p.xb,i+1),p.xb-p.xa+16,"puerta",{puerta:id});
    });
  });
  if(exterior){
    const {x0,m0,m1}=exterior, p={id:"pX",r:-1,x:(m0+m1)/2,m0,m1,xa:m0-MARGEN,xb:m1+MARGEN,salaA:null,salaB:null,exterior:true};
    filas[-1]=[]; puertas.push(p); porId.set(p.id,p);
    nodo("X:-1",-1,x0,0); nodo("A:-1",-1,LX,1); nodo("E1:-1",-1,ESC1,1);
    une(nodo("pXa",-1,p.xa,0),nodo("pXb",-1,p.xb,1),p.xb-p.xa+16,"puerta",{puerta:p.id});
  }
  const enZona=(r,z)=>[...nodos.values()].filter(n=>n.r===r&&n.zona===z);
  filas.forEach((ss,r)=>{ for(let z=0;z<=ss.length;z++){ const l=enZona(r,z); for(let i=0;i<l.length;i++) for(let k=i+1;k<l.length;k++) une(l[i],l[k],Math.abs(l[i].x-l[k].x),"anda"); } });
  for(let a=0;a<pisos.length;a++) for(let b=a+1;b<pisos.length;b++) une(nodos.get(`A:${a}`),nodos.get(`A:${b}`),90+Math.abs(pisos[b]-pisos[a])*VEL/150,"ascensor");
  if(exterior){ const l=[...nodos.values()].filter(n=>n.r===-1), z=k=>l.filter(n=>n.zona===k); for(const k of [0,1]){ const v=z(k); for(let i=0;i<v.length;i++) for(let j=i+1;j<v.length;j++) une(v[i],v[j],Math.abs(v[i].x-v[j].x),"anda"); }
    for(let b=0;b<pisos.length;b++) une(nodos.get("A:-1"),nodos.get(`A:${b}`),90+(pisos[b]-exterior.y)*VEL/150,"ascensor");
    une(nodos.get("E1:-1"),nodos.get("E0:0"),VEL*1.5+30,"escalera"); }
  for(let u=0;u<pisos.length-1;u++){ const arr=u%2===0?"E0":"E1", aba=u%2===0?"E1":"E0"; une(nodos.get(`${arr}:${u}`),nodos.get(`${aba}:${u+1}`),VEL*1.5+30,"escalera"); }

  const limites=r=>{ if(r===-1&&exterior) return [exterior.x0,ROCA+ASC-MARGEN]; const ss=filas[r]||[], u=ss[ss.length-1]; return [ESC0,u?u.x+u.w-MARGEN:ROCA+ASC-MARGEN]; };
  const zonaDe=(r,x)=>{ if(r===-1&&exterior) return x<exterior.m0?0:1; const ss=filas[r]||[]; for(let i=ss.length-1;i>=0;i--) if(x>=ss[i].x) return i+1; return 0; };
  const salaEn=(r,x)=>{ const ss=filas[r]||[]; return ss.find(s=>x>=s.x&&x<=s.x+s.w)||null; };
  // la puerta cuyo hueco contiene x (dentro del grueso del muro); fuera de un hueco, null
  const enMuro=(r,x)=>puertas.find(p=>p.r===r&&x>p.m0&&x<p.m1)||null;
  const sacaDeHueco=(r,x)=>{ const p=enMuro(r,x); return p?(x-p.m0<p.m1-x?p.xa:p.xb):x; };

  // Dijkstra entre dos puntos reales (planta, x). preferir: "escalera" abarata las escaleras; "ascensor", las encarece.
  function ruta(de,a,{preferir}={}){
    const x0=sacaDeHueco(de.r,de.x), x1=sacaDeHueco(a.r,a.x), z0=zonaDe(de.r,x0), z1=zonaDe(a.r,x1);
    if(de.r===a.r&&z0===z1) return Math.abs(x1-x0)<.5?[]:[{k:"walk",x:x1}];
    const dist=new Map(), prev=new Map(), pend=new Set(nodos.values()), fin={id:"fin"}, coste=e=>e.tipo==="escalera"&&preferir==="escalera"?e.coste*.25:e.tipo==="escalera"&&preferir==="ascensor"?e.coste*4:e.coste;
    enZona(de.r,z0).forEach(n=>{ dist.set(n,Math.abs(n.x-x0)); prev.set(n,null); });
    let mejor=Infinity, ult=null;
    while(pend.size){
      let n=null, d=Infinity; for(const c of pend){ const v=dist.has(c)?dist.get(c):Infinity; if(v<d){ d=v; n=c; } }
      if(!n||d>=mejor) break; pend.delete(n);
      if(n.r===a.r&&n.zona===z1){ const t=d+Math.abs(n.x-x1); if(t<mejor){ mejor=t; ult=n; } }
      for(const e of n.ar){ const v=d+coste(e); if(v<(dist.has(e.a)?dist.get(e.a):Infinity)){ dist.set(e.a,v); prev.set(e.a,{n,e}); } }
    }
    if(!ult) return null;
    const cad=[]; for(let n=ult;n;){ const p=prev.get(n); cad.unshift({n,e:p&&p.e}); n=p&&p.n; }
    const q=[{k:"walk",x:cad[0].n.x}];
    for(let i=1;i<cad.length;i++){ const {n,e}=cad[i];
      if(e.tipo==="anda") q.push({k:"walk",x:n.x});
      else if(e.tipo==="puerta") q.push({k:"puerta",id:e.puerta,x:n.x});
      else if(e.tipo==="ascensor") q.push({k:"lift",to:n.r});
      else q.push({k:"climb",to:n.r,x:n.x});
    }
    q.push({k:"walk",x:x1});
    return q.filter((t,i)=>!(t.k==="walk"&&q[i+1]&&q[i+1].k==="walk"));
  }

  // Recorre unos pasos como lo hace el motor y devuelve cada posición, para comprobarlos.
  function muestrea(ini,pasos,dt=.04){
    const o=[]; let {r,x}=ini; const v=VEL*dt, pon=via=>o.push({r,x,via});
    pon(null);
    for(const t of pasos){
      if(t.k==="walk"||t.k==="puerta"){ const via=t.k==="puerta"?t.id:null; while(Math.abs(t.x-x)>v){ x+=Math.sign(t.x-x)*v; pon(via); } x=t.x; pon(via); }
      else if(t.k==="lift"){ if(Math.abs(x-LX)>.5) throw new Error("ascensor sin estar en su puerta"); r=t.to; pon("ascensor"); }
      else if(t.k==="climb"){ x=t.x; r=t.to; pon("escalera"); }
    }
    return o;
  }
  function valida(m){
    const mal=[];
    m.forEach((c,i)=>{
      const [mn,mx]=limites(c.r); if(c.x<mn-.5||c.x>mx+.5) mal.push({i,que:"fuera",...c});
      const h=enMuro(c.r,c.x); if(h&&c.via!==h.id) mal.push({i,que:"atraviesa",puerta:h.id,...c});
      const p=m[i-1]; if(!p) return;
      if(p.r!==c.r&&c.via!=="ascensor"&&c.via!=="escalera") mal.push({i,que:"cambia de planta",...c});
      if(p.r===c.r) for(const q of puertas) if(q.r===c.r&&Math.min(p.x,c.x)<=q.m0&&Math.max(p.x,c.x)>=q.m1&&c.via!==q.id) mal.push({i,que:"salta el muro",puerta:q.id,...c});
    });
    return mal;
  }
  return {exterior,puertas,porId,filas,ruta,muestrea,valida,enMuro,salaEn,zonaDe,sacaDeHueco,limites,LX,ESC0,ESC1,RELLANO,nNodos:nodos.size};
}
const api={crea,MARGEN,VEL};
if(typeof module!=="undefined"&&module.exports) module.exports=api; else raiz.RefugioNav=api;
})(typeof window!=="undefined"?window:globalThis);
