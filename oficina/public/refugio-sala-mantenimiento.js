// v604: sala «mantenimiento». Hormigón y chapa, muro de tuberías con manómetros y volantes, compresor con correa, cuadro eléctrico, banco con tornillo, carro de herramientas y una gotera con su cubo.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const conComp=w=>w>=300;
const comp=w=>({x:Math.max(42,w*.07),y:0,w:Math.min(92,w*.24)});
const iniDe=w=>{ if(!conComp(w)) return 52; const m=comp(w); return Math.round(m.x+m.w+30); };
const nDe=s=>Math.max(1,Math.min(3,Math.floor((s.w-iniDe(s.w)-58)/126)));
const dwDe=s=>Math.max(62,Math.min(112,(s.w-iniDe(s.w)-58)/nDe(s)-16));
const puestos=s=>{ const n=nDe(s), ini=iniDe(s.w), paso=(s.w-ini-58)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+ini+paso*i),p:.4})); };
const man=w=>{ const r=[]; for(let x=w*.3;x<w-44;x+=Math.max(58,w*.14)) r.push(x); return r; };
const cuadro=w=>({x:w-Math.min(86,w*.24)-38,y:32,w:Math.min(62,w*.18),h:58});

function tubo(q,x0,y0,x1,y1,g,k0,k1,lod){
  if(y0===y1){ V(q,k0,k1,Math.min(x0,x1),y0-g/2,Math.abs(x1-x0),g); if(lod>=1) R(q,"rgba(255,255,255,.2)",Math.min(x0,x1),y0-g/2+g*.18,Math.abs(x1-x0),Math.max(.6,g*.13)); }
  else { const gr=q.createLinearGradient(x0-g/2,0,x0+g/2,0); gr.addColorStop(0,k1); gr.addColorStop(.42,k0); gr.addColorStop(1,k1); q.fillStyle=gr; q.fillRect(x0-g/2,Math.min(y0,y1),g,Math.abs(y1-y0)); }
}
function fondo(q,c){
  const {w,H,lod,s,on,est}=c, a=azar(s.id+"h"), al=est==="fallo";
  V(q,"#6d6a60","#4c4a43",0,0,w,H);
  // hormigón encofrado: tablas, berenjenos y manchas de humedad
  if(lod>=1){ for(let y=18;y<H-24;y+=24) R(q,"rgba(30,28,24,.28)",0,y,w,.8); for(let x=-14;x<w;x+=62) for(let y=18;y<H-24;y+=48) O(q,"rgba(26,24,20,.42)",x+((y%48)?31:0),y+12,.9); }
  for(let i=0;i<(lod>=2?12:5);i++){ const x=a()*w, y=14+a()*40; q.fillStyle="rgba(36,32,26,.13)"; q.beginPath(); q.ellipse(x,y,5+a()*15,10+a()*26,0,0,7); q.fill(); }
  if(lod>=2) for(let i=0;i<20;i++){ const x=a()*w, y=20+a()*(H-50); L(q,"rgba(25,22,18,.32)",.35,x,y,x+a()*7-3,y+a()*9); }
  // banda de obra arriba y zócalo de chapa estriada
  R(q,"#2e2d29",0,0,w,14); R(q,"#c97a2f",0,14,w,1.3); R(q,"#37362f",0,H-24,w,24); R(q,"#77756a",0,H-25,w,1);
  if(lod>=1){ q.beginPath(); let f=0; for(let y=H-22;y<H-1;y+=3.6,f++) for(let x=f%2?0:3;x<w;x+=6){ q.moveTo(x-1,y-.9); q.lineTo(x+1,y+.9); } q.strokeStyle="#46453c"; q.lineWidth=.6; q.stroke(); }
  // el muro de tuberías: la firma de la sala
  tubo(q,0,24,w,24,7,"#c0763a","#6e3f1c",lod); tubo(q,0,33,w,33,4,"#7fa0a0","#3e5656",lod); tubo(q,0,74,w,74,5.5,"#a7a598","#55544a",lod);
  const bajantes=[]; for(let x=w*.27;x<w-60;x+=Math.max(70,w*.17)) bajantes.push(x);
  bajantes.forEach((x,i)=>{ const k=i%2?["#7fa0a0","#3e5656"]:["#c0763a","#6e3f1c"], yi=i%2?33:24; tubo(q,x,yi,x,H-26,i%2?4:5.5,k[0],k[1],lod); B(q,"#3a3932",x-5,yi-5,10,10,1.2,"#17160f",.7); B(q,"#3a3932",x-4.6,70,9.2,8,1,"#17160f",.7); if(lod>=2){ O(q,"#a7a598",x-3,yi-3,.5); O(q,"#a7a598",x+3,yi+3,.5); } });
  if(lod>=1) for(let x=18;x<w;x+=42){ [24,33,74].forEach((y,i)=>{ const g=[8,5,6.5][i]; R(q,"#24231e",x,y-g/2-.7,2,g+1.4); }); }
  // manómetros con su esfera (la aguja va aparte)
  man(w).forEach((x,i)=>{ const y=52; R(q,"#5b5a50",x-1,33,2,12); O(q,"#1c1b16",x,y,10.5); O(q,on?"#ece3cc":"#6e6a5e",x,y,8.8); if(lod>=1){ for(let k=0;k<9;k++){ const u=2.4+k*.38; L(q,k>6?"#b23a2a":"#2b2a24",.5,x+Math.cos(u)*6.2,y+Math.sin(u)*6.2,x+Math.cos(u)*7.8,y+Math.sin(u)*7.8); } } if(lod>=2){ q.strokeStyle="#b23a2a"; q.lineWidth=1; q.beginPath(); q.arc(x,y,7,5,5.65); q.stroke(); O(q,"#a7a598",x-7.6,y-5.6,.5); } });
  // cuadro eléctrico con diferenciales
  const e=cuadro(w);
  B(q,"#4d5a5e",e.x-3,e.y-3,e.w+6,e.h+6,1.4,"#14191b",1.1); R(q,"#1e2629",e.x,e.y,e.w,e.h);
  const ff=4, cc=Math.floor((e.w-5)/9);
  for(let f=0;f<ff;f++){ R(q,"#6e7b7f",e.x+2,e.y+3+f*14,e.w-4,1); for(let i=0;i<cc;i++){ B(q,"#dfd8c4",e.x+3+i*9,e.y+5+f*14,7,9.5,.5,"#2b2a24",.4); const baj=(i*5+f*7)%6===0; R(q,baj?"#a53a2c":"#2f8f6a",e.x+4.8+i*9,e.y+(baj?10:6)+f*14,3.4,3); } }
  if(lod>=1){ B(q,"#2b2d2a",e.x+e.w/2-6,e.y-13,12,9,1,"#14191b",.6); P(q,"#d8c49a",[e.x+e.w/2+1,e.y-12,e.x+e.w/2-3,e.y-8,e.x+e.w/2,e.y-8,e.x+e.w/2-1,e.y-5,e.x+e.w/2+3,e.y-9.4,e.x+e.w/2,e.y-9.4]); }
  if(lod>=2) tornillos(q,e.x-3,e.y-3,e.w+6,e.h+6,"#9fb0b3");
  // cuadrante de turnos (sin nombres), rollo de manguera y extintor
  if(w>430){ const px=w*.5, py=86; if(!bajantes.some(x=>Math.abs(x-px-10)<16)){ B(q,"#e2d7ba",px,py,24,20,.6,"#2b2a24",.7); if(lod>=1) for(let f=0;f<4;f++) for(let i=0;i<4;i++) R(q,(f*i+i)%3?"#b8ac8c":"#c97a2f",px+2+i*5.2,py+3+f*4,4,2.5); } }
  if(al) R(q,"rgba(190,50,30,.1)",0,0,w,H);
}
function trasera(q,c){
  const {w,H,lod,s,on}=c, m=comp(w), a=azar(s.id+"tr");
  // compresor sobre bancada: depósito horizontal, motor y volante con su correa
  if(conComp(w)){ B(q,"#2c2b26",m.x-3,H-8,m.w+8,8,.8,"#100f0c");
  B(q,"#7c3b28",m.x+2,H-38,m.w*.66,30,13,"#28120b",1.2); R(q,"rgba(255,220,190,.2)",m.x+11,H-34,m.w*.66-20,2.2); [.2,.5,.8].forEach(u=>R(q,"#55271a",m.x+2+m.w*.66*u,H-37,1.2,28));
  B(q,"#4b5558",m.x+m.w*.56,H-52,m.w*.34,44,2,"#13181a",1.1); if(lod>=1) for(let y=H-48;y<H-14;y+=4) R(q,"#2a3234",m.x+m.w*.59,y,m.w*.27,1.3);
  O(q,"#1c1b16",m.x+m.w-4,H-27,16); O(q,"#4b5558",m.x+m.w-4,H-27,14.2); if(lod>=1) O(q,"#22211b",m.x+m.w-4,H-27,3.2);
  if(lod>=2){ R(q,"#e6dfca",m.x+12,H-27,20,10); for(let i=0;i<3;i++) R(q,"#5c5a50",m.x+14,H-25+i*2.4,15-i*3,.6); tornillos(q,m.x+m.w*.56,H-52,m.w*.34,44,"#a7a598"); } }
  // estantería metálica con botes, cajas y bobinas
  if(w>380){ const ex=m.x+m.w+22, ew=Math.min(92,w*.2); if(ex+ew<w-96){ [0,1,2].forEach(f=>{ const y=H-70+f*24; R(q,"#596165",ex,y,ew,2); let x=ex+2; while(x<ex+ew-10){ const r=a(), bw=7+r*11; if(r<.34){ B(q,["#c0763a","#3f7d78","#a53a2c"][f],x,y-11,bw,11,1,"#1a1712",.6); R(q,"#d8d1bb",x+1,y-7,bw-2,3); } else if(r<.66){ O(q,"#2c2b26",x+5,y-6,5.6); O(q,["#c97a2f","#d7dbd3","#6e8f4f"][f],x+5,y-6,3.6); O(q,"#2c2b26",x+5,y-6,1.2); } else B(q,"#8a7a55",x,y-13,bw,13,.6,"#2a2415",.7); x+=bw+2; } }); [ex,ex+ew-2].forEach(x=>R(q,"#3e4548",x,H-92,2,92)); } }
  // escalera de mano apoyada y cubo con fregona junto a la derecha
  const lx=w-46; L(q,"#b58a3e",1.8,lx,H,lx+12,H-82); L(q,"#b58a3e",1.8,lx+15,H,lx+27,H-82); for(let i=1;i<8;i++){ const u=i/8; L(q,"#8f6c2d",1.2,lx+12*u,H-82*u,lx+15+12*u,H-82*u); }
}
function mesa(q,c){
  const {w,H,lod,s}=c, T=H-27, a=azar(s.id+"me");
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+8, dw=dwDe(s);
    // taburete de taller con asiento de chapa
    B(q,"#a53a2c",x-13,T+11,20,3.2,1.2,"#260f09"); L(q,"#3a3932",1.5,x-10,T+15,x-13,H); L(q,"#3a3932",1.5,x+4,T+15,x+7,H); L(q,"#3a3932",.8,x-12,H-7,x+6,H-7);
    // banco de trabajo de tablón grueso
    B(q,"#94744e",dx,T,dw,5.4,.6,"#2a1d10"); R(q,"#b89568",dx,T,dw,1); if(lod>=2){ for(let k=0;k<7;k++) L(q,"rgba(50,30,14,.45)",.3,dx+a()*dw,T+1.5+a()*3,dx+a()*dw,T+1.5+a()*3); O(q,"rgba(40,26,14,.5)",dx+dw*.62,T+3,.8); }
    R(q,"#3e4548",dx+4,T+5.4,dw-8,1.8); B(q,"#3e4548",dx+3,H-22,3.4,22,.4,"#13181a");
    // cajones con tiradores y tornillo de banco
    B(q,"#a53a2c",dx+dw-36,T+7,32,20,.8,"#2b100a",.9); for(let k=0;k<3;k++){ R(q,"#6f261b",dx+dw-35,T+13.2+k*5.8,30,.5); R(q,"#d7dbd3",dx+dw-24,T+9.3+k*5.8,8,1); }
    const vx=dx+5; B(q,"#47565a",vx,T-6,18,6,.8,"#14191b"); B(q,"#5b6c70",vx+2,T-11,6,5.4,.5,"#14191b"); B(q,"#5b6c70",vx+11,T-11,6,5.4,.5,"#14191b"); L(q,"#c8ccc4",1,vx+18,T-3,vx+26,T-3); O(q,"#a53a2c",vx+27,T-3,1.3);
    // herramientas y piezas sueltas distintas en cada puesto
    if(i%2===0){ L(q,"#b8bdb6",1.5,dx+36,T-.8,dx+56,T-2); O(q,"#b8bdb6",dx+35,T-.8,2.2); O(q,"#94744e",dx+35,T-.8,.8); } else { B(q,"#c0763a",dx+34,T-8,16,8,1,"#2a1d10",.7); R(q,"#e6dfca",dx+37,T-5.6,10,2.6); }
    B(q,"#3f7d78",dx+60,T-9,8,9,1,"#14241f",.6); if(lod>=1){ R(q,"#d8d1bb",dx+61,T-6,6,2.4); O(q,"#c8ccc4",dx+73,T-1.2,1.1); O(q,"#c8ccc4",dx+77,T-1.1,.8); R(q,"#c97a2f",dx+80,T-1.6,4,1.6); }
    if(lod>=3) for(let k=0;k<5;k++) O(q,"#d7dbd3",dx+40+k*3.2,T-.5,.4);
  });
}
function primer(q,c){
  const {w,H,lod,s}=c;
  // volante de válvula y tubo gordo por delante
  V(q,"#5a5c55","#2b2c28",0,2,w,9); R(q,"rgba(255,255,255,.17)",0,3.2,w,1.1);
  for(let x=70;x<w;x+=134){ R(q,"#191a17",x,0,6,13); if(lod>=2){ O(q,"#a7a598",x+3,2.2,.6); O(q,"#a7a598",x+3,11,.6); } }
  // cubo que recoge la gotera, en el suelo del primer plano
  const bx=gotera(w); P(q,"#7d8a8d",[bx-8,H-13,bx+8,H-13,bx+6,H,bx-6,H]); R(q,"#a8b4b6",bx-8.6,H-14,17.2,1.5); q.strokeStyle="#4c5659"; q.lineWidth=.7; q.beginPath(); q.arc(bx,H-14,8,Math.PI,0); q.stroke(); if(lod>=1) R(q,"#3a6f8f",bx-6.8,H-12.4,13.6,1.4);
}
const gotera=w=>Math.round(w*.5+Math.min(46,w*.1));
function luz(q,c){ const {w,H,s}=c; for(const x of [w*.25,w*.72]) cono(q,x,14,H,6,58,"255,214,160",.17); }

