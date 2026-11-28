// v604: «el despacho de Humano». Verde botella y nogal, biblioteca a medida, pizarra del kanban (v659; antes, v604, un plano del Refugio), escritorio grande con lámpara de banquero y la pila REAL de lo que le espera.
// La pila sale de refugioVivo.salas() (el motor ya cachea esta sala por ese número): ni una carpeta inventada.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const centro=w=>Math.round(w*.5+(w>300?w*.06:0));
const anchoM=w=>Math.min(136,w*.52);
const puestos=s=>[{x:Math.round(s.x+centro(s.w)-anchoM(s.w)/2-9),p:.4}];
const pilaDe=s=>{ try{ const d=window.refugioVivo.salas().find(x=>x.id===s.id); return (d&&d.pila)||0; }catch(e){ return 0; } };
// v659: la pizarra (sitio en la pared del fondo, en coordenadas de la sala) y sus columnas: lo apunta refugio-vivo.js (lectura) en «kan»
const pizarra=w=>{ const pw=Math.min(112,w*.34); return {px:centro(w)-pw/2,py:26,pw,ph:56}; };
const kanDe=s=>{ try{ const d=window.refugioVivo.salas().find(x=>x.id===s.id); return (d&&d.kan)||[0,0,0]; }catch(e){ return [0,0,0]; } };
const nocheAhora=()=>{ try{ if(typeof franja==="function") return franja()==="noche"; }catch(e){} const h=new Date().getHours(); return h>=21||h<7; };
window.RefugioDespacho={pizarra};
const LOM=["#7a2f2b","#2d4a3e","#b08a3f","#e4d8bc","#34476b","#5c3a26","#8c5f3a"];

