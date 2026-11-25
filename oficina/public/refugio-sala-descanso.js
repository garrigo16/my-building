// v604: sala «descanso». Papel pintado ciruela, ventana falsa con un amanecer propio, estufa, biblioteca, sofá largo, butacas de lectura, pecera y plantas colgantes.
// Registrada como tipo «descanso»: el motor la usará cuando alguna sala tenga ese tipo.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono}=A.kit;
const sofaDe=w=>{ const sw=Math.min(180,w*.42); return {x:w>420?44:Math.max(40,w*.34-sw/2),w:sw}; };
const iniDe=w=>{ if(w<=340) return 62; const f=sofaDe(w); return f.x+f.w+50; };
const nDe=s=>Math.max(1,Math.min(3,Math.floor((s.w-iniDe(s.w)-52)/92)));
const puestos=s=>{ const n=nDe(s), ini=iniDe(s.w), paso=(s.w-ini-52)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+ini+paso*i),p:.4})); };
const ven=w=>{ const vw=Math.min(128,w*.34); return {x:w*.5-vw/2-(w>420?w*.14:0),y:28,w:vw,h:56}; };
const LOM=["#c2562f","#d9a93d","#3f7d78","#e6dcc2","#7b5ea7","#a5443f","#527a4a","#2f4a68"];

