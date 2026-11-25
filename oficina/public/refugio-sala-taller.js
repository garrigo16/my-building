// v601: sala de muestra «taller de código». Pared de corcho y pizarra, banco corrido de trabajo, panel de herramientas y bandeja de cables.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const nDe=s=>Math.max(1,Math.min(5,Math.floor((s.w-70)/132)));
const puestos=s=>{ const n=nDe(s), paso=(s.w-70)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+22+paso*i+paso*.22),p:.4})); };
const luces=s=>{ const n=Math.max(1,Math.round(s.w/190)); return Array.from({length:n},(_,i)=>s.w*(i+.5)/n); };

function fondo(q,c){
  const {w,H,lod,s}=c, a=azar(s.id+"t");
  V(q,"#2f4a4c","#1d3134",0,0,w,H);
  // friso de listones acústicos
  for(let x=0;x<w;x+=lod>=1?7:14) R(q,x%21<7?"#355457":"#2a4346",x,10,lod>=1?5:11,34);
  R(q,"#16262a",0,44,w,3); R(q,"#6e8a83",0,47,w,1);
  // zócalo y canaleta
  R(q,"#172528",0,H-22,w,22); R(q,"#3c5a58",0,H-23,w,1);
  // pizarra con un esquema propio: nodos, flechas y notas
  const bw=Math.min(190,w*.34), bx=w*.5-bw/2, by=52;
  B(q,"#1a1f1e",bx-3,by-3,bw+6,58,2); B(q,"#e9ecdf",bx,by,bw,52,1);
  const nod=[[.14,.3],[.38,.68],[.58,.26],[.84,.6]];
  for(let i=1;i<nod.length;i++) L(q,"#37706a",1.1,bx+nod[i-1][0]*bw,by+nod[i-1][1]*52,bx+nod[i][0]*bw,by+nod[i][1]*52);
  nod.forEach(([x,y],i)=>{ B(q,["#d6673f","#37706a","#c99a2e","#37706a"][i],bx+x*bw-8,by+y*52-5,16,10,2); });
  if(lod>=2){ for(let i=0;i<7;i++) R(q,"#7f8c84",bx+6+a()*(bw-34),by+4+a()*42,10+a()*16,.8); R(q,"#55605a",bx,by+52,bw,2); [["#d6673f",14],["#37706a",24],["#1f2422",34]].forEach(([k,d])=>R(q,k,bx+d,by+50.5,7,1.6)); }
  // panel perforado con herramientas
  const px=w*.1, pw=Math.min(112,w*.2), py=56;
  B(q,"#8b6d48",px,py,pw,46,1,"#2a2018");
  if(lod>=1) for(let y=py+4;y<py+44;y+=5) for(let x=px+4;x<px+pw-2;x+=5) R(q,"#5b4630",x,y,.9,.9);
  L(q,"#c8ccc9",2,px+14,py+8,px+14,py+32); R(q,"#c2562f",px+11,py+30,6,11);
  L(q,"#aab0ad",2.2,px+32,py+8,px+38,py+34); O(q,"#aab0ad",px+31,py+9,3.2);
  B(q,"#d0a638",px+50,py+9,20,10,1,"#4e3c14"); R(q,"#4e3c14",px+59,py+19,2,20);
  q.strokeStyle="#39645f"; q.lineWidth=1.6; q.beginPath(); q.arc(px+pw-20,py+18,9,.3,5.6); q.stroke();
  if(lod>=2) tornillos(q,px,py,pw,46,"#2a2018");
  // estante con cajas de piezas etiquetadas
  const ex=w*.74, ew=Math.min(150,w*.22);
  R(q,"#5d4630",ex,86,ew,3); R(q,"#5d4630",ex,58,ew,2);
  for(let i=0;i<Math.floor(ew/19);i++){ const k=["#b9c7bf","#d6673f","#c99a2e","#4f7f7a"][Math.floor(a()*4)]; B(q,k,ex+3+i*19,71,16,15,1,"#1b1512"); R(q,"#f1ecdf",ex+6+i*19,76,10,4); B(q,["#26413f","#8b6d48","#3c3431"][i%3],ex+3+i*19,46,14,12,1,"#141010"); }
  if(lod>=3){ q.fillStyle="#1f2422"; q.font="600 2.6px system-ui,sans-serif"; for(let i=0;i<Math.floor(ew/19);i++) q.fillText(["M3","RJ45","USB","F12"][i%4],ex+6.6+i*19,79); }
  // notas adhesivas
  for(let i=0;i<(lod>=1?9:4);i++){ const nx=bx+bw+8+i%3*12, ny=56+Math.floor(i/3)*13; R(q,["#f0d05a","#e88f6b","#9fd5c0"][i%3],nx,ny,10,10); if(lod>=2) R(q,"rgba(40,30,20,.55)",nx+2,ny+3,6,.7); }
  // bandeja de cables en lo alto
  R(q,"#3d4644",0,5,w,3); if(lod>=1) for(let x=4;x<w;x+=9) R(q,"#596460",x,5,1,3);
  q.lineWidth=1; [["#c2562f",8],["#d0a638",9.4],["#4f9a8c",10.6]].forEach(([k,y],n)=>{ q.strokeStyle=k; q.beginPath(); q.moveTo(0,y); for(let x=0;x<=w;x+=46) q.quadraticCurveTo(x+23,y+3+(n+x/46)%3,x+46,y); q.stroke(); });
}
function trasera(q,c){
  const {w,H,lod}=c;
  // armario rack bajo y planta grande a los lados
  const rx=w-62; B(q,"#141a1c",rx,H-74,40,74,1.5,"#050708",1.2);
  for(let f=0;f<8;f++){ R(q,f%3?"#232c2f":"#1c2427",rx+3,H-70+f*8.4,34,6.4); if(lod>=1) R(q,"#3a474a",rx+25,H-68+f*8.4,9,.7); }
  P(q,"#9c5a3a",[17,H-15,39,H-15,36,H,20,H]); R(q,"#70402a",16,H-17,24,3);
  [[-11,-40,.5],[-3,-52,.1],[6,-46,-.3],[12,-32,-.7],[-13,-27,.9]].forEach(([d,y,r])=>{ q.fillStyle="#3f7d58"; q.beginPath(); q.ellipse(28+d,H+y,4.2,13,r,0,7); q.fill(); if(lod>=2) L(q,"#2c5c41",.6,28+d*.4,H-16,28+d,H+y-7); });
}
function mesa(q,c){
  const {w,H,lod,s}=c;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+8, dw=Math.min(112,(s.w-70)/nDe(s)-18), T=H-27;
    // silla (respaldo y asiento: el personaje se sienta aquí)
    B(q,"#26302f",x-16,T-10,4,23,1.5,"#0d1111"); B(q,"#31403e",x-16,T+12,23,4,1.5,"#0d1111"); R(q,"#191f1f",x-5,T+16,2.6,10); L(q,"#191f1f",1.6,x-14,H-1,x+6,H-1);
    // tablero, cajonera y monitores en brazo
    B(q,"#a97c50",dx,T,dw,5,1,"#2a1d12"); R(q,"#c99a68",dx,T,dw,1.2);
    B(q,"#3a4442",dx+dw-27,T+5,24,22,1,"#121615"); R(q,"#556360",dx+dw-24,T+11,18,.9); R(q,"#556360",dx+dw-24,T+18,18,.9);
    L(q,"#8a9592",1.6,dx+36,T,dx+36,T-9); L(q,"#8a9592",1.6,dx+36,T-9,dx+26,T-15);
    B(q,"#11171a",dx+6,T-37,42,25,1.8,"#04070a",1); B(q,"#11171a",dx+52,T-33,24,20,1.5,"#04070a",1);
    B(q,"#2b3235",dx+16,T-3,24,2.4,.6);   // teclado
    if(lod>=2){ for(let k=0;k<10;k++) R(q,"#5a6467",dx+17+k*2.2,T-2.6,1.5,.6); B(q,"#3a4246",dx+43,T-3,5,2.6,1.2); }
    // taza y papeles propios de cada puesto
    B(q,["#e7dcc8","#d6673f","#4f9a8c"][i%3],dx+dw-14,T-6,6,6,1,"#222"); if(lod>=1){ q.strokeStyle="#222"; q.lineWidth=.6; q.beginPath(); q.arc(dx+dw-7.4,T-3,1.8,-1.4,1.4); q.stroke(); }
    if(lod>=1){ R(q,"#ece6d6",dx+dw-42,T-1.6,16,1.6); R(q,"#d9d0bb",dx+dw-40,T-2.8,13,1.2); }
    if(lod>=3){ L(q,"#20272a",.5,dx+28,T-13,dx+34,T); L(q,"#20272a",.5,dx+60,T-13,dx+50,T); }
  });
}
function borde(q,c){
  const {H,s}=c;
  puestos(s).forEach(p=>{ const x=p.x-s.x, dx=x+8; B(q,"#6f4f33",dx+2,H-22,3.4,22,.6,"#1c130c"); });
}
function primer(q,c){
  const {w,h,lod}=c;
  // tubo de ventilación que cruza por delante, con abrazaderas
  V(q,"#59625f","#2d3331",0,3,w,9); R(q,"rgba(255,255,255,.2)",0,4.4,w,1.2);
  for(let x=46;x<w;x+=118){ R(q,"#1f2423",x,1,6,13); if(lod>=2){ O(q,"#8d9592",x+3,3.5,.7); O(q,"#8d9592",x+3,11.5,.7); } }
  // v624: una pantalla industrial colgada del tubo en cada luz (antes los conos salían del tubo, sin lámpara)
  if(!c.sinLamparas) luces(c.s).forEach(x=>{ R(q,"#1f2423",x-.6,11,1.2,2); P(q,"#3b4542",[x-11,16,x+11,16,x+5,10,x-5,10]); R(q,"#262d2b",x-11,15.4,22,1); O(q,c.on?"#ffe7b8":"#6f6a5f",x,16.6,2.4); if(lod>=2) L(q,"rgba(255,255,255,.3)",.6,x-3,11.5,x-7,15); });
  if(lod>=1){ R(q,"#c99a2e",w-46,3,20,9); for(let i=0;i<5;i++) P(q,"#1f2423",[w-44+i*4,12,w-42+i*4,12,w-40+i*4,3,w-42+i*4,3]); }
}
function luz(q,c){ const {H,s}=c; luces(s).forEach(x=>{ cono(q,x,16,H,11,70,"255,214,150",.2); }); }