function fondo(q,c){
  const {w,H,lod,s,on,est}=c, a=azar(s.id+"f");
  V(q,"#25493d","#183329",0,0,w,H);
  // tela de pared con raya fina
  if(lod>=1){ q.beginPath(); for(let x=0;x<w;x+=lod>=2?3.5:7){ q.moveTo(x,14); q.lineTo(x,H-38); } q.strokeStyle="rgba(190,230,200,.06)"; q.lineWidth=.6; q.stroke(); }
  // cornisa y arrimadero de nogal con cuarterones
  R(q,"#3a2416",0,0,w,11); R(q,"#c8a15c",0,11,w,1.2); R(q,"#2a190f",0,12.2,w,1.6);
  V(q,"#5d3a24","#452a19",0,H-38,w,38); R(q,"#c8a15c",0,H-39,w,1); R(q,"#2c1a10",0,H-6,w,6);
  const pc=Math.max(30,Math.min(46,w/8));
  for(let x=5;x<w-pc;x+=pc+4){ B(q,"#4d2f1d",x,H-34,pc,25,.8,"#2b1a0f",.7); if(lod>=1) B(q,"#5a3822",x+2.4,H-31.6,pc-4.8,20,.5,"rgba(230,190,130,.2)",.5); if(lod>=2){ for(let k=0;k<3;k++) L(q,"rgba(30,16,8,.32)",.3,x+4,H-29+k*6,x+pc-4,H-28+k*6); } }
  // v659 (26/11, Humano: «quiero otra vez la pizarra dentro de mi despacho»): vuelve la pizarra del kanban (v67/v88/v93 del dibujo
  // antiguo, index.html tipoDecoTras55) donde v604 puso un plano del Refugio: POR HACER · EN MARCHA · HECHO, un pósit por tema (6 como
  // mucho y «+N»), y si no hay nada por hacer, el pósit «mesa limpia ✓» (de noche, «hasta mañana»). Pulsarla abre el kanban grande.
  const {px,py,pw,ph}=pizarra(w), kan=kanDe(s), cw=pw/3;
  B(q,"#6b5a45",px-3,py-3,pw+6,ph+6,2); B(q,"#f7f3ea",px-1.5,py-1.5,pw+3,ph+3,1.2);
  const COLS=[["POR HACER","#fde68a"],["EN MARCHA","#bfdbfe"],["HECHO","#bbf7d0"]], pz=Math.min(11,(cw-7)/2), fz=Math.max(3.4,Math.min(5,cw/8.6));
  COLS.forEach(([t,c],i)=>{ const cx=px+i*cw, n=kan[i]||0;
    if(lod>=1){ q.fillStyle="#5b4b3a"; q.font=`900 ${fz}px "Segoe UI",system-ui,sans-serif`; q.textAlign="center"; q.textBaseline="alphabetic"; q.fillText(t,cx+cw/2,py+fz+1.2); } else R(q,"#8a7a66",cx+cw*.2,py+2,cw*.6,2);
    const np=n>6?5:n;   // con más de 6, el sexto hueco dice «+N» (abajo lo taparía la pantalla del escritorio)
    for(let k=0;k<np;k++){ const x=cx+(cw-2*pz-2)/2+(k%2)*(pz+2), y=py+fz+4+Math.floor(k/2)*(pz+2.4); q.save(); q.translate(x+pz/2,y+pz/2); q.rotate(((k*7%9)-4)*Math.PI/180); R(q,"rgba(0,0,0,.12)",-pz/2+.5,-pz/2+.6,pz,pz); R(q,c,-pz/2,-pz/2,pz,pz); if(lod>=2){ R(q,"rgba(90,70,40,.35)",-pz/2+1.5,-pz/2+2.5,pz-3,.5); R(q,"rgba(90,70,40,.35)",-pz/2+1.5,-pz/2+4.5,pz-5,.5); } q.restore(); }
    if(n>6&&lod>=1){ const x=cx+(cw-2*pz-2)/2+pz+2, y=py+fz+4+2*(pz+2.4); q.fillStyle="#5b4b3a"; q.font=`800 ${Math.min(fz+1.4,pz*.62)}px "Segoe UI",system-ui,sans-serif`; q.textAlign="center"; q.textBaseline="middle"; q.fillText("+"+(n-5),x+pz/2,y+pz/2); q.textBaseline="alphabetic"; }
    if(i<2) L(q,"#d6cbb8",.8,cx+cw,py+1,cx+cw,py+ph-1); });
  if(!kan[0]&&!pilaDe(s)){ const noche=nocheAhora(), t1=noche?"hasta":"mesa", t2=noche?"mañana":"limpia ✓", x=px+2, y=py+fz+4, pw2=cw-4, ph2=Math.min(24,ph-fz-8);
    q.save(); q.translate(x+pw2/2,y+ph2/2); q.rotate(-5*Math.PI/180); R(q,noche?"#fde68a":"#bbf7d0",-pw2/2,-ph2/2,pw2,ph2);
    if(lod>=1){ q.fillStyle="#5b4510"; q.font=`900 ${Math.min(6,pw2/5)}px "Segoe UI",system-ui,sans-serif`; q.textAlign="center"; q.fillText(t1,0,-1); q.fillText(t2,0,ph2/2-3); } q.restore(); }
  // repisa de la pizarra con su borrador y dos rotuladores
  R(q,"#8a7a66",px-2,py+ph+3,pw+4,1.6); B(q,"#3a3530",px+pw*.62,py+ph+1,9,2.4,.6); R(q,"#c2410c",px+pw*.78,py+ph+1.8,6,1); R(q,"#1d4ed8",px+pw*.86,py+ph+1.8,6,1);
  // aplique de latón sobre la pizarra
  R(q,"#b08a3f",px+pw/2-10,py-9,20,1.6); R(q,"#b08a3f",px+pw/2-.6,py-13,1.2,4);
  // diploma y dos marcos pequeños en el lado libre
  if(w>270){ const fx=w-Math.min(72,w*.22)-20; B(q,"#2a190f",fx,32,34,26,.5,"#c8a15c",.9); R(q,"#efe6cf",fx+3,35,28,20); if(lod>=1){ for(let i=0;i<3;i++) R(q,"#7c6d52",fx+7+i,39+i*4,20-i*2,.8); O(q,"#a33a2c",fx+23,50,2.4); } B(q,"#2a190f",fx+6,63,16,20,.5,"#c8a15c",.7); R(q,"#46634f",fx+8,65,12,16); if(lod>=1) O(q,"rgba(240,226,190,.72)",fx+14,71,2.8); }
  if(est==="fallo") R(q,"rgba(160,40,30,.08)",0,0,w,H);
}
function trasera(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"li");
  // biblioteca a medida, de suelo a cornisa, en el lado izquierdo
  const bw=Math.min(88,w*.25), bx=26;
  B(q,"#3e2616",bx,14,bw,H-14,.8,"#1e120a",1.2);
  for(let f=0;f<5;f++){ const y=36+f*20.5; R(q,"#1d120b",bx+3,y-18,bw-6,18); R(q,"#6a4429",bx+1.5,y,bw-3,2.2); let x=bx+4;
    while(x<bx+bw-7){ const r=a(); if(r<.07&&lod>=1){ O(q,"#b08a3f",x+3.5,y-3.5,3.3); x+=9; continue; } if(r<.15&&f>0){ for(let k=0;k<4;k++) R(q,LOM[(k+f)%7],x,y-2.2-k*2.2,10,2); x+=12; continue; } const g=2.2+a()*2.6, h=10+a()*7; R(q,LOM[Math.floor(a()*7)],x,y-h,g,h); if(lod>=2){ R(q,"#d8bd7c",x+.3,y-h+2,g-.6,.5); R(q,"#d8bd7c",x+.3,y-3,g-.6,.5); } x+=g+.4; } }
  // perchero con abrigo y paraguas
  const hx=w-30; R(q,"#3a2416",hx-1,H-90,2.4,90); B(q,"#3a2416",hx-8,H-2.5,18,2.5,.8); L(q,"#b08a3f",1,hx,H-84,hx-8,H-90); L(q,"#b08a3f",1,hx,H-84,hx+8,H-90);
  P(q,"#4a4f58",[hx-11,H-86,hx-2,H-88,hx+1,H-44,hx-15,H-40]); if(lod>=1) L(q,"#2c3036",.7,hx-6,H-84,hx-8,H-44);
  L(q,"#7a2f2b",2,hx+6,H-3,hx+10,H-46); L(q,"#d8bd7c",1,hx+10,H-46,hx+12,H-50);
  // globo terráqueo sobre peana
  if(w>330){ const gx=bx+bw+24, gy=H-46; R(q,"#3e2616",gx-1.5,gy+11,3,35); P(q,"#3e2616",[gx-9,H,gx+9,H,gx+3,H-7,gx-3,H-7]); O(q,"#c8a15c",gx,gy,13); O(q,"#2f6d8a",gx,gy,11.6); for(const [d,e,r] of [[-4,-3,4],[3,2,3.2],[-1,6,2.2]]) O(q,"#7c9a58",gx+d,gy+e,r); if(lod>=2){ q.strokeStyle="rgba(240,226,190,.55)"; q.lineWidth=.3; q.beginPath(); q.ellipse(gx,gy,11.6,4,0,0,7); q.moveTo(gx,gy-11.6); q.ellipse(gx,gy,4,11.6,0,0,7); q.stroke(); } }
}
function alfombra(q,c){
  const {w,H,lod}=c, x0=Math.max(34,w*.16), x1=w-Math.max(34,w*.12);
  P(q,"#6b2622",[x0+10,H-4,x1-10,H-4,x1,H+2,x0,H+2]); P(q,"#c8a15c",[x0+15,H-3.2,x1-15,H-3.2,x1-7,H+1.2,x0+7,H+1.2]); P(q,"#4e1b1a",[x0+18,H-2.7,x1-18,H-2.7,x1-11,H+.7,x0+11,H+.7]);
  if(lod>=2) for(let x=x0;x<x1;x+=2) R(q,"#e4d8bc",x,H+2,.7,1.6);
}
function mesa(q,c){
  alfombra(q,c);
  const {w,H,lod,s,on,est}=c, cx=centro(w), T=H-30, dw=anchoM(w), dx=cx-dw/2, pila=pilaDe(s);
  // sillón de cuero (aquí se sienta quien trabaja)
  const sx=puestos(s)[0].x-s.x; B(q,"#6e2c22",sx-19,T-16,20,31,4,"#22100b",1.1); B(q,"#843a2c",sx-16,T+13,24,5,2,"#22100b",.8); R(q,"#201813",sx-4,T+18,3,8); L(q,"#201813",1.6,sx-14,H-1,sx+8,H-1);
  if(lod>=1) for(let y=0;y<3;y++) for(let x=0;x<3;x++) O(q,"#4d1d16",sx-14+x*5.2,T-11+y*7.4,.55);
  // escritorio de nogal con faldón y cajones
  B(q,"#6a4227",dx,T+5,dw,H-T-5,1,"#22130a",1.1);
  for(const d of [4,dw-40]){ B(q,"#7c5030",dx+d,T+9,36,H-T-13,.6,"#2c1a0f",.7); for(let k=1;k<3;k++) R(q,"#3a2416",dx+d,T+9+(H-T-13)*k/3,36,.6); if(lod>=1) for(let k=0;k<3;k++) R(q,"#d8bd7c",dx+d+15,T+12+(H-T-13)*k/3,6,1); }
  if(lod>=2){ R(q,"#573420",dx+44,T+10,dw-88,H-T-16); B(q,"#2b1a0f",dx+dw/2-6,T+15,12,8,.5); P(q,"#c8a15c",[dx+dw/2-3,T+19,dx+dw/2,T+16,dx+dw/2+3,T+19,dx+dw/2,T+22]); }
  B(q,"#8c5f3a",dx-3,T,dw+6,5.2,1,"#22130a",.9); R(q,"#b78655",dx-3,T,dw+6,1); B(q,"#28523f",dx+dw*.2,T-1.2,dw*.5,1.6,.4);
  // monitor, tintero y portafotos: objetos de una persona
  B(q,"#14171a",cx-22,T-34,46,27,1.6,"#050608",1); R(q,"#2b2f33",cx-2,T-7,6,6); B(q,"#2b2f33",cx-9,T-1.5,20,1.5,.5);
  B(q,"#2b3034",cx-20,T-2.4,24,2,.5); if(lod>=2) for(let k=0;k<11;k++) R(q,"#5a6266",cx-19+k*2.05,T-2.1,1.4,.5);
  B(q,"#c8a15c",dx+dw-30,T-13,12,13,.6,"#2a190f",.7); R(q,"#d9d2bd",dx+dw-28.5,T-11.5,9,10); if(lod>=1){ O(q,"#6e8f6a",dx+dw-24,T-7,2.2); R(q,"#6e8f6a",dx+dw-27,T-4,7,2); }
  B(q,"#1a1c20",dx+6,T-4,7,4,1,"#000",.4); L(q,"#e4d8bc",.7,dx+9.5,T-4,dx+13,T-13);
  // la pila real: una carpeta por cada asunto que le espera
  const n=Math.min(pila,14), bx=dx+dw*.68; for(let i=0;i<n;i++){ const k=["#e8d6a4","#f0e7d2","#d8b878"][i%3]; B(q,k,bx+(i%3)-1,T-3.4-i*3.1,27,3,.4,"#6e5a34",.55); if(lod>=1) R(q,"#b4552f",bx+20+(i%2)*3,T-3-i*3.1,3,1); }
  if(pila>14){ B(q,"#b4552f",bx+6,T-49,16,5,1.4); }
  // lámpara de banquero
  const lx=dx+18; B(q,"#b08a3f",lx-6,T-2,12,2,.6); R(q,"#b08a3f",lx-.7,T-16,1.4,14); B(q,on?"#2e8560":"#1f4a3a",lx-11,T-22,22,7,3,"#10261c",.8); if(lod>=2) L(q,"rgba(220,255,235,.5)",.5,lx-8,T-20.5,lx+6,T-20.5); L(q,"#c8a15c",.5,lx+7,T-15,lx+7,T-10);
  // dos sillas de visita al otro lado
  if(w>360) for(const v of [dx+dw+9]){ if(v>w-52) continue; B(q,"#4d2f1d",v,H-46,4,44,1,"#22130a",.8); B(q,"#2e6349",v-1,H-22,22,4,1.4,"#10261c",.8); R(q,"#3a2416",v+16,H-18,2.4,18); }
}
function primer(q,c){
  const {w,lod,s}=c, cx=centro(w);
  // lámpara de techo de latón, por delante de todo
  L(q,"#2a190f",1,cx,0,cx,10); R(q,"#b08a3f",cx-28,10,56,1.8); [-22,0,22].forEach(d=>{ L(q,"#b08a3f",.7,cx+d,11,cx+d,15); P(q,"#efdba7",[cx+d-5,22,cx+d+5,22,cx+d+3,15,cx+d-3,15]); R(q,"#b08a3f",cx+d-5,22,10,.8); });
  if(lod>=2) for(const d of [-11,11]) L(q,"rgba(255,255,255,.4)",.4,cx+d-1,17,cx+d-2,20);
}
function luz(q,c){ const {w,H}=c, cx=centro(w), dw=anchoM(w); cono(q,cx,20,H,12,70,"255,226,170",.2); cono(q,cx-dw/2+18,H-45,H-20,10,30,"150,255,200",.26,.41); }   // v624: desde la pantalla de la lámpara de banquero, en la mesa (p .41)

