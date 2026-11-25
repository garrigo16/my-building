// v604: «enfermería» de IAs: sala de reinicio, no un hospital. Añil y lila, cunas de arranque con un arco que reconstruye a quien cayó, señal de vida por cuna, memorias de respaldo y raíces de cable.
// Las cunas caen donde el motor sienta a los de camilla (x+62, cada 62 px). Sin cruces, sueros ni batas.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const cunas=w=>{ const r=[]; for(let x=62;x<=w-92;x+=62) r.push(x); return r; };
const puestos=s=>{ const c=cunas(s.w); return [{x:Math.round(s.x+c[c.length-1]+48),p:.4}]; };
const TONO={on:"#7fe8ff",ok:"#8cf5c8",mal:"#ff7f8c",apag:"#2c2c4a"};

function fondo(q,c){
  const {w,H,lod,s,on,est}=c, a=azar(s.id+"e"), al=est==="fallo";
  V(q,"#2c2a5e","#1a1a40",0,0,w,H);
  // paneles hexagonales blandos: la piel de la sala
  if(lod>=1){ const r=lod>=2?7:12, dx=r*1.74, dy=r*1.5; q.beginPath(); for(let f=0,y=14;y<H-20;y+=dy,f++) for(let x=f%2?dx/2:0;x<w+dx;x+=dx){ for(let k=0;k<6;k++){ const u=Math.PI/6+k*Math.PI/3, X=x+Math.cos(u)*r, Y=y+Math.sin(u)*r; k?q.lineTo(X,Y):q.moveTo(X,Y); } q.closePath(); } q.strokeStyle="rgba(150,140,255,.15)"; q.lineWidth=.5; q.stroke();
    for(let i=0;i<(lod>=2?26:10);i++){ const f=Math.floor(a()*7), x=Math.floor(a()*w/dx)*dx+(f%2?dx/2:0), y=14+f*dy; q.fillStyle=["rgba(127,232,255,.1)","rgba(180,150,255,.13)","rgba(140,245,200,.07)"][i%3]; q.beginPath(); for(let k=0;k<6;k++){ const u=Math.PI/6+k*Math.PI/3; q[k?"lineTo":"moveTo"](x+Math.cos(u)*(r-.8),y+Math.sin(u)*(r-.8)); } q.closePath(); q.fill(); } }
  R(q,"#14143a",0,0,w,12); R(q,on?"#8f7cf0":"#3c3970",0,12,w,1.2); R(q,"#121233",0,H-20,w,20); R(q,on?(al?TONO.mal:TONO.on):"#2c2c4a",0,H-21,w,.9);
  // gran constelación: el mapa de memoria de quien se recupera, propio de la sala
  const mx=w*.5, my=44, nn=lod>=1?22:10, pts=[]; for(let i=0;i<nn;i++) pts.push([mx+(a()-.5)*Math.min(w*.72,250),my+(a()-.5)*44]);
  q.strokeStyle=on?"rgba(190,175,255,.34)":"rgba(100,96,160,.2)"; q.lineWidth=.45; q.beginPath(); pts.forEach((p,i)=>{ const o=pts[(i*7+3)%nn], o2=pts[(i*3+1)%nn]; q.moveTo(p[0],p[1]); q.lineTo(o[0],o[1]); if(lod>=2){ q.moveTo(p[0],p[1]); q.lineTo(o2[0],o2[1]); } }); q.stroke();
  pts.forEach((p,i)=>O(q,on?(i%5===0?"#d8ccff":"#8f7cf0"):"#46437a",p[0],p[1],i%5===0?1.6:.9));
  // conductos curvos de cable, como raíces que bajan a cada cuna
  cunas(w).forEach((x,i)=>{ for(const [d,k] of [[-5,"#5b4fc4"],[0,"#3f9bb8"],[5,"#7a55b8"]]){ q.strokeStyle=on?k:"#2e2c58"; q.lineWidth=1.1; q.beginPath(); q.moveTo(x+d*2.4+(i%2?7:-7),12); q.bezierCurveTo(x+d*3,38,x+d*.5,50,x+d*.8,74); q.stroke(); } });
  // nichos de memoria de respaldo, a los lados
  [[20,0],[w-40,1]].forEach(([x])=>{ B(q,"#101030",x,28,20,H-52,1.5,"#07071c",1); for(let f=0;f<8;f++){ R(q,"#23234e",x+2.5,31+f*(H-58)/8,15,(H-58)/8-1.4); if(lod>=1) R(q,on?"#8f7cf0":"#3a3868",x+4,33+f*(H-58)/8,5,1); } });
}
function trasera(q,c){
  const {w,H,lod,s,on,est}=c, al=est==="fallo";
  // cada cuna: un arco que abraza al paciente y un zócalo que respira luz
  cunas(w).forEach((x,i)=>{
    const by=H-14, k=al?TONO.mal:i%2?TONO.ok:TONO.on;
    // arco trasero
    q.strokeStyle="#3b3880"; q.lineWidth=5; q.beginPath(); q.arc(x+1,H-30,27,Math.PI*1.02,Math.PI*1.98); q.stroke();
    q.strokeStyle=on?"#6f62d8":"#34315f"; q.lineWidth=1; q.beginPath(); q.arc(x+1,H-30,29.4,Math.PI*1.04,Math.PI*1.96); q.stroke();
    if(lod>=1){ q.fillStyle=on?k:"#3a3868"; for(let u=0;u<9;u++){ const a=Math.PI*(1.1+u*.1); q.beginPath(); q.arc(x+1+Math.cos(a)*27,H-30+Math.sin(a)*27,.8,0,7); q.fill(); } }
    if(lod>=2){ q.strokeStyle="rgba(255,255,255,.14)"; q.lineWidth=.6; q.beginPath(); q.arc(x+1,H-30,24.6,Math.PI*1.1,Math.PI*1.52); q.stroke(); }
    // respaldo blando y panel con la señal de vida
    B(q,"#3d3a78",x-18,H-52,38,38,8,"#17163c",1); if(lod>=1) B(q,"#4a468e",x-14,H-48,30,30,6);
    B(q,"#0d0d2a",x-11,H-79,24,11,1.4,"#2c2a60",.8); R(q,"#23234e",x-.6,H-68,1.6,5);
    // zócalo de la cuna
    B(q,"#23224e",x-24,by,50,14,3,"#0c0c26",1.1); R(q,on?k:"#2c2c4a",x-20,by+3,42,1.2); if(lod>=1) for(let u=0;u<7;u++) R(q,"#16163a",x-19+u*6,by+7,3.4,4);
    if(lod>=2) tornillos(q,x-24,by,50,14,"#5b5896");
  });
}
function cuna(q,c){
  const {w,H,lod,s,on}=c;
  // asiento de la cuna y reposabrazos: va delante del arco y detrás del personaje
  cunas(w).forEach((x,i)=>{ B(q,on?"#6358c0":"#37345f",x-16,H-18,36,5,2,"#17163c",.8); if(lod>=1) R(q,"rgba(255,255,255,.2)",x-14,H-17.4,32,.7); });
}
function consola(q,c){
  const {H,s,lod,on,w}=c, p=puestos(s)[0], x=p.x-s.x;
  // puesto de quien vigila la recuperación: consola curva y taburete
  B(q,"#3b3880",x-14,H-16,20,3.4,1.6,"#17163c",.8); R(q,"#23224e",x-5,H-13,2.4,12); L(q,"#23224e",1.4,x-11,H-1,x+4,H-1);
  P(q,"#23224e",[x+9,H,x+36,H,x+36,H-24,x+13,H-28]); B(q,"#2f2d68",x+8,H-30,31,4,1.4,"#0c0c26",.9);
  B(q,"#0d0d2a",x+12,H-52,24,20,1.5,"#2c2a60",1); R(q,"#23224e",x+23,H-32,2,3); if(lod>=1) for(let k=0;k<4;k++) O(q,on?["#8cf5c8","#8f7cf0","#7fe8ff","#ffcf6a"][k]:"#36345e",x+15+k*5.5,H-19,1);
  if(lod>=2) for(let k=0;k<3;k++) R(q,"#3f3c84",x+14,H-14+k*3.6,20,1.6);
}
function primer(q,c){
  const {w,lod,s,on}=c;
  // bóveda de cables y bocas de cada arco, por delante
  R(q,"#14143a",0,0,w,5); R(q,on?"#4a43a8":"#2a2856",0,5,w,1); if(lod>=1) for(let x=7;x<w;x+=14) R(q,"#0b0b24",x,1,6,3);
  cunas(w).forEach(x=>{ B(q,"#1e1d4a",x-7,2,16,7,1.8,"#0b0b24",.7); if(lod>=2) for(let k=0;k<3;k++) R(q,on?"#8f7cf0":"#3a3868",x-4+k*4,4.4,2.4,1); });
}
function luz(q,c){ const {w,H,s}=c; cunas(w).forEach(x=>cono(q,x+1,10,H,5,28,"140,190,255",.15)); }

