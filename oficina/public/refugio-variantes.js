// v608: cada sala con su propia cara. Se carga tras refugio-arte.js y antes de las salas: envuelve RefugioArte.registra sin tocar el motor.
// Por sala, con semilla en su id: escena (zócalo de pared, lámpara, disposición, atrezo y gags) y paleta. Dos salas del mismo tipo no comparten escena ni paleta mientras queden libres.
// Lo nuevo se pinta en la pared o dentro de la capa «trasera», SIEMPRE detrás de los puestos: no tapa caras, manos ni puertas. Ni una capa más por fotograma; solo a zoom cercano hay microanimación.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return;
const {R,B,L,O,P,azar}=A.kit, K=A.K, CELDA=3;
const h32=s=>{ let h=2166136261; for(const c of String(s)){ h^=c.charCodeAt(0); h=Math.imul(h,16777619); } return h>>>0; };
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mezcla=(a,b,f)=>{ const x=rgb(a), y=rgb(b); return "#"+x.map((v,i)=>Math.round(v+(y[i]-v)*f).toString(16).padStart(2,"0")).join(""); };

/* ---------- paletas: [pared, suelo, puerta]. La primera (null) es la original de la sala ---------- */
const PAL={
  reuniones:[null,["#2f5d62","#4a4338","#b5803f"],["#8c4a32","#37404a","#d0b27a"],["#5a6b3a","#51392b","#8a4f35"]],
  taller:[null,["#6b4a35","#3f4347","#b0763a"],["#3f4f73","#54483c","#c08a3e"],["#7a3f3f","#3d4640","#8fa08f"]],
  archivo:[null,["#6f3b34","#3e3029","#3f5d57"],["#32506b","#4e3a2b","#a8733a"],["#7b6238","#33393a","#6e3a30"]],
  correo:[null,["#d2a679","#8f9a94","#2f6f73"],["#b9a7cf","#c9bda2","#3f4f7a"],["#9fbf7f","#b8a98c","#a3462f"]],
  pruebas:[null,["#b7a8d6","#c8c2d2","#54407f"],["#e0b48f","#cdc5b6","#8a4f35"],["#9ec3dc","#bcc8cd","#2e5f7f"]],
  descanso:[null,["#3f6459","#7d5a3c","#a56a3e"],["#a4583f","#6d5140","#4f6b5c"],["#46557f","#8a6a48","#b08a4a"]],
  mantenimiento:[null,["#5f6f72","#55574f","#a4492f"],["#7a5a3e","#5f5a50","#3f6068"],["#4f6450","#4f5349","#b58a35"]],
  servidores:[null,["#1f3030","#333f3f","#2f5f5a"],["#2a2440","#39374d","#5a4a8a"],["#33261f","#413a35","#8a5a35"]],
  comedor:[null,["#6f8a5c","#7a5b3f","#a4502f"],["#c98a4e","#6a4a38","#3f6a6a"],["#a85a4f","#74553e","#5d6f4a"]],
  despacho:[null,["#5a2f33","#463226","#7a5a30"],["#2f4563","#47352a","#8a6236"],["#5c5230","#3d3128","#6a3c2c"]],
  banquillo:[null,["#1f3f52","#26404f","#2f6a80"],["#3f2452","#3a2b52","#6f3f8f"],["#1f4a42","#264a44","#2f7f6e"]]
};
/* ---------- escenas: muro, lámpara, ¿espejo?, alfombra, atrezo de pared y de suelo ---------- */
const E=(muro,lampara,espejo,alfombra,pared,suelo)=>({muro,lampara,espejo,alfombra,pared,suelo});
const ESC={
  reuniones:[E("",null,false,null,["notas","reloj"],["mustia","papelera"]),E("listones","riel",true,"#6b3f35",["grafica","diploma","reloj"],["planta","tickets"]),E("rombos","globos",false,"#34566b",["cuadro","cartel","calendario"],["gato","cactus"]),E("cuarterones","arana",true,"#7c6a3f",["pizarra","cuadro2","notas"],["ventilador","libros","mustia"])],
  taller:[E("",null,false,null,["cartel","cable"],["gato","papelera"]),E("ladrillo","campana",true,null,["estante","calendario","cable"],["cajas","ventilador"]),E("rayas","tubo",false,"#5a4034",["pizarra","reloj","notas"],["tickets","mustia"]),E("listones","farol",true,"#3e5a58",["grafica","cuadro","estante"],["planta","gato","libros"])],
  archivo:[E("",null,false,null,["cartel","notas"],["gato"]),E("rayas","globos",true,"#6a3a30",["reloj","calendario"],["libros","cajas"]),E("cuarterones","farol",false,"#35506a",["diploma","notas"],["tickets","mustia"]),E("rombos","arana",true,"#6f6136",["cuadro","cartel"],["libros","gato"])],
  correo:[E("",null,false,null,["calendario","notas"],["cajas","papelera"]),E("azulejo","tubo",true,null,["cartel","reloj"],["tickets","mustia"]),E("rayas","campana",false,"#6f7f7a",["grafica","cable"],["gato","cajas"]),E("listones","globos",true,"#8c6b52",["estante","cuadro"],["planta","tickets"])],
  pruebas:[E("",null,false,null,["cartel","cable"],["mustia"]),E("azulejo","tubo",true,null,["grafica","reloj"],["cajas","papelera"]),E("rombos","riel",false,"#5e5480",["pizarra","notas"],["ventilador","cactus"]),E("rayas","campana",true,"#3e6f7f",["calendario","cartel","estante"],["gato","tickets"])],
  descanso:[E("",null,false,null,["notas"],["gato","libros"]),E("rombos","farol",true,"#7a3f33",["cuadro","reloj"],["planta","cactus"]),E("rayas","globos",false,"#2f5a50",["cuadro2","calendario"],["gato","mustia"]),E("cuarterones","arana",true,"#47507f",["estante","diploma"],["libros","ventilador"])],
  mantenimiento:[E("",null,false,null,["cartel","calendario"],["cajas"]),E("ladrillo","campana",true,null,["cable","reloj"],["tickets","gato"]),E("rayas","tubo",false,"#55453a",["notas","grafica"],["ventilador","mustia"]),E("listones","farol",true,"#3e5148",["estante","cartel"],["cajas","papelera"])],
  servidores:[E("",null,false,null,["cartel"],["cajas"]),E("rayas","tubo",false,"#27474a",["cable","reloj"],["gato"]),E("listones","riel",false,"#3a3158",["grafica","notas"],["tickets"]),E("ladrillo","campana",false,"#4a3a2f",["calendario","cable"],["ventilador"])],
  comedor:[E("",null,false,null,["calendario"],["gato"]),E("azulejo","globos",true,"#4f6a3e",["reloj","cuadro"],["planta","papelera"]),E("rayas","farol",false,"#9a5f36",["estante","notas"],["mustia","cajas"]),E("cuarterones","arana",true,"#7f4238",["cuadro2","cartel"],["gato","cactus"])],
  despacho:[E("",null,false,null,["notas"],["gato"]),E("rombos","arana",true,"#6f3338",["cuadro","calendario"],["planta"]),E("rayas","farol",false,"#2f4a6b",["cuadro2","reloj"],["libros","mustia"]),E("cuarterones","globos",true,"#6a5f33",["diploma","notas"],["tickets","cactus"])],
  banquillo:[E("",null,false,null,["cartel"],["mustia"]),E("rombos",null,false,"#23475c",["notas","reloj"],["gato"]),E("rayas",null,false,"#44305f",["calendario","cable"],["cactus"]),E("azulejo",null,false,"#245249",["grafica"],["tickets"])]
};
// Salas cuya fila de muebles y su luz dependen del fondo: no se reflejan ni cambian de lámpara
const SIN_LAMPARA=new Set(["banquillo"]), PRIMER_ES_LAMPARA=new Set(["comedor","archivo","despacho"]);

