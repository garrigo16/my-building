// v603: sala de servidores. Nave fría de grafito: hilera de armarios con sus unidades, climatizadores, bandeja de cable, suelo técnico y consolas móviles.
// Lo que se mueve (pilotos, ventiladores, aire frío, pantallas) va en vivas y en lotes; el resto, cacheado.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const M=32, RW=30, RG=3, UH=6.6, UN=12;
const nP=s=>Math.max(1,Math.min(3,Math.floor((s.w-80)/250)));
const puestos=s=>{ const n=nP(s), paso=(s.w-2*M-60)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+M+16+paso*(i+.5)-36),p:.42})); };
const racks=w=>{ const n=Math.max(2,Math.floor((w-16+RG)/(RW+RG))), x0=(w-(n*RW+(n-1)*RG))/2; return Array.from({length:n},(_,i)=>x0+i*(RW+RG)); };
const clima=w=>{ const n=Math.max(1,Math.round(w/230)); return Array.from({length:n},(_,i)=>w*(i+.5)/n); };
const luces=w=>{ const n=Math.max(1,Math.round(w/200)); return Array.from({length:n},(_,i)=>w*(i+.5)/n); };
// tipo de máquina de cada unidad, fijo por sala: 0 lámina, 1 discos, 2 conmutador, 3 hueco ciego
const uTipo=(i,u)=>{ const k=(i*7+u*u*3+i*u)%11; return k<5?0:k<8?1:k<10?2:3; };