A.registra("mantenimiento",{
  tono:{techo:"#26251f",lado:"#57554b",lado2:"#4b4940",suelo:"#67655a",junta:38,linea:"rgba(18,16,12,.45)",puerta:"#4d5a5e",marco:"#1c1f20"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.78,pinta:trasera},{id:"luz",p:.6,luz:true,pinta:luz},{id:"mesa",p:.41,pinta:mesa},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    fondo(g,c){
      const {s,t,mov,est,lod}=c, al=est==="fallo", on=est!=="cerrado"; g.save(); g.translate(s.x,s.y);
      man(s.w).forEach((x,i)=>{ const u=on?(al?5.5+Math.sin(t*9+i)*.18:3.7+i*.34+Math.sin(t*.9+i*1.6)*.26):2.5; L(g,"#a12c20",.8,x,52,x+Math.cos(u)*6.8,52+Math.sin(u)*6.8); O(g,"#1c1b16",x,52,1.1); });
      const e=cuadro(s.w); if(on) O(g,al?(Math.sin(t*7)>0?"#ff5a4a":"#5d1a14"):Math.sin(t*1.6)>-.5?"#62e88e":"#1f5c3b",e.x+e.w-3,e.y-6,1.5);
      // el líquido que corre por el tubo de cobre
      if(on&&mov&&lod>=1){ for(let k=0;k<3;k++){ const x=((t*22+k*s.w/3)%(s.w+12))-6; R(g,"rgba(255,226,180,.62)",x,22.6,7,1.3); } }
      g.restore();
    },
    trasera(g,c){
      const {s,t,mov,H,est,lod}=c; if(!conComp(s.w)) return; const m=comp(s.w), on=est!=="cerrado", cx=m.x+m.w-4, cy=H-27, ang=on&&mov?t*(est==="fallo"?9:2.6):.4; g.save(); g.translate(s.x,s.y);
      // volante y correa: la pieza que se mira
      g.translate(cx,cy); g.rotate(ang); g.strokeStyle="#c8ccc4"; g.lineWidth=2; g.beginPath(); for(let i=0;i<4;i++){ const u=i*Math.PI/2; g.moveTo(Math.cos(u)*3,Math.sin(u)*3); g.lineTo(Math.cos(u)*12,Math.sin(u)*12); } g.stroke(); O(g,"#c97a2f",Math.cos(.6)*11,Math.sin(.6)*11,1.3);
      g.restore();
      if(on&&lod>=1){ g.save(); g.translate(s.x,s.y); g.setLineDash([3,2]); g.lineDashOffset=mov?-t*18:0; g.strokeStyle="#1a1913"; g.lineWidth=1.7; g.beginPath(); g.moveTo(m.x+m.w*.73,H-49); g.lineTo(cx,cy-15); g.moveTo(m.x+m.w*.73,H-11); g.lineTo(cx,cy+15); g.stroke(); g.setLineDash([]); g.restore(); }
    },
    primer(g,c){
      const {s,t,mov,H,est,lod}=c; if(!mov||est==="cerrado"||lod<1) return; const bx=gotera(s.w), f=(t*.62)%1; g.save(); g.translate(s.x,s.y);
      // gotera: cae, salpica en el cubo
      if(f<.72){ const u=f/.72, y=11+u*u*(H-27); B(g,"rgba(150,210,235,.95)",bx-.8,y,1.6,3.2,.8); }
      else { const u=(f-.72)/.28; g.strokeStyle=`rgba(190,230,245,${(.8*(1-u)).toFixed(3)})`; g.lineWidth=.6; g.beginPath(); g.ellipse(bx,H-12,1+u*5,.4+u*1.2,0,0,7); g.stroke(); }
      g.restore();
    }
  }
});
})();