/* ---------- reparto estable: cada sala elige por su id; si coincide con otra del mismo tipo, prueba la siguiente combinación ---------- */
const asignadas=new Map();
const elige=(id,tipo)=>{
  const NE=ESC[tipo].length, NP=PAL[tipo].length, h=h32("v608|"+id), usadas=[...asignadas.values()].filter(a=>a.tipo===tipo);
  let mejor=null, coste=1e9;
  for(let d=0;d<NE*NP;d++){ const e=(h+d)%NE, p=((h>>>7)+d+Math.floor(d/NE))%NP, c=usadas.reduce((n,u)=>n+(u.e===e?2:0)+(u.p===p?1:0),0); if(c<coste){ coste=c; mejor={tipo,e,p}; if(!c) break; } }
  return mejor;
};
const porSala=new WeakMap();
function variante(s){ let r=porSala.get(s); if(!r||r.tipo!==s.tipo){ r=variante0(s); porSala.set(s,r); } return r; }
function variante0(s){
  const clave=s.id+"|"+s.tipo; let a=asignadas.get(clave); if(a) return a;
  if(String(s.id).startsWith("§")){ const n=+String(s.id).slice(-1); a={tipo:s.tipo,e:n%ESC[s.tipo].length,p:n%PAL[s.tipo].length}; asignadas.set(clave,a); return a; }
  // La primera vez se reparte todo el edificio por orden de hash: el resultado no depende de qué sala se pinte antes
  try{ const todas=window.refugioVivo?window.refugioVivo.salas():[]; todas.filter(x=>ESC[x.tipo]).map(x=>({id:x.id,tipo:x.tipo,h:h32(x.id)})).sort((x,y)=>x.h-y.h||(x.id<y.id?-1:1)).forEach(x=>{ const k=x.id+"|"+x.tipo; if(!asignadas.has(k)) asignadas.set(k,elige(x.id,x.tipo)); }); }catch(e){}
  a=asignadas.get(clave); if(!a){ a=elige(s.id,s.tipo); asignadas.set(clave,a); } return a;
}
const escena=s=>ESC[s.tipo]?ESC[s.tipo][variante(s).e]:null;
const paleta=s=>PAL[s.tipo]?PAL[s.tipo][variante(s).p]:null;
const tonos=new Map();
function tonoDe(s,base){
  const p=paleta(s); if(!p) return base; let t=tonos.get(p);
  if(!t){ const [m,su,pu]=p; t={...base,techo:mezcla(m,"#0c0a0a",.68),lado:mezcla(m,"#0c0a0a",.28),lado2:mezcla(m,"#0c0a0a",.38),suelo:su,puerta:pu,marco:mezcla(pu,"#0c0a0a",.72)}; tonos.set(p,t); }
  return t;
}

/* ---------- texturas de pared, siempre sobre el hueco libre ---------- */
const MURO={
  listones(q,w,H){ q.fillStyle="rgba(0,0,0,.2)"; for(let x=0;x<w;x+=11) q.fillRect(x,0,1,H); q.fillStyle="rgba(255,255,255,.07)"; for(let x=1;x<w;x+=11) q.fillRect(x,0,1,H); },
  ladrillo(q,w,H){ q.fillStyle="rgba(0,0,0,.24)"; for(let y=0,f=0;y<H;y+=9,f++){ q.fillRect(0,y,w,1); for(let x=f%2?-9:0;x<w;x+=18) q.fillRect(x,y,1,9); } q.fillStyle="rgba(255,235,210,.05)"; for(let y=1,f=0;y<H;y+=9,f++) for(let x=(f%2?-8:1)+(f*7)%13;x<w;x+=36) q.fillRect(x,y,16,7); },
  rayas(q,w,H){ q.fillStyle="rgba(255,255,255,.055)"; for(let x=0;x<w;x+=18) q.fillRect(x,0,9,H); q.fillStyle="rgba(0,0,0,.09)"; for(let x=9;x<w;x+=18) q.fillRect(x,0,.6,H); },
  rombos(q,w,H){ q.strokeStyle="rgba(255,255,255,.075)"; q.lineWidth=.7; q.beginPath(); for(let i=-H;i<w+H;i+=20){ q.moveTo(i,0); q.lineTo(i+H,H); q.moveTo(i+H,0); q.lineTo(i,H); } q.stroke(); q.fillStyle="rgba(255,255,255,.08)"; for(let y=0,f=0;y<H;y+=10,f++) for(let x=f%2?10:0;x<w;x+=20) q.fillRect(x-.6,y-.6,1.2,1.2); },
  azulejo(q,w,H){ q.fillStyle="rgba(255,255,255,.1)"; for(let y=0;y<H;y+=12) q.fillRect(0,y,w,.8); for(let x=0;x<w;x+=12) q.fillRect(x,0,.8,H); q.fillStyle="rgba(0,0,0,.05)"; for(let y=0,f=0;y<H;y+=12,f++) for(let x=f%2?12:0;x<w;x+=24) q.fillRect(x+1,y+1,11,11); },
  cuarterones(q,w,H){ const y0=H*.56; q.fillStyle="rgba(0,0,0,.16)"; q.fillRect(0,y0,w,H-y0); q.fillStyle="rgba(255,240,215,.2)"; q.fillRect(0,y0,w,1.2); q.strokeStyle="rgba(255,240,215,.1)"; q.lineWidth=.8; for(let x=6;x<w-20;x+=40) q.strokeRect(x,y0+7,34,H-y0-14); }
};