A.registra("taller",{
  tono:{techo:"#1a2729",lado:"#233a3c",lado2:"#1e3234",suelo:"#4a4f4c",junta:44,linea:"rgba(10,14,14,.42)",puerta:"#3f6461",marco:"#14201f"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.76,pinta:trasera},{id:"luz",p:.6,luz:true,pinta:luz},{id:"mesa",p:.41,pinta:mesa},{id:"borde",p:.39,pinta:borde},{id:"primer",p:-.1,pinta:primer}],
  // pantallas y pilotos: solo escriben código si alguien trabaja de verdad
  vivas:{mesa(g,c){
    const {H,s,t,run,lod,fallo}=c;
    puestos(s).forEach((p,i)=>{
      const dx=p.x+8-s.x, T=H-27, sx=s.x+dx+8, sy=s.y+T-35;
      R(g,run?"#0e2a24":fallo?"#3a1414":"#182024",sx,sy,38,21); R(g,run?"#10281f":"#172024",s.x+dx+54,s.y+T-31,20,16);
      if(run){ const n=lod>=2?7:4, h=21/n; for(let l=0;l<n;l++){ const w=8+((l*7+i*5+Math.floor(t*3))%24); R(g,["#6ee7b7","#fbbf24","#7dd3fc"][(l+i)%3],sx+2+(l%3)*2,sy+1.5+l*h,w,lod>=2?1.1:1.5); }
        R(g,"#a7f3d0",s.x+dx+56,s.y+T-29+(Math.sin(t*2+i)+1)*5,16,1.6); }
    });
  },trasera(g,c){
    const {H,s,t}=c, rx=s.x+s.w-62;
    for(let f=0;f<8;f++) O(g,Math.sin(t*(2+f%3)+f*1.7)>-.2?["#4ade80","#7dd3fc","#fbbf24"][f%3]:"#1a2428",rx+7,s.y+H-67+f*8.4,.9);
  }}
});
})();