// un solo azulejo de papel pintado por nivel: rellenar con patrón cuesta lo mismo a cualquier ancho
const azulejos={};
function papel(lod,q){
  const n=lod>=2?2:1; if(!azulejos[n]){ const e=4, t=document.createElement("canvas"); t.width=14*e; t.height=28*e; const p=t.getContext("2d"); p.scale(e,e);
    for(const [x,y] of [[7,7],[0,21],[14,21]]){ p.fillStyle="rgba(232,170,120,.1)"; p.beginPath(); p.moveTo(x,y-5); p.lineTo(x+4,y); p.lineTo(x,y+5); p.lineTo(x-4,y); p.closePath(); p.fill(); if(n>1){ p.fillStyle="rgba(240,196,140,.2)"; p.beginPath(); p.moveTo(x,y-2); p.quadraticCurveTo(x+1.6,y,x,y+2); p.quadraticCurveTo(x-1.6,y,x,y-2); p.fill(); } }
    azulejos[n]=t; }
  const m=q.createPattern(azulejos[n],"repeat"); m.setTransform(new DOMMatrix().scale(.25)); return m;
}
function fondo(q,c){
  const {w,H,lod,s,on,est}=c, a=azar(s.id+"d");
  V(q,"#6b3f57","#4a2a40",0,0,w,H);
  // papel pintado: rombos con una hoja dentro según el zoom
  if(lod>=1){ q.save(); q.translate(0,6); q.fillStyle=papel(lod,q); q.fillRect(0,8,w,H-44); q.restore(); }
  // moldura alta y arrimadero de madera
  R(q,"#2f1b2a",0,0,w,12); R(q,"#c9925c",0,12,w,1.6); R(q,"#7c5237",0,H-32,w,32); R(q,"#a97c50",0,H-33,w,1.6); R(q,"#54351f",0,H-7,w,7);
  if(lod>=1) for(let x=5;x<w;x+=22){ B(q,"#6c4630",x,H-28,18,19,1); if(lod>=2) R(q,"rgba(255,230,190,.14)",x+1.5,H-27,15,.7); }
  // ventana falsa: amanecer sobre lomas, con su marco y cortinas
  const v=ven(w);
  B(q,"#2a1a22",v.x-5,v.y-5,v.w+10,v.h+10,1.5);
  if(on){ V(q,"#f4a65e","#ffe2a8",v.x,v.y,v.w,v.h*.62); O(q,"#fff4cf",v.x+v.w*.68,v.y+v.h*.5,8); O(q,"rgba(255,248,214,.32)",v.x+v.w*.68,v.y+v.h*.5,13); }
  else V(q,"#1a2038","#2a2c4c",v.x,v.y,v.w,v.h*.62);
  q.save(); q.beginPath(); q.rect(v.x,v.y,v.w,v.h); q.clip();
  const loma=(y,k,am)=>{ q.fillStyle=k; q.beginPath(); q.moveTo(v.x,v.y+v.h); for(let i=0;i<=8;i++) q.lineTo(v.x+v.w*i/8,v.y+y+Math.sin(i*am+y)*4.5); q.lineTo(v.x+v.w,v.y+v.h); q.closePath(); q.fill(); };
  loma(28,on?"#a8735f":"#2d2a48",1.1); loma(36,on?"#6f7a58":"#22253a",.8); loma(45,on?"#3f6548":"#191c2c",1.4);
  if(lod>=2&&on) for(let i=0;i<9;i++){ const x=v.x+a()*v.w, y=v.y+40+a()*12; P(q,"#2c4a35",[x-2.2,y+4,x+2.2,y+4,x,y-3]); }
  q.restore();
  R(q,"#2a1a22",v.x+v.w/2-.8,v.y,1.6,v.h); R(q,"#2a1a22",v.x,v.y+v.h*.45,v.w,1.3); R(q,"#8d6443",v.x-8,v.y+v.h+5,v.w+16,2.6);
  [[v.x-9,1],[v.x+v.w+9,-1]].forEach(([x,d])=>{ P(q,"#b4552f",[x,v.y-7,x+d*19,v.y-7,x+d*12,v.y+v.h+4,x+d*2,v.y+v.h+12,x-d*2,v.y+v.h+12]); if(lod>=1) for(let i=1;i<4;i++) L(q,"rgba(70,26,16,.4)",.7,x+d*i*4.4,v.y-6,x+d*i*2.6,v.y+v.h+9); });
  R(q,"#c9925c",v.x-16,v.y-9,v.w+32,2.2);
  // cuadros de la pared, propios
  const cx=v.x+v.w+24;
  if(w>cx+96){ [[0,34,26,28,"#3f7d78"],[32,44,20,18,"#d9a93d"],[58,30,24,30,"#c2562f"]].forEach(([d,y,cw,ch,k])=>{ B(q,"#e9dcc2",cx+d,y,cw,ch,.5,"#2e1c26",1.1); R(q,k,cx+d+2.5,y+2.5,cw-5,ch-5); if(lod>=1) O(q,"rgba(255,240,210,.7)",cx+d+cw*.42,y+ch*.42,2.8); if(lod>=2) L(q,"rgba(30,16,14,.65)",.7,cx+d+3,y+ch-5,cx+d+cw-3,y+ch-8); }); }
  if(est==="cerrado"&&lod>=1) R(q,"rgba(10,8,16,.18)",0,0,w,H);
}
function trasera(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"b");
  // biblioteca a la derecha: lomos de libros, cajas y objetos que no se repiten
  const bw=Math.min(112,w*.3), bx=w-bw-34;
  B(q,"#3f2819",bx,H-104,bw,104,1,"#1c110a",1.2);
  for(let f=0;f<4;f++){ const y=H-82+f*22; R(q,"#21140c",bx+3,y-18,bw-6,18); R(q,"#70492f",bx+2,y,bw-4,2.4);
    let x=bx+4; while(x<bx+bw-8){ const r=a(); if(r<.1&&lod>=1){ O(q,"#e6dcc2",x+4,y-4,3.6); x+=10; continue; } if(r<.18){ B(q,"#527a4a",x,y-9,11,9,1,"#1c110a",.6); x+=13; continue; } const bw2=2.4+a()*2.8, h=10+a()*7; R(q,LOM[Math.floor(a()*LOM.length)],x,y-h,bw2,h); if(lod>=2) R(q,"rgba(255,240,200,.5)",x+.4,y-h+2,bw2-.8,.6); x+=bw2+.5; } }
  // estufa de leña con su tubo
  const ex=Math.max(40,w*.08), ey=H-46; if(w>300){ R(q,"#231a1e",ex+12,16,7,ey-16); if(lod>=1) R(q,"#3b3136",ex+13,16,1.2,ey-16); B(q,"#2c2327",ex,ey,32,36,2,"#0d090b",1.2); R(q,"#191215",ex+4,ey+7,24,18); R(q,on?"#5d2412":"#1c1416",ex+5,ey+8,22,16); R(q,"#3d3236",ex-2,ey+36,36,3); [ex+3,ex+26].forEach(x=>R(q,"#1b1417",x,ey+39,3,7)); if(lod>=1) for(let i=0;i<4;i++) R(q,"#120d0f",ex+6+i*6,ey+10,.8,13); B(q,"#6d4a2b",ex+36,H-11,20,11,1,"#22150c"); if(lod>=1) for(let i=0;i<3;i++) O(q,"#a07a52",ex+41+i*5,H-5,2.1); }
  // pecera sobre mueble: se mira sin hacer nada
  const px=bx-48; if(w>440){ B(q,"#50331f",px,H-34,42,34,1,"#1c110a"); R(q,"#6c4630",px+3,H-30,17,26); R(q,"#6c4630",px+22,H-30,17,26); B(q,on?"#73c8c4":"#2f4f55",px+2,H-58,38,24,1.4,"#17252a",1); R(q,"rgba(255,255,255,.3)",px+3,H-56,36,1); P(q,"#c9a26b",[px+3,H-35,px+39,H-35,px+39,H-38,px+24,H-41,px+10,H-37,px+3,H-40]); for(let i=0;i<3;i++){ const x=px+9+i*11; L(q,"#3f8b5a",1,x,H-37,x+1,H-45-i*2); } }
  // planta alta en maceta
  const pl=w-22; P(q,"#a8533a",[pl-9,H-16,pl+9,H-16,pl+7,H,pl-7,H]); for(let i=0;i<7;i++){ q.fillStyle=i%2?"#2f6f4c":"#3d8a5e"; q.beginPath(); q.ellipse(pl+(i-3)*3.4,H-30-Math.abs(i-3)*-3,2.9,13,(i-3)*.32,0,7); q.fill(); }
}
function alfombra(q,c){
  const {w,H,lod}=c, x0=Math.max(36,w*.1), x1=w-Math.max(36,w*.08);
  P(q,"#8f3f39",[x0+10,H-5,x1-10,H-5,x1,H+2,x0,H+2]); P(q,"#d9a93d",[x0+15,H-4,x1-15,H-4,x1-7,H+1,x0+7,H+1]); P(q,"#6e2e30",[x0+19,H-3.4,x1-19,H-3.4,x1-13,H+.4,x0+13,H+.4]);
  if(lod>=2){ for(let x=x0;x<x1;x+=2.2) R(q,"#e6d3a6",x,H+2,.8,1.8); for(let x=x0+26;x<x1-26;x+=16) P(q,"#d9a93d",[x,H-2.6,x+3,H-1.2,x,H+.2,x-3,H-1.2]); }
}
function sofa(q,c){
  alfombra(q,c);
  const {w,H,lod}=c, {x:sx,w:sw}=sofaDe(w);
  if(w<=340) return;
  // sofá largo de terciopelo, con mantita y cojines
  B(q,"#35524d",sx,H-44,sw,30,5,"#12211f",1.2); B(q,"#426a63",sx+5,H-22,sw-10,10,2.4,"#14241f",.9);
  for(let i=1;i<3;i++) R(q,"#254340",sx+sw*i/3,H-42,.9,20);
  B(q,"#2f4b46",sx-6,H-30,12,23,3,"#12211f",1); B(q,"#2f4b46",sx+sw-6,H-30,12,23,3,"#12211f",1);
  [[12,"#d9a93d"],[sw-30,"#c2562f"],[sw*.46,"#e6dcc2"]].forEach(([d,k],i)=>{ q.save(); q.translate(sx+d+9,H-29); q.rotate((i-1)*.22); B(q,k,-8,-7,16,14,3,"#2a1a12",.7); if(lod>=2) L(q,"rgba(40,20,10,.34)",.5,-5,0,5,0); q.restore(); });
  P(q,"#b4552f",[sx+sw*.58,H-40,sx+sw*.76,H-40,sx+sw*.78,H-13,sx+sw*.56,H-13]); if(lod>=1) for(let i=0;i<5;i++) R(q,"#e8c78f",sx+sw*.57+i*sw*.046,H-13,.7,3);
  R(q,"#22150c",sx+6,H-5,3,5); R(q,"#22150c",sx+sw-9,H-5,3,5);
  // lámpara de pie al lado
  const lx=sx+sw+16; R(q,"#2d2024",lx-.8,H-74,1.6,74); B(q,"#2d2024",lx-6,H-2,12,2,.6); P(q,"#e8b56e",[lx-9,H-74,lx+9,H-74,lx+6,H-88,lx-6,H-88]); if(lod>=1) R(q,"#b9834a",lx-9,H-75,18,1);
}
function asientos(q,c){
  const {H,s,lod}=c, T=H-27;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, k=["#b4552f","#3f7d78","#c99a2e"][i%3], osc=["#82371d","#27514d","#8f6b18"][i%3];
    // butaca de lectura: el personaje queda sentado dentro
    B(q,k,x-19,T-13,18,41,4,"#1e1210",1.1); B(q,osc,x-16,T+10,24,8,2,"#1e1210",.8); R(q,"#22150c",x-15,H-4,2.4,4); R(q,"#22150c",x+3,H-4,2.4,4);
    if(lod>=2) for(let b=0;b<3;b++) O(q,osc,x-10,T-7+b*7,.7);
    // mesita con lo que cada cual deja a medias
    const mx=x+13; B(q,"#8c6240",mx,T+4,31,3,1,"#2a1a10"); R(q,"#5c3f2a",mx+14,T+7,3,20); B(q,"#5c3f2a",mx+8,H-2,15,2,.6);
    B(q,"#e9dfc8",mx+3,T-1.4,6.5,5.4,1,"#3a2a22",.6); if(lod>=1){ q.strokeStyle="#3a2a22"; q.lineWidth=.5; q.beginPath(); q.arc(mx+10,T+1,1.5,-1.4,1.4); q.stroke(); }
    if(i%3===0){ R(q,"#2f4a68",mx+15,T+1.6,12,2.4); R(q,"#a5443f",mx+16,T-.3,10,2); } else if(i%3===1){ B(q,"#d9a93d",mx+16,T-1,9,5,1.4,"#3a2a22",.6); } else { for(let t=0;t<4;t++) B(q,"#e6dcc2",mx+14+t*3.4,T+1.2-(t%2),3,3,.4,"#3a2a22",.3); }
  });
}
function primer(q,c){
  const {w,lod,s}=c, a=azar(s.id+"pl");
  // plantas colgantes y guirnalda de bombillas
  q.strokeStyle="#2b1a1e"; q.lineWidth=.8; q.beginPath(); q.moveTo(0,8); for(let x=0;x<w;x+=52) q.quadraticCurveTo(x+26,17,x+52,8); q.stroke();
  for(let x=26;x<w;x+=52){ R(q,"#1d1216",x-.6,12,1.2,2); O(q,"#ffe2a8",x,16,1.9); if(lod>=2) O(q,"rgba(255,255,255,.75)",x-.5,15.5,.5); }
  [w*.2,w*.78].forEach((x,n)=>{ L(q,"#32211a",.7,x,0,x,19); P(q,"#a8533a",[x-8,18,x+8,18,x+6,27,x-6,27]); for(let i=0;i<(lod>=1?9:5);i++){ const d=-9+i*2.4, l=9+a()*18; q.strokeStyle=i%2?"#3d8a5e":"#2f6f4c"; q.lineWidth=1.1; q.beginPath(); q.moveTo(x+d*.5,20); q.quadraticCurveTo(x+d*1.2,22+l*.4,x+d,22+l); q.stroke(); if(lod>=2) for(let h=4;h<l;h+=4){ q.fillStyle="#4fa070"; q.beginPath(); q.ellipse(x+d*(.6+h/l*.4)+(h%8?1.2:-1.2),22+h,1.4,.8,.5,0,7); q.fill(); } } });
}
function luz(q,c){ const {w,H}=c, v=ven(w), {x:sx,w:sw}=sofaDe(w); cono(q,v.x+v.w/2,v.y+v.h,H,v.w*.42,v.w*.9,"255,200,130",.2,.8); if(w>340) cono(q,sx+sw+16,H-74,H,9,38,"255,206,140",.3,.54); }   // v624: ventana en la pared de atrás (p .8); lámpara de pie junto al sofá (p .54)