/* ---------- atrezo: cada pieza se pinta en (x,y) y devuelve sus microanimaciones ---------- */
const NOTAS=["¿y esto?","no era aquí","mañana","pregunta al gato","no tocar","ya lo miro","otra vez no","¿quién?"];
const CARTELES=["DÍAS SIN INCIDENTES: 0","SE BUSCA GRAPADORA","NO DESENCHUFAR. NUNCA.","ANTES DEL CAFÉ, NADA","ESTE CABLE ES IMPORTANTE","SI FUNCIONA, NO LO MIRES"];
const TAZAS=["YA VOY","MODO ZEN","404: CAFÉ","CASI","OTRO MÁS"];
const txt=(q,t,x,y,px,c,al="left",f="600")=>{ q.fillStyle=c; q.font=`${f} ${px}px Georgia,'Times New Roman',serif`; q.textAlign=al; q.textBaseline="alphabetic"; q.fillText(t,x,y); };
const hoja=(q,x,y,w,h,r,c)=>{ q.fillStyle=c; q.beginPath(); q.ellipse(x,y,w,h,r,0,7); q.fill(); };
const PIEZAS={
  cuadro:{w:32,h:38,f(q,x,y,a,lod){ const k=["#c2563c","#2f6b5c","#d9a441","#3f4f7a"], i=Math.floor(a()*4); B(q,"#2a2019",x,y,32,38,.8); R(q,"#eee6d4",x+3,y+3,26,32); R(q,k[i],x+5,y+5,22,28); O(q,k[(i+1)%4],x+11+a()*10,y+14+a()*8,6+a()*3); P(q,k[(i+2)%4],[x+5,y+33,x+27,y+33,x+27,y+20-a()*5]); if(lod>=2) L(q,"#1b1512",.5,x+16,y-5,x+16,y); }},
  cuadro2:{w:44,h:28,f(q,x,y,a,lod){ for(let i=0;i<3;i++){ const X=x+i*15, Y=y+(i%2)*4, c=["#d9a441","#4d7f73","#b5523c"][(i+Math.floor(a()*3))%3]; B(q,"#20180f",X,Y,13,22,.6); R(q,"#efe7d6",X+1.5,Y+1.5,10,19); O(q,c,X+6.5,Y+8,3.4); R(q,c,X+3,Y+14,7,3); } }},
  reloj:{w:24,h:24,f(q,x,y,a,lod,v){ O(q,"#1d1712",x+12,y+12,12); O(q,"#f1ebdc",x+12,y+12,10.2); if(lod>=1) for(let i=0;i<12;i++){ const b=i*.5236; R(q,"#3a2f28",x+12+Math.cos(b)*8.2-.4,y+12+Math.sin(b)*8.2-.4,.8,.8); } if(lod<2){ L(q,"#231b16",1,x+12,y+12,x+12,y+6); L(q,"#231b16",.8,x+12,y+12,x+17,y+14); } v.push({k:"reloj",x:x+12,y:y+12}); }},
  pizarra:{w:60,h:40,f(q,x,y,a,lod){ B(q,"#6b4a2e",x,y,60,40,1); R(q,"#21302b",x+2.5,y+2.5,55,33); q.strokeStyle="rgba(235,235,220,.8)"; q.lineWidth=.7; q.beginPath(); q.moveTo(x+6,y+27); for(let i=1;i<8;i++) q.lineTo(x+6+i*6,y+27-a()*17); q.stroke(); q.beginPath(); q.arc(x+47,y+13,6,0,6.2); q.moveTo(x+43,y+26); q.lineTo(x+54,y+26); q.stroke(); if(lod>=2) txt(q,"PLAN B",x+7,y+10,4.6,"#efe9c9"); R(q,"#ece3cf",x+40,y+36,8,1.6); }},
  notas:{w:34,h:30,f(q,x,y,a,lod,v){ const c=["#f0d05a","#e88f6b","#9fd5c0","#c7a6e6"], n=lod>=1?5:3; for(let i=0;i<n;i++){ const X=x+(i%3)*11.5, Y=y+Math.floor(i/3)*14+a()*1.5; q.save(); q.translate(X+5.5,Y+5.5); q.rotate((a()-.5)*.24); R(q,c[Math.floor(a()*4)],-5.5,-5.5,11,11); if(lod>=3){ const t=NOTAS[Math.floor(a()*NOTAS.length)].split(" "); t.slice(0,3).forEach((p,j)=>txt(q,p,-4.6,-2+j*2.8,2.3,"#3a2d20")); } else if(lod>=2){ R(q,"rgba(40,30,20,.55)",-4,-2,8,.6); R(q,"rgba(40,30,20,.45)",-4,.5,6,.6); } q.restore(); } v.push({k:"papel",x:x+11.5,y:y+1,c:c[1]}); }},
  cartel:{w:58,h:20,f(q,x,y,a,lod){ const t=CARTELES[Math.floor(a()*CARTELES.length)], f=a()>.5; B(q,f?"#e7d9a8":"#d9e3dc",x,y,58,20,1,"#2c241b",.8); O(q,"#6a5a48",x+3,y+3,.7); O(q,"#6a5a48",x+55,y+3,.7); if(lod>=2){ const pal=t.split(" "), med=Math.ceil(pal.length/2); txt(q,pal.slice(0,med).join(" "),x+29,y+8.6,4.4,"#2c241b","center","800"); txt(q,pal.slice(med).join(" "),x+29,y+15,4.4,"#7c3a26","center","800"); } else { R(q,"#2c241b",x+9,y+6,40,1.6); R(q,"#7c3a26",x+13,y+12,32,1.6); } }},
  calendario:{w:24,h:30,f(q,x,y,a,lod){ B(q,"#efe9dc",x,y,24,30,.7,"#2a241d",.7); R(q,"#b5452f",x,y,24,7); if(lod>=1) for(let f=0;f<4;f++) for(let c=0;c<5;c++){ R(q,(f*5+c)%7===3?"#b5452f":"#766c60",x+3+c*3.8,y+10+f*4.6,2.2,2.4); } if(lod>=2){ L(q,"#b5452f",.6,x+10,y+14,x+15,y+19); L(q,"#b5452f",.6,x+15,y+14,x+10,y+19); } }},
  estante:{w:62,h:28,f(q,x,y,a,lod,v){ R(q,"#5b4029",x,y+22,62,3); R(q,"#2e2015",x+5,y+25,2,3); R(q,"#2e2015",x+55,y+25,2,3); const col=["#d9d3c4","#b5523c","#3f6f6a","#d9a441"]; for(let i=0;i<4;i++){ const X=x+5+i*14; B(q,col[(i+Math.floor(a()*4))%4],X,y+12,9,10,1,"#201812",.5); q.strokeStyle="#201812"; q.lineWidth=.8; q.beginPath(); q.arc(X+9.6,y+17,2.4,-1.3,1.3); q.stroke(); if(lod>=3) txt(q,TAZAS[Math.floor(a()*TAZAS.length)],X+4.5,y+18,1.8,"#1f1711","center","800"); if(i===1) v.push({k:"vapor",x:X+4.5,y:y+11}); } }},
  cable:{w:28,h:44,f(q,x,y,a,lod,v){ B(q,"#d8d3c7",x+8,y,12,7,.8,"#2b2622",.6); q.strokeStyle="#1d1b1a"; q.lineWidth=1; q.beginPath(); q.moveTo(x+14,y+7); for(let i=0;i<5;i++) q.bezierCurveTo(x+a()*28,y+10+i*6,x+a()*28,y+14+i*6,x+6+a()*16,y+15+i*6); q.stroke(); q.strokeStyle="#b5523c"; q.lineWidth=.7; q.beginPath(); q.moveTo(x+11,y+7); q.bezierCurveTo(x+27,y+20,x+1,y+27,x+18,y+42); q.stroke(); B(q,"#2b2622",x+15,y+40,6,4,.6); v.push({k:"led",x:x+17,y:y+3.4,c:"#5eead4"}); }},
  diploma:{w:38,h:28,f(q,x,y,a,lod){ B(q,"#6a4f22",x,y,38,28,.8); R(q,"#f2ead2",x+2.5,y+2.5,33,23); if(lod>=2){ txt(q,"DIPLOMA",x+19,y+9,3.4,"#4a3a20","center","800"); txt(q,"por reiniciarlo",x+19,y+14,2.5,"#6a5634","center"); txt(q,"todo a la primera",x+19,y+17.4,2.5,"#6a5634","center"); } else { R(q,"#4a3a20",x+9,y+7,20,1.3); R(q,"#857458",x+7,y+13,24,.8); } O(q,"#b5452f",x+30,y+21,2.5); }},
  grafica:{w:48,h:32,f(q,x,y,a,lod){ B(q,"#efe9dc",x,y,48,32,.7,"#2a241d",.8); L(q,"#3a3128",.6,x+5,y+4,x+5,y+27); L(q,"#3a3128",.6,x+5,y+27,x+45,y+27); q.strokeStyle="#b5452f"; q.lineWidth=1; q.beginPath(); q.moveTo(x+6,y+24); for(let i=1;i<8;i++) q.lineTo(x+6+i*5.3,y+24-i*2.2-a()*3); q.stroke(); q.strokeStyle="#2f6b5c"; q.beginPath(); q.moveTo(x+6,y+8); for(let i=1;i<8;i++) q.lineTo(x+6+i*5.3,y+9+i*1.9+a()*2); q.stroke(); if(lod>=2){ txt(q,"café",x+33,y+9,3,"#b5452f"); txt(q,"sueño",x+31,y+25,3,"#2f6b5c"); } }},
  planta:{w:30,h:56,suelo:1,f(q,x,y,a,lod){ const cx=x+15, b=y+56; P(q,"#a4583a",[cx-9,b-18,cx+9,b-18,cx+6.5,b,cx-6.5,b]); R(q,"#6f3a24",cx-10,b-20,20,3); for(let i=0;i<9;i++){ const r=-1.1+i*.28, l=14+a()*12; hoja(q,cx+Math.sin(r)*l*.8,b-22-Math.cos(r)*l,3.6,l*.62,r,i%2?"#3d7a54":"#2f6547"); } }},
  mustia:{w:26,h:38,suelo:1,f(q,x,y,a,lod){ const cx=x+13, b=y+38; P(q,"#8f6a4a",[cx-7,b-13,cx+7,b-13,cx+5,b,cx-5,b]); R(q,"#5c4230",cx-8,b-15,16,2.6); q.strokeStyle="#6a6234"; q.lineWidth=1; q.beginPath(); q.moveTo(cx,b-15); q.quadraticCurveTo(cx-1,b-30,cx+9,b-29); q.stroke(); hoja(q,cx+10,b-26,2,4.6,.3,"#8f7f3a"); hoja(q,cx-1,b-26,1.8,4,-.8,"#a08a3e"); hoja(q,cx+5,b-3,2.6,1.2,.1,"#8a6f35"); hoja(q,cx-9,b-.8,2.6,1.1,-.1,"#7a5f30"); if(lod>=2){ B(q,"#efe9dc",cx-3.5,b-10,7,4.4,.3); txt(q,"ánimo",cx,b-6.8,2,"#4a3a24","center"); } }},
  gato:{w:44,h:30,suelo:1,f(q,x,y,a,lod,v){ const c=["#3a3230","#b0733d","#8a8680","#e6dcc8"][Math.floor(a()*4)], b=y+30; P(q,"#a8824f",[x+2,b-16,x+42,b-16,x+40,b,x+4,b]); P(q,"#c29b63",[x+2,b-16,x-3,b-22,x+13,b-20,x+16,b-16]); P(q,"#8f6c3f",[x+42,b-16,x+47,b-22,x+31,b-20,x+28,b-16]); hoja(q,x+22,b-17,14,6.6,0,c); O(q,c,x+33,b-20,5); P(q,c,[x+29,b-23,x+30,b-29,x+33,b-25]); P(q,c,[x+33,b-25,x+37,b-29,x+37.5,b-23]); if(lod>=2){ L(q,"#16110f",.5,x+31,b-20,x+33,b-20); L(q,"#16110f",.5,x+35,b-20,x+37,b-20); R(q,"rgba(0,0,0,.25)",x+6,b-10,32,.6); txt(q,"FRÁGIL",x+22,b-3,3.4,"#5b3f20","center","800"); } v.push({k:"gato",x:x+22,y:b-17,c}); }},
  tickets:{w:30,h:42,suelo:1,f(q,x,y,a,lod){ const b=y+42; for(let i=0;i<13;i++){ const dx=(a()-.5)*5; B(q,["#efe9dc","#dfe7de","#f0d9a8","#e7cfc8"][Math.floor(a()*4)],x+3+dx,b-3.2-i*3,24,3,.4,"#6a5f50",.35); } if(lod>=2){ q.save(); q.translate(x+15,b-42); q.rotate(-.1); B(q,"#f0d05a",-9,-3,18,6,.5); txt(q,"URGENTE",0,1.3,3,"#5a2a1a","center","800"); q.restore(); } }},
  papelera:{w:20,h:24,suelo:1,f(q,x,y,a,lod){ const b=y+24; P(q,"#59626a",[x+2,b-17,x+18,b-17,x+15,b,x+5,b]); R(q,"#88939b",x+1,b-18,18,1.6); for(let i=0;i<5;i++) O(q,"#e9e4d6",x+5+a()*10,b-19-a()*3,2.4); O(q,"#e9e4d6",x+25,b-1.7,1.8); if(lod>=2) for(let i=0;i<3;i++) R(q,"rgba(0,0,0,.25)",x+6+i*3.2,b-14,.6,12); }},
  ventilador:{w:26,h:54,suelo:1,f(q,x,y,a,lod,v){ const cx=x+13, b=y+54; R(q,"#3a3f44",cx-1,y+20,2,b-y-22); B(q,"#2c3034",cx-8,b-3,16,3,1); O(q,"#23272b",cx,y+13,12.5); O(q,"#596168",cx,y+13,11); O(q,"#23272b",cx,y+13,9.8); v.push({k:"aspas",x:cx,y:y+13,r:8.6}); }},
  cajas:{w:40,h:36,suelo:1,f(q,x,y,a,lod){ const b=y+36; [[0,18,24,18],[22,22,17,14],[6,1,19,17]].forEach(([d,u,cw,ch],i)=>{ B(q,["#a8824f","#b8925c","#987443"][i],x+d,y+u,cw,ch,.5,"#4a3520",.6); R(q,"rgba(235,215,170,.5)",x+d+cw/2-1.5,y+u,3,ch); if(lod>=2) R(q,"#efe9dc",x+d+2,y+u+ch-6,7,4); }); if(lod>=3) txt(q,"VARIOS",x+15,y+12,2.6,"#3f2c17","center","800"); }},
  cactus:{w:16,h:30,suelo:1,f(q,x,y,a,lod){ const cx=x+8, b=y+30; P(q,"#b5603c",[cx-6,b-9,cx+6,b-9,cx+4.5,b,cx-4.5,b]); B(q,"#3f7f58",cx-3.4,y+3,6.8,19,3); B(q,"#3f7f58",cx-7.5,y+10,4,7,2); B(q,"#3f7f58",cx+3.5,y+7,4,8,2); if(lod>=2) for(let i=0;i<9;i++) R(q,"#d8ecd0",cx-2.6+a()*5,y+5+a()*15,.6,.6); O(q,"#e88fb0",cx,y+3,1.6); }},
  libros:{w:26,h:26,suelo:1,f(q,x,y,a,lod){ const b=y+26; for(let i=0;i<7;i++){ const ww=17+a()*7, dx=a()*(26-ww); B(q,["#7c3a2c","#2f5d62","#b08a3f","#47507f","#5e6b3a"][Math.floor(a()*5)],x+dx,b-3.5-i*3.5,ww,3.3,.4,"#17110c",.3); if(lod>=2) R(q,"rgba(255,240,210,.55)",x+dx+2,b-2.3-i*3.5,3.2,.6); } }}
};

