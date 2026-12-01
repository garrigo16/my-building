// v603: archivo. Pared oliva, estanterías de nogal hasta el techo con cajas y legajos, escalera sobre raíl, fichero de cajoncitos y mesas de consulta con flexo.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono}=A.kit;
const M=32, NOG="#4a2f1d", NOGL="#7a5233", NOGO="#2c1b10";
const nP=s=>Math.max(1,Math.min(3,Math.floor((s.w-90)/170)));
const puestos=s=>{ const n=nP(s), paso=(s.w-2*M-20)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+M+22+paso*i+Math.max(0,paso-104)/2),p:.42})); };
const COL=["#d8c9a3","#b9a06c","#8f3f2c","#3f5f58","#c98f3c","#e6dcc2","#59492f","#6d7a4a"];

function fondo(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"a");
  V(q,on?"#5f6238":"#3f4128",on?"#454828":"#2d2f1d",0,0,w,H);
  // enlucido con manchas de humedad y friso de madera
  if(lod>=2) for(let i=0;i<Math.floor(w/9);i++){ q.fillStyle=`rgba(${a()>.5?"30,28,12":"200,190,130"},${(.025+a()*.04).toFixed(3)})`; q.beginPath(); q.ellipse(a()*w,a()*H*.5,4+a()*18,2+a()*7,a()*3,0,7); q.fill(); }
  R(q,NOGO,0,0,w,6); R(q,NOGL,0,6,w,1.2); for(let x=4;x<w;x+=lod>=1?11:22) R(q,NOG,x,1,8,4);
  R(q,NOG,0,H-14,w,14); R(q,NOGL,0,H-15,w,1);
}
// una balda de legajos: anchos, alturas y lomos distintos, fijados por semilla
function balda(q,x,y,ancho,alto,a,lod){
  let d=x+1;
  while(d<x+ancho-3){
    const t=a(), wL=t<.5?4+a()*3:t<.82?9+a()*4:15+a()*5; if(d+wL>x+ancho-1) break;
    const hL=alto*(.68+a()*.3), k=COL[Math.floor(a()*COL.length)], inc=a()<.1&&wL<8;
    if(inc){ P(q,k,[d,y,d+wL,y,d+wL+3,y-hL,d+3,y-hL]); d+=wL+4; continue; }
    B(q,k,d,y-hL,wL,hL,.6,"rgba(25,15,8,.75)",.5);
    if(lod>=1&&wL>7){ R(q,"#f2ead6",d+1.6,y-hL*.72,wL-3.2,hL*.24); if(lod>=2) R(q,"#3a2a18",d+2.4,y-hL*.62,wL-5,.6); }
    if(lod>=2&&wL<=7){ R(q,"rgba(255,245,215,.5)",d+1,y-hL*.8,wL-2,.8); R(q,"rgba(255,245,215,.3)",d+1,y-hL*.3,wL-2,.6); }
    if(lod>=3&&wL>7){ O(q,"#c9a24d",d+wL/2,y-hL*.22,.9); }
    d+=wL+.5;
  }
}
function trasera(q,c){
  const {w,H,lod,s}=c, a=azar(s.id+"e"), top=11, ys=[39,67,95,123], fx=w>=320?w-92:-1, shW=fx>0?fx-8:w-16;
  // estantería corrida en módulos
  B(q,NOGO,6,top-3,shW,H-top+3,1,"#180e07",1);
  const mod=Math.max(62,Math.min(86,shW/Math.max(2,Math.round(shW/78))));
  for(let m=0;m*mod<shW-6;m++){
    const x=8+m*mod, ww=Math.min(mod-3,shW-(x-6)-3); if(ww<20) continue;
    ys.forEach((y,n)=>{ V(q,"#2f1e12","#1d120a",x,y-26,ww,26); balda(q,x,y,ww,24,a,lod); R(q,NOGL,x-1,y,ww+2,2.2); R(q,NOGO,x-1,y+2.2,ww+2,.8); if(lod>=2){ B(q,"#e9dfc5",x+ww/2-5,y+.3,10,1.7,.3); } });
    R(q,NOG,x+ww,top-2,3,H-top+2);
  }
  R(q,NOGL,6,top-3,shW,1.6);
  // raíl de la escalera
  R(q,"#b89a55",8,17,shW-4,1.4); if(lod>=2) for(let x=20;x<shW;x+=60) R(q,"#6e5a2e",x,16,1.6,3.4);
  // fichero de cajoncitos con tiradores de latón
  if(fx>0){
    B(q,NOG,fx,H-92,84,92,1.4,NOGO,1.2); R(q,NOGL,fx-2,H-94,88,3);
    for(let f=0;f<9;f++) for(let k=0;k<6;k++){ const X=fx+4+k*13, Y=H-88+f*9.6; B(q,"#6c4629",X,Y,12,8.6,.7,"#2c1b10",.6); if(lod>=1){ R(q,"#efe6cf",X+3,Y+1.4,6,2.4); R(q,"#c9a24d",X+4.2,Y+5,3.6,1.2); } if(lod>=3) R(q,"#4b3a22",X+3.6,Y+2.2,4.6,.5); }
    // sobre el fichero: globo terráqueo propio y pila de carpetas
    O(q,"#3f5f58",fx+20,H-107,10); P(q,"#8fa56a",[fx+15,H-112,fx+24,H-114,fx+27,H-106,fx+20,H-103,fx+15,H-106]); q.strokeStyle="#c9a24d"; q.lineWidth=1; q.beginPath(); q.arc(fx+20,H-107,12,-1.2,2); q.stroke(); R(q,"#2c1b10",fx+15,H-96,10,2);
    [0,1,2,3].forEach(n=>B(q,COL[n+1],fx+48-n,H-97-n*3.4,28,3.2,.5,"#2c1b10",.5));
  }
}
// v624: cada flexo alumbra desde su pantalla verde (en la mesa, p .44; antes el cono salía 45 px a su izquierda y 23 más arriba, en el aire)
// y la luz general, desde cada lámpara de techo (antes un cono desde el techo, en el centro, aunque ahí no colgara ninguna)
function luz(q,c){ const {H,s,w}=c, n=Math.max(1,Math.round(w/230)); puestos(s).forEach(p=>{ const x=p.x-s.x+75.5; cono(q,x,H-47,H-24,6.5,34,"255,224,150",.3,.44); });
  // v794b: como mucho se tocan en el suelo: en salas de planta entera (v746) se solapaban abajo y sumaban una punta de luz sin lámpara
  for(let i=0;i<n;i++) cono(q,w*(i+.5)/n,24,H,13,Math.min(150,w*.4/n+40,w/n/2),"255,232,184",.11); }