A.registra("despacho",{
  tono:{techo:"#2a190f",lado:"#234438",lado2:"#1e3a30",suelo:"#4f3421",junta:13,linea:"rgba(20,10,4,.42)",puerta:"#5d3a24",marco:"#2a190f"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:trasera},{id:"luz",p:.62,luz:true,pinta:luz},{id:"mesa",p:.41,pinta:mesa},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    mesa(g,c){
      const {s,t,mov,run,lod,H,est}=c, cx=centro(s.w), T=H-30, sx=cx-20, sy=T-32, toca=est==="humano", al=est==="fallo"; g.save(); g.translate(s.x,s.y);
      // pantalla: en calma, una línea tranquila; si le esperan, ámbar; con alarma, rojo
      R(g,al?"#3a1414":toca?"#4a2e10":run?"#123a30":est==="cerrado"?"#0f1214":"#1c2f3a",sx,sy,42,23);
      if(est!=="cerrado"){ const k=al?"#ff7a6a":toca?"#ffc877":run?"#7dffcf":"#7cc4dd", n=lod>=2?5:3; for(let l=0;l<n;l++) R(g,k,sx+3,sy+3+l*(17/n),10+((l*9+(run?Math.floor(t*2):0))%24),lod>=2?1:1.5); }
      // piloto de «te esperan» en la pared
      if(toca){ const v=mov?Math.sin(t*4.4)*.5+.5:1, px=s.w-34; g.fillStyle=`rgba(249,115,22,${(.18+v*.26).toFixed(3)})`; g.beginPath(); g.arc(px,24,8.4,0,7); g.fill(); O(g,"#f97316",px,24,3.2); }
      g.restore();
    },
    trasera(g,c){
      const {s,t,mov,H,lod,est}=c; if(s.w<=330||!mov||est==="cerrado"||lod<2) return; const gx=s.x+Math.min(88,s.w*.25)+50, gy=s.y+H-46;
      // brillo que da la vuelta muy despacio al globo
      const u=Math.sin(t*.35)*7; g.fillStyle="rgba(255,255,255,.2)"; g.beginPath(); g.ellipse(gx+u,gy-3,1.8,7,0,0,7); g.fill();
    }
  }
});
})();