/* ---------- lámparas ---------- */
const LAMP={
  globos(q,x,on,lod){ L(q,"#17120f",.8,x,0,x,18); O(q,"#2a241d",x,19,2); O(q,on?"#fff0c8":"#6f6a5f",x,27,7.4); if(lod>=2) O(q,"rgba(255,255,255,.75)",x-2.4,24.5,1.5); return 34; },
  tubo(q,x,on,lod){ L(q,"#17120f",.7,x-20,0,x-20,14); L(q,"#17120f",.7,x+20,0,x+20,14); B(q,"#30343a",x-26,14,52,4,1); R(q,on?"#f4fbff":"#6a7076",x-24,18,48,1.6); return 19; },
  campana(q,x,on,lod){ L(q,"#17120f",1,x,0,x,14); P(q,"#3f5a58",[x-14,27,x+14,27,x+6,14,x-6,14]); R(q,"#26393a",x-14,26.4,28,1.3); O(q,on?"#ffe9bc":"#6f6a5f",x,28,3.6); if(lod>=2) L(q,"rgba(255,255,255,.35)",.7,x-3,17,x-8,24); return 29; },
  arana(q,x,on,lod){ L(q,"#17120f",.8,x,0,x,12); R(q,"#a9853f",x-1.4,12,2.8,6); q.strokeStyle="#a9853f"; q.lineWidth=.9; q.beginPath(); q.moveTo(x-16,21); q.quadraticCurveTo(x,28,x+16,21); q.stroke(); for(const d of [-16,-6,6,16]){ R(q,"#a9853f",x+d-.5,18,1,4); O(q,on?"#fff0c8":"#6f6a5f",x+d,17,2.3); } return 25; },
  farol(q,x,on,lod){ L(q,"#17120f",.9,x,0,x,14); P(q,"#23201c",[x-7,18,x+7,18,x+3,13,x-3,13]); B(q,on?"#ffdf9c":"#6a6250",x-5.6,18,11.2,13,.8,"#23201c",1); R(q,"#23201c",x-.4,18,.8,13); R(q,"#23201c",x-7,31,14,1.6); return 32; },
  riel(q,x,on,lod){ R(q,"#23262a",x-34,8,68,2.4); for(const d of [-24,0,24]){ P(q,"#3a3e44",[x+d-3.5,10,x+d+3.5,10,x+d+5.5,20,x+d-5.5,20]); O(q,on?"#fff3d2":"#6f6a5f",x+d,20.5,2.2); } return 21; }
};
// v624: de dónde sale la luz de cada lámpara (antes, todas a y=26: los tubos y los rieles la soltaban 6 px por debajo, en el aire) y su boca
const BOCA={globos:27,tubo:19,campana:28,arana:21,farol:31,riel:20}, ANCHO={tubo:23,riel:28,arana:15,campana:12};
const lamparasX=(w,par)=>{ const n=Math.max(par?2:1,Math.round(w/210)); return Array.from({length:n},(_,i)=>w*(i+.5)/n); };