function mesa(q,c){
  const {H,lod,s,on}=c, T=H-27;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+7, dw=88;
    // silla de madera con respaldo de barrotes
    B(q,NOG,x-15,T-11,3.6,38,1,"#1b100a"); for(let k=0;k<3;k++) R(q,NOGL,x-14,T-8+k*5,10,1.3); R(q,NOG,x-5,T-11,2.6,17); B(q,NOGL,x-15,T+12,23,3.6,1.2,"#1b100a"); R(q,NOG,x+4,T+15,2.6,12);
    // mesa de consulta con tapete verde
    B(q,"#6c4629",dx,T,dw,5,1,"#1b100a"); R(q,"#8d6340",dx,T,dw,1); B(q,"#3f5f49",dx+4,T-.7,dw-8,1.6,.5); R(q,NOG,dx+4,T+5,4,22); R(q,NOG,dx+dw-8,T+5,4,22); R(q,"#3a2415",dx+6,T+15,dw-12,1.6);
    // flexo de latón con pantalla verde
    const lx=dx+64; R(q,"#8a7032",lx-5,T-1.6,11,1.6); L(q,"#b89a55",1.2,lx,T-1,lx-3,T-15); L(q,"#b89a55",1.2,lx-3,T-15,lx+5,T-23); P(q,on?"#2f6b4c":"#23402f",[lx-2,T-20,lx+11,T-20,lx+8,T-27,lx+2,T-27]); if(on) O(q,"#fff0c0",lx+4.5,T-19.5,1.5);
    // libro abierto, legajo atado y lupa
    P(q,"#efe7d2",[dx+8,T-1,dx+22,T-3,dx+36,T-1,dx+36,T,dx+8,T]); L(q,"#8f8469",.6,dx+22,T-3,dx+22,T);
    if(lod>=2) for(let l=0;l<3;l++){ L(q,"#7c7158",.35,dx+10,T-1.4+l*-.2,dx+20,T-2.6+l*.1); L(q,"#7c7158",.35,dx+24,T-2.6+l*.1,dx+34,T-1.4+l*-.2); }
    if(lod>=1){ B(q,COL[(i+2)%8],dx+40,T-5,16,5,.6,"#1b100a",.5); R(q,"#e6dcc2",dx+47,T-5,1.3,5); }
    if(lod>=2){ q.strokeStyle="#c9a24d"; q.lineWidth=.7; q.beginPath(); q.arc(dx+77,T-2.4,2.2,0,7); q.stroke(); L(q,"#3a2415",.9,dx+79,T-1,dx+83,T-.2); }
  });
}
function carro(q,c){
  const {w,H,lod,on,s}=c; if(w<320||puestos(s)[0].x-s.x-15<M+64) return;
  // carrito de devoluciones a la izquierda del primer puesto: ni tapa el fichero ni la puerta
  const x=M+8, y=H-26;
  L(q,"#59492f",1.6,x+1,y-4,x-4,y-16); R(q,"#6e6a56",x,y,50,2.2); R(q,"#6e6a56",x,y+12,50,2.2); R(q,"#3c3a2e",x+2,y,2,20); R(q,"#3c3a2e",x+46,y,2,20); O(q,"#17140e",x+5,H-2.6,2.5); O(q,"#17140e",x+45,H-2.6,2.5);
  for(let k=0;k<6;k++){ const hh=8+(k*5)%4; B(q,COL[(k*3+1)%8],x+3+k*7.6,y-hh,6.6,hh,.5,"#1b100a",.5); }
  if(lod>=1) for(let k=0;k<4;k++) B(q,COL[(k*2+3)%8],x+6+k*10,y+7,9,5,.5,"#1b100a",.5);
  if(!on){ R(q,"rgba(214,204,172,.92)",x-1,y-13,52,16); if(lod>=1) for(let k=0;k<5;k++) L(q,"rgba(120,108,76,.6)",.6,x+4+k*10,y-13,x+2+k*10,y+3); }
}
function primer(q,c){
  const {w,lod,s,on}=c, n=Math.max(1,Math.round(w/230));
  for(let i=0;i<n;i++){ const x=w*(i+.5)/n; L(q,"#14100a",1,x,0,x,14); P(q,"#c9a24d",[x-13,23,x+13,23,x+7,13,x-7,13]); R(q,"#8a7032",x-13,22,26,1.4); if(on) O(q,"#fff0c0",x,24,3); if(lod>=2) L(q,"rgba(255,255,255,.4)",.6,x-5,15,x-9,21); }
}
A.registra("archivo",{
  tono:{techo:"#2f2e1a",lado:"#4b4c2c",lado2:"#404124",suelo:"#5a3a24",junta:15,linea:"rgba(24,14,6,.42)",puerta:"#5a3a24",marco:"#21140b"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:trasera},{id:"luz",p:.62,luz:true,pinta:luz},{id:"mesa",p:.44,pinta:(q,c)=>{ carro(q,c); mesa(q,c); }},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    trasera(g,c){
      const {s,H,t,run,est,fallo,lod}=c, fx=s.w>=320?s.w-92:-1, shW=fx>0?fx-8:s.w-16;
      // escalera sobre raíl: se desplaza cuando alguien está consultando
      const f=run?(Math.sin(t*.22)+1)/2:.32, x=s.x+16+f*(shW-44), y0=s.y+17, y1=s.y+H;
      L(g,"#a57c46",2,x,y0,x-7,y1); L(g,"#a57c46",2,x+17,y0,x+10,y1); if(lod<1) return;
      g.strokeStyle="#c79a5b"; g.lineWidth=1.3; g.beginPath(); for(let k=1;k<9;k++){ const q=k/9, d=q*7; g.moveTo(x-d,y0+(y1-y0)*q); g.lineTo(x+17-d,y0+(y1-y0)*q); } g.stroke();
      O(g,"#e0c070",x,y0,1.4); O(g,"#e0c070",x+17,y0,1.4);
      if(est==="cerrado") return;
      // un cajón del fichero sale y entra mientras se consulta; con alarma, piloto rojo sobre él
      if(fx>0){ const X=s.x+fx+4+3*13, Y=s.y+H-88+4*9.6, sal=run?Math.max(0,Math.sin(t*.7))*5:0; if(sal>.2){ B(g,"#8a6239",X-1,Y+.8+sal*.3,14,8.6,.7,"#1b100a",.6); R(g,"#efe6cf",X+3,Y+2.2+sal*.3,6,2.4); R(g,"#c9a24d",X+4.2,Y+5.8+sal*.3,3.6,1.2); }
        if(fallo){ const on=Math.floor(t*3)%2; O(g,on?"#ff5a4d":"#6b1f1a",s.x+fx+76,s.y+H-98,2.2); } }
      if(lod>=2&&c.mov){ const n=Math.min(7,Math.floor(s.w/60)); g.fillStyle="rgba(255,240,200,.3)"; g.beginPath(); for(let i=0;i<n;i++){ const p=(t*.03+i*.17)%1; g.rect(s.x+s.w*(i+.5)/n+Math.sin(p*9+i)*7,s.y+18+p*(H-30),.8,.8); } g.fill(); }
    },
    mesa(g,c){
      const {s,H,t,run,est,lod}=c, T=H-27; if(!run||est==="cerrado"||lod<2) return;
      puestos(s).forEach((p,i)=>{ const dx=p.x-s.x+7, f=((t*.22+i*.4)%1); if(f<.14){ const a=f/.14; g.fillStyle="#f7efdc"; g.beginPath(); g.moveTo(s.x+dx+22,s.y+T-3); g.lineTo(s.x+dx+22+13*Math.cos(a*3.1),s.y+T-2-5*Math.sin(a*3.1)); g.lineTo(s.x+dx+22+13*Math.cos(a*3.1),s.y+T-.6); g.lineTo(s.x+dx+22,s.y+T); g.closePath(); g.fill(); } });
    }
  }
});
})();