A.registra("descanso",{
  tono:{techo:"#2f1b2a",lado:"#5a344a",lado2:"#4d2c40",suelo:"#8a5a36",junta:15,linea:"rgba(40,20,10,.42)",puerta:"#6c4630",marco:"#2a1a14"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:trasera},{id:"luz",p:.66,luz:true,pinta:luz},{id:"sofa",p:.54,pinta:sofa},{id:"asientos",p:.41,pinta:asientos},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    trasera(g,c){
      const {s,t,mov,H,est,lod}=c, w=s.w, on=est!=="cerrado"; g.save(); g.translate(s.x,s.y);
      // fuego de la estufa
      if(w>300&&on){ const ex=Math.max(40,w*.08), ey=H-46; for(let i=0;i<(lod>=1?5:3);i++){ const u=mov?Math.sin(t*(6+i)+i*2):.4, h=7+u*2.4+(i%2)*3; g.fillStyle=i%2?"#ffb545":"#f0702a"; g.beginPath(); g.moveTo(ex+7+i*4.3-3,ey+24); g.quadraticCurveTo(ex+7+i*4.3+u,ey+24-h,ex+7+i*4.3+3,ey+24); g.fill(); } }
      // peces y burbujas
      if(w>440&&on){ const bw=Math.min(112,w*.3), px=w-bw-34-48; for(let i=0;i<3;i++){ const f=mov?(Math.sin(t*(.5+i*.14)+i*2)+1)/2:.3+i*.2, x=px+7+f*27, y=H-52+i*5, d=mov&&Math.cos(t*(.5+i*.14)+i*2)<0?-1:1; g.fillStyle=["#ff8a3a","#ffd24a","#f25f7a"][i]; g.beginPath(); g.ellipse(x,y,2.5,1.3,0,0,7); g.fill(); g.beginPath(); g.moveTo(x-d*2,y); g.lineTo(x-d*4.4,y-1.4); g.lineTo(x-d*4.4,y+1.4); g.fill(); }
        if(mov&&lod>=1) for(let i=0;i<3;i++){ const f=(t*.5+i/3)%1; O(g,"rgba(240,255,255,.75)",px+32+Math.sin(f*8)*.8,H-37-f*18,.6); } }
      g.restore();
    },
    primer(g,c){
      const {s,t,mov,est,lod}=c; if(est==="cerrado"||lod<1) return; g.save(); g.translate(s.x,s.y); let n=0;
      for(let x=26;x<s.w;x+=52,n++){ const v=mov?(Math.sin(t*1.3+n*1.7)+1)/2:.6; g.fillStyle=`rgba(255,222,150,${(.1+v*.22).toFixed(3)})`; g.beginPath(); g.arc(x,16,4.2,0,7); g.fill(); }
      g.restore();
    }
  }
});
})();