/* ---------- huecos libres: se pinta la sala en pequeño y se mira dónde queda pared desnuda ---------- */
const memoPlan=new Map(), MAX_PLANES=96;   // v613: la clave lleva el tamaño de la sala (cambia con cada reparto de temas) y cada plan guarda un lienzo: caché LRU con tope, no una lista sin fin
function ocupacion(def,c,base,plano){
  const w=Math.ceil(c.w/CELDA), h=Math.ceil(c.h/CELDA), o=document.createElement("canvas"); o.width=w; o.height=h; const q=o.getContext("2d",{willReadFrequently:true}); q.imageSmoothingEnabled=false;
  const ctx={...c,lod:0,on:true,est:"fija"}, vx=c.w/2, vy=c.h*.36;
  base.forEach(b=>{ const r=K(b.p)/K(plano); q.setTransform(r/CELDA,0,0,r/CELDA,(vx-vx*r)/CELDA,(vy-vy*r)/CELDA); try{ b.pinta(q,ctx); }catch(e){} });
  const d=q.getImageData(0,0,w,h).data, libre=new Uint8Array(w*h);
  for(let y=0;y<h;y++){ const m=new Map(); const borde=Math.max(2,Math.floor(w*.2)); for(let x=0;x<w;x++){ if(x>=borde&&x<w-borde) continue; const i=(y*w+x)*4; if(d[i+3]<200) continue; const k=(d[i]>>4)<<8|(d[i+1]>>4)<<4|d[i+2]>>4; m.set(k,(m.get(k)||0)+1); }
    let total=0; m.forEach(v=>total+=v); const cols=[]; let top=-1, topN=0; m.forEach((v,k)=>{ if(v>topN){ topN=v; top=k; } if(v>=total*.38) cols.push([(k>>8&15)*16+8,(k>>4&15)*16+8,(k&15)*16+8]); }); if(top<0) continue; if(!cols.length) cols.push([(top>>8&15)*16+8,(top>>4&15)*16+8,(top&15)*16+8]);
    for(let x=0;x<w;x++){ const i=(y*w+x)*4; if(d[i+3]>=200&&cols.some(([r,g,b])=>Math.abs(d[i]-r)+Math.abs(d[i+1]-g)+Math.abs(d[i+2]-b)<46)) libre[y*w+x]=1; } }
  return {w,h,libre};
}
function delante(c,capas,plano){
  const w=Math.ceil(c.w/CELDA), h=Math.ceil(c.h/CELDA), o=document.createElement("canvas"); o.width=w; o.height=h; const q=o.getContext("2d",{willReadFrequently:true}), ctx={...c,lod:0,on:true,est:"fija"}, vx=c.w/2, vy=c.h*.36;
  capas.forEach(b=>{ const r=K(b.p)/K(plano); q.setTransform(r/CELDA,0,0,r/CELDA,(vx-vx*r)/CELDA,(vy-vy*r)/CELDA); try{ b.pinta(q,ctx); }catch(e){} });
  const d=q.getImageData(0,0,w,h).data, libre=new Uint8Array(w*h); for(let i=0;i<w*h;i++) libre[i]=d[i*4+3]<40?1:0; return {w,h,libre};
}
const cabe=(oc,x,y,pw,ph)=>{ const x0=Math.floor(x/CELDA), y0=Math.floor(y/CELDA), x1=Math.ceil((x+pw)/CELDA), y1=Math.ceil((y+ph)/CELDA); if(x0<0||y0<0||x1>oc.w||y1>oc.h) return false; for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++) if(!oc.libre[j*oc.w+i]) return false; return true; };
const marca=(oc,x,y,pw,ph)=>{ const m=4, x0=Math.max(0,Math.floor((x-m)/CELDA)), y0=Math.max(0,Math.floor((y-m)/CELDA)), x1=Math.min(oc.w,Math.ceil((x+pw+m)/CELDA)), y1=Math.min(oc.h,Math.ceil((y+ph+m)/CELDA)); for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++) oc.libre[j*oc.w+i]=0; };
function planDe(def,c,fondoBase,resto){
  const s=c.s, e=escena(s), v=variante(s), k=s.id+"|"+s.tipo+"|"+c.w+"x"+c.h; let plan=memoPlan.get(k); if(plan){ memoPlan.delete(k); memoPlan.set(k,plan); return plan; }
  plan={pared:[],suelo:[],mascara:null}; const a=azar("v608"+s.id), H=c.H;
  const ocP=ocupacion(def,c,[fondoBase,...resto],1);
  // máscara de pared: solo donde no hay nada colgado ni apoyado
  const m=document.createElement("canvas"); m.width=ocP.w; m.height=ocP.h; const mq=m.getContext("2d"), im=mq.createImageData(ocP.w,ocP.h); for(let j=0;j<ocP.h;j++) for(let i=0;i<ocP.w;i++){ const n=(u,v)=>u>=0&&v>=0&&u<ocP.w&&v<ocP.h&&ocP.libre[v*ocP.w+u]; let si=false; for(let dy=-2;dy<=2&&!si;dy++) for(let dx=-2;dx<=2&&!si;dx++) if(Math.abs(dx)+Math.abs(dy)<=2&&n(i+dx,j+dy)) si=true; im.data[(j*ocP.w+i)*4+3]=si?255:0; } mq.putImageData(im,0,0); plan.mascara=m;
  const ocW={w:ocP.w,h:ocP.h,libre:ocP.libre.slice()};
  const extra=(base,pool,n)=>{ const l=[...base], r=pool.filter(x=>!base.includes(x)); for(let i=0;i<n&&r.length;i++) l.push(r.splice(Math.floor(a()*r.length),1)[0]); return l; };
  const POOL_P=["cuadro","cuadro2","reloj","notas","cartel","calendario","estante","cable","diploma","grafica","pizarra"], POOL_S=["planta","mustia","gato","tickets","papelera","ventilador","cajas","cactus","libros"];
  extra(e.pared,POOL_P,1+Math.floor(c.w/240)).forEach(n=>{ const p=PIEZAS[n], pasoX=Math.max(6,(c.w-p.w)/28), ini=Math.floor(a()*28), filas=[]; for(let y=16;y<=H-p.h-34;y+=7) filas.push(y); filas.sort((u,w2)=>Math.abs(u-H*.34)-Math.abs(w2-H*.34));
    for(const y of filas){ let ok=false; for(let d=0;d<28&&!ok;d++){ const x=14+((ini+d*11)%28)*pasoX; if(x+p.w>c.w-14) continue; if(cabe(ocW,x-2,y-2,p.w+4,p.h+4)){ marca(ocW,x,y,p.w,p.h); plan.pared.push({n,x:Math.round(x),y}); ok=true; } } if(ok) break; } });
  const plano=(def.capas.find(b=>b.id==="trasera")||{p:.78}).p, ocF=delante(c,resto.filter(b=>b.p<plano),plano), asientos=(def.puestos?def.puestos(s):[]).map(u=>u.x-s.x);
  // primero donde no tape ningún mueble de pared; si no hay sitio, delante de uno, nunca de un puesto
  const ocT=delante(c,resto.filter(b=>b.p<=.9),plano);
  extra(e.suelo,POOL_S,Math.floor(c.w/420)).forEach(n=>{ const p=PIEZAS[n], Mx=46; if(c.w-2*Mx<p.w) return; const y=H-p.h-2, ini=Math.floor(a()*32), paso=(c.w-2*Mx-p.w)/32;
    for(const oc of [ocT,ocF]){ let hecho=false; for(let d=0;d<33;d++){ const x=Mx+((ini+d*13)%33)*paso; if(asientos.some(u=>x<u+26&&x+p.w>u-26)) continue; if(cabe(oc,x,y,p.w,p.h*.6)){ marca(ocT,x,y,p.w,p.h); marca(ocF,x,y,p.w,p.h); plan.suelo.push({n,x:Math.round(x),y}); hecho=true; break; } } if(hecho) break; } });
  memoPlan.set(k,plan); while(memoPlan.size>MAX_PLANES) memoPlan.delete(memoPlan.keys().next().value); return plan;
}

