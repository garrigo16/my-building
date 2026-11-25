// v606: los personajes del Refugio. Cada IA tiene silueta propia; cada persona se genera de forma estable a partir de su nombre (y solo de eso).
// Se dibujan por articulaciones, en una pose por fotograma, y se guardan en caché por personaje, gesto, fotograma y escala: al acercarse se redibujan nítidos.
// El gesto lo decide el ESTADO: solo teclea quien trabaja; avisada, despertando o «espera a X» esperan de pie mirando el reloj.
(function(){
"use strict";
const TAU=Math.PI*2, TINTA="#1b1512";
const hashN=s=>{ let h=2166136261; for(const c of String(s)){ h^=c.charCodeAt(0); h=Math.imul(h,16777619); } return h>>>0; };
const azar=s=>{ let a=hashN(s); return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t^=t+Math.imul(t^(t>>>7),61|t); return ((t^(t>>>14))>>>0)/4294967296; }; };
const de=(r,l)=>l[Math.floor(r()*l.length)];

/* ---------- el reparto ---------- */
const IAS={
  Claude:{L:15,bw:16,bh:19,hr:7,piel:"#f1c9a2",pelo:"#7a4522",top:"#c9672c",top2:"#8f431a",luz:"#f0a868",pan:"#4b3a30",zap:"#2a1d16",torso:"ruana",peinado:"mono",acc:["broche"],boca:"sonrisa"},
  Cursor:{L:24,bw:9,bh:22,hr:5.5,piel:"#d9a57c",pelo:"#123f3b",top:"#0f766e",top2:"#0a4f4a",luz:"#2fd6c3",pan:"#17302e",zap:"#0d1716",torso:"gabardina",peinado:"capucha",acc:["visor"],boca:"neutra"},
  Coo:{L:9,bw:13,bh:12,hr:9.2,piel:"#f6d7bd",pelo:"#2c1d4d",top:"#7c3aed",top2:"#4f239e",luz:"#b18cff",pan:"#2d2350",zap:"#f0ecfa",torso:"plumas",peinado:"cascos",acc:[],boca:"sonrisa"},
  Grok:{L:15,bw:22,bh:19,hr:6.4,piel:"#c98f66",pelo:"#241c1e",top:"#8e2458",top2:"#5a1538",luz:"#d9538f",pan:"#26202a",zap:"#120e10",torso:"americana",peinado:"plano",acc:["barba"],boca:"neutra"},
  Charla:{L:17,bw:12,bh:17,hr:6.3,piel:"#a9704c",pelo:"#3a1f28",top:"#d9483b",top2:"#8f2a22",luz:"#f58a6e",pan:"#3b2b3a",zap:"#7a2432",torso:"vestido",peinado:"nube",acc:["aros","fular"],boca:"abierta"},
  Gus:{L:13,bw:17,bh:20,hr:6.2,piel:"#e3b48c",pelo:"#8d8778",top:"#55803f",top2:"#365428",luz:"#92b86f",pan:"#4a4234",zap:"#2b2118",torso:"chaleco",peinado:"gorra",acc:["bigote","cinturon"],boca:"neutra"}
};
const PIELES=["#f7dcc4","#efc6a0","#e0ad84","#c98f66","#a9704c","#83533a","#5e3b2a"];
const PELOS=["#1f1a1a","#3a2a20","#5b3a22","#8a5a2b","#b98a4a","#8d8778","#d7d2c8","#6d2f22"];
const ROPAS=[["#2f6f9f","#1d4a6c"],["#b4552d","#7a3519"],["#3f7d6a","#285245"],["#a2844a","#6e5a30"],["#7a4f8a","#51335e"],["#c9a227","#8a6f18"],["#4a5568","#2d3442"],["#b03a4e","#772634"],["#e6dfd0","#a89f8c"],["#2c3e50","#1a2633"]];
const PANTS=["#2e3440","#3b4a5e","#4a3f35","#5b5140","#28303a","#6b5a48"];
const ZAPS=["#1d1815","#5a3a22","#e8e2d6","#7a2d2d","#2d3c52"];
const CUERPOS=[{L:14,bw:11,bh:15,hr:6},{L:17,bw:11,bh:17,hr:6},{L:20,bw:10,bh:19,hr:5.6},{L:14,bw:17,bh:18,hr:6.6},{L:16,bw:14,bh:18,hr:6.4},{L:12,bw:13,bh:15,hr:7},{L:18,bw:15,bh:20,hr:6.2}];
const PEINADOS=["corto","melena","coleta","afro","rapado","flequillo","trenza","mono","rizos","calva"];
const TORSOS=["sudadera","camisa","jersey","rayas","peto","vestido","chaqueta"];
const ACCS=["gafas","redondas","aros","barba","bigote","gorro","bufanda","diadema","mochila","pecas"];
const cache=new Map();
function figura(ia){
  let F=cache.get(ia); if(F) return F;
  if(IAS[ia]) F={id:ia,...IAS[ia],sem:hashN(ia),ia:true};
  else {
    const r=azar("persona:"+ia), c=de(r,CUERPOS), ropa=de(r,ROPAS), acc=[], n=Math.floor(r()*3);
    for(let i=0;i<n;i++){ const a=de(r,ACCS); if(!acc.includes(a)) acc.push(a); }
    const peinado=de(r,PEINADOS);
    if(acc.includes("gorro")&&(peinado==="afro"||peinado==="mono")) acc.splice(acc.indexOf("gorro"),1);
    F={id:ia,...c,piel:de(r,PIELES),pelo:de(r,PELOS),top:ropa[0],top2:ropa[1],luz:"rgba(255,255,255,.28)",pan:de(r,PANTS),zap:de(r,ZAPS),torso:de(r,TORSOS),peinado,acc,boca:r()<.5?"sonrisa":"neutra",sem:hashN(ia),ia:false};
    if(ia==="Humano"){ F.top="#f97316"; F.top2="#b4500e"; F.torso="sudadera"; }
  }
  cache.set(ia,F); return F;
}

/* ---------- qué gesto toca (lo manda el estado) ---------- */
const FRAMES={anda:8,quieto:4,teclea:6,sentado:2,cafe:16,charla:8,reloj:12,ascensor:2,camilla:2,saludo:6};
const VEL={anda:1,quieto:.1,teclea:.62,sentado:.05,cafe:.055,charla:.24,reloj:.09,ascensor:.05,camilla:.05,saludo:.4};
const ESPERAN=new Set(["espera","avisada","arranca","sinsenal"]);
function gestoDe(pose,o,F){
  o=o||{};
  if(pose==="walk") return "anda";
  if(pose==="wave") return "saludo";
  if(pose==="sit") return o.est==="trabaja"?"teclea":"sentado";
  if(pose==="bench"){ if(o.est==="camilla") return "camilla"; return o.est==="libre"&&F&&F.sem%2===0?"cafe":"sentado"; }
  if(o.enAsc) return "ascensor";
  if(o.habla) return "charla";
  if(ESPERAN.has(o.est)) return "reloj";
  if(o.est==="libre"&&F&&F.sem%3===0) return "cafe";
  return "quieto";
}

/* ---------- articulaciones ---------- */
function ik(ax,ay,bx,by,l1,l2,s){
  const dx=bx-ax, dy=by-ay, d=Math.max(.01,Math.min(Math.hypot(dx,dy),l1+l2-.01)), n=Math.hypot(dx,dy)||1, a=(l1*l1-l2*l2+d*d)/(2*d), h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const px=ax+a*dx/n, py=ay+a*dy/n; return [px+s*h*dy/n,py-s*h*dx/n];
}
function pose(F,ges,f){
  const t=f*TAU, L=F.L, sent=ges==="teclea"||ges==="sentado"||ges==="camilla"||(ges==="cafe"&&F.sem%2===0);
  const P={sent,lean:0,hx:0,hy:sent?-(L*.55+6):-L,cab:[0,0],mira:0,boca:F.boca,ojos:"abiertos",reloj:false,taza:null};
  const pie=F.bw*.5+5, sh=()=>[P.hx+Math.sin(P.lean)*F.bh*.86,P.hy-Math.cos(P.lean)*F.bh*.86];
  if(ges==="anda"){
    const sw=Math.sin(t), zz=L*.56;
    P.hy=-L+Math.abs(Math.cos(t))*1.3-.6; P.lean=.05+Math.sin(t*2)*.018; P.balanceo=Math.sin(t)*.035;
    P.pB=[-1.4-sw*zz,-Math.max(0,-Math.cos(t))*3.2]; P.pF=[1.4+sw*zz,-Math.max(0,Math.cos(t))*3.2];
    const [sx,sy]=sh(); P.mB=[sx-1+sw*6,sy+F.bh*.68]; P.mF=[sx+1-sw*6,sy+F.bh*.68]; P.cab=[.5,Math.cos(t*2)*.3];
  } else if(sent){
    P.pB=[pie-3,-1.2]; P.pF=[pie,-1.2]; P.lean=ges==="teclea"?.1:ges==="camilla"?-.16:.03;
    const [sx,sy]=sh();
    if(ges==="teclea"){ const a=Math.sin(t*2)*1.1, b=Math.sin(t*2+2)*1.1; P.mB=[sx+F.bw*.5+6,sy+7+b]; P.mF=[sx+F.bw*.5+9,sy+7+a]; P.mira=.2; P.cab=[.8,.5+Math.sin(t)*.2]; P.dedos=true; }
    else if(ges==="cafe"){ const u=sorbo(f); P.mB=[sx+5,sy+F.bh*.7]; P.mF=[sx+5+u*2,sy+9-u*10]; P.taza=true; P.boca=u>.82?"bebe":"sonrisa"; P.cab=[0,-u*.6]; P.lean=.03-u*.05; }
    else if(ges==="camilla"){ P.mB=[sx+4,sy+F.bh*.75]; P.mF=[sx+6,sy+F.bh*.72]; P.ojos="cerrados"; P.boca="dormida"; P.cab=[-.8,1.1]; P.venda=true; }
    else { P.mB=[sx+5,sy+F.bh*.72]; P.mF=[sx+7,sy+F.bh*.7]; P.cab=[0,Math.sin(t)*.2]; }
  } else {
    const resp=Math.sin(t)*.35; P.hy=-L+resp*.3; P.pB=[-2.6,0]; P.pF=[2.8,0];
    const [sx,sy]=sh(); P.mB=[sx-2,sy+F.bh*.66]; P.mF=[sx+2,sy+F.bh*.66]; P.cab=[0,resp*.3];
    if(ges==="charla"){ const a=Math.sin(t), b=Math.sin(t*2); P.mF=[sx+8+a*2,sy+5-b*3.2]; P.mB=[sx-1,sy+F.bh*.5]; P.cab=[.5+a*.3,b*.4]; P.boca=Math.floor(f*8)%2?"abierta":"sonrisa"; P.mira=.1; P.lean=.03+a*.02; }
    else if(ges==="reloj"){ const u=f<.62?Math.min(1,f/.1):Math.max(0,1-(f-.62)/.1); P.mF=[sx+6+u*2,sy+F.bh*.62-u*(F.bh*.42)]; P.mB=[sx-3+u*7,sy+F.bh*.62-u*(F.bh*.2)]; P.reloj=u>.5; P.mira=u*.6; P.cab=[u*.5,u*1.2]; P.boca=u>.5?"preocupada":"neutra"; P.pF=[2.8,-(f>.72&&Math.sin(t*5)>0?1.1:0)]; }
    else if(ges==="cafe"){ const u=sorbo(f); P.mB=[sx-2,sy+F.bh*.66]; P.mF=[sx+5+u*1.5,sy+9-u*10]; P.taza=true; P.boca=u>.82?"bebe":"sonrisa"; P.cab=[0,-u*.6]; P.lean=-u*.05; }
    else if(ges==="ascensor"){ P.mB=[sx+3,sy+F.bh*.62]; P.mF=[sx+4.5,sy+F.bh*.6]; P.mira=-.5; P.cab=[0,-.5]; }
    else if(ges==="saludo"){ P.mF=[sx+6,sy-7-Math.sin(t)*2.5]; P.boca="abierta"; }
  }
  return P;
}
const sorbo=f=>{ const a=f<.45?0:f<.55?(f-.45)/.1:f<.75?1:f<.85?1-(f-.75)/.1:0; return a*a*(3-2*a); };

/* ---------- primitivas ---------- */
const ln=(q,c,w,...p)=>{ q.strokeStyle=c; q.lineWidth=w; q.lineCap="round"; q.lineJoin="round"; q.beginPath(); q.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.stroke(); };
const circ=(q,c,x,y,r)=>{ q.fillStyle=c; q.beginPath(); q.arc(x,y,r,0,TAU); q.fill(); };
const elip=(q,c,x,y,a,b,rot=0)=>{ q.fillStyle=c; q.beginPath(); q.ellipse(x,y,a,b,rot,0,TAU); q.fill(); };
const pol=(q,c,p,tinta)=>{ q.beginPath(); q.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.closePath(); q.fillStyle=c; q.fill(); if(tinta){ q.strokeStyle=TINTA; q.lineWidth=.9; q.lineJoin="round"; q.stroke(); } };
const rr=(q,c,x,y,w,h,r,tinta)=>{ q.beginPath(); q.roundRect(x,y,w,h,r); q.fillStyle=c; q.fill(); if(tinta){ q.strokeStyle=TINTA; q.lineWidth=.9; q.stroke(); } };
const miembro=(q,c,w,a,b,d)=>{ ln(q,TINTA,w+1.5,a[0],a[1],b[0],b[1],d[0],d[1]); ln(q,c,w,a[0],a[1],b[0],b[1],d[0],d[1]); };

/* ---------- piernas y brazos ---------- */
function pierna(q,F,P,lado,lod){
  const hip=[P.hx+lado*1.6,P.hy], ft=lado<0?P.pB:P.pF, d=Math.hypot(ft[0]-hip[0],ft[1]-hip[1]), l=Math.max(F.L*.5,d*.51), rod=P.sent?[ft[0]-(lado<0?.4:0),hip[1]+.6]:ik(hip[0],hip[1],ft[0],ft[1],l,l,1), col=lado<0?oscurece(F.pan,.82):F.pan, ancho=F.bw>15?4.2:F.bw<10?2.9:3.5;
  miembro(q,col,ancho,hip,rod,[ft[0],ft[1]-1.4]);
  rr(q,F.zap,ft[0]-2.3,ft[1]-2.5,7,2.6,[1.2,1.8,.7,.7],true);
  if(lod>=2) ln(q,"rgba(255,255,255,.3)",.5,ft[0]-1.6,ft[1]-.5,ft[0]+4,ft[1]-.5);
}
function brazo(q,F,P,lado,lod){
  const hom=hombro(F,P,lado), m=lado<0?P.mB:P.mF, l=Math.max(Math.hypot(m[0]-hom[0],m[1]-hom[1])*.53,F.bh*.3), cd=ik(hom[0],hom[1],m[0],m[1],l,l,-1), col=lado<0?F.top2:mangaDe(F);
  miembro(q,col,F.bw>15?3.6:2.9,hom,cd,m);
  if(P.reloj&&lado>0){ const k=.76, wx=cd[0]+(m[0]-cd[0])*k, wy=cd[1]+(m[1]-cd[1])*k; circ(q,TINTA,wx,wy,1.7); circ(q,"#e7e3d4",wx,wy,1.15); if(lod>=2) ln(q,TINTA,.35,wx,wy,wx+.6,wy-.6); }
  circ(q,TINTA,m[0],m[1],2.15); circ(q,F.piel,m[0],m[1],1.55);
  if(lod>=2&&P.dedos){ const b=Math.sin(m[1]*5)*.2; for(let i=0;i<3;i++) ln(q,F.piel,.55,m[0]+.4+i*.7,m[1]+.4,m[0]+1+i*.8,m[1]+1.7+b); }
  else if(lod>=3) ln(q,oscurece(F.piel,.72),.3,m[0]-.3,m[1]+.2,m[0]+.9,m[1]-.4);
}
const hombro=(F,P,lado)=>{ const x=P.hx+Math.sin(P.lean)*F.bh*.84, y=P.hy-Math.cos(P.lean)*F.bh*.84; return [x+lado*(F.bw*.32),y+1.2]; };
const mangaDe=F=>F.torso==="ruana"?F.top:F.torso==="chaleco"?"#d9c9a5":F.torso==="vestido"?F.piel:F.top;
function oscurece(c,f){
  if(c[0]!=="#") return c; const n=parseInt(c.slice(1),16), v=k=>Math.round(((n>>k)&255)*f); return `rgb(${v(16)},${v(8)},${v(0)})`;
}

/* ---------- torsos: cada uno cambia la silueta ---------- */
function torso(q,F,P,lod){
  const b=F.bw/2, h=F.bh, c=F.top, c2=F.top2;
  q.save(); q.translate(P.hx,P.hy); q.rotate(P.lean);
  switch(F.torso){
    case "ruana":
      pol(q,c,[-b+2,-h,b-2,-h,b+4.5,1.5,b+1,4,-b-1,4,-b-4.5,1.5],true);
      pol(q,c2,[-b-3.4,-1,b+3.4,-1,b+1,4,-b-1,4]);
      if(lod>=1) for(let i=-b-1;i<b+1;i+=3) ln(q,"#f3d7a8",.65,i,1.4,i+1.5,-.2,i+3,1.4);
      ln(q,c2,.8,1,-h+1,2,2);
      if(lod>=2){ ln(q,F.luz,.55,-b+3,-h+3,-b-.2,-3); for(let i=-b;i<b;i+=2.3) ln(q,"#f3d7a8",.45,i,4,i-.2,5.5); }
      break;
    case "gabardina":
      pol(q,c,[-b,-h,b,-h,b+1.8,9,-b-1.8,9],true);
      pol(q,c2,[.2,-h,b,-h,b+1.8,9,2.2,9]);
      ln(q,F.luz,.8,1.7,-h+1,2.4,8.7);
      rr(q,c2,-b-.8,-5.6,F.bw+1.6,2.2,.5); if(lod>=1) rr(q,"#d9e4df",-.8,-5.8,2.4,2.6,.4);
      if(lod>=2){ for(let y=-h+4;y<7;y+=4.4) circ(q,"#a8e8dd",3.8,y,.42); ln(q,c2,.55,-b+1.4,0,-b+3.3,3); }
      break;
    case "plumas":
      rr(q,c,-b-1.2,-h-.6,F.bw+2.4,h+2.6,6,true);
      for(let i=1;i<4;i++){ const y=-h+i*(h/4); ln(q,c2,.8,-b-.6,y,b+.6,y); if(lod>=2) ln(q,F.luz,.45,-b+.4,y-1.2,b-1,y-1.2); }
      ln(q,"#efe7ff",.7,.8,-h,.8,1.4);
      break;
    case "americana":
      pol(q,c,[-b,-h+.5,b,-h+.5,b-2,2,-b+2,2],true);
      pol(q,"#f6e6ee",[-2.4,-h+.5,3,-h+.5,.5,-h+8]);
      pol(q,"#d9b84c",[-.3,-h+1.5,1.2,-h+1.5,1.3,-h+9,.4,-h+11,-.5,-h+9]);
      ln(q,c2,1.1,-2.8,-h+.8,.3,-h+8.6,.3,1.6); ln(q,c2,.8,3.2,-h+.8,.8,-h+8.2);
      if(lod>=1) circ(q,"#f3d27a",3.8,-h+11.5,.45);
      if(lod>=2){ rr(q,"#f6e6ee",b-5.4,-h+5,3.2,1.2,.3); ln(q,F.luz,.45,-b+1.2,-h+2,-b+2.4,0); }
      break;
    case "vestido":
      pol(q,c,[-b+1.4,-h,b-1.4,-h,b-.4,-h*.42,b+4.4,6,-b-4.4,6,-b+.4,-h*.42],true);
      ln(q,c2,1.3,-b+.8,-h*.42,b-.8,-h*.42);
      if(lod>=1){ ln(q,c2,.65,-2.5,-h*.3,-4.4,5.5); ln(q,c2,.65,2.5,-h*.3,4.4,5.5); }
      if(lod>=2) for(let i=-3;i<=3;i+=2) circ(q,"#ffe7c9",i*1.3,1.8+Math.abs(i)*.3,.4);
      break;
    case "chaleco":
      rr(q,"#d9c9a5",-b,-h,F.bw,h+2,2.6,true);
      pol(q,c,[-b,-h,-.8,-h,1.6,-h+8,1.6,2,-b,2],true); pol(q,c,[b,-h,3.2,-h,2.2,-h+8,2.2,2,b,2],true);
      rr(q,c2,-b+1.2,-h+9,5,4.8,.6); rr(q,c2,b-5.6,-h+9,4.4,4.8,.6);
      if(F.acc.includes("cinturon")){ rr(q,"#6b4a2a",-b-.5,-2,F.bw+1,2.4,.5,true); rr(q,"#d0a54a",.4,-2.3,2.6,3,.4); if(lod>=2){ rr(q,"#a9aeb3",-b+1,-1,1.5,5,.3); rr(q,"#c2502c",-b+3.3,-.6,1.2,4,.3); } }
      break;
    case "rayas":
      rr(q,c,-b,-h,F.bw,h+2,3,true); q.save(); q.beginPath(); q.roundRect(-b,-h,F.bw,h+2,3); q.clip(); for(let y=-h+2;y<3;y+=3.2) ln(q,"#f4efe4",1,-b,y,b,y); q.restore();
      break;
    case "peto":
      rr(q,"#e9e2d3",-b,-h,F.bw,h+2,3,true); rr(q,c,-b+2,-h+5,F.bw-4,h-3,1.5,true); ln(q,c,1.3,-b+2.4,-h+5,-b+3,-h); ln(q,c,1.3,b-2.4,-h+5,b-3,-h);
      if(lod>=2){ circ(q,"#ece3c7",-b+3.2,-h+6,.42); circ(q,"#ece3c7",b-3.2,-h+6,.42); rr(q,c2,-2.3,-h+9,4.6,3.4,.5); }
      break;
    case "camisa":
      rr(q,c,-b,-h,F.bw,h+2,2.2,true); pol(q,"#f7f3ea",[-2.6,-h,2.8,-h,.2,-h+4]); ln(q,c2,.6,.2,-h+4,.2,1.6);
      if(lod>=2) for(let y=-h+6;y<1;y+=3.4) circ(q,"#f7f3ea",.9,y,.33);
      break;
    case "jersey":
      rr(q,c,-b,-h,F.bw,h+2,3.4,true); rr(q,c2,-b+.6,-1,F.bw-1.2,2.2,.8); rr(q,c2,-2.7,-h-.5,5.4,2,.8);
      if(lod>=2) for(let i=-b+1.5;i<b;i+=1.5) ln(q,oscurece(c,.8),.3,i,-.7,i,.9);
      break;
    case "chaqueta":
      rr(q,c2,-b,-h,F.bw,h+3,2,true); rr(q,"#ece6d8",-1.8,-h+.5,3.6,h+1,.6); pol(q,c,[-b,-h,-1.8,-h,-1,3,-b,3]); pol(q,c,[b,-h,1.8,-h,1,3,b,3]);
      if(lod>=2) ln(q,"#d8d3c7",.4,1.5,-h+3,1.5,2.5);
      break;
    default: /* sudadera */
      rr(q,c,-b,-h,F.bw,h+2.4,3.6,true); q.beginPath(); q.arc(0,-h,3.8,.15,Math.PI-.15); q.strokeStyle=c2; q.lineWidth=1.6; q.stroke();
      rr(q,c2,-b+2.2,-5,F.bw-4.4,4,1);
      if(lod>=2){ ln(q,"#f3efe5",.4,-1.1,-h+2.7,-1.3,-h+6.6); ln(q,"#f3efe5",.4,1.1,-h+2.7,1.3,-h+6.6); }
  }
  if(F.acc.includes("broche")&&lod>=1){ for(let i=0;i<6;i++){ const a=i*Math.PI/3; ln(q,"#f7dfa6",.55,2.2,-h+3.8,2.2+Math.cos(a)*1.7,-h+3.8+Math.sin(a)*1.7); } circ(q,"#fff4d7",2.2,-h+3.8,.65); }
  if(F.acc.includes("bufanda")){ rr(q,"#c43c3c",-b+.2,-h-1,F.bw-.4,3,1.3,true); pol(q,"#c43c3c",[-b+1.5,-h+1.5,-b+5,-h+1.5,-b+4.2,-h+8,-b+.8,-h+8],true); }
  if(F.acc.includes("mochila")){ rr(q,"#5e6f52",-b-4.3,-h+2.2,4.8,h-5,2,true); if(lod>=2) ln(q,"#2b3226",.4,-b-3.8,-h+7,-b-.2,-h+7); }
  q.restore();
}

/* ---------- la cabeza: pelo, rasgos y expresión ---------- */
function cabeza(q,F,P,lod,parp){
  const top=[P.hx+Math.sin(P.lean)*F.bh,P.hy-Math.cos(P.lean)*F.bh], r=F.hr, cx=top[0]+1+P.cab[0], cy=top[1]-r+1.8+P.cab[1], co=F.pelo;
  // cuello
  ln(q,TINTA,3.8,top[0]-.4,top[1]+1,cx-.3,cy+r*.6); ln(q,oscurece(F.piel,.88),2.8,top[0]-.4,top[1]+1,cx-.3,cy+r*.6);
  q.save(); q.translate(cx,cy); q.rotate(P.mira*.14);
  peloDetras(q,F,r,co,lod);
  circ(q,TINTA,0,0,r+.75); circ(q,F.piel,0,0,r);
  if(lod>=1){ q.save(); q.beginPath(); q.arc(0,0,r,0,TAU); q.clip(); elip(q,"rgba(70,28,12,.12)",-r*.75,r*.42,r*.9,r*.8); q.restore(); }
  if(F.peinado!=="capucha"&&F.peinado!=="cascos"&&F.peinado!=="afro"){ circ(q,TINTA,-r*.42,.7,1.4); circ(q,oscurece(F.piel,.9),-r*.42,.7,.95); }
  if(F.acc.includes("barba")) barba(q,F,P,r,lod);
  cara(q,F,P,r,lod,parp);
  peloDelante(q,F,r,co,lod);
  accesorios(q,F,P,r,lod);
  q.restore();
}
function peloDetras(q,F,r,c,lod){
  switch(F.peinado){
    case "melena": rr(q,c,-r-1.5,-r*.25,r*1.3,r*1.65,2.2,true); break;
    case "coleta": { const y=-r*.25; elip(q,TINTA,-r-2.3,y+3,2.8,4.9,.3); elip(q,c,-r-2.3,y+3,2.1,4.2,.3); rr(q,"#d9483b",-r-.8,y-.6,1.4,2,.3); break; }
    case "trenza": for(let i=0;i<4;i++){ circ(q,TINTA,-r-.4-i*.2,i*2.6+1,2.1); circ(q,c,-r-.4-i*.2,i*2.6+1,1.55); } break;
    case "afro": circ(q,TINTA,-.8,-1,r+4.1); circ(q,c,-.8,-1,r+3.5); if(lod>=2) for(let i=0;i<14;i++){ const a=i*1.9; circ(q,oscurece(c,1.3),-.8+Math.cos(a)*(r+1.5),-1+Math.sin(a)*(r+1.5),.45); } break;
    case "nube": { const pts=[[-r-1.5,-1.5],[-r+1,-r],[1,-r-2],[r*.8,-r*.8],[-r-.5,r*.55],[-2,r*.15]]; for(const p of pts) circ(q,TINTA,p[0],p[1],3.9); for(const p of pts) circ(q,c,p[0],p[1],3.3); break; }
    case "capucha": pol(q,F.top2,[-r-2,r*.9,r+1.6,r*.8,r+.8,-r*.55,1.8,-r-8.4,-r-1.4,-r*.2],true); break;
  }
}
function peloDelante(q,F,r,c,lod){
  const arco=(a0,a1,ex=0)=>{ q.beginPath(); q.arc(0,0,r+ex,a0,a1); q.closePath(); q.fillStyle=c; q.fill(); };
  switch(F.peinado){
    case "mono": arco(Math.PI*.98,Math.PI*1.94,.2); circ(q,TINTA,-2.2,-r-2.2,3.6); circ(q,c,-2.2,-r-2.2,2.9); if(lod>=2){ ln(q,oscurece(c,1.35),.45,-3.7,-r-2.4,-1,-r-3.2); ln(q,"#e6c774",.65,-4,-r-.6,-.1,-r-3.7); } break;
    case "capucha": pol(q,F.top,[-r-1.6,.5,-r*.2,-r-.2,r*.85,-r*.7,r+.7,-.5,r*.3,-r*.42,-r*.55,-.8,-r*.65,r+.3,-r-1.8,r*.7],true); if(lod>=2) ln(q,F.luz,.5,-r*.25,-r+.4,r*.68,-r*.56); break;
    case "cascos": arco(Math.PI*.98,Math.PI*1.72,.2); pol(q,c,[-r*.5,-r*.82,r*.72,-r*.72,r*.34,-r*.28,r*.02,-r*.5,-r*.36,-r*.2]); ln(q,"#e9e3f8",1.8,-r-.3,-1,-r*.45,-r-.6,r*.45,-r-.6,r+.2,-1); rr(q,"#e9e3f8",-r-2.4,-3.2,4,7,1.5,true); circ(q,"#a98dfa",-r-.4,.3,1); ln(q,"#e9e3f8",.8,r*.1,-r-.7,r*.45,-r-3.2); circ(q,"#f7c948",r*.48,-r-3.5,1.05); break;
    case "plano": rr(q,c,-r-.6,-r-2.4,r*2+1.2,5.6,1); if(lod>=2) for(let i=-r;i<r;i+=2) ln(q,oscurece(c,1.6),.3,i,-r-2,i,-r+1.6); break;
    case "nube": arco(Math.PI*1.05,Math.PI*1.9,.15); break;
    case "gorra": arco(Math.PI*1,Math.PI*2,.5); pol(q,F.top2,[-r-.6,-1.4,r+.6,-1.4,r+4.6,.3,r+.5,.8,-r-.6,.5],true); if(lod>=2) ln(q,"rgba(255,255,255,.28)",.5,-r+1.2,-r*.55,r-1,-r*.55); break;
    case "corto": arco(Math.PI*.96,Math.PI*1.84,.2); pol(q,c,[r*.62,-r*.75,r*.95,-r*.2,r*.28,-r*.5]); break;
    case "melena": arco(Math.PI*.93,Math.PI*1.82,.3); break;
    case "coleta": arco(Math.PI,Math.PI*1.86,.2); break;
    case "trenza": arco(Math.PI,Math.PI*1.88,.2); break;
    case "afro": arco(Math.PI*1.1,Math.PI*1.86,.5); break;
    case "rapado": q.globalAlpha=.55; arco(Math.PI,Math.PI*1.9,.1); q.globalAlpha=1; break;
    case "flequillo": arco(Math.PI*.98,Math.PI*1.95,.2); pol(q,c,[-r*.2,-r,r+.3,-r*.4,r*.75,-r*.12,r*.3,-r*.42,-r*.1,-r*.25]); break;
    case "rizos": for(let i=0;i<7;i++){ const a=Math.PI*(1+i/6*.92), px=Math.cos(a)*r, py=Math.sin(a)*r; circ(q,TINTA,px,py,2.2); circ(q,c,px,py,1.7); } break;
    case "calva": if(lod>=2) ln(q,"rgba(255,255,255,.4)",.7,-r*.15,-r*.65,r*.4,-r*.52); ln(q,c,1.2,-r+.1,-1,-r+.6,-3); break;
  }
}
function cara(q,F,P,r,lod,parp){
  const ojoX=r*.5, ojoY=-r*.1, ojo2=r*.02, sinOjos=P.ojos==="cerrados"||parp, visor=F.acc.includes("visor");
  if(lod>=2&&F.boca!=="neutra"){ elip(q,"rgba(226,92,76,.22)",r*.62,r*.34,r*.2,r*.13); elip(q,"rgba(226,92,76,.16)",-r*.08,r*.34,r*.16,r*.11); }
  if(visor){ rr(q,"#0c2a28",-r*.1,ojoY-1.45,r*1.06,2.8,1); if(lod>=1){ circ(q,sinOjos?"#165c54":"#71ffec",ojoX,ojoY,.62); circ(q,sinOjos?"#165c54":"#71ffec",ojo2+.9,ojoY,.55); } }
  else if(sinOjos){ ln(q,TINTA,.7,ojoX-1,ojoY,ojoX+1,ojoY+.1); if(lod>=1) ln(q,TINTA,.65,ojo2-.8,ojoY,ojo2+.8,ojoY+.1); }
  else if(lod===0){ circ(q,TINTA,ojoX,ojoY,.95); }
  else if(lod===1){ circ(q,TINTA,ojoX,ojoY,.85); circ(q,TINTA,ojo2,ojoY,.72); }
  else {
    const my=(P.reloj?.4:P.mira<0?-.36:0), rx=.2;
    elip(q,"#fffaf1",ojoX,ojoY,1.24,1.42); elip(q,"#fffaf1",ojo2,ojoY,1.02,1.28);
    circ(q,TINTA,ojoX+rx,ojoY+my,.74); circ(q,TINTA,ojo2+rx,ojoY+my,.64);
    circ(q,"#fff",ojoX+rx+.28,ojoY+my-.3,.22);
    if(lod>=3){ ln(q,TINTA,.32,ojoX-1,ojoY-1.28,ojoX+.3,ojoY-1.56,ojoX+1.15,ojoY-1.05); ln(q,TINTA,.28,ojo2-.8,ojoY-1.15,ojo2+.25,ojoY-1.42,ojo2+.85,ojoY-.98); }
  }
  if(lod>=1&&!visor){ const ceja=P.boca==="preocupada"?-.34:0, c=oscurece(F.pelo,.8); ln(q,c,.62,ojoX-1.1,ojoY-2.2+ceja,ojoX+1.15,ojoY-2.3-ceja); ln(q,c,.56,ojo2-.9,ojoY-2.1-ceja,ojo2+.9,ojoY-2.25+ceja); }
  if(lod>=2) ln(q,oscurece(F.piel,.72),.6,r*.76,r*.02,r*.97,r*.3,r*.69,r*.34);
  if(lod>=1) boca(q,F,P,r,lod);
  if(lod>=2&&F.acc.includes("pecas")) for(const [a,b] of [[.48,.3],[.65,.25],[.08,.32],[.25,.28]]) circ(q,"rgba(116,62,35,.55)",r*a,r*b,.22);
}
function boca(q,F,P,r,lod){
  const x=r*.42, y=r*.56, c="#5b2d24";
  switch(P.boca){
    case "abierta": elip(q,TINTA,x,y,1.45,1.05); if(lod>=2){ elip(q,"#b6403d",x,y+.28,1,.58); rr(q,"#fff",x-.75,y-.72,1.5,.4,.1); } break;
    case "sonrisa": q.strokeStyle=c; q.lineWidth=.62; q.lineCap="round"; q.beginPath(); q.arc(x,y-.75,1.45,.25,Math.PI-.25); q.stroke(); break;
    case "preocupada": q.strokeStyle=c; q.lineWidth=.62; q.lineCap="round"; q.beginPath(); q.arc(x,y+1.25,1.2,Math.PI+.42,-.42); q.stroke(); break;
    case "dormida": elip(q,c,x,y,.58,.45); break;
    case "bebe": break;
    default: ln(q,c,.6,x-.9,y+.05,x+.95,y-.05);
  }
}
function barba(q,F,P,r,lod){
  const peso=F.id==="Grok"?1.25:1; q.beginPath(); q.moveTo(-r*.5,r*.12); q.lineTo(-r*.1,r*.34); q.quadraticCurveTo(r*.42,r*.2,r*.92,r*.34); q.lineTo(r+.3,r*.42); q.quadraticCurveTo(r*.9,r*peso+1.1,r*.1,r*peso+.5); q.quadraticCurveTo(-r*.55,r*.8,-r*.5,r*.12); q.fillStyle=F.pelo; q.fill(); q.strokeStyle=TINTA; q.lineWidth=.75; q.stroke();
  elip(q,F.piel,r*.42,r*.56,r*.34,r*.17);
  if(lod>=2) for(let i=0;i<6;i++) ln(q,oscurece(F.pelo,1.5),.25,r*(i*.14),r*.82,r*(i*.14)+.25,r*.82+1);
}
function accesorios(q,F,P,r,lod){
  for(const a of F.acc) switch(a){
    case "bigote": ln(q,F.pelo==="#d7d2c8"?"#bcb6a8":F.pelo,1.45,r*.1,r*.43,r*.42,r*.34,r*.84,r*.48); break;
    case "gafas": if(lod>=1){ q.strokeStyle=TINTA; q.lineWidth=.55; q.strokeRect(r*.2,-r*.34,r*.56,r*.46); q.strokeRect(-r*.36,-r*.34,r*.46,r*.46); ln(q,TINTA,.45,r*.1,-r*.12,r*.2,-r*.12); ln(q,TINTA,.45,-r*.36,-r*.12,-r*.75,-r*.2); } break;
    case "redondas": if(lod>=1){ q.strokeStyle="#7a5a1f"; q.lineWidth=.55; q.beginPath(); q.arc(r*.5,-r*.1,r*.3,0,TAU); q.moveTo(r*.3,-r*.1); q.arc(r*.04,-r*.1,r*.26,0,TAU); q.stroke(); } break;
    case "aros": { q.strokeStyle="#e7be4e"; q.lineWidth=.7; q.beginPath(); q.arc(-r*.42,r*.5,1.2,0,TAU); q.stroke(); break; }
    case "gorro": rr(q,"#c7534a",-r-.5,-r-2,r*2+1,r*.95,[r,r,1,1],true); rr(q,"#e6dfd0",-r-.8,-r*.45,r*2+1.6,1.6,.6); circ(q,"#e6dfd0",0,-r-2.3,1.5); break;
    case "diadema": ln(q,"#e7734f",1,-r*.8,-r*.5,0,-r-.2,r*.75,-r*.55); break;
    case "fular": { const v=Math.sin(F.sem+(P.lean*40))*1.2; pol(q,"#f2c230",[-r*.7,r*.74,r*.7,r*.74,r*.4,r+1.8,-r*.7,r+1.8],true); pol(q,"#f2c230",[-r*.7,r+.4,-r-5,r+2+v,-r-6.5,r+6+v,-r-1.8,r+4.2],true); if(lod>=2) ln(q,"#c58e16",.45,-r*.5,r+1,r*.25,r+1); break; }
  }
}
function props(q,F,P,lod,lleva,fr){
  if(P.taza){ const [x,y]=P.mF; rr(q,"#f2ece0",x+.4,y-3.4,4,4.4,.8,true); if(lod>=1) rr(q,"#4a2f20",x+.9,y-3.2,3,.8,.2); q.strokeStyle=TINTA; q.lineWidth=.7; q.beginPath(); q.arc(x+4.8,y-1.3,1.15,-1.2,1.2); q.stroke(); if(lod>=2){ const s=Math.sin(fr*TAU)*.7; ln(q,"rgba(255,255,255,.5)",.45,x+1.6,y-4.2,x+1.2+s,y-5.8,x+2+s,y-7.4); } }
  if(lleva){ const [x,y]=P.mF; pol(q,"#d99b24",[x-1,y-4.4,x+3,y-4.4,x+4,y-3.2,x+11.4,y-3.2,x+11.4,y+6,x-1,y+6],true); rr(q,"#f2c230",x-.7,y-2,12,7.8,.5); if(lod>=1) rr(q,"#fffaf0",x+1.2,y-3.5,8.2,1.5,.2); if(lod>=2){ ln(q,"#b98516",.4,x+1,y+.5,x+8,y+.5); ln(q,"#b98516",.4,x+1,y+2.3,x+6,y+2.3); rr(q,"#c2402f",x+8.4,y+3.2,2,1.2,.2); } circ(q,TINTA,x,y,2.1); circ(q,F.piel,x,y,1.5); }
  if(P.venda&&lod>=1){ q.save(); q.translate(P.hx+Math.sin(P.lean)*F.bh+1+P.cab[0],P.hy-Math.cos(P.lean)*F.bh-F.hr+1.8+P.cab[1]); ln(q,"#f2eee4",1.8,-F.hr*.9,-F.hr*.45,F.hr*.9,-F.hr*.55); if(lod>=2) ln(q,"#b63d3d",.5,F.hr*.3,-F.hr*.64,F.hr*.52,-F.hr*.42); q.restore(); }
}

/* ---------- dibujo de un fotograma ---------- */
function compone(q,F,ges,fr,lod,parp,lleva){
  const P=pose(F,ges,fr);
  if(lleva){ const s=hombro(F,P,1); P.mF=[s[0]+4,s[1]+F.bh*.42]; }
  q.save(); if(P.balanceo){ q.translate(0,P.hy); q.rotate(P.balanceo); q.translate(0,-P.hy); }
  brazo(q,F,P,-1,lod); pierna(q,F,P,-1,lod); pierna(q,F,P,1,lod);
  torso(q,F,P,lod); cabeza(q,F,P,lod,parp);
  if(lleva) props(q,F,P,lod,true,fr);
  brazo(q,F,P,1,lod); props(q,F,P,lod,false,fr);
  q.restore();
}

/* ---------- caché por pose y nivel de zoom ---------- */
const ESCALAS=[1,1.5,2,3,4,6], CX=36, CY=78, CW=72, CH=86;
const sprites=new Map(); let bytes=0, nuevas=0, tVent=0, aciertos=0, fallos=0;
const tope=()=>(innerWidth<=860?20:56)*1048576;
const escalaDe=m=>{ const e=Math.hypot(m.a,m.b); for(const s of ESCALAS) if(e<=s*1.04) return s; return ESCALAS[ESCALAS.length-1]; };
const lodDe=s=>s<1.5?0:s<2?1:s<4?2:3;
function sprite(F,ges,n,escala,parp,lleva){
  const lod=lodDe(escala), k=`${F.id}|${ges}|${n}|${escala}|${parp&&lod>=1?1:0}|${lleva?1:0}`; let sp=sprites.get(k);
  if(sp){ sprites.delete(k); sprites.set(k,sp); aciertos++; return sp; }
  const ahora=performance.now(); if(ahora-tVent>16){ tVent=ahora; nuevas=0; }
  if(nuevas>=2){ for(const o of ESCALAS){ const alt=sprites.get(`${F.id}|${ges}|${n}|${o}|0|${lleva?1:0}`); if(alt) return alt; } }
  nuevas++; fallos++;
  const c=document.createElement("canvas"); c.width=Math.ceil(CW*escala); c.height=Math.ceil(CH*escala);
  const q=c.getContext("2d"); q.scale(escala,escala); q.translate(CX,CY); compone(q,F,ges,n/FRAMES[ges],lod,parp,lleva);
  sp={c,b:c.width*c.height*4}; sprites.set(k,sp); bytes+=sp.b;
  for(const [kv,v] of sprites){ if(bytes<=tope()) break; if(kv===k) continue; sprites.delete(kv); bytes-=v.b; }
  return sp;
}
const parpadea=F=>((performance.now()/1000+F.sem%17)%3.9)<.13;
function pinta(g,ia,x,y,dir,pose_,ph,lleva,o){
  const F=figura(ia), ges=gestoDe(pose_,o,F), N=FRAMES[ges], rel=(ph||0)*VEL[ges]/TAU+(ges==="anda"?0:(F.sem%97)/97), n=((Math.floor(rel*N)%N)+N)%N;
  g.save(); g.translate(x,y);
  g.fillStyle="rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(ges==="teclea"||ges==="sentado"?2:0,0,F.bw*.75+1,2.6,0,0,TAU); g.fill();
  g.scale(dir||1,1);
  const e=escalaDe(g.getTransform()), sp=sprite(F,ges,n,e,parpadea(F),!!lleva&&ges!=="teclea");
  g.drawImage(sp.c,-CX,-CY,CW,CH);
  g.restore();
}
const alto=(ia,sent)=>{ const F=figura(ia); return (sent?F.L*.55+6:F.L)+F.bh+F.hr*2+(F.peinado==="capucha"?8:F.peinado==="afro"?4:F.peinado==="mono"||F.peinado==="nube"?3:0)+2; };
window.RefugioPersonajes={pinta,figura,gestoDe,alto,lodDe,info:()=>({sprites:sprites.size,mb:+(bytes/1048576).toFixed(1),aciertos,fallos})};
})();
