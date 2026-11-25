// v601: sala de muestra «cocina-comedor». Azulejo cálido, cocina corrida con campana, despensa abierta, mesas largas con bancos y lámparas colgantes.
// La cafetera y las mesas están donde la vida de libre ya las busca (x+71, 56 % y 80 % del ancho).
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono}=A.kit;
const mesas=s=>[s.w*.56,s.w*.8];
const lamparas=s=>[...mesas(s),s.w*.2];
function fondo(q,c){
  const {w,H,lod,s}=c, a=azar(s.id+"c");
  V(q,"#b9835a","#8c5a3d",0,0,w,H);
  // azulejo hasta media altura en la zona de cocina, enlucido en el comedor
  const zc=Math.min(w*.4,236);
  V(q,"#e7d8ba","#cdb68f",0,34,zc,H-34);
  if(lod>=1){ q.beginPath(); for(let y=34;y<H;y+=9){ q.moveTo(0,y); q.lineTo(zc,y); } for(let x=0;x<zc;x+=9){ q.moveTo(x,34); q.lineTo(x,H); } q.strokeStyle="rgba(120,90,60,.3)"; q.lineWidth=.5; q.stroke(); }
  if(lod>=2) for(let i=0;i<26;i++){ const x=Math.floor(a()*zc/9)*9, y=34+Math.floor(a()*7)*9; R(q,["#3f7d78","#c2562f","#d9a93d"][i%3],x+1,y+1,7,7); }
  R(q,"#5c3a26",zc,28,3,H-28);
  // friso y moldura del comedor
  R(q,"#6e4630",zc,H-34,w-zc,34); R(q,"#a37150",zc,H-35,w-zc,1.4);
  if(lod>=1) for(let x=zc+6;x<w;x+=18) B(q,"#5e3b28",x,H-30,14,26,1);
  // ventana de luz (claraboya interior con macetas de hierbas)
  const vx=zc+Math.min(36,w*.05), vw=Math.min(112,w*.2);
  B(q,"#3d2a1e",vx-3,37,vw+6,42,1); V(q,"#ffe6b0","#f2b878",vx,40,vw,36); R(q,"#3d2a1e",vx+vw/2-1,40,2,36); R(q,"#3d2a1e",vx,57,vw,1.6);
  for(let i=0;i<4;i++){ const x=vx+10+i*(vw-20)/3; P(q,"#a4532f",[x-5,76,x+5,76,x+3.6,84,x-3.6,84]); for(let k=0;k<5;k++){ q.fillStyle=k%2?"#4b8d55":"#3a7246"; q.beginPath(); q.ellipse(x+(k-2)*2.4,70-(k%3)*2.4,1.8,4.6,(k-2)*.3,0,7); q.fill(); } }
  R(q,"#5a3a26",vx-6,84,vw+12,2.6);
  // cuadros de la pared
  const cx=vx+vw+24;
  if(w>cx+90){ [[0,46,30,"#3f7d78"],[38,40,24,"#d9a93d"],[76,44,32,"#c2562f"]].filter(([d])=>cx+d+30<w-146).forEach(([d,y,h,k])=>{ B(q,"#f5ecd9",cx+d,y,30,h,.6,"#3a271b",1.2); R(q,k,cx+d+3,y+3,24,h-6); if(lod>=2){ O(q,"rgba(255,245,220,.75)",cx+d+11,y+h*.45,3.4); L(q,"rgba(30,20,12,.6)",.8,cx+d+4,y+h-6,cx+d+26,y+h-9); } }); }
  // reloj de pared y pizarra del menú (dibujo, sin texto inventado)
  const rx=w-56; O(q,"#3a271b",rx,48,11); O(q,"#f6efdf",rx,48,9.2); L(q,"#3a271b",1.2,rx,48,rx+4,44); L(q,"#b4412a",.8,rx,48,rx,41);
  B(q,"#25302c",w-136,42,44,38,1,"#6e4630",2); if(lod>=1) for(let i=0;i<6;i++) R(q,"rgba(232,226,208,.72)",w-131,48+i*5,14+(i*11)%20,.9);
}
function trasera(q,c){
  const {w,H,lod,s}=c, a=azar(s.id+"d"), zc=Math.min(w*.4,236);
  // muebles bajos, encimera y fogones
  B(q,"#4f6f63",6,H-36,zc-10,36,1,"#1b241f",1.1);
  for(let x=10;x<zc-20;x+=31){ B(q,"#5e8274",x,H-32,27,28,1,"#26352e"); O(q,"#d9c79e",x+23,H-18,.9); }
  R(q,"#e9e2d0",3,H-39,zc-4,4); R(q,"#bcb29a",3,H-35.4,zc-4,.9);
  // cafetera: a x+71, donde van a por café
  B(q,"#3a3e42",58,H-62,27,23,2,"#101214"); R(q,"#c8c5ba",62,H-58,19,6); R(q,"#17181a",68,H-50,7,9); O(q,"#e36a3a",79,H-48,1.2);
  B(q,"#fff",90,H-45,8,6,1,"#3a3a3a"); B(q,"#e8c9a0",102,H-45,8,6,1,"#3a3a3a");
  // fogones con olla y campana extractora
  const fx=Math.min(zc-70,142);
  R(q,"#22201f",fx,H-41,52,2.5); O(q,"#3b3836",fx+13,H-41,2); O(q,"#3b3836",fx+38,H-41,2);
  B(q,"#9b4a2c",fx+4,H-55,20,13,2,"#2e140b"); R(q,"#c76a44",fx+2,H-56,24,2.2); B(q,"#b9c0c0",fx+30,H-50,18,8,1.5,"#2c3030"); L(q,"#2c3030",1.4,fx+48,H-47,fx+58,H-49);
  P(q,"#8d9896",[fx-4,44,fx+56,44,fx+44,20,fx+8,20]); R(q,"#616c6a",fx-5,44,62,3); R(q,"#6f7a78",fx+16,3,20,18);
  // baldas con tarros, cazos colgados
  const bw=Math.max(40,fx-16); [36,54].forEach((y,n)=>{ R(q,"#6a452e",8,y,bw,2.4); for(let x=11;x<bw-1;x+=lod>=1?10:15){ const k=["#d9a93d","#c2562f","#e9e2d0","#3f7d78","#8c5a3d"][Math.floor(a()*5)], h=8+a()*6; B(q,k,x,y-h,7,h,1.2,"#2a1c13",.7); R(q,"#3a271b",x+1,y-h-1.6,5,1.6); } });
  if(lod>=1) [10,24,38].forEach((d,i)=>{ const x=bw+6+d*.0+i*0, X=12+d; L(q,"#3a271b",.7,X,60,X,66); O(q,["#b4692f","#8d9896","#3a3a3a"][i],X,71,4.6-i*.6); });
  // nevera
  const nx=w-74; if(w>420){ B(q,"#3f7d78",nx,H-78,32,78,3,"#14211f",1.4); R(q,"#14211f",nx,H-52,32,1.2); R(q,"#d8e2d8",nx+26,H-74,2,18); R(q,"#d8e2d8",nx+26,H-46,2,22); if(lod>=1){ R(q,"#f0d05a",nx+6,H-71,8,8); R(q,"#e88f6b",nx+15,H-67,7,7); } }
}
function luz(q,c){ const {H,s}=c; lamparas(s).forEach(x=>cono(q,x,34,H,7,62,"255,214,150",.26)); }
function bancos(q,c){
  const {H,s,lod}=c;
  mesas(s).forEach(cx=>{ B(q,"#6a452e",cx-46,H-13,92,4,1.4,"#2a1c13"); R(q,"#4d3122",cx-40,H-9,3,9); R(q,"#4d3122",cx+37,H-9,3,9); if(lod>=1) R(q,"#94694a",cx-46,H-13,92,.9); });
}
function tablero(q,c){
  const {H,s,lod}=c;
  mesas(s).forEach((cx,i)=>{
    B(q,"#a97c50",cx-42,H-27,84,5,1.6,"#2a1c13"); R(q,"#c99a68",cx-42,H-27,84,1.2); R(q,"#5c3f2a",cx-36,H-22,4,22); R(q,"#5c3f2a",cx+32,H-22,4,22);
    // lo que hay sobre cada mesa
    B(q,"#f4efe2",cx-30,H-29.6,12,2,1); O(q,"#c2562f",cx-24,H-31,2.2);
    B(q,"#e9e2d0",cx+6,H-34,7,7,1,"#3a3a3a"); if(lod>=1){ q.strokeStyle="#3a3a3a"; q.lineWidth=.6; q.beginPath(); q.arc(cx+14,H-30.5,1.9,-1.4,1.4); q.stroke(); }
    if(i===0){ P(q,"#9b4a2c",[cx-8,H-27,cx+2,H-27,cx+4,H-33,cx-10,H-33]); [[-6,"#d9a93d"],[-2,"#c2562f"],[1.5,"#6c9a48"]].forEach(([d,k])=>O(q,k,cx+d,H-34.6,2.5)); }
    else { B(q,"#3f7d78",cx-6,H-37,6,10,1.4,"#14211f"); if(lod>=2) R(q,"#f4efe2",cx-5,H-33,4,3); P(q,"#d9a93d",[cx+20,H-27,cx+33,H-27,cx+28,H-31,cx+22,H-31]); }
  });
}
function primer(q,c){
  const {h,s,lod}=c;
  // lámparas colgantes, por delante de todo
  lamparas(s).forEach(x=>{ L(q,"#1e1612",1,x,0,x,24); P(q,"#c2562f",[x-11,36,x+11,36,x+5,24,x-5,24]); R(q,"#7d3218",x-11,35,22,1.5); O(q,"#ffe9b4",x,37,3.4); if(lod>=2) L(q,"rgba(255,255,255,.4)",.7,x-4,27,x-7,34); });
}
A.registra("comedor",{
  tono:{techo:"#4e3324",lado:"#8a5a3e",lado2:"#7a4e35",suelo:"#7f4a30",junta:24,linea:"rgba(40,20,10,.34)",puerta:"#7a4e35",marco:"#2f1e15"},
  puestos:s=>mesas(s).map(cx=>({x:Math.round(s.x+cx-20),p:.3})),
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:trasera},{id:"luz",p:.62,luz:true,pinta:luz},{id:"tablero",p:.36,pinta:tablero},{id:"bancos",p:.24,pinta:bancos},{id:"primer",p:-.1,pinta:primer}],
  vivas:{trasera(g,c){
    const {H,s,t,mov}=c;
    if(!mov) return;
    // vapor de la olla y de la cafetera, parpadeo de fogón: la cocina sigue encendida
    const fx=Math.min(Math.min(s.w*.4,236)-70,142);
    for(let i=0;i<4;i++){ const f=(t*.4+i/4)%1; g.fillStyle=`rgba(255,250,240,${(.42*(1-f)).toFixed(3)})`; g.beginPath(); g.arc(s.x+fx+14+Math.sin(f*6+i)*3.5,s.y+H-58-f*22,1.6+f*3.6,0,7); g.fill(); }
    for(let i=0;i<3;i++){ const f=(t*.5+i/3)%1; g.fillStyle=`rgba(255,255,255,${(.4*(1-f)).toFixed(3)})`; g.beginPath(); g.arc(s.x+71+Math.sin(f*7)*2,s.y+H-64-f*14,1.2+f*2.4,0,7); g.fill(); }
    O(g,Math.sin(t*9)>0?"#ff8a3a":"#e8602a",s.x+fx+13,s.y+H-40.4,1.4);
  }}
});
})();