/* ---------- microanimaciones (solo de cerca) ---------- */
let fecha=new Date(), fechaT=0; const ahora=()=>{ const n=performance.now(); if(n-fechaT>250){ fecha=new Date(); fechaT=n; } return fecha; };
function vivo(g,x0,y0,m,t,mov){
  const x=x0+m.x, y=y0+m.y;
  if(m.k==="reloj"){ const d=ahora(), h=(d.getHours()%12+d.getMinutes()/60)*.5236-1.5708, mi=(d.getMinutes()+d.getSeconds()/60)*.10472-1.5708, se=d.getSeconds()*.10472-1.5708; L(g,"#231b16",1.1,x,y,x+Math.cos(h)*4.6,y+Math.sin(h)*4.6); L(g,"#231b16",.7,x,y,x+Math.cos(mi)*7,y+Math.sin(mi)*7); L(g,"#b5452f",.35,x,y,x+Math.cos(se)*7.8,y+Math.sin(se)*7.8); O(g,"#231b16",x,y,.8); }
  else if(m.k==="vapor"){ for(let i=0;i<3;i++){ const f=(t*.42+i/3)%1; g.fillStyle=`rgba(255,255,255,${(.34*(1-f)).toFixed(3)})`; g.beginPath(); g.arc(x+Math.sin(f*6+i)*1.5,y-f*9,.8+f*1.5,0,7); g.fill(); } }
  else if(m.k==="led"){ O(g,Math.sin(t*2.6+m.x)>-.2?m.c:"#20403c",x,y,.8); }
  else if(m.k==="papel"){ const b=Math.sin(t*1.7+m.x)*.16; g.save(); g.translate(x,y); g.rotate(b); P(g,m.c,[-3,0,3,0,2.6,4,-2.4,4.6]); g.restore(); }
  else if(m.k==="aspas"){ g.save(); g.translate(x,y); g.rotate(t*7); g.fillStyle="rgba(210,218,224,.72)"; for(let i=0;i<3;i++){ g.rotate(2.094); g.beginPath(); g.ellipse(0,-m.r*.55,2.5,m.r*.48,.28,0,7); g.fill(); } g.restore(); O(g,"#596168",x,y,1.5); }
  else if(m.k==="gato"){ const r=1+Math.sin(t*1.5+m.x)*.035; g.save(); g.translate(x,y+3); g.scale(1,r); g.fillStyle=m.c; g.beginPath(); g.ellipse(0,-3,13,5.6,0,0,7); g.fill(); g.restore(); const c=Math.sin(t*.8+m.x)*2; g.strokeStyle=m.c; g.lineWidth=1.6; g.lineCap="round"; g.beginPath(); g.moveTo(x-12,y+1); g.quadraticCurveTo(x-18,y-1+c,x-15,y-6+c); g.stroke(); }
}
const hazVivos=(lista,g,c)=>{ if(!lista||!lista.length||c.lod<2||c.est==="cerrado") return; const {s,t,mov,lod}=c; for(const m of lista) if(lod>=3||m.k==="reloj") vivo(g,s.x,s.y,m,mov?t:1.3,mov); };

