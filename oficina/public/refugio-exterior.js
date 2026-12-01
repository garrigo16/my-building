// v602: el exterior del Refugio nuevo: ladera mediterránea, subsuelo por estratos, boca de entrada y paralaje.
// El cielo y el tiempo NO se calculan aquí: se leen de la vista clásica (franja, tapado, tipoTiempo, coloresCielo, AST, aCielo, luna y __clima).
// Todo lo caro va cacheado: el terreno en un mapa barato más losas nítidas con presupuesto; montañas y nubes en tiras por franja.
(function(){
"use strict";
const cl=(v,a,b)=>Math.max(a,Math.min(b,v)), suave=t=>{ t=cl(t,0,1); return t*t*(3-2*t); };
const azar=s=>{ let k=s; return ()=>{ k=k*16807%2147483647; return k/2147483647; }; };
const semCelda=c=>{ let t=Math.imul((c+1e6)^0x9e3779b9,0x85ebca6b); t^=t>>>13; t=Math.imul(t,0xc2b2ae35); t^=t>>>16; return (t>>>0)%2147483646+1; };   // v660
const hex=s=>[1,3,5].map(i=>parseInt(s.substr(i,2),16));
const mezcla=(a,b,t)=>{ const A=hex(a),B=hex(b); return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,"0")).join(""); };
const lienzo=(w,h)=>{ const c=document.createElement("canvas"); c.width=Math.max(1,Math.ceil(w)); c.height=Math.max(1,Math.ceil(h)); return c; };
const LOSA=384, ESTRATOS=["#6a4a31","#573d2b","#493427","#3c2c25","#322622","#2a2120","#221c1c","#1b1718"];
// Cada franja tiñe el paisaje lejano; las capas se repintan solo al cambiar de franja o de cielo
const TINTA={
  dia:{sierra:"#9db3c6",sierra2:"#b8c8d4",loma:"#86a07a",loma2:"#a0b189",bancal:"#6f8b58",pino:"#3f5f3e",casa:"#e6d8c0",teja:"#b0603f",hierba:"#6f8f3e",hierba2:"#8fa94a",luz:0},
  tarde:{sierra:"#6c5a86",sierra2:"#a57a8a",loma:"#7d5f62",loma2:"#b98a6c",bancal:"#6e5a44",pino:"#3a3440",casa:"#e4b48c",teja:"#90492f",hierba:"#6f6a38",hierba2:"#a48a42",luz:.55},
  noche:{sierra:"#1d2545",sierra2:"#2b3560",loma:"#1b2740",loma2:"#24324e",bancal:"#1c2c38",pino:"#121c2a",casa:"#46506e",teja:"#2c3048",hierba:"#22382f",hierba2:"#2c4638",luz:1}
};