A.registra("banquillo",{
  tono:{techo:"#14143a",lado:"#26255a",lado2:"#201f4e",suelo:"#2c2b58",junta:20,linea:"rgba(130,120,240,.22)",puerta:"#3b3880",marco:"#121233"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.72,pinta:trasera},{id:"luz",p:.62,luz:true,pinta:luz},{id:"cuna",p:.54,pinta:cuna},{id:"consola",p:.41,pinta:consola},{id:"primer",p:-.08,pinta:primer}],
  vivas:{
    fondo(g,c){
      const {s,t,mov,est,H}=c; if(est==="cerrado") return; g.save(); g.translate(s.x,s.y);
      // parpadeo lento de las memorias de respaldo
      for(const x of [20,s.w-40]) for(let f=0;f<8;f++){ if(Math.sin(t*(.7+f*.13)+f*2+x)>.35) R(g,"#b8acff",x+11,33+f*(H-58)/8,4,1); }
      g.restore();
    },
    trasera(g,c){
      const {s,t,mov,est,H,lod}=c, al=est==="fallo", on=est!=="cerrado"; g.save(); g.translate(s.x,s.y);
      cunas(s.w).forEach((x,i)=>{
        const sx=x-10, sy=H-78, k=al?TONO.mal:i%2?TONO.ok:TONO.on;
        // señal de vida: con alarma, una línea que lucha; en calma, respiración
        g.strokeStyle=on?k:TONO.apag; g.lineWidth=.7; g.beginPath(); const n=lod>=2?22:11, d=22/n;
        for(let u=0;u<=n;u++){ const f=(u/n+(mov?t*.5:0)+i*.3)%1, v=!on?0:al?(f>.46&&f<.54?-3.6:f>.54&&f<.6?2.2:Math.sin(f*40)*.4):Math.sin(f*Math.PI*2)*1.6; u?g.lineTo(sx+u*d,sy+4.5+v):g.moveTo(sx,sy+4.5+v); } g.stroke();
        // anillo que sube por el arco reconstruyendo
        if(on){ const f=mov?(t*.34+i*.37)%1:.4, y=H-16-f*50, r=Math.max(4,22-Math.abs(f-.5)*12); g.strokeStyle=al?`rgba(255,127,140,${(.5*(1-f)+.12).toFixed(3)})`:`rgba(127,232,255,${(.42*(1-f)+.08).toFixed(3)})`; g.lineWidth=.9; g.beginPath(); g.ellipse(x+1,y,r,r*.18,0,0,7); g.stroke(); }
      });
      g.restore();
    },
    consola(g,c){
      const {s,t,run,est,H,lod}=c, p=puestos(s)[0], x=p.x-s.x, al=est==="fallo", on=est!=="cerrado"; g.save(); g.translate(s.x,s.y);
      R(g,al?"#2c1020":run?"#0f2a3a":"#12123a",x+13.5,H-50.5,21,17);
      if(on){ const n=lod>=2?5:3; for(let l=0;l<n;l++) R(g,al?TONO.mal:run?TONO.on:"#6f62d8",x+15,H-49+l*(14/n),5+((l*7+(run?Math.floor(t*2.4):0))%13),lod>=2?1:1.4); }
      g.restore();
    }
  }
});
})();