function fondo(q,c){
  const {w,H,lod,on}=c;
  V(q,on?"#27303a":"#1b2026",on?"#171d24":"#111418",0,0,w,H);
  // paneles de chapa de la pared, con junta y remaches
  for(let x=0;x<w;x+=58){ R(q,"rgba(255,255,255,.025)",x+1,0,56,H); R(q,"#10151a",x,0,1,H); if(lod>=2) for(let y=8;y<52;y+=14){ O(q,"#3c4753",x+4,y,.6); O(q,"#3c4753",x+54,y,.6); } }
  R(q,"#0f1317",0,0,w,5); R(q,"#46525e",0,5,w,1);
  // climatizadores en lo alto, con lamas y placa
  clima(w).forEach((x,n)=>{
    B(q,"#3a4550",x-46,9,92,27,2,"#0d1115",1.1); R(q,"#566370",x-46,9,92,1.2);
    for(let y=14;y<33;y+=lod>=1?2.6:5) R(q,"#1d242b",x-41,y,52,1.3);
    O(q,"#12171c",x+26,22.5,10.5); O(q,"#29323b",x+26,22.5,9);
    if(lod>=1){ B(q,"#c9d2d6",x-41,31,17,3,.5); R(q,"#2a333b",x-39,32,10,.7); }
    if(lod>=2){ tornillos(q,x-46,9,92,27,"#10151a"); q.strokeStyle="#12171c"; q.lineWidth=.5; for(const r of [3,6]){ q.beginPath(); q.arc(x+26,22.5,r,0,7); q.stroke(); } }
    // bajante de condensados
    L(q,"#55616c",1.4,x+40,36,x+40,46); if(n%2===0) L(q,"#55616c",1.4,x+40,46,x+52,46);
  });
  // bandeja de escalera con mazos de cable de colores
  R(q,"#4a5661",0,39,w,1.4); R(q,"#4a5661",0,45,w,1.4);
  if(lod>=1) for(let x=3;x<w;x+=7) R(q,"#343e48",x,40,1.2,5);
  [["#2f7fa8",41],["#d2a13a",42.4],["#c2563c",43.6],["#58a58c",44.4]].forEach(([k,y],n)=>{ q.strokeStyle=k; q.lineWidth=1; q.beginPath(); q.moveTo(0,y); for(let x=0;x<w;x+=38) q.quadraticCurveTo(x+19,y+(n+x/38)%2*.7,x+38,y); q.stroke(); });
  R(q,"#0c1014",0,H-3,w,3);
}
function unidad(q,x,y,t,lod,on){
  const W=RW-6;
  if(t===3){ R(q,"#1a2026",x,y,W,UH-.9); if(lod>=2) for(let k=2;k<W;k+=3) R(q,"#262e36",x+k,y+1.6,1.6,2.2); return; }
  R(q,t===1?"#2a333c":t===2?"#20282f":"#252d35",x,y,W,UH-.9);
  if(t===0){ if(lod>=1) for(let k=1;k<W-7;k+=2.2) R(q,"#12171b",x+k,y+1,1.1,UH-3); if(lod>=2) R(q,"#59666f",x+W-6,y+.9,3.4,.7); }
  if(t===1){ const n=lod>=1?5:3, d=(W-6)/n; for(let k=0;k<n;k++){ R(q,"#3d4853",x+1+k*d,y+.8,d-.8,UH-2.5); if(lod>=2) R(q,"#14191e",x+1.5+k*d,y+2.6,d-1.8,.6); } }
  if(t===2){ if(lod>=1) for(let k=1;k<W-6;k+=1.9) R(q,on?"#0b0e11":"#0d0f12",x+k,y+1.3,1.2,1.7); if(lod>=3) for(let k=1;k<W-6;k+=3.8) L(q,["#2f7fa8","#d2a13a","#58a58c"][Math.round(k)%3],.45,x+k+.6,y+3,x+k+1.4,y+UH);  }
}
function trasera(q,c){
  const {w,H,lod,on}=c, ry=H-92;
  racks(w).forEach((x,i)=>{
    B(q,"#0e1216",x,ry,RW,92,1.2,"#050709",1.1); R(q,"#343e48",x,ry,RW,1.3); R(q,"#232a31",x+1.5,ry+2,1.4,88); R(q,"#232a31",x+RW-2.9,ry+2,1.4,88);
    for(let u=0;u<UN;u++) unidad(q,x+3,ry+4+u*UH,uTipo(i,u),lod,on);
    // base con rejilla y placa del armario
    R(q,"#1c2228",x+3,ry+4+UN*UH+.6,RW-6,8); if(lod>=1) for(let k=0;k<5;k++) R(q,"#0b0e11",x+5+k*4.4,ry+6+UN*UH,3,4);
    if(lod>=2){ B(q,"#c9d2d6",x+9,ry-3.6,12,3,.4); R(q,"#2a333b",x+10.5,ry-2.6,6+(i%3)*1.2,.7); tornillos(q,x,ry,RW,92,"#2c343c"); }
    // cable de parcheo que cae entre armarios
    if(lod>=2&&i%3===1){ q.strokeStyle=["#2f7fa8","#d2a13a"][i%2]; q.lineWidth=.6; q.beginPath(); q.moveTo(x+RW-3,ry+10); q.quadraticCurveTo(x+RW+2,ry+30,x+RW-2,ry+48); q.stroke(); }
  });
  // botellas de extinción y cuadro eléctrico en un extremo, si caben
  if(w>430){ const ex=8; [0,11].forEach(d=>{ B(q,"#8e2f27",ex+d,H-40,9,40,3,"#2a0e0b"); R(q,"#c94f40",ex+d+1.4,H-37,1.3,32); R(q,"#c9c5ba",ex+d+2.5,H-44,4,5); }); }
}
function luz(q,c){ const {w,H}=c; luces(w).forEach(x=>{ cono(q,x,6,H,26,96,"140,205,235",.1); }); }
function mesa(q,c){
  const {H,lod,s,on}=c, T=H-30;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+8, dw=78;
    // taburete de técnico: asiento y respaldo donde se sienta
    B(q,"#2a333c",x-15,T-4,4,20,1.4,"#0a0d10"); B(q,"#3a4550",x-15,T+15,22,4,1.5,"#0a0d10"); R(q,"#12171b",x-5,T+19,2.6,8); L(q,"#12171b",1.5,x-13,H-1,x+5,H-1);
    // carro de consola con ruedas
    B(q,"#46525e",dx,T,dw,4.4,1,"#10151a"); R(q,"#6d7a86",dx,T,dw,1); R(q,"#1d242b",dx+4,T+4.4,3,H-T-8); R(q,"#1d242b",dx+dw-7,T+4.4,3,H-T-8); B(q,"#2a333c",dx+6,T+13,dw-12,3,.6,"#10151a");
    B(q,"#1b2127",dx+10,T+16,26,9,1,"#0a0d10"); if(lod>=1){ for(let k=0;k<6;k++) R(q,"#0a0d10",dx+12+k*4,T+18,2.6,5); B(q,"#2a333c",dx+44,T+17,20,7,.8,"#0a0d10"); }
    O(q,"#0a0d10",dx+6,H-2.4,2.4); O(q,"#0a0d10",dx+dw-6,H-2.4,2.4); if(lod>=2){ O(q,"#59666f",dx+6,H-2.4,.8); O(q,"#59666f",dx+dw-6,H-2.4,.8); }
    // monitor grande, auxiliar y teclado
    L(q,"#6d7a86",1.6,dx+26,T,dx+26,T-8); B(q,"#0b0f13",dx+5,T-34,42,26,1.6,"#03050a",1); B(q,"#0b0f13",dx+51,T-29,23,20,1.4,"#03050a",1); R(q,"#6d7a86",dx+60,T-9,4,9);
    B(q,"#20282f",dx+14,T-2.6,26,2.4,.6); if(lod>=2) for(let k=0;k<11;k++) R(q,"#59666f",dx+15+k*2.2,T-2.3,1.5,.6);
    // cuaderno de guardia, taza y cable de consola
    if(lod>=1){ R(q,"#d9d4c5",dx+44,T-1.6,13,1.6); B(q,["#c2563c","#c9d2d6","#58a58c"][i%3],dx+64,T-5.6,5.4,5.6,1,"#0a0d10"); }
    if(lod>=3){ q.strokeStyle="#2f7fa8"; q.lineWidth=.5; q.beginPath(); q.moveTo(dx+26,T-8); q.quadraticCurveTo(dx+36,T+8,dx+24,T+16); q.stroke(); }
  });
}
function borde(q,c){
  const {w,H,lod,s}=c;
  // baldosas perforadas del suelo técnico y una abierta con cable
  const n=Math.floor((w-2*M)/48);
  for(let i=0;i<n;i++){ const x=M+i*48+6; if(puestos(s).some(p=>Math.abs(p.x-s.x+30-x)<62)) continue; B(q,"rgba(142,190,214,.13)",x,H-5.5,36,3,.5); if(lod>=2) for(let k=2;k<34;k+=3) R(q,"rgba(8,14,20,.75)",x+k,H-4.6,1,1.2); }
}
function primer(q,c){
  const {w,lod}=c;
  // conducto de aire frío colgado, con abrazaderas y aviso de chapa
  V(q,"#5b6a77","#2a333c",0,1,w,10); R(q,"rgba(220,240,250,.22)",0,2.2,w,1);
  for(let x=30;x<w;x+=104){ R(q,"#151a1f",x,0,5,13); if(lod>=2){ O(q,"#8d9aa5",x+2.5,2.4,.7); O(q,"#8d9aa5",x+2.5,10.4,.7); } }
  if(lod>=1) for(let x=64;x<w;x+=208){ B(q,"#c9d2d6",x,3,18,6,.6); P(q,"#2f7fa8",[x+3,6,x+9,3.8,x+9,8.2]); R(q,"#2f7fa8",x+9,5.3,6,1.4); }
}
A.registra("servidores",{
  tono:{techo:"#12171c",lado:"#1f2730",lado2:"#1a2129",suelo:"#39434e",junta:24,linea:"rgba(150,200,225,.16)",puerta:"#3a4550",marco:"#0d1115"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.78,pinta:trasera},{id:"luz",p:.62,luz:true,pinta:luz},{id:"mesa",p:.44,pinta:(q,c)=>{ borde(q,c); mesa(q,c); }},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    fondo(g,c){
      const {s,t,mov,lod,est}=c; if(est==="cerrado"||lod<2) return;
      g.strokeStyle="#6d7a86"; g.lineWidth=1.3; g.beginPath();
      clima(s.w).forEach((x,i)=>{ const a=(mov?t*7:0)+i; for(let k=0;k<3;k++){ const b=a+k*2.094, X=s.x+x+26, Y=s.y+22.5; g.moveTo(X,Y); g.lineTo(X+Math.cos(b)*8,Y+Math.sin(b)*8); } });
      g.stroke();
    },
    trasera(g,c){
      const {s,H,t,lod,fallo,est}=c, ry=s.y+H-92, cer=est==="cerrado", paso=lod>=2?1:lod>=1?2:4, ver=[],amb=[],roj=[];
      if(cer){ racks(s.w).forEach((x,i)=>{ if(i%4===0) ver.push(s.x+x+RW-5,ry+8); }); g.fillStyle="#7a2d22"; g.beginPath(); for(let i=0;i<ver.length;i+=2) g.rect(ver[i],ver[i+1],1.4,1.4); g.fill(); return; }
      racks(s.w).forEach((x,i)=>{ for(let u=0;u<UN;u+=paso){ if(uTipo(i,u)===3) continue; const f=Math.floor(t*(2+(i+u)%4))+i*3+u*5, k=(f*f+u)%9, X=s.x+x+RW-6.4, Y=ry+5.2+u*UH;
        if(fallo&&(i+u)%5===0){ (Math.floor(t*4)%2?roj:amb).push(X,Y); continue; }
        if(k<5) ver.push(X,Y); else if(k<7) amb.push(X,Y); } });
      for(const [col,a] of [["#5eead4",ver],["#fbbf24",amb],["#ff5a4d",roj]]){ if(!a.length) continue; g.fillStyle=col; g.beginPath(); for(let i=0;i<a.length;i+=2) g.rect(a[i],a[i+1],1.5,1.5); g.fill(); }
      // hilos de aire frío que suben de las baldosas
      if(c.mov&&lod>=2){ const n=Math.min(8,Math.floor(s.w/110)); for(let i=0;i<n;i++){ const f=(t*.16+i*.37)%1; g.fillStyle=`rgba(190,232,245,${(.13*(1-f)).toFixed(3)})`; g.beginPath(); g.ellipse(s.x+s.w*(i+.5)/n+Math.sin(f*5+i)*5,s.y+H-4-f*38,5+f*9,2+f*2.4,0,0,7); g.fill(); } }
    },
    mesa(g,c){
      const {s,H,t,run,lod,fallo,est}=c, T=H-30;
      puestos(s).forEach((p,i)=>{
        const dx=p.x+8-s.x, x1=s.x+dx+7, y1=s.y+T-32, x2=s.x+dx+53, y2=s.y+T-27;
        R(g,est==="cerrado"?"#090c0f":fallo?"#3a1414":"#07202a",x1,y1,38,22); R(g,est==="cerrado"?"#090c0f":"#0a1820",x2,y2,19,16);
        if(est==="cerrado"||lod<1) return;
        if(fallo){ R(g,"#ff6a5c",x1+3,y1+3,32,2); const v=Math.floor(t*2)%2; for(let l=0;l<3;l++) R(g,v?"#ffb4aa":"#c9574c",x1+3,y1+8+l*4,14+l*6,1.2); return; }
        // gráfica de carga: solo se agita si hay alguien trabajando
        g.strokeStyle="#5eead4"; g.lineWidth=.9; g.beginPath(); const n=lod>=2?18:9; for(let k=0;k<=n;k++){ const X=x1+1+k*36/n, v=Math.sin(k*.8+i+(run?t*2.4:0))*4+Math.sin(k*.31+i*2)*3; k?g.lineTo(X,y1+12+v):g.moveTo(X,y1+12+v); } g.stroke();
        for(let k=0;k<4;k++){ const a=.35+.3*Math.sin(k*2+i+(run?t*1.6:0)); R(g,"#7dd3fc",x2+2,y2+2+k*3.5,15*(a+.3),1.4); }
      });
    }
  }
});
})();
