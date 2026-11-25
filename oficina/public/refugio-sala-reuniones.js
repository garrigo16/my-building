// v603: sala de reuniones. Fieltro ciruela y listones de roble, gran pantalla proyectada, mesa ovalada con sillas alrededor, aparador con jarra y luminaria lineal.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono}=A.kit;
const M=34;
const mesaDe=w=>{ const tw=Math.max(120,Math.min(w-2*M-26,520)); return {x:(w-tw)/2,w:tw}; };
const nS=w=>Math.max(2,Math.min(7,Math.floor(mesaDe(w).w/58)));
const sitios=w=>{ const m=mesaDe(w), n=nS(w), paso=(m.w-34)/n; return Array.from({length:n},(_,i)=>m.x+17+paso*(i+.5)); };
const puestos=s=>sitios(s.w).map(x=>({x:Math.round(s.x+x),p:.43}));
const pantalla=w=>{ const sw=Math.min(190,w*.5); return {x:w/2-sw/2,y:22,w:sw,h:66}; };

function fondo(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"r"), P0=pantalla(w);
  V(q,on?"#55304f":"#38223a",on?"#3e2340":"#291a2c",0,0,w,H);
  // paneles acústicos de fieltro en damero de tonos
  const pw=lod>=1?26:52;
  for(let x=0,i=0;x<w;x+=pw,i++) for(let y=8,j=0;y<H-34;y+=26,j++){ const t=(i*3+j*5)%4; R(q,["rgba(255,210,235,.05)","rgba(20,6,20,.12)","rgba(255,210,235,.02)","rgba(20,6,20,.05)"][t],x+.5,y+.5,pw-1,25); if(lod>=2&&t===0){ q.fillStyle="rgba(255,225,240,.06)"; for(let k=0;k<7;k++) q.fillRect(x+3+a()*(pw-6),y+3+a()*19,.7,.7); } }
  // zócalo de listones de roble
  R(q,"#8f6a42",0,H-34,w,34); R(q,"#c39a66",0,H-35,w,1.2);
  for(let x=0;x<w;x+=lod>=1?4:8) R(q,"#5f4329",x,H-33,1.2,33);
  R(q,"#2d1c12",0,H-3,w,3);
  R(q,"#2b1a2c",0,0,w,7); R(q,"#a07aa0",0,7,w,.8);
  // pantalla proyectada, con caja enrollable y cuerda
  B(q,"#1c141d",P0.x-6,P0.y-6,P0.w+12,4.6,1); R(q,"#463748",P0.x-6,P0.y-6,P0.w+12,1);
  B(q,"#120c13",P0.x-2,P0.y-2,P0.w+4,P0.h+4,1); R(q,on?"#f3efe6":"#6d6670",P0.x,P0.y,P0.w,P0.h);
  L(q,"#c9c0b0",.6,P0.x+P0.w+3,P0.y-2,P0.x+P0.w+3,P0.y+32); O(q,"#c39a66",P0.x+P0.w+3,P0.y+33,1.1);
  // pizarra de notas a la izquierda y cuadro abstracto propio a la derecha
  const bx=Math.max(M+6,P0.x-92);
  if(P0.x-bx>=72){
    B(q,"#231825",bx-2,28,70,50,1); R(q,"#ece8db",bx,30,66,46);
    for(let i=0;i<(lod>=1?9:4);i++){ const X=bx+4+(i%3)*20, Y=33+Math.floor(i/3)*14; R(q,["#f0c44f","#e88f8f","#8fd3c0","#c7a6e6"][(i*5)%4],X,Y,16,12); if(lod>=2){ R(q,"rgba(40,25,30,.6)",X+2,Y+3,11,.7); R(q,"rgba(40,25,30,.5)",X+2,Y+6,8,.7); } }
    R(q,"#6d6670",bx,76,66,2); [["#c2563c",6],["#2f6b5c",16],["#22202a",26]].forEach(([k,d])=>R(q,k,bx+d,75,7,1.7));
  }
  const cx=P0.x+P0.w+22;
  if(w-M-cx>=52){
    B(q,"#e9e2d0",cx,30,44,44,.6,"#1c141d",1.4); R(q,"#c2563c",cx+4,34,18,36); R(q,"#e0ad4b",cx+22,34,18,18); O(q,"#2f6b5c",cx+31,61,8); if(lod>=2) L(q,"#1c141d",.8,cx+4,52,cx+40,52);
    // reloj de pared
    if(w-M-cx>=86){ O(q,"#1c141d",cx+66,42,10); O(q,"#f3efe6",cx+66,42,8.6); if(lod>=2) for(let i=0;i<12;i++){ const b=i*.5236; R(q,"#3a2c3c",cx+66+Math.cos(b)*7-.3,42+Math.sin(b)*7-.3,.7,.7); } }
  }
}
function trasera(q,c){
  const {w,H,lod}=c, ax=M+6, aw=Math.min(116,w*.3);
  // aparador bajo con jarra, vasos, portátil cerrado y planta
  B(q,"#6d4c30",ax,H-34,aw,34,1,"#21140c",1); R(q,"#a07a50",ax-2,H-36,aw+4,3);
  for(let i=0;i<3;i++){ const X=ax+3+i*(aw-6)/3; B(q,"#7d5a3a",X,H-31,(aw-6)/3-2,26,.7,"#2a1a10",.6); if(lod>=1) R(q,"#d1b27a",X+(aw-6)/6-3,H-19,6,1.1); }
  B(q,"rgba(206,231,236,.75)",ax+10,H-52,10,16,1.8,"#2d3b40",.6); R(q,"rgba(90,160,190,.55)",ax+11,H-44,8,7);
  for(let i=0;i<3;i++) B(q,"rgba(220,238,240,.7)",ax+25+i*7,H-43,5,7,.6,"#2d3b40",.4);
  if(aw>84){ B(q,"#2b2830",ax+52,H-39,26,3,.6,"#111",.4); P(q,"#3d3944",[ax+54,H-39,ax+76,H-39,ax+79,H-36,ax+51,H-36]); }
  const px=w-M-34;
  P(q,"#b4552f",[px-9,H-20,px+9,H-20,px+6.5,H,px-6.5,H]); R(q,"#7c3a20",px-10,H-22,20,3);
  [[-10,-46,.55],[-4,-62,.14],[5,-55,-.26],[11,-38,-.72],[-13,-31,1]].forEach(([d,y,r])=>{ q.fillStyle="#3d7a54"; q.beginPath(); q.ellipse(px+d,H+y,4.6,14,r,0,7); q.fill(); if(lod>=2) L(q,"#2a5a3e",.6,px+d*.4,H-20,px+d,H+y-8); });
}
function luz(q,c){ const {w,H,s}=c, P0=pantalla(w), m=mesaDe(w);
  // haz del proyector y luz cálida sobre la mesa
  q.fillStyle="rgba(255,244,214,.05)"; q.beginPath(); q.moveTo(w/2-2,8); q.lineTo(w/2+2,8); q.lineTo(P0.x+P0.w,P0.y+P0.h); q.lineTo(P0.x,P0.y+P0.h); q.closePath(); q.fill(); A.kit.nace(q,w/2,8);   // v624: el haz sale del proyector
  cono(q,w/2,12,H,m.w*.34,m.w*.56,"255,216,170",.2);
}
function silla(q,x,H,lod,k){
  B(q,k,x-13,H-44,4,30,1.8,"#160d16"); B(q,k,x-12,H-16,24,4,1.6,"#160d16"); R(q,"#201520",x-1,H-12,2.4,8); L(q,"#201520",1.4,x-9,H-1,x+9,H-1); if(lod>=2){ O(q,"#120b12",x-9,H-1,1); O(q,"#120b12",x+9,H-1,1); }
}
function sillas(q,c){ const {w,H,lod}=c; sitios(w).forEach((x,i)=>silla(q,x,H,lod,["#7b4a73","#b8743b","#3f6a68"][i%3])); }
function tablero(q,c){
  const {w,H,lod,on}=c, m=mesaDe(w), T=H-28;
  // sobre de madera de óvalo largo, canto claro y patas en cuña
  q.fillStyle="#a06e3d"; q.beginPath(); q.ellipse(m.x+m.w/2,T+2,m.w/2,6,0,0,7); q.fill(); q.strokeStyle="#2c1a0e"; q.lineWidth=1; q.stroke();
  q.fillStyle="#cf9a5e"; q.beginPath(); q.ellipse(m.x+m.w/2,T+.8,m.w/2-3,3.6,0,0,7); q.fill();
  [.08,.92].forEach(f=>{ const x=m.x+m.w*f; P(q,"#4a2f1d",[x-5,T+6,x+5,T+6,x+2.4,H,x-2.4,H]); });
  sitios(w).forEach((x,i)=>{
    // en cada sitio: cuaderno, boli y vaso
    B(q,"#f0ead9",x-9,T-1,13,1.8,.4,"#3a2c1c",.4); if(lod>=2) L(q,["#2f6b5c","#c2563c","#22202a"][i%3],.7,x-5,T-1.4,x+1,T-2.2);
    if(lod>=1) B(q,"rgba(214,236,240,.75)",x+7,T-5,3.6,5,.5,"#2d3b40",.4);
  });
  // altavoz de conferencia en el centro y regleta de cables
  const cx=m.x+m.w/2; q.fillStyle="#1f1b22"; q.beginPath(); q.ellipse(cx,T-.6,11,2.6,0,0,7); q.fill(); if(lod>=2) for(let k=-3;k<=3;k++) R(q,"#4a444f",cx+k*2.4-.3,T-1,.6,.6);
  if(!on){ B(q,"#d8d2c4",cx-30,T-1.6,14,1.4,.3); }
}
function delante(q,c){
  const {w,H,lod}=c, ss=sitios(w);
  // respaldos de las sillas del lado de acá, en los huecos entre sitios para no tapar a nadie
  for(let i=0;i+1<ss.length;i+=2){ const x=(ss[i]+ss[i+1])/2; B(q,"#3a2438",x-14,H-22,28,17,3,"#120b12",1); if(lod>=1) R(q,"#54364f",x-11,H-20,22,1.4); if(lod>=2) for(let k=0;k<4;k++) R(q,"#2a1a29",x-10+k*6,H-16,3.4,8); R(q,"#201520",x-1,H-5,2.4,5); }
}
function primer(q,c){
  const {w,lod,on}=c, lw=Math.min(w*.6,300), x=w/2-lw/2;
  // luminaria lineal colgada y proyector de techo
  L(q,"#120b12",.9,x+14,0,x+14,9); L(q,"#120b12",.9,x+lw-14,0,x+lw-14,9);
  B(q,"#2a2029",x,9,lw,4.4,1.4,"#0c070c",.7); R(q,on?"#fff2d2":"#5f5660",x+3,12.6,lw-6,1);
  B(q,"#d8d3c7",w/2-9,1,18,7,1.4,"#120b12",.7); O(q,"#120b12",w/2+3,6,2.2); if(lod>=2){ O(q,"#6a7f8f",w/2+3,6,1.1); for(let k=0;k<4;k++) R(q,"#888",w/2-7+k*2,2.6,1,3); }
}
A.registra("reuniones",{
  tono:{techo:"#2b1a2c",lado:"#4a2a48",lado2:"#3f2440",suelo:"#3a3548",junta:38,linea:"rgba(14,8,18,.42)",puerta:"#8f6a42",marco:"#21140c"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:trasera},{id:"luz",p:.66,luz:true,pinta:luz},{id:"sillas",p:.46,pinta:sillas},{id:"tablero",p:.38,pinta:(q,c)=>{ tablero(q,c); delante(q,c); }},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    fondo(g,c){
      const {s,t,run,fallo,est,lod}=c, Q=pantalla(s.w), x=s.x+Q.x, y=s.y+Q.y;
      if(est==="cerrado") return;
      if(lod<1){ if(fallo) R(g,"#6b1d1a",x,y,Q.w,Q.h); return; }
      if(fallo){ R(g,"#6b1d1a",x,y,Q.w,Q.h); const a=Math.floor(t*2.4)%2; P(g,a?"#ffcf6b":"#e0a040",[x+Q.w/2,y+13,x+Q.w/2+17,y+47,x+Q.w/2-17,y+47]); R(g,"#6b1d1a",x+Q.w/2-1.4,y+25,2.8,12); R(g,"#6b1d1a",x+Q.w/2-1.4,y+40,2.8,2.8); return; }
      // diapositiva propia: título, barras y curva; avanza solo si hay reunión de verdad
      const pag=run?Math.floor(t/5)%3:0;
      R(g,"#2d2238",x+6,y+5,Q.w*.42,3.4); R(g,"#a79cae",x+6,y+11,Q.w*.28,1.4);
      const n=7, bw=(Q.w*.58)/n, base=y+Q.h-7;
      for(let i=0;i<n;i++){ const h=9+((i*7+pag*5)%6)*4.4+(run?Math.sin(t*1.5+i)*1.4:0); R(g,["#7b4a73","#c2563c","#e0ad4b","#2f6b5c"][(i+pag)%4],x+6+i*bw,base-h,bw-2,h); }
      R(g,"#4a3f50",x+5,base,Q.w*.6,.8);
      g.strokeStyle="#2f6b5c"; g.lineWidth=1.3; g.beginPath(); const x0=x+Q.w*.68; for(let k=0;k<=12;k++){ const X=x0+k*(Q.w*.27)/12, Y=y+40-Math.sin(k*.5+pag)*10-k*.8; k?g.lineTo(X,Y):g.moveTo(X,Y); } g.stroke();
      if(lod>=2) for(let k=0;k<3;k++) R(g,"#a79cae",x0,y+Q.h-14+k*3.4,Q.w*.2,.8);
      // manecilla del reloj
      const cx=s.x+Q.x+Q.w+22+66; if(s.w-M-(Q.x+Q.w+22)>=86){ const a=t*.1; L(g,"#22202a",1,cx,s.y+42,cx+Math.cos(a)*4.4,s.y+42+Math.sin(a)*4.4); L(g,"#c2563c",.5,cx,s.y+42,cx+Math.cos(t)*6.6,s.y+42+Math.sin(t)*6.6); }
    },
    tablero(g,c){
      const {s,H,t,run,fallo,est,lod}=c; if(est==="cerrado"||lod<1) return; const m=mesaDe(s.w), cx=s.x+m.x+m.w/2, y=s.y+H-28.6, p=fallo?(Math.floor(t*3)%2?"#ff5a4d":"#6b1f1a"):run?(Math.sin(t*3)>0?"#5eead4":"#2f7f6e"):"#3a3040";
      O(g,p,cx,y,1.1);
    },
    primer(g,c){ const {s,t,est,run,lod}=c; if(est==="cerrado"||!run||lod<1) return; O(g,Math.sin(t*2)>0?"#5eead4":"#2f7f6e",s.x+s.w/2-6,s.y+6,.7); }
  }
});
})();