// Pinta algo solo sobre la pared libre, con un lienzo auxiliar compartido (se usa al rehacer la caché, nunca por fotograma)
const aux=document.createElement("canvas"), auxQ=aux.getContext("2d");
function sobrePared(q,c,mascara,pinta,modo,alfa){
  const W=q.canvas.width, Hh=q.canvas.height; if(aux.width<W||aux.height<Hh){ aux.width=Math.max(aux.width,W); aux.height=Math.max(aux.height,Hh); }
  auxQ.setTransform(1,0,0,1,0,0); auxQ.globalCompositeOperation="source-over"; auxQ.clearRect(0,0,W,Hh); auxQ.setTransform(q.getTransform()); pinta(auxQ);
  auxQ.globalCompositeOperation="destination-in"; auxQ.imageSmoothingEnabled=true; auxQ.drawImage(mascara,0,0,c.w,c.h);
  q.save(); q.setTransform(1,0,0,1,0,0); q.globalCompositeOperation=modo; q.globalAlpha=alfa; q.drawImage(aux,0,0,W,Hh,0,0,W,Hh); q.restore();
}

/* ---------- envoltura de cada tipo ---------- */
function envuelve(tipo,def){
  const esc=ESC[tipo]; if(!esc) return def;
  const refl=(q,w,f)=>{ q.save(); q.translate(w,0); q.scale(-1,1); const ft=q.fillText; q.fillText=function(t,x,y){ const ta=q.textAlign; q.save(); q.translate(x,y); q.scale(-1,1); q.textAlign=ta==="left"||ta==="start"?"right":ta==="right"||ta==="end"?"left":ta; ft.call(q,t,0,0); q.restore(); }; try{ f(); } finally { delete q.fillText; q.restore(); } };
  const reflVale=id=>id==="fondo"||id==="trasera";
  const capaOrig=id=>def.capas.find(b=>b.id===id);
  const fondoO=capaOrig("fondo"), planBase=b=>({p:b.p,pinta:(q,c)=>{ const e=escena(c.s); if(e&&e.espejo&&reflVale(b.id)) refl(q,c.w,()=>b.pinta(q,c)); else b.pinta(q,c); }});
  const resto=def.capas.filter(b=>!b.luz&&b.id!=="fondo"&&b.p>0).map(planBase);
  const plan=c=>planDe(def,c,planBase(fondoO),resto);
  const vivosDe=new Map();
  const apunta=(s,zona,l)=>vivosDe.set(s.id+"|"+zona+"|"+s.w,l);
  const pintaPiezas=(q,c,lista,zona)=>{ const v=[]; lista.forEach((x,i)=>PIEZAS[x.n].f(q,x.x,x.y,azar("v608p"+c.s.id+zona+i),c.lod,v)); apunta(c.s,zona,v); };   // semilla por pieza: el mismo objeto a cualquier zoom
  const nueva=[];
  for(const b of def.capas){
    const e0=b;
    if(b.id==="fondo"){
      nueva.push({...b,pinta(q,c){ const e=escena(c.s), pal=paleta(c.s);
        if(e.espejo) refl(q,c.w,()=>e0.pinta(q,c)); else e0.pinta(q,c);
        const pl=plan(c);
        if(pal) sobrePared(q,c,pl.mascara,m=>{ m.fillStyle=pal[0]; m.fillRect(0,0,c.w,c.h); },"color",.86);
        if(e.muro&&MURO[e.muro]) sobrePared(q,c,pl.mascara,m=>MURO[e.muro](m,c.w,c.H),"source-over",1);
        pintaPiezas(q,c,pl.pared,"pared"); }});
      continue;
    }
    if(b.luz){ nueva.push({...b,pinta(q,c){ const e=escena(c.s); if(!e.lampara||SIN_LAMPARA.has(tipo)) return e0.pinta(q,c); const col={globos:"255,226,176",tubo:"214,236,255",campana:"255,214,160",arana:"255,216,150",farol:"255,196,120",riel:"255,236,206"}[e.lampara]; lamparasX(c.w,tipo==="reuniones").forEach(x=>A.kit.cono(q,x,BOCA[e.lampara],c.H,ANCHO[e.lampara]||8,Math.min(92,c.w*.24),col,.2)); }}); continue; }
    if(b.id==="primer"){ nueva.push({...b,pinta(q,c){ const e=escena(c.s), cambia=e.lampara&&!SIN_LAMPARA.has(tipo); if(cambia&&tipo==="reuniones"){ q.save(); q.beginPath(); q.rect(c.w/2-12,0,24,9); q.clip(); e0.pinta(q,c); q.restore(); } else if(!(cambia&&PRIMER_ES_LAMPARA.has(tipo))) e0.pinta(q,cambia?{...c,sinLamparas:true}:c); if(cambia) lamparasX(c.w,tipo==="reuniones").forEach(x=>LAMP[e.lampara](q,x,c.on,c.lod)); }}); continue; }
    if(b.id==="trasera"){ nueva.push({...b,pinta(q,c){ const e=escena(c.s); if(e.espejo) refl(q,c.w,()=>e0.pinta(q,c)); else e0.pinta(q,c); pintaPiezas(q,c,plan(c).suelo,"suelo"); }}); continue; }
    nueva.push(b);
  }
  // lo vivo de cada capa reflejada se refleja igual; el de las piezas va encima
  const vivas={...(def.vivas||{})};
  for(const id of ["fondo","trasera"]) if(vivas[id]){ const f=vivas[id]; vivas[id]=(g,c)=>{ const e=escena(c.s); if(!e.espejo) return f(g,c); g.save(); g.translate(2*c.s.x+c.s.w,0); g.scale(-1,1); try{ f(g,c); } finally { g.restore(); } }; }
  const fFondo=vivas.fondo, conFondo=(g,c)=>{ if(fFondo) fFondo(g,c); hazVivos(vivosDe.get(c.s.id+"|pared|"+c.s.w),g,c); };
  Object.defineProperty(vivas,"fondo",{enumerable:true,configurable:true,get:()=>lodAhora>=2?conFondo:fFondo});
  const fTrasera=vivas.trasera, conTrasera=(g,c)=>{ if(fTrasera) fTrasera(g,c); hazVivos(vivosDe.get(c.s.id+"|suelo|"+c.s.w),g,c); };
  Object.defineProperty(vivas,"trasera",{enumerable:true,configurable:true,get:()=>lodAhora>=3?conTrasera:fTrasera});
  if(vivas.primer&&PRIMER_ES_LAMPARA.has(tipo)){ const f=vivas.primer; vivas.primer=(g,c)=>{ const e=escena(c.s); if(!e.lampara) f(g,c); }; }
  return {...def,capas:nueva,vivas};
}