function crea({W,ROCA,ASC,pisos,salas}){
  const yTecho=Math.min(...salas.map(s=>s.y)), yFin=Math.max(...salas.map(s=>s.y+s.h)), Y=yTecho-34;
  const B={x0:-1180,x1:W+1180,y0:Y-560,y1:Math.max(yFin+620,Y+2240)};
  const PUERTA={m0:-14,m1:-2}, X0=-392;   // el sendero nace detrás de la peña de primer plano: nadie aparece a la vista
  const alt=x=>{
    if(x>=-8&&x<=ROCA+ASC+14) return Y;
    if(x<-8) return Y+suave((-8-x)/430)*30+(x<-460?(Math.sin(x*.006)*16+Math.sin(x*.017)*5)*suave((-460-x)/120)+16*suave((-460-x)/200):0);
    const d=x-(ROCA+ASC+14); return Y-suave(d/560)*86-suave(d/300)*(Math.sin(x*.0052+1)*15+Math.sin(x*.015)*4.5);
  };
  const minAlt=Y-270;   // v607: deja sitio a la copa de los pinos más altos de la cresta

  /* ---------- rasgos del terreno, fijos por semilla para que las losas casen ---------- */
  const az=azar(60217), rasgos=[], veg=[];
  const ponR=(x0,y0,x1,y1,f)=>rasgos.push({x0,y0,x1,y1,f});
  const estrato=(i,x)=>alt(x)+[10,34,92,190,340,560,860,1240][i]+Math.sin(x*(.006+i*.0017)+i*2.1)*(5+i*3.4)+Math.sin(x*(.021+i*.003)+i)*(2+i*.8);
  const nP=Math.round((B.x1-B.x0)*(B.y1-Y)/2600);
  for(let i=0;i<nP;i++){ const x=B.x0+az()*(B.x1-B.x0), y=Y+az()*(B.y1-Y), r=1+az()*az()*7.5, cl_=az()>.56?"rgba(150,120,96,.3)":"rgba(10,8,8,.36)", a=az(); if(y<alt(x)+8) continue; ponR(x-r,y-r,x+r,y+r,q=>{ q.fillStyle=cl_; q.beginPath(); q.ellipse(x,y,r,r*.68,a,0,7); q.fill(); }); }
  for(let i=0;i<64;i++){ const x=B.x0+az()*(B.x1-B.x0), y=Y+70+az()*(B.y1-Y-70), r=15+az()*44, c=mezcla("#5b4a40","#2a2322",cl((y-Y)/1100,0,1)), semilla=Math.floor(az()*1e6)+1; ponR(x-r-2,y-r-2,x+r+2,y+r+2,q=>canto(q,x,y,r,c,semilla)); }
  for(let i=0;i<24;i++){ const x=B.x0+az()*(B.x1-B.x0), y=Y+240+az()*(B.y1-Y-300), n=4+Math.floor(az()*5), pts=[]; let px=x, py=y; for(let k=0;k<n;k++){ px+=18+az()*30; py+=(az()-.42)*22; pts.push(px,py); } const verde=az()>.55; ponR(x-4,Math.min(y,...pts.filter((_,k)=>k%2))-5,px+5,Math.max(y,...pts.filter((_,k)=>k%2))+5,q=>veta(q,x,y,pts,verde)); }
  const arbol=(x,tipo,e)=>veg.push({x,tipo,e});
  [-1040,-930,-846,-690,-606,-516,186,322,470,612,742,934,1088,1262,1404,1580,1730,1906,2100,2240].forEach((x,i)=>arbol(x,i%5===2?"cipres":i%2?"encina":"pino",.62+((i*37)%5)/13));
  veg.forEach(v=>{ const n=v.tipo==="encina"?3:4; for(let k=0;k<n;k++) raiz(v.x+(k-n/2)*9,alt(v.x)+1,(k-n/2+.5)*.55+(az()-.5)*.4,90+az()*120*v.e,2.8*v.e); });
  for(let i=0;i<48;i++){ const x=B.x0+az()*(B.x1-B.x0); if(x>-30&&x<150) continue; raiz(x,alt(x)+2,(az()-.5)*.9,26+az()*58,1+az()*.9); }
  function raiz(x,y,dir,largo,grosor){
    const pasos=Math.round(largo/9), p=[x,y]; let a=Math.PI/2+dir*.8, px=x, py=y; const r=azar(Math.floor(x*13+largo*7)+7919);
    for(let i=0;i<pasos;i++){ a+=(r()-.5)*.55; a=cl(a,.45,Math.PI-.45); px+=Math.cos(a)*9; py+=Math.sin(a)*9; p.push(px,py); }
    const xs=p.filter((_,i)=>i%2===0), ys=p.filter((_,i)=>i%2);
    ponR(Math.min(...xs)-4,Math.min(...ys)-4,Math.max(...xs)+4,Math.max(...ys)+4,q=>{
      q.lineCap="round"; q.lineJoin="round";
      for(let i=2;i<p.length;i+=2){ const f=1-i/p.length; q.strokeStyle=i<p.length*.5?"#2b1e15":"rgba(36,25,18,.75)"; q.lineWidth=Math.max(.6,grosor*f+.3); q.beginPath(); q.moveTo(p[i-2],p[i-1]); q.lineTo(p[i],p[i+1]); q.stroke(); }
      q.strokeStyle="rgba(170,132,94,.3)"; q.lineWidth=.6; q.beginPath(); q.moveTo(p[0]-.6,p[1]); for(let i=2;i<Math.min(p.length,14);i+=2) q.lineTo(p[i]-.6,p[i+1]); q.stroke();
    });
  }
  // v607: monte bajo a pie de ladera: romero, lavanda, jara, retama, tomillo, piedras y un murete de piedra seca
  { const m=azar(70607), T=["romero","lavanda","jara","retama","tomillo","piedras"]; for(let i=0;i<150;i++){ const x=B.x0+m()*(B.x1-B.x0), t=T[Math.floor(m()*T.length)]; if(x>-70&&x<ROCA+ASC+34) continue; veg.push({x,tipo:t,e:.72+m()*.62,sem:Math.floor(m()*1e6)+1}); }
    for(const [xa,n] of [[-760,9],[1320,11],[1880,7]]) veg.push({x:xa+n*5.5,tipo:"murete",e:1,n,sem:xa*xa%9973+3}); }
  // Tesoros enterrados: premian al que se acerca a mirar la roca
  const tesoro=(x,y,w,h,f)=>ponR(x-w/2,y-h/2,x+w/2,y+h/2,q=>{ q.save(); q.translate(x,y); f(q); q.restore(); });
  tesoro(-330,Y+312,140,96,fosilOca);
  tesoro(1500,Y+470,110,70,cofre);
  tesoro(-610,Y+640,92,56,bota);
  tesoro(1760,Y+210,116,60,tuberia);
  tesoro(-140,Y+860,84,60,setas);
  tesoro(1390,Y+900,84,60,setas);

  /* ---------- pintura del suelo ---------- */
  function canto(q,x,y,r,c,s){
    const a=azar(s), n=9, p=[]; for(let i=0;i<n;i++){ const t=i/n*Math.PI*2, d=r*(.74+a()*.3); p.push(x+Math.cos(t)*d,y+Math.sin(t)*d*.72); }
    q.fillStyle=c; q.beginPath(); q.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.closePath(); q.fill();
    q.strokeStyle="rgba(8,6,6,.42)"; q.lineWidth=1.2; q.stroke();
    q.fillStyle="rgba(255,226,190,.075)"; q.beginPath(); q.moveTo(p[8],p[9]); q.lineTo(p[10],p[11]); q.lineTo(p[12],p[13]); q.lineTo(x,y-r*.1); q.closePath(); q.fill();
    q.strokeStyle="rgba(10,8,8,.34)"; q.lineWidth=.8; q.beginPath(); q.moveTo(x-r*.3,y-r*.1); q.lineTo(x+r*.08,y+r*.18); q.lineTo(x+r*.34,y+r*.05); q.stroke();
  }
  function veta(q,x,y,p,verde){
    q.lineJoin="round"; q.lineCap="round"; q.strokeStyle=verde?"rgba(95,160,140,.62)":"rgba(208,132,76,.66)"; q.lineWidth=1.8; q.beginPath(); q.moveTo(x,y); for(let i=0;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.stroke();
    q.fillStyle=verde?"#8ed3ba":"#efb27c"; for(let i=0;i<p.length;i+=4) q.fillRect(p[i]-1,p[i+1]-1,2.2,2.2);
  }
  function fosilOca(q){   // una oca fósil: el animal del Refugio, enterrado mucho antes que el Refugio
    q.fillStyle="#2a211e"; q.beginPath(); q.ellipse(0,2,64,40,-.08,0,7); q.fill(); q.strokeStyle="rgba(0,0,0,.4)"; q.lineWidth=2; q.stroke();
    q.strokeStyle="#c9b99f"; q.fillStyle="#c9b99f"; q.lineCap="round"; q.lineWidth=2.6;
    q.beginPath(); q.moveTo(-28,8); q.bezierCurveTo(-12,-8,12,-7,27,4); q.stroke();
    q.lineWidth=1.6; for(let i=0;i<7;i++){ const x=-20+i*7, y=-3-Math.sin((i+1)/8*3.1)*2; q.beginPath(); q.moveTo(x,y); q.quadraticCurveTo(x+2,y+11,x-2,y+16-Math.abs(i-3)); q.stroke(); }
    q.lineWidth=2.1; q.beginPath(); q.moveTo(27,4); q.bezierCurveTo(38,-1,36,-15,42,-23); q.stroke();
    q.beginPath(); q.ellipse(45,-25,5,3.6,-.2,0,7); q.fill(); q.fillStyle="#2a211e"; q.beginPath(); q.arc(46,-26,1.1,0,7); q.fill();
    q.fillStyle="#c9b99f"; q.beginPath(); q.moveTo(49,-27); q.lineTo(58,-24); q.lineTo(49,-22); q.fill();
    q.lineWidth=1.5; q.beginPath(); q.moveTo(-8,8); q.lineTo(-11,22); q.lineTo(-18,26); q.moveTo(-11,22); q.lineTo(-6,27); q.moveTo(8,8); q.lineTo(9,22); q.lineTo(3,27); q.moveTo(9,22); q.lineTo(15,26); q.stroke();
    q.lineWidth=1.2; q.beginPath(); for(let i=0;i<5;i++){ q.moveTo(-27,5); q.lineTo(-48+i*2,-8+i*5); } q.stroke();
  }
  function cofre(q){ q.fillStyle="#1f1816"; q.beginPath(); q.ellipse(0,3,52,31,0,0,7); q.fill(); q.save(); q.rotate(-.1); q.fillStyle="#6b4a30"; q.fillRect(-26,-6,52,24); q.fillStyle="#7c5839"; q.beginPath(); q.moveTo(-26,-6); q.quadraticCurveTo(0,-23,26,-6); q.fill(); q.fillStyle="#b4693a"; q.fillRect(-20,-14,4,32); q.fillRect(16,-14,4,32); q.fillRect(-4,-5,8,9); q.fillStyle="#efb27c"; q.fillRect(-1,-2,2,4); q.restore(); }
  function bota(q){ q.fillStyle="#1f1816"; q.beginPath(); q.ellipse(0,1,44,26,.1,0,7); q.fill(); q.fillStyle="#4d3a2b"; q.beginPath(); q.moveTo(-15,-16); q.lineTo(5,-16); q.lineTo(6,5); q.quadraticCurveTo(25,6,27,16); q.lineTo(-16,16); q.closePath(); q.fill(); q.strokeStyle="#c8b48e"; q.lineWidth=1; for(let i=0;i<4;i++){ q.beginPath(); q.moveTo(-1,-12+i*5); q.lineTo(6,-10+i*5); q.stroke(); } q.fillStyle="#2c221c"; q.fillRect(-17,15,46,3); }
  function tuberia(q){ q.fillStyle="#1f1816"; q.beginPath(); q.ellipse(0,0,56,26,0,0,7); q.fill(); q.fillStyle="#7b4f33"; q.fillRect(-52,-7,104,14); q.fillStyle="#b4693a"; q.fillRect(-52,-7,104,3); for(const x of [-34,4,36]){ q.fillStyle="#5fa08c"; q.fillRect(x,-10,7,20); } q.fillStyle="#35594f"; q.beginPath(); q.ellipse(52,0,3,7,0,0,7); q.fill(); }
  function setas(q){ q.fillStyle="#1f1816"; q.beginPath(); q.ellipse(0,5,40,23,0,0,7); q.fill(); for(const [x,e] of [[-14,.8],[3,1.15],[19,.7]]){ q.fillStyle="#d8ccb8"; q.fillRect(x-1.7*e,5,3.4*e,13*e); q.fillStyle="#6fc7ad"; q.beginPath(); q.ellipse(x,5,10*e,6*e,0,Math.PI,0); q.fill(); q.fillStyle="#c6f2e1"; q.fillRect(x-4*e,1,1.5,1.5); q.fillRect(x+3*e,2,1.5,1.5); } }

  // Una copa por grumos: de la sombra a la luz, cada capa un poco más arriba y a la izquierda (de donde viene el sol)
  function copa(q,r,cx,cy,rx,ry,n,tonos){
    for(let c=0;c<tonos.length;c++){ const f=1-c*.17, dy=-c*ry*.13, dx=-c*rx*.06, m=Math.max(3,Math.round(n*f*(c?.72:1))); q.fillStyle=tonos[c]; q.beginPath();
      for(let i=0;i<m;i++){ const a=r()*6.283, d=Math.sqrt(r()), px=cx+dx+Math.cos(a)*d*rx*f, py=cy+dy+Math.sin(a)*d*ry*f, g_=(rx*.18+r()*rx*.15)*f; q.moveTo(px+g_,py); q.ellipse(px,py,g_,g_*.78,0,0,7); } q.fill(); }
  }
  function pintaVeg(q,v,x0,x1){
    if(v.x+90*v.e<x0||v.x-90*v.e>x1) return; const y=alt(v.x)+2, e=v.e; q.save(); q.translate(v.x,y); q.scale(e,e);
    if(v.tipo==="cipres"){
      q.fillStyle="#3c2e24"; q.fillRect(-2.5,-13,5,14);
      for(const [c,e2,dx] of [["#22382a",1,0],["#2f4a33",.72,-2],["#46663f",.34,-4]]){ q.fillStyle=c; q.beginPath(); q.moveTo(dx,-128*(e2<1?.97:1)); q.bezierCurveTo(dx+15*e2,-88,dx+15*e2,-34,dx+5*e2,-9); q.lineTo(dx-6*e2,-9); q.bezierCurveTo(dx-15*e2,-36,dx-13*e2,-88,dx,-128*(e2<1?.97:1)); q.fill(); }
    } else if(v.tipo==="pino"){
      // pino mediterráneo: tronco alto y algo vencido, corteza rojiza en placas, ramas a la vista y copa en nubes de acícula a varias alturas
      const r=azar(Math.abs(Math.floor(v.x*7))+13), inc=(r()-.5)*9;
      q.fillStyle="#3f2a20"; q.beginPath(); q.moveTo(-5.5,1); q.bezierCurveTo(-4,-34,inc-3,-62,inc-1.6,-100); q.lineTo(inc+1.8,-100); q.bezierCurveTo(inc+1,-60,4,-32,6,1); q.fill();
      q.fillStyle="#8c5236"; q.beginPath(); q.moveTo(-2.8,1); q.bezierCurveTo(-2,-34,inc-1.4,-62,inc-.6,-98); q.lineTo(inc+.8,-98); q.bezierCurveTo(inc+.2,-60,1.8,-32,2.6,1); q.fill();
      q.strokeStyle="rgba(35,20,14,.72)"; q.lineWidth=.7; q.beginPath(); for(let y=-5;y>-82;y-=6.5){ const f=-y/100, c=inc*f*f; q.moveTo(c-4+f*2,y); q.lineTo(c+1.5,y-2.5); q.moveTo(c+4-f*2,y-3); q.lineTo(c-.5,y-5); } q.stroke();
      q.strokeStyle="#49301f"; q.lineCap="round"; const nubes=[[-27,-71,25,13],[28,-79,26,13],[-13,-99,27,14],[17,-109,24,12],[inc,-124,19,10]];
      for(const [a,b] of nubes){ const f=-b/120; q.lineWidth=2.1-f; q.beginPath(); q.moveTo(inc*f*f,b+13); q.quadraticCurveTo((a+inc*f*f)/2,b+7,a*.8,b+2); q.stroke(); }
      for(const [a,b,rx,ry] of nubes) copa(q,r,a,b,rx,ry,20,["#172b24","#23402f","#32573a","#4e7648"]);
      q.fillStyle="rgba(208,226,158,.5)"; for(let i=0;i<20;i++){ const u=nubes[i%5], a=r()*6.28, d=r(); q.fillRect(u[0]-u[2]*.3+Math.cos(a)*d*u[2]*.62,u[1]-u[3]*.34+Math.sin(a)*d*u[3]*.55,1.2,.8); }
      q.fillStyle="#6b4427"; for(let i=0;i<4;i++){ const u=nubes[i]; q.beginPath(); q.ellipse(u[0]+u[2]*.45,u[1]+u[3]*.5,1.5,2.1,.4,0,7); q.fill(); }
    } else if(v.tipo==="encina"){
      // encina: tronco corto y grueso, cruz baja y copa ancha y redonda, densa y oscura
      const r=azar(Math.abs(Math.floor(v.x*11))+29);
      q.fillStyle="#2f261f"; q.beginPath(); q.moveTo(-10,1); q.bezierCurveTo(-5,-9,-7,-20,-13,-31); q.lineTo(-7,-34); q.quadraticCurveTo(-2,-25,0,-22); q.quadraticCurveTo(3,-27,10,-36); q.lineTo(15,-31); q.bezierCurveTo(8,-21,6,-9,12,1); q.fill();
      q.strokeStyle="#5a4a3b"; q.lineWidth=.8; q.beginPath(); for(let k=-7;k<9;k+=3.2){ q.moveTo(k,0); q.quadraticCurveTo(k*.7,-10,k*.9,-20); } q.stroke();
      q.fillStyle="rgba(10,16,12,.34)"; q.beginPath(); q.ellipse(1,-25,41,8,0,0,7); q.fill();
      copa(q,r,0,-54,47,33,46,["#16271f","#203a29","#2d4d33","#3f6341","#5a7d50"]);
      q.fillStyle="rgba(196,212,150,.42)"; for(let i=0;i<34;i++){ const a=r()*6.28, d=Math.sqrt(r()); q.fillRect(-9+Math.cos(a)*d*31,-64+Math.sin(a)*d*19,1,.8); }
      q.fillStyle="#7a5a2c"; for(let i=0;i<7;i++){ const a=r()*6.28, d=.5+r()*.42; q.beginPath(); q.ellipse(Math.cos(a)*d*38,-50+Math.sin(a)*d*24,.9,1.5,.2,0,7); q.fill(); }
    } else if(v.tipo==="murete"){
      const a=azar(v.sem); for(let f=0;f<3;f++) for(let k=0;k<v.n;k++){ const px=(k-v.n/2)*11+(f%2)*5, py=-5.5-f*5; q.fillStyle=mezcla("#9a8a72","#5f5346",a()); q.beginPath(); q.roundRect(px,py,10.4,5,1.5); q.fill(); q.strokeStyle="rgba(20,15,10,.45)"; q.lineWidth=.5; q.stroke(); }
      q.fillStyle="#62803a"; for(let k=0;k<v.n;k+=2){ q.beginPath(); q.ellipse((k-v.n/2)*11+a()*8,-16,3+a()*2.5,1.6,0,0,7); q.fill(); }
    } else if(v.tipo==="piedras"){
      const a=azar(v.sem); for(let k=0;k<4;k++){ const px=(a()-.5)*22, rr=2.5+a()*4.5; q.fillStyle=mezcla("#a08f78","#5d5247",a()); q.beginPath(); q.ellipse(px,-rr*.42,rr,rr*.62,0,0,7); q.fill(); q.fillStyle="rgba(255,240,215,.2)"; q.beginPath(); q.ellipse(px-rr*.25,-rr*.62,rr*.45,rr*.2,0,0,7); q.fill(); }
    } else if(v.tipo==="romero"||v.tipo==="lavanda"||v.tipo==="tomillo"||v.tipo==="retama"){
      const a=azar(v.sem), ver={romero:["#2f4a35","#47694a"],lavanda:["#54694f","#7c9068"],tomillo:["#4d6642","#6f8a54"],retama:["#4c6a2c","#7f9a35"]}[v.tipo], flor={romero:"#a9b8e6",lavanda:"#8c6cc0",tomillo:"#dcb9dd",retama:"#efd03f"}[v.tipo], H_=v.tipo==="retama"?25:v.tipo==="tomillo"?7:v.tipo==="lavanda"?15:17, N=v.tipo==="tomillo"?12:18;
      q.lineCap="round"; for(let k=0;k<N;k++){ const dx=(k/(N-1)-.5)*(H_*1.5), l=H_*(.65+a()*.45), cx=dx*1.28+(a()-.5)*3; q.strokeStyle=ver[k%2]; q.lineWidth=v.tipo==="retama"?.9:1.2; q.beginPath(); q.moveTo(dx*.42,0); q.quadraticCurveTo(dx*.8,-l*.55,cx,-l); q.stroke(); if(v.tipo!=="tomillo"||k%2){ q.fillStyle=flor; const nf=v.tipo==="lavanda"?3:1; for(let f=0;f<nf;f++) q.fillRect(cx-.8,-l-f*1.8-.8,1.7,1.5); } }
    } else {
      // jara: mata redonda de hoja oscura con flor blanca y centro amarillo
      const a=azar(v.sem); copa(q,a,0,-8,13,8.5,11,["#26402d","#3a5a3a","#557a48"]);
      for(let k=0;k<5;k++){ const px=(a()-.5)*19, py=-3-a()*11; q.fillStyle="#f6f1e6"; q.beginPath(); q.arc(px,py,1.9,0,7); q.fill(); q.fillStyle="#e4b83a"; q.fillRect(px-.5,py-.5,1.1,1.1); }
    }
    q.restore();
  }
  function pintaSuelo(q,x0,y0,x1,y1){
    const paso=8, xa=Math.floor(x0/paso)*paso-paso, xb=x1+paso*2;
    const banda=(fn,c)=>{ q.fillStyle=c; q.beginPath(); q.moveTo(xa,fn(xa)); for(let x=xa;x<=xb;x+=paso) q.lineTo(x,fn(x)); q.lineTo(xb,y1+4); q.lineTo(xa,y1+4); q.closePath(); q.fill(); };
    banda(alt,ESTRATOS[0]); for(let i=0;i<8;i++) banda(x=>estrato(i,x),ESTRATOS[i]);
    q.lineCap="round"; for(let i=1;i<8;i++){ q.strokeStyle=i%2?"rgba(255,222,180,.055)":"rgba(0,0,0,.24)"; q.lineWidth=i%2?1.2:2.6; q.beginPath(); for(let x=xa;x<=xb;x+=paso){ const y=estrato(i,x)+(i%2?2:0); x===xa?q.moveTo(x,y):q.lineTo(x,y); } q.stroke(); }
    // grano de cada estrato: rayas cortas que siguen la capa
    q.lineWidth=.8; for(let i=1;i<8;i++){ const a=azar(i*7919+Math.max(1,Math.floor(xa+6000))); q.strokeStyle=i%2?"rgba(240,206,164,.075)":"rgba(5,4,4,.24)"; q.beginPath(); for(let x=xa;x<xb;x+=7+a()*18){ const y=estrato(i-1,x)+(estrato(i,x)-estrato(i-1,x))*a(), l=5+a()*18; if(y<y0-4||y>y1+4) continue; q.moveTo(x,y); q.lineTo(x+l,y+(estrato(i,x+l)-estrato(i,x))*.8); } q.stroke(); }
    for(const r of rasgos) if(r.x1>=x0&&r.x0<=x1&&r.y1>=y0&&r.y0<=y1) r.f(q);
    // lo excavado: cada sala y el pozo dejan un cerco oscuro con entibado de madera
    for(const s of [...salas,{x:0,y:Y+6,w:ROCA+ASC,h:yFin-Y}]){ if(s.x+s.w+12<x0||s.x-12>x1||s.y+s.h+12<y0||s.y-12>y1) continue; q.fillStyle="rgba(9,7,6,.62)"; q.fillRect(s.x-7,s.y-7,s.w+14,s.h+14); q.fillStyle="rgba(92,66,44,.8)"; for(const px of [s.x-7,s.x+s.w+3]) q.fillRect(px,s.y-7,4,s.h+14); q.fillRect(s.x-7,s.y-7,s.w+14,3); }
    // manto de hierba y flores sobre la línea del terreno
    q.strokeStyle="#4f6a2d"; q.lineWidth=6; q.lineJoin="round"; q.beginPath(); for(let x=xa;x<=xb;x+=paso){ const y=alt(x)+2; x===xa?q.moveTo(x,y):q.lineTo(x,y); } q.stroke();
    q.strokeStyle="#7d9a42"; q.lineWidth=2; q.beginPath(); for(let x=xa;x<=xb;x+=paso){ const y=alt(x)-.5; x===xa?q.moveTo(x,y):q.lineTo(x,y); } q.stroke();
    // v660 (Humano: «el parpadeo de las hierbas»): cada brizna sale de su celda del mundo (5,5 px), no de una semilla por trozo pintado:
    // el mapa barato y cada losa pintan la misma hierba (antes cada losa sacaba otra y al cambiar de una a otra la hierba «parpadeaba»)
    q.lineWidth=1.2;
    for(let cX=Math.floor(xa/5.5);cX*5.5<xb;cX++){ const h=azar(semCelda(cX)); const x=cX*5.5+h()*2; if(x>PUERTA.m0-20&&x<ROCA+ASC+8) continue; const y=alt(x), l=3+h()*7, d=(h()-.5)*4; q.strokeStyle=h()>.5?"#8aa64a":"#587a33"; q.beginPath(); q.moveTo(x,y+1); q.lineTo(x+d,y-l); q.stroke(); if(h()>.94){ q.fillStyle=["#e8d9f0","#f2c94c","#e7846a"][Math.floor(h()*3)]; q.fillRect(x+d-1.2,y-l-1.2,2.6,2.6); } }
    // el sendero, empedrado, y su margen de piedra seca
    if(x0<0&&x1>X0-80){ for(let x=X0-80;x<-12;x+=11){ const y=alt(x), a=azar(Math.floor(-x*7)+11); q.fillStyle=mezcla("#a59479","#6f6252",a()); q.beginPath(); q.ellipse(x,y+2.5,4.6+a()*2,1.7,0,0,7); q.fill(); } for(let x=-336;x<-44;x+=13){ const y=alt(x)+11, a=azar(Math.floor(-x*3)+3); for(let k=0;k<3;k++){ q.fillStyle=mezcla("#8d7c67","#5c5044",a()); q.beginPath(); q.roundRect(x+(k%2)*5,y+k*5.2,11,4.8,1.5); q.fill(); } } }
    for(const v of veg) pintaVeg(q,v,x0,x1);
  }

  /* ---------- mapa barato + losas nítidas ---------- */
  const MS=.42, topM=minAlt, mapa=lienzo((B.x1-B.x0)*MS,(B.y1-topM)*MS);
  { const q=mapa.getContext("2d"); q.scale(MS,MS); q.translate(-B.x0,-topM); pintaSuelo(q,B.x0,topM,B.x1,B.y1); }
  /* v660 (Humano: «el parpadeo de las hierbas ... también sigue»): (1) si faltaba UNA losa nítida se pintaba el mapa barato debajo de TODA
     la vista: sus matas borrosas asomaban por detrás de las nítidas (la parte de arriba de cada losa es transparente) y entraban y salían;
     ahora el mapa solo va donde falta su losa. (2) Solo cabían 34 losas y en la pantalla de Humano (3826 px) se ven más: se tiraban y
     rehacían sin parar, en reposo. Ahora nunca se tira una losa que se está viendo y caben las que se ven más un margen. (3) Mientras falta
     la nítida va la de la otra escala si la hay (si no, el mapa), y la nueva entra con un fundido de FUNDE ms: sin cambio de golpe. */
  /* v744: con zoom × dpr fraccionario
     el borde de cada losa caía a medio píxel; la GPU lo suaviza en las dos vecinas y por la junta asomaba lo de detrás (raya clara que
     cambia con el subpíxel). Ahora cada losa lleva PAD de mundo de más por cada lado, pintado de verdad (no estirado), y se pinta
     solapando a sus vecinas: el contenido sigue en su sitio exacto (sin saltos de 1 px al moverse) y no queda junta. */
  const PAD=2;
  const losas=new Map(), colaL=new Map(), FUNDE=900; let tic=0, enUso=0, hechas=0, ahoraT=0;
  const claveL=(i,j,S)=>i+":"+j+"@"+S;
  function hazLosa(i,j,S){
    const L=LOSA+2*PAD, c=lienzo(L*S,L*S), q=c.getContext("2d"); q.scale(S,S); q.translate(PAD-i*LOSA,PAD-j*LOSA); pintaSuelo(q,i*LOSA-PAD,j*LOSA-PAD,(i+1)*LOSA+PAD,(j+1)*LOSA+PAD); hechas++;
    losas.set(claveL(i,j,S),{c,i,j,S,t:tic,t0:ahoraT});
    const tope=Math.max(34,enUso+12);
    while(losas.size>tope){ let v=null; for(const e of losas) if(e[1].t<tic-1&&(!v||e[1].t<v[1].t)) v=e; if(!v) break; v[1].c.width=v[1].c.height=0; losas.delete(v[0]); }
  }
  /* v660b: fundido CRUZADO de verdad. Antes la de debajo (la otra escala o el mapa) iba entera y la nueva encima con alfa: por la parte
     transparente de la nueva (sobre la línea del terreno: hierba y matas) asomaba la de debajo con toda su fuerza y, al acabar el fundido,
     desaparecía de golpe (test quieto-refugio: 0,21 % de la superficie en un fotograma, todas las losas que acababan a la vez). Ahora se
     mezclan en un lienzo aparte, (1-a)·vieja + a·nueva (premultiplicado, «lighter»), y eso se pinta: continuo al empezar y al acabar. */
  let tmpL=null;
  function cruza(g,e,o,x,y,a){
    const n=(LOSA+2*PAD)*e.S; if(!tmpL||tmpL.width!==n) tmpL=lienzo(n,n); const q=tmpL.getContext("2d");
    q.setTransform(1,0,0,1,0,0); q.globalCompositeOperation="copy"; q.globalAlpha=1-a;
    if(o){ o.t=tic; q.drawImage(o.c,0,0,n,n); }
    else { const a0=Math.max(B.x0,x-PAD), b0=Math.max(topM,y-PAD), c0=Math.min(B.x1,x+LOSA+PAD), d0=Math.min(B.y1,y+LOSA+PAD); q.clearRect(0,0,n,n); q.globalCompositeOperation="source-over";
      if(c0>a0&&d0>b0) q.drawImage(mapa,(a0-B.x0)*MS,(b0-topM)*MS,(c0-a0)*MS,(d0-b0)*MS,(a0-x+PAD)*e.S,(b0-y+PAD)*e.S,(c0-a0)*e.S,(d0-b0)*e.S); }
    q.globalCompositeOperation="lighter"; q.globalAlpha=a; q.drawImage(e.c,0,0,n,n); q.globalCompositeOperation="source-over"; q.globalAlpha=1;
    g.drawImage(tmpL,0,0,n,n,x-PAD,y-PAD,LOSA+2*PAD,LOSA+2*PAD);
  }
  function trozoMapa(g,a,b,c,d){ if(c>a&&d>b) g.drawImage(mapa,(a-B.x0)*MS,(b-topM)*MS,(c-a)*MS,(d-b)*MS,a,b,c-a,d-b); }
  function tierra(g,z,dpr,vx0,vy0,vx1,vy1,moviendo,ahora){
    tic++; ahoraT=ahora===undefined?performance.now():ahora;
    const zd=z*dpr, S=zd<1.35?1:2, i0=Math.floor(Math.max(vx0,B.x0)/LOSA), i1=Math.floor(Math.min(vx1,B.x1-1)/LOSA), j0=Math.floor(Math.max(vy0,topM)/LOSA), j1=Math.floor(Math.min(vy1,B.y1-1)/LOSA);
    const A=Math.max(vx0,B.x0), Bv=Math.max(vy0,topM), C=Math.min(vx1,B.x1), D=Math.min(vy1,B.y1);
    if(zd<=.72){ trozoMapa(g,A,Bv,C,D); return; }
    enUso=(i1-i0+1)*(j1-j0+1);
    for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++){ const k=claveL(i,j,S), e=losas.get(k), o=losas.get(claveL(i,j,3-S)), x=i*LOSA, y=j*LOSA;
      const debajo=()=>{ if(o){ o.t=tic; g.drawImage(o.c,x-PAD,y-PAD,LOSA+2*PAD,LOSA+2*PAD); } else trozoMapa(g,Math.max(A,x-PAD),Math.max(Bv,y-PAD),Math.min(C,x+LOSA+PAD),Math.min(D,y+LOSA+PAD)); };
      if(!e){ debajo(); if(!moviendo) colaL.set(k,[i,j,S]); continue; }
      e.t=tic; const u=e.t0==null?1:(ahoraT-e.t0)/FUNDE;
      if(u>=1){ e.t0=null; g.drawImage(e.c,x-PAD,y-PAD,LOSA+2*PAD,LOSA+2*PAD); continue; }
      cruza(g,e,o,x,y,Math.max(0,u*u*(3-2*u))); }
    if(!moviendo&&colaL.size){ const t0=performance.now(); for(const [k,[i,j,Sq]] of colaL){ colaL.delete(k); if(i<i0||i>i1||j<j0||j>j1||Sq!==S||losas.has(k)) continue; hazLosa(i,j,Sq); if(performance.now()-t0>2.5) break; } }
  }

  /* ---------- paisaje lejano, por franja ---------- */
  let tiras=null, claveT="", cieloC=null, claveC="", nubesC=[], meteo=null, ultLee=0;
  function leeTiempo(ahora){
    if(meteo&&ahora-ultLee<1500) return meteo; ultLee=ahora;
    const f=typeof franja==="function"?franja():"dia", c=window.__clima||null, tp=typeof tapado==="function"?tapado():{vis:1,cov:0,malo:false}, tt=typeof tipoTiempo==="function"?tipoTiempo(c):{};
    let sol=null, lun=null, fase=.5;
    try{ const [lat,lon]=coordsCielo(), t=Date.now(), r=AST.rad, so=AST.sol(t,lat,lon), lu=AST.luna(t,lat,lon); fase=luna(t).p; if(so.alt>-3*r) sol={...aCielo(so),bajo:so.alt<8*r}; if(lu.alt>-2*r) lun=aCielo(lu); }catch(e){}
    if(f==="dia"&&!sol) sol={x:W*.74,y:60,bajo:false}; if(f==="noche"&&!lun) lun={x:W*.72,y:54};
    return meteo={fr:f,clima:c,tp,tt,sol,luna:lun,fase,viento:c&&c.wind||6};
  }
  function hazTiras(fr,gris){
    const T=TINTA[fr], lav=c=>mezcla(c,fr==="noche"?"#161b2c":"#8d939a",gris*.55), P=1800, a=azar(4242), hazC=()=>{ const c=lienzo(P,360); return [c,c.getContext("2d")]; };
    const [c1,q1]=hazC(); q1.fillStyle=lav(T.sierra2); q1.beginPath(); q1.moveTo(0,360);
    for(let x=0;x<=P;x+=10){ const u=x/P*Math.PI*2, y=172+Math.sin(u*2+.6)*44+Math.sin(u*5+2)*18; q1.lineTo(x,y); } q1.lineTo(P,360); q1.fill();
    // sierra de agujas redondeadas: la silueta de la tierra de casa
    q1.fillStyle=lav(T.sierra); for(let k=0;k<3;k++){ const base=430+k*560, n=17; q1.beginPath(); q1.moveTo(base-250,360); for(let i=0;i<=n;i++){ const x=base-230+i*(460/n), cima=118+Math.abs(i-n/2)*17+a()*36, r=8+a()*7; q1.lineTo(x-r,cima+24); q1.quadraticCurveTo(x-r*.7,cima,x,cima); q1.quadraticCurveTo(x+r*.7,cima,x+r,cima+24); } q1.lineTo(base+250,360); q1.closePath(); q1.fill(); }
    const [c2,q2]=hazC(); q2.fillStyle=lav(T.loma2); q2.beginPath(); q2.moveTo(0,360); for(let x=0;x<=P;x+=8){ const u=x/P*Math.PI*2; q2.lineTo(x,214+Math.sin(u*3+1)*25+Math.sin(u*7)*9); } q2.lineTo(P,360); q2.fill();
    q2.strokeStyle=lav(T.bancal); q2.lineWidth=1.4; for(let f_=0;f_<7;f_++){ q2.beginPath(); for(let x=0;x<=P;x+=8){ const u=x/P*Math.PI*2, y=232+f_*17+Math.sin(u*3+1)*(23-f_*2)+Math.sin(u*7)*(8-f_); x?q2.lineTo(x,y):q2.moveTo(x,y); } q2.stroke(); }
    q2.fillStyle=lav(T.pino); for(let i=0;i<190;i++){ const x=a()*P, u=x/P*Math.PI*2, f_=Math.floor(a()*7), y=229+f_*17+Math.sin(u*3+1)*(23-f_*2)+Math.sin(u*7)*(8-f_); q2.beginPath(); q2.ellipse(x,y,2.8+a()*1.8,2+a(),0,0,7); q2.fill(); }
    for(const x of [340,1210]){ const u=x/P*Math.PI*2, y=219+Math.sin(u*3+1)*25+Math.sin(u*7)*9; q2.fillStyle=lav(T.casa); q2.fillRect(x,y-15,34,17); q2.fillRect(x+34,y-10,15,12); q2.fillStyle=lav(T.teja); q2.beginPath(); q2.moveTo(x-3,y-15); q2.lineTo(x+17,y-25); q2.lineTo(x+37,y-15); q2.fill(); q2.fillRect(x+32,y-12,19,2.5); q2.fillStyle=T.luz>.4?"#ffd98a":"#40423f"; for(const v of [7,17,26]) q2.fillRect(x+v,y-10,3.2,4); }
    const [c3,q3]=hazC(); q3.fillStyle=lav(T.loma); q3.beginPath(); q3.moveTo(0,360); for(let x=0;x<=P;x+=8){ const u=x/P*Math.PI*2; q3.lineTo(x,276+Math.sin(u*2+.4)*19+Math.sin(u*6+1)*7); } q3.lineTo(P,360); q3.fill();
    for(let i=0;i<34;i++){ const x=a()*P, u=x/P*Math.PI*2, y=277+Math.sin(u*2+.4)*19+Math.sin(u*6+1)*7, e=.6+a()*.6; q3.fillStyle=lav(T.pino); q3.fillRect(x-1,y-11*e,2,12*e); q3.beginPath(); if(i%3){ for(const [dx,dy,r] of [[0,-19,10],[-7,-15,7],[7,-15,7],[-3,-25,6],[4,-24,6]]) { q3.moveTo(x+(dx+r)*e,y+dy*e); q3.ellipse(x+dx*e,y+dy*e,r*e,r*.86*e,0,0,7); } } else { for(const [dx,dy,r] of [[-6,-27,6],[6,-31,6],[0,-38,5],[-2,-20,5],[5,-22,4]]) { q3.moveTo(x+(dx+r)*e,y+dy*e); q3.ellipse(x+dx*e,y+dy*e,r*e,r*.8*e,0,0,7); } q3.rect(x-.7,y-32*e,1.4,22*e); } q3.fill(); }
    return [{c:c1,f:.08,z:.62,dy:-38},{c:c2,f:.2,z:.72,dy:-30},{c:c3,f:.38,z:.84,dy:-14}];
  }
  function hazCielo(fr,m,vw,vh){
    const [c1,c2]=typeof coloresCielo==="function"?coloresCielo(fr):["#7fc0ea","#d6eef9"], gris=m.tp.cov>=60?(m.tp.cov-50)/100*.82:0, malo=m.tp.malo?.35:0, tono=fr==="noche"?"#1a1f33":"#8a929c";
    const c=lienzo(Math.ceil(vw/3),Math.ceil(vh/3)), q=c.getContext("2d"), gr=q.createLinearGradient(0,0,0,c.height);
    gr.addColorStop(0,mezcla(c1,tono,cl(gris+malo,0,.88))); gr.addColorStop(1,mezcla(c2,tono,cl(gris+malo,0,.8))); q.fillStyle=gr; q.fillRect(0,0,c.width,c.height);
    return c;
  }
  function hazNubes(fr,m){
    const gris=m.tt.lluvia||m.tt.tormenta||m.tp.cov>85, col=fr==="noche"?"#5d678c":gris?"#c5cad0":fr==="tarde"?"#f2cdb4":"#ffffff", somb=fr==="noche"?"#343c5c":gris?"#697079":fr==="tarde"?"#b98a92":"#cfdce6";
    return [0,1,2].map(i=>{ const c=lienzo(320,120), q=c.getContext("2d"), a=azar(77+i*91), n=8+i*2; for(const [col_,dy] of [[somb,7],[col,0]]){ q.fillStyle=col_; q.globalAlpha=.94; for(let k=0;k<n;k++){ const t=k/(n-1), x=38+t*244, h=1-Math.abs(t-.5)*1.6, r=15+a()*23*h; q.beginPath(); q.ellipse(x,76-r*.34+dy,r*1.32,r*.8,0,0,7); q.fill(); } a(); } return c; });
  }
  function fase_(g,x,y,r,p){
    g.fillStyle="rgba(46,54,88,.92)"; g.beginPath(); g.arc(x,y,r,0,7); g.fill();
    const k=Math.cos(2*Math.PI*p), rx=Math.max(.01,Math.abs(k)*r), crece=p<.5, gib=k<0; g.fillStyle="#f3efd8"; g.beginPath(); g.arc(x,y,r,-Math.PI/2,Math.PI/2,!crece); g.ellipse(x,y,rx,r,0,Math.PI/2,-Math.PI/2,crece?!gib:gib); g.closePath(); g.fill();
  }
  // Fondo en pantalla: cielo, astros, nubes y las tres capas con paralaje
  function fondo(g,cam,vw,vh,dpr,t,mov){
    const ahora=performance.now(), m=leeTiempo(ahora), fr=TINTA[m.fr]?m.fr:"dia", gris=m.tp.cov>=60?1:0, cCl=fr+"|"+Math.round(m.tp.cov/10)+"|"+(m.tp.malo?1:0)+"|"+vw+"x"+vh;
    if(cCl!==claveC){ claveC=cCl; cieloC=hazCielo(fr,m,vw,vh); nubesC=hazNubes(fr,m); }
    const cT=fr+"|"+Math.round(m.tp.cov/25); if(cT!==claveT){ claveT=cT; tiras=hazTiras(fr,cl((m.tp.cov-40)/60,0,1)); }
    g.setTransform(dpr,0,0,dpr,0,0); g.imageSmoothingEnabled=true;
    // v607: con la vista entera bajo el terreno, que es opaco, no asoma cielo ni paisaje
    if((Y+72-cam.y)*cam.z+vh/2<=0) return m;
    const z=cam.z, ySup=(Y-cam.y)*z+vh/2, yTope=Math.min(vh,ySup+72*z);   // por debajo lo tapa el terreno, opaco
    g.drawImage(cieloC,0,0,cieloC.width,cieloC.height*yTope/vh,0,0,vw,yTope);
    const hC=Math.max(60,ySup), px=(cam.x-W/2)*z*.035, py=(cam.y-Y)*z*.02;
    const aPant=p=>[p.x/W*vw-px,clampCielo(p.y/170*hC*.82+10-py,hC)];
    if(m.fr==="noche"&&m.tp.cov<70){ g.fillStyle="#fff"; for(let i=0;i<ESTRELLAS.length;i+=3){ const x=(ESTRELLAS[i]*vw-px*.4+vw)%vw, y=ESTRELLAS[i+1]*hC*.92, b=ESTRELLAS[i+2]; g.globalAlpha=mov&&i%7===0?.35+.45*(.5+.5*Math.sin(t*1.7+i)):.3+b*.6; const r=b>.82?1.7:1; g.fillRect(x,y,r,r); } g.globalAlpha=1; }
    if(m.luna){ const [x,y]=aPant(m.luna), r=clampR(z)*.82, o=m.tp.vis===0?.2:m.fr==="dia"?.34:1; g.save(); if(m.fr!=="dia"){ const lg=g.createRadialGradient(x,y,r*.8,x,y,r*3.1); lg.addColorStop(0,`rgba(243,239,216,${(.3*o).toFixed(3)})`); lg.addColorStop(1,"rgba(243,239,216,0)"); g.fillStyle=lg; g.fillRect(x-r*3.2,y-r*3.2,r*6.4,r*6.4); } g.globalAlpha=o; fase_(g,x,y,r,m.fase); g.restore(); }
    if(m.sol){ const [x,y]=aPant(m.sol), r=clampR(z)*1.25, col=m.sol.bajo?"#ff9a3d":"#ffd84a", gl=g.createRadialGradient(x,y,r*.5,x,y,r*4); gl.addColorStop(0,m.sol.bajo?"rgba(255,170,90,.62)":"rgba(255,235,160,.55)"); gl.addColorStop(1,"rgba(255,216,74,0)"); g.fillStyle=gl; g.fillRect(x-r*4,y-r*4,r*8,r*8); if(m.tp.vis>0){ g.globalAlpha=m.tp.vis; g.fillStyle=col; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); g.globalAlpha=1; } }
    const nN=Math.round((m.clima?m.clima.cloud:38)/13), v=mov?t*(2+m.viento*.34):40;
    for(let i=0;i<nN;i++){ const c=nubesC[i%3], e=(.62+(i*7%5)*.16)*Math.min(1.25,.68+z*.45), w=c.width*e, per=vw+w+80, x=((i*263+v*(.7+(i%4)*.2)-px*(1+i%3))%per+per)%per-w-40, y=Math.max(2,hC*(.04+((i*37)%50)/100))-py*.7; g.globalAlpha=gris?.96:.88; g.drawImage(c,x,y,w,c.height*e); } g.globalAlpha=1;
    for(const l of tiras){ const zL=z*l.z*1.08, w=l.c.width*zL, h=l.c.height*zL, base=ySup+l.dy*zL+(280*zL*.06), xo=vw/2-(cam.x-W/2)*z*l.f, off=((xo%w)+w)%w, top=base-h*.74, hV=Math.min(h,yTope-top); if(hV>0) for(let x=off-w;x<vw;x+=w){ if(x+w<0) continue; const a=Math.max(0,x), b=Math.min(vw,x+w+1); g.drawImage(l.c,(a-x)/zL,0,(b-a)/zL,hV/zL,a,top,b-a,hV); } const pie=top+h; if(pie<yTope){ g.fillStyle=TINTA[fr].loma; g.fillRect(0,pie-1,vw,yTope-pie+1); } }
    if(m.tt.niebla){ const gf=g.createLinearGradient(0,ySup-150*z,0,ySup+22); gf.addColorStop(0,"rgba(232,236,239,0)"); gf.addColorStop(1,"rgba(238,240,243,.72)"); g.fillStyle=gf; g.fillRect(0,0,vw,ySup+22); }
    if(m.tt.tormenta&&mov){ const f=(t%7.3)/7.3; if(f>.935&&f<.992&&(f<.95||f>.97)){ g.fillStyle="rgba(235,238,255,.58)"; g.fillRect(0,0,vw,Math.max(0,ySup)); } }
    return m;
  }
  const ESTRELLAS=(()=>{ const a=azar(991), o=[]; for(let i=0;i<120;i++) o.push(a(),a(),a()); return o; })();
  const clampCielo=(y,h)=>cl(y,14,Math.max(24,h-22));
  const clampR=z=>cl(21*Math.sqrt(z),12,34);

  /* ---------- la boca de entrada: un castillete de madera sobre el pozo, con cubierta de tierra y su veleta ---------- */
  const EX=-22, EW=ROCA+ASC+44, EH=88;
  let bocaC=null;
  function hazBoca(){
    const S=3, c=lienzo((EW+60)*S,(EH+120)*S), q=c.getContext("2d"); q.scale(S,S); q.translate(30-EX,EH+96-Y);
    q.fillStyle="#2a2320"; q.fillRect(EX+8,Y-EH+10,EW-16,EH-10);
    for(let x=EX+10;x<EX+EW-8;x+=13){ q.fillStyle=(x|0)%2?"#3a2e27":"#332923"; q.fillRect(x,Y-EH+10,12,EH-12); q.fillStyle="rgba(0,0,0,.28)"; q.fillRect(x+12,Y-EH+10,1,EH-12); }
    q.fillStyle="rgba(255,204,132,.17)"; q.beginPath(); q.moveTo(EX+36,Y-EH+22); q.lineTo(EX+62,Y-EH+22); q.lineTo(EX+98,Y); q.lineTo(EX+4,Y); q.fill();
    // piedra del muro, la cumbrera con tepes y hierba
    for(let f=0;f<3;f++) for(let x=EX+EW-19+(f%2)*3;x<EX+EW-1;x+=7){ q.fillStyle=mezcla("#8d7c67","#5c5044",((x*f+3)%7)/7); q.beginPath(); q.roundRect(x,Y-16+f*5.4,6.5,4.8,1); q.fill(); }
    q.fillStyle="#4c3a2c"; q.beginPath(); q.moveTo(EX-8,Y-EH+18); q.lineTo(EX+EW/2,Y-EH-20); q.lineTo(EX+EW+10,Y-EH+18); q.lineTo(EX+EW+10,Y-EH+24); q.lineTo(EX+EW/2,Y-EH-13); q.lineTo(EX-8,Y-EH+24); q.fill();
    q.fillStyle="#5d7a34"; q.beginPath(); q.moveTo(EX-11,Y-EH+19); q.quadraticCurveTo(EX+EW/4,Y-EH-7,EX+EW/2,Y-EH-24); q.quadraticCurveTo(EX+EW*.76,Y-EH-7,EX+EW+13,Y-EH+19); q.lineTo(EX+EW/2,Y-EH-16); q.closePath(); q.fill();
    const a=azar(303); q.lineWidth=1.1; for(let x=EX-9;x<EX+EW+10;x+=2.6){ const f=(x-EX+9)/(EW+19), h=f<.5?f*2:(1-f)*2, y=Y-EH+19-h*43; q.strokeStyle=a()>.5?"#88a548":"#5f7f34"; q.beginPath(); q.moveTo(x,y); q.lineTo(x+(a()-.5)*3,y-3-a()*5); q.stroke(); }
    // castillete: dos patas, tornapuntas y eje de la polea sobre el ascensor
    const lx=ROCA+ASC/2; q.strokeStyle="#5f452f"; q.lineWidth=4; q.lineCap="square"; q.beginPath(); q.moveTo(lx-26,Y-EH+6); q.lineTo(lx-3,Y-EH-63); q.moveTo(lx+26,Y-EH+6); q.lineTo(lx+3,Y-EH-63); q.stroke();
    q.lineWidth=2; q.strokeStyle="#7a5a3e"; q.beginPath(); q.moveTo(lx-20,Y-EH-14); q.lineTo(lx+13,Y-EH-40); q.moveTo(lx+20,Y-EH-14); q.lineTo(lx-13,Y-EH-40); q.moveTo(lx-16,Y-EH-27); q.lineTo(lx+16,Y-EH-27); q.stroke();
    // rótulo propio, pintado a mano sobre tabla
    const tx=EX+22, ty=Y-EH+27; q.fillStyle="#201815"; q.fillRect(tx+4,ty-7,1.5,8); q.fillRect(tx+55,ty-7,1.5,8); q.fillStyle="#e4d4b6"; q.beginPath(); q.roundRect(tx,ty,61,15,2); q.fill(); q.strokeStyle="#6d4a33"; q.lineWidth=1.2; q.stroke();
    q.fillStyle="#3b2a1f"; q.font="800 8.6px Georgia,'Times New Roman',serif"; q.textAlign="center"; q.textBaseline="middle"; q.fillText("Refugio Oca",tx+30.5,ty+8);
    return {c,S,x:EX-30,y:Y-EH-96,w:EW+60,h:EH+120};
  }
  function boca(g){ if(!bocaC) bocaC=hazBoca(); g.drawImage(bocaC.c,bocaC.x,bocaC.y,bocaC.w,bocaC.h); }
  // Polea y veleta: la polea gira con el ascensor; la veleta de oca cabecea con el viento real
  function entradaAtras(g,t,mov,ascY,noche){
    boca(g); const lx=ROCA+ASC/2, py=Y-EH-65;
    g.save(); g.translate(lx,py); g.fillStyle="#2a2320"; g.beginPath(); g.arc(0,0,14,0,7); g.fill(); g.strokeStyle="#b4693a"; g.lineWidth=2.2; g.beginPath(); g.arc(0,0,13,0,7); g.stroke(); g.rotate(ascY*.09); g.strokeStyle="#d8a06f"; g.lineWidth=1.3; for(let k=0;k<4;k++){ g.rotate(Math.PI/4); g.beginPath(); g.moveTo(-12,0); g.lineTo(12,0); g.stroke(); } g.fillStyle="#efb27c"; g.beginPath(); g.arc(0,0,2.4,0,7); g.fill(); g.restore();
    const m=meteo, vi=m?m.viento:6, ang=mov?Math.sin(t*(.7+vi*.05))*Math.min(.28,.05+vi*.012):.1;
    g.save(); g.translate(lx,py-14); g.strokeStyle="#3a2f28"; g.lineWidth=1.6; g.beginPath(); g.moveTo(0,0); g.lineTo(0,-20); g.stroke(); g.translate(0,-20); g.rotate(ang); g.fillStyle="#d7dcc8"; g.beginPath(); g.moveTo(-14,1); g.quadraticCurveTo(-5,-7,5,-3); g.quadraticCurveTo(9,-14,13,-14); g.lineTo(18,-12); g.lineTo(13.5,-10.5); g.quadraticCurveTo(12,-3,8,2); g.quadraticCurveTo(-3,6,-14,1); g.fill(); g.fillStyle="#b4693a"; g.fillRect(14,-13.5,4,1.4); g.restore();
    if(noche){ g.save(); g.globalCompositeOperation="lighter"; const lg=g.createRadialGradient(EX+7,Y-58,1,EX+7,Y-58,74); lg.addColorStop(0,"rgba(255,190,110,.62)"); lg.addColorStop(1,"rgba(255,190,110,0)"); g.fillStyle=lg; g.fillRect(EX-68,Y-132,150,150); g.restore(); }
    g.fillStyle="#2b211b"; g.fillRect(EX+3,Y-65,8,2); g.fillStyle=noche?"#ffe2a6":"#c7a36c"; g.beginPath(); g.roundRect(EX+4.4,Y-62,5.2,8,1.5); g.fill();
  }
  // Delante de quien cruza: el marco y la hoja corredera, que sube al abrirse
  function entradaDelante(g,ap){
    const {m0,m1}=PUERTA, h=64, top=Y-h;
    if(ap>.02){ g.fillStyle=`rgba(255,218,150,${(.2*ap).toFixed(3)})`; g.beginPath(); g.moveTo(m0,Y); g.lineTo(m1,Y); g.lineTo(m1+54,Y+2); g.lineTo(m0-30,Y+2); g.fill(); }
    const hoja=h*(1-ap*.9); g.fillStyle="#6a4a31"; g.fillRect(m0,top,m1-m0,hoja); g.fillStyle="#b4693a"; for(let y=top+7;y<top+hoja-3;y+=14) g.fillRect(m0,y,m1-m0,1.6);
    g.fillStyle="#2b211b"; g.fillRect(m0-3,top-4,m1-m0+6,4); g.fillRect(m0-3,top,2.5,h); g.fillRect(m1+.5,top,2.5,h); g.fillStyle="#857362"; g.fillRect(m0-4,Y-1,m1-m0+8,2.5);
  }
  /* ---------- primer plano: la peña que tapa el nacimiento del sendero ---------- */
  let penaC=null;
  function hazPena(){
    const c=lienzo(320,210), q=c.getContext("2d"); q.scale(2,2); const a=azar(9119), bx=74, by=94;
    canto(q,bx,by-28,62,"#5c5148",11); canto(q,bx-32,by-14,34,"#4c433c",37); canto(q,bx+36,by-13,30,"#675a4e",91);
    q.fillStyle="#4f6a2d"; for(let i=0;i<54;i++){ const x=8+a()*132, y=by-3-a()*7; q.beginPath(); q.ellipse(x,y,5+a()*7,3+a()*3,0,0,7); q.fill(); }
    q.lineCap="round"; for(let i=0;i<46;i++){ const x=12+a()*128, l=8+a()*18; q.strokeStyle=a()>.5?"#7d9a42":"#587a33"; q.lineWidth=1.3; q.beginPath(); q.moveTo(x,by-2); q.quadraticCurveTo(x+(a()-.5)*7,by-l*.6,x+(a()-.5)*10,by-l); q.stroke(); }
    return {c,w:160,h:105,bx,by};
  }
  function delante(g,vx0,vx1){
    if(X0+100<vx0||X0-110>vx1) return; if(!penaC) penaC=hazPena(); const p=penaC, x=X0-p.bx+4, y=alt(X0)+5-p.by; g.drawImage(p.c,x,y,p.w,p.h);
  }
  // Lluvia y nieve caen solo sobre el exterior: cada gota muere al tocar el terreno
  // v623 (Humano: «la lluvia al moverse sale muy rara»): cada columna de gotas tiene su sitio en el MUNDO (antes, en la ventana visible:
  // al arrastrar la lluvia iba pegada a la pantalla y al hacer zoom se barajaba). Solo se pintan las columnas a la vista; de lejos, una
  // de cada pocas, para que en pantalla haya más o menos las mismas gotas.
  function clima(g,t,mov,vx0,vy0,vx1,vy1,z){
    const m=meteo; if(!m||!mov||!(m.tt.lluvia||m.tt.nieve)||vy0>Y+30) return;
    const cuantos=m.tt.nieve?150:(m.tt.code<=55?46:m.tt.code===65||m.tt.code>=81?110:76), sp=(m.tt.nieve?1250:3000)/cuantos, top=B.y0, alto=Y+60-top, paso=Math.max(1,Math.round(.8/Math.max(.05,z)));
    const h=i=>{ let k=(i*2654435761)>>>0; k^=k>>>15; k=Math.imul(k,2246822519)>>>0; k^=k>>>13; return (k>>>0)/4294967296; };
    const i0=Math.floor((vx0-40)/sp/paso)*paso, i1=Math.ceil((vx1+40)/sp);
    if(m.tt.nieve){ g.fillStyle="rgba(255,255,255,.9)"; const r0=1/Math.min(1.25,z);
      for(let i=i0;i<=i1;i+=paso){ const f=(h(i)*alto+t*(24+((i%5)+5)%5*6))%alto, x=i*sp+h(i+7)*sp+Math.sin(t*.8+i)*12, y=top+f; if(y<vy0||y>vy1||y>alt(x)) continue; const r=(1.7+(((i%3)+3)%3)*.75)*r0; g.fillRect(x,y,r,r); } return; }
    g.strokeStyle="rgba(196,220,245,.66)"; g.lineWidth=1.05/Math.min(1.4,z); g.beginPath();
    for(let i=i0;i<=i1;i+=paso) for(let j=0;j<2;j++){ const f=(h(i)*alto+j*alto/2+t*(310+((i%4)+4)%4*34))%alto, x=i*sp+h(i+7)*sp-f*.08, y=top+f; if(y<vy0-20||y>vy1||y>alt(x)) continue; const ly=Math.min(13/Math.min(1.2,z),alt(x)-y); g.moveTo(x,y); g.lineTo(x-ly*.11,y+ly); } g.stroke();
  }
  // La hierba y la tierra de la cumbre se oscurecen con la franja; el subsuelo conserva su luz
  // v639 (26/11, Humano, captura de las 20:26: «el corte entre el cielo y la franja de árboles y colinas»): el borde de arriba de este velo,
  // alt(x)-130, cae en pleno cielo y empezaba de golpe con su alfa (0,5 de noche, 0,2 al atardecer): una línea más oscura siguiendo la cresta.
  // Ahora se pinta por columnas de ~3 px de lienzo (rectángulos alineados al píxel: sin costuras de antialias entre tiras), cada una con su
  // degradado: transparente en ese borde y su alfa de siempre ~40 px de pantalla más abajo (FUNDE_VELO); de ahí abajo, igual que antes
  // (anclado en minAlt, hasta Y+64). «z» es el zoom de la cámara: con la transformación da los px de lienzo por px de pantalla.
  const FUNDE_VELO=40;
  function veloFranja(g,vx0,vx1,z){
    const m=meteo; if(!m||m.fr==="dia") return; const col=m.fr==="noche"?"12,18,42":"74,40,70", al=m.fr==="noche"?.5:.2, a=Math.max(vx0,B.x0), b=Math.min(vx1,B.x1); if(b<=a) return;
    const y1=Y+64, y72=minAlt+.72*(y1-minAlt), alfa=y=>y<=minAlt?al:y<=y72?al-(al*.1)*(y-minAlt)/(y72-minAlt):y<y1?al*.9*(y1-y)/(y1-y72):0, rgba=v=>`rgba(${col},${Math.max(0,v).toFixed(4)})`;
    const T=g.getTransform(), k=T.a, H=g.canvas.height, dpr=z>0?k/z:(window.devicePixelRatio||1);   // k: px de lienzo por unidad de mundo
    const Fd=Math.max(6,Math.min(110*k,FUNDE_VELO*dpr)), PASO=Math.max(1,Math.round(3*dpr/2)), xd0=Math.max(0,Math.floor(a*k+T.e)), xd1=Math.min(g.canvas.width,Math.ceil(b*k+T.e));
    g.save(); g.setTransform(1,0,0,1,0,0);
    for(let xd=xd0;xd<xd1;xd+=PASO){
      const xw=(xd+PASO/2-T.e)/k, top=(alt(xw)-130)*k+T.f, bot=(alt(xw)+58)*k+T.f; if(bot<=0||top>=H) continue;
      const tw=alt(xw)-130, fw=tw+Fd/k, botW=alt(xw)+58, gr=g.createLinearGradient(0,top,0,bot), u=yw=>Math.max(0,Math.min(1,(yw-tw)/(botW-tw)));
      gr.addColorStop(0,rgba(0)); gr.addColorStop(u(fw),rgba(alfa(fw)));
      if(y72>fw&&y72<botW) gr.addColorStop(u(y72),rgba(alfa(y72)));
      if(y1>fw&&y1<botW) gr.addColorStop(u(y1),rgba(0));
      gr.addColorStop(1,rgba(alfa(botW)));
      g.fillStyle=gr; g.fillRect(xd,Math.round(top),PASO,Math.round(bot)-Math.round(top));
    }
    g.restore();
  }
  return {bordes:B,Y,alt,X0,PUERTA,cajaEntrada:{x:EX-70,y:Y-EH-125,w:EW+102,h:EH+151},navegacion:{x0:X0,m0:PUERTA.m0,m1:PUERTA.m1,y:Y},fondo,tierra,entradaAtras,entradaDelante,delante,clima,veloFranja,leeTiempo,
    info:()=>({losas:losas.size,cola:colaL.size,mapaPx:mapa.width*mapa.height,hechas,enUso})};
}
window.RefugioExterior={crea};
})();