let lodAhora=0;   // lo fija el casco, que el motor pinta justo antes de las capas de cada sala
const registra0=A.registra; A.registra=(tipo,def)=>registra0(tipo,envuelve(tipo,def));
// Paredes, suelo, puertas y alfombra con la paleta de cada sala: mismo trazo del motor, otro color
const casco0=A.casco, puerta0=A.puertaLateral, jamba0=A.jamba;
A.casco=(g,s,v,t,lod,...r)=>{ lodAhora=lod; const e=escena(s); casco0(g,s,v,e?tonoDe(s,t):t,lod,...r); if(e&&e.alfombra){   /* v654: la alfombra va siempre (antes solo con detalle 2: al parar el zoom aparecía o desaparecía de golpe en todas las salas) */ const H=s.h-5, x0=Math.max(40,s.w*.14), x1=s.w-x0; A.cuad(g,e.alfombra,s,v,[x0,H,.1],[x1,H,.1],[x1,H,.42],[x0,H,.42]); { const c="rgba(255,240,215,.22)"; A.cuad(g,c,s,v,[x0+5,H,.125],[x1-5,H,.125],[x1-5,H,.135],[x0+5,H,.135]); A.cuad(g,c,s,v,[x0+5,H,.385],[x1-5,H,.385],[x1-5,H,.395],[x0+5,H,.395]); } } };
A.puertaLateral=(g,s,v,lado,a,t,lod,...r)=>puerta0(g,s,v,lado,a,ESC[s.tipo]?tonoDe(s,t):t,lod,...r);
A.jamba=(g,s,v,lado,t,...r)=>jamba0(g,s,v,lado,ESC[s.tipo]?tonoDe(s,t):t,...r);
window.RefugioVariantes={variante,ejemplos:(tipo,n)=>"§"+tipo+n,escenas:t=>ESC[t]?ESC[t].length:0,paletas:t=>PAL[t]?PAL[t].length:0,info:()=>({planes:memoPlan.size,tope:MAX_PLANES})};
})();
