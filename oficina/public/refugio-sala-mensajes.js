// v603: centro de mensajes (tipo «correo»). Pared agua clara, muro de casilleros, tubos neumáticos bermellón, cinta clasificadora y puestos de reparto.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const M=32, ROJO="#c8452c", ROJOL="#ec7a58", ROJOO="#6d2214", CREMA="#f3ecd9", TINTA="#23343a";
const nP=s=>Math.max(1,Math.min(3,Math.floor((s.w-90)/150)));
const puestos=s=>{ const n=nP(s), paso=(s.w-2*M-14)/n; return Array.from({length:n},(_,i)=>({x:Math.round(s.x+M+22+paso*i+Math.max(0,paso-98)/2),p:.42})); };
const cinta=w=>({x:M+2,w:w-2*M-4,y:0});
const SOB=["#f3ecd9","#e9c9a0","#bfe0d4","#f2b9a6","#d7d2ea"];

function fondo(q,c){
  const {w,H,lod,on}=c;
  V(q,on?"#a9cdc3":"#62807a",on?"#8db6ac":"#4d6863",0,0,w,H);
  // azulejo pequeño en la franja baja y filete
  R(q,on?"#d9e6dc":"#8b9d96",0,H-30,w,30); if(lod>=1){ q.beginPath(); for(let y=H-30;y<H;y+=5){ q.moveTo(0,y); q.lineTo(w,y); } for(let x=0;x<w;x+=10){ q.moveTo(x,H-30); q.lineTo(x,H); } q.strokeStyle="rgba(50,80,76,.3)"; q.lineWidth=.4; q.stroke(); }
  R(q,TINTA,0,H-31,w,1.4); R(q,TINTA,0,0,w,5); R(q,"#eaf3ee",0,5,w,.8);
  // tubos neumáticos que recorren la pared y bajan a las estaciones
  const tubo=(pts,g=4.6)=>{ for(const [k,a] of [[ROJOO,g+1.4],[ROJO,g],[ROJOL,1.2]]){ q.strokeStyle=k; q.lineWidth=a; q.lineJoin="round"; q.lineCap="round"; q.beginPath(); pts.forEach((p,i)=>i?q.lineTo(p[0],p[1]):q.moveTo(p[0],p[1])); q.stroke(); } };
  tubo([[0,15],[w,15]]); tubo([[0,25],[w*.3,25],[w*.3+7,32],[w*.3+7,44]],3.4);
  const n=Math.max(2,Math.round(w/120));
  for(let i=0;i<n;i++){ const x=w*(i+.5)/n; if(lod>=1){ R(q,"#3a4a4e",x-3,12,6,6); if(lod>=2) O(q,"#c9d5d0",x,15,.8); } }
}
function casilla(q,x,y,cw,ch,a,lod){
  B(q,"#6c4a30",x,y,cw,ch,.5,"#2a1a10",.6); R(q,"#2f1f14",x+1.2,y+1.2,cw-2.4,ch-2.4);
  const t=a();
  if(t<.68){ const nS=1+Math.floor(a()*3); for(let k=0;k<nS;k++){ const h=3+a()*2.4; B(q,SOB[Math.floor(a()*5)],x+1.8+k*.6,y+ch-1.6-h-k*1.3,cw-3.6-k*.8,h,.3,"rgba(40,25,15,.6)",.3); if(lod>=2&&k===nS-1) R(q,ROJO,x+cw-5.6,y+ch-1.6-h-k*1.3+.5,1.4,1); } }
  else if(t<.84) B(q,"#b98c58",x+2,y+2.6,cw-4,ch-4.2,.4,"#3c2810",.4);
  if(lod>=1){ R(q,CREMA,x+cw/2-2.6,y+ch-1.5,5.2,1.1); }
  if(lod>=3) R(q,TINTA,x+cw/2-1.8,y+ch-1.2,3.6,.4);
}
function trasera(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"m"), mw=Math.min(w-2*M-12,w>640?w*.5:w*.62), mx=(w-mw)/2, my=36, cw=lod>=1?14:20, ch=11, nx=Math.floor(mw/cw), ny=6;
  // muro de casilleros de madera
  B(q,"#3f2a1a",mx-3,my-3,nx*cw+6,ny*ch+7,1,"#1b100a",1);
  R(q,"#8a6340",mx-4,my-4,nx*cw+8,2);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) casilla(q,mx+i*cw,my+j*ch,cw,ch,a,lod);
  if(!on){ R(q,"rgba(70,80,82,.94)",mx-2,my-1,nx*cw+4,ny*ch+3); for(let y=my+2;y<my+ny*ch;y+=3.4) R(q,"rgba(20,28,30,.55)",mx-2,y,nx*cw+4,.8); }
  // a un lado, estación de tubo con compuerta; al otro, paquetes y báscula
  const ex=mx-34; if(ex>=M-4){
    B(q,"#d6dcd3",ex,44,24,48,2,TINTA,1); O(q,TINTA,ex+12,58,8.5); O(q,"#88a79f",ex+12,58,6.6); R(q,ROJO,ex+6,74,12,3); O(q,ROJOL,ex+12,84,2);
    if(lod>=2){ tornillos(q,ex,44,24,48,"#54646a"); q.strokeStyle="rgba(255,255,255,.55)"; q.lineWidth=.6; q.beginPath(); q.arc(ex+12,58,4.6,3.6,5); q.stroke(); }
    L(q,ROJOO,5.6,ex+12,18,ex+12,44); L(q,ROJO,4.2,ex+12,18,ex+12,44); L(q,ROJOL,1,ex+10.6,18,ex+10.6,44);
  }
  const px=mx+nx*cw+8;
  if(w-M-px>=26){
    [[0,0,24,16,"#b98c58"],[3,-14,18,14,"#cfa873"],[6,-25,12,11,"#a87c4c"]].forEach(([d,y,bw,bh,k])=>{ B(q,k,px+d,H-34+y,bw,bh,.6,"#3c2810",.6); R(q,"#e9dcc0",px+d+bw/2-1,H-34+y,2,bh); if(lod>=1) R(q,CREMA,px+d+2,H-34+y+2.4,6,3.6); });
  }
  // saca de correo junto al zócalo
  if(mx>62){ P(q,"#9c8a66",[M+2,H,M+6,H-26,M+22,H-30,M+28,H-22,M+30,H]); L(q,"#5c4e36",1,M+8,H-25,M+22,H-27); if(lod>=1) R(q,ROJO,M+12,H-16,10,6); }
}
function luz(q,c){ const {w,H}=c, n=Math.max(1,Math.round(w/190)); for(let i=0;i<n;i++) cono(q,w*(i+.5)/n,6,H,18,84,"255,244,214",.17); }
function banda(q,c){
  const {w,H,lod}=c, b=cinta(w), y=H-52;
  // cinta clasificadora: pasa por detrás de los puestos y se apoya en la pared
  R(q,"#2d3a3e",b.x,y,b.w,5); R(q,"#55676c",b.x,y,b.w,1); R(q,"#1a2326",b.x,y+5,b.w,1.6);
  O(q,"#55676c",b.x,y+2.6,2.8); O(q,"#55676c",b.x+b.w,y+2.6,2.8);
  const paso=Math.max(50,b.w/Math.max(2,Math.round(b.w/90)));
  for(let x=b.x+8;x<b.x+b.w;x+=paso){ R(q,"#3c4a4e",x,y+6,2.4,H-y-6-18); R(q,"#2a3538",x-3,H-20,8,1.6); }
  if(lod>=2) for(let x=b.x;x<b.x+b.w;x+=5) R(q,"#3f4f54",x,y+2,1,2);
}
function mesa(q,c){
  const {H,lod,s,on}=c, T=H-27;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+8, dw=82;
    // silla giratoria de color y mesa de reparto
    B(q,"#23343a",x-15,T-10,4,22,1.6,"#0d1416"); B(q,ROJO,x-15,T+11,23,4,1.6,ROJOO); R(q,"#17201f",x-5,T+15,2.6,10); L(q,"#17201f",1.6,x-13,H-1,x+5,H-1);
    B(q,"#e8dcc0",dx,T,dw,5,1,"#3c2d1c"); R(q,"#f8f0dd",dx,T,dw,1.1); B(q,"#7ea59b",dx+dw-26,T+5,22,22,1,"#2d4440"); if(lod>=1){ R(q,"#a9c7bd",dx+dw-22,T+11,14,.9); R(q,"#a9c7bd",dx+dw-22,T+18,14,.9); }
    R(q,"#3c2d1c",dx+3,T+5,3,22);
    // terminal, bandejas de entrada y salida, sello y báscula pequeña
    L(q,"#6b7b78",1.6,dx+22,T,dx+22,T-7); B(q,"#1e2b2f",dx+4,T-31,38,24,1.7,"#081012",1);
    B(q,"#3a4a4e",dx+12,T-2.8,22,2.2,.5);
    [0,1].forEach(n=>{ const X=dx+46+n*16; R(q,"#5c6d6a",X,T-1.4,14,1.4); for(let k=0;k<2+n;k++) R(q,SOB[(k+i+n)%5],X+1,T-2.4-k*1.1,12,1); });
    if(lod>=1){ B(q,"#6d2214",dx+77,T-6,3,4,.5); O(q,"#c9a24d",dx+78.5,T-7,1.5); }
    if(lod>=2){ for(let k=0;k<9;k++) R(q,"#6d7c78",dx+13+k*2.2,T-2.5,1.5,.5); }
    if(lod>=3){ L(q,"#20282a",.4,dx+22,T-7,dx+32,T); }
  });
}
function primer(q,c){
  const {w,lod}=c;
  // tubo neumático grande por delante, con codos y abrazaderas
  V(q,ROJOL,ROJOO,0,2,w,8); R(q,"rgba(255,235,220,.35)",0,3.2,w,1);
  for(let x=44;x<w;x+=112){ R(q,"#1d2a2e",x,.6,4.4,11); if(lod>=2){ O(q,"#a9bdb7",x+2.2,2.2,.6); O(q,"#a9bdb7",x+2.2,10,.6); } }
}
function cintaViva(g,c){
const {s,H,t,run,fallo,est,lod}=c, b=cinta(s.w), y=s.y+H-52, x0=s.x+b.x; if(est==="cerrado"||lod<1) return;
      // sobres por la cinta; con alarma la cinta se para y uno queda marcado
      const n=Math.max(3,Math.floor(b.w/56)), v=fallo?0:run?.09:.025;
      for(let i=0;i<n;i++){ const f=(t*v+i/n)%1, X=x0+4+f*(b.w-22), k=SOB[i%5]; B(g,k,X,y-5.6,15,5.8,.5,"rgba(30,35,35,.75)",.4); if(lod>=1){ g.strokeStyle="rgba(80,70,55,.6)"; g.lineWidth=.4; g.beginPath(); g.moveTo(X,y-5.6); g.lineTo(X+7.5,y-2.6); g.lineTo(X+15,y-5.6); g.stroke(); } if(fallo&&i===1) R(g,"#ff5a4d",X+11.6,y-5,2.4,1.8); }
    }
function pilotos(g,c){
      const {s,t,run,fallo,est,lod}=c; if(est==="cerrado"||lod<1) return;
      // chispa de llegada en casillas sueltas
      const mw=Math.min(s.w-2*M-12,s.w>640?s.w*.5:s.w*.62), mx=s.x+(s.w-mw)/2, cw=c.lod>=1?14:20, nx=Math.floor(mw/cw);
      if(run) for(let i=0;i<3;i++){ const f=Math.floor(t*.8+i*3), cx=(f*17+i*5)%nx, cy=(f*7+i)%6; g.fillStyle=`rgba(255,240,180,${(.4+.3*Math.sin(t*6+i)).toFixed(3)})`; g.fillRect(mx+cx*cw+1.2,36+s.y+cy*11+1.2,cw-2.4,8.6); }
      // piloto de la estación de tubo
      const ex=(s.w-mw)/2-34; if(ex>=M-4) O(g,fallo?(Math.floor(t*3)%2?"#ff5a4d":"#6b1f1a"):run?"#5eead4":"#3f6f66",s.x+ex+12,s.y+50,1.4);
    }
A.registra("correo",{
  tono:{techo:"#2c3f42",lado:"#7fa89e",lado2:"#6f978e",suelo:"#c7b896",junta:20,linea:"rgba(55,50,35,.26)",puerta:"#c8452c",marco:"#23343a"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.8,pinta:(q,c)=>{ trasera(q,c); banda(q,c); }},{id:"luz",p:.64,luz:true,pinta:luz},{id:"mesa",p:.44,pinta:mesa},{id:"primer",p:-.1,pinta:primer}],
  vivas:{
    trasera(g,c){ cintaViva(g,c); pilotos(g,c); },
    mesa(g,c){
      const {s,H,t,run,fallo,est,lod}=c, T=H-27;
      puestos(s).forEach((p,i)=>{
        const X=s.x+p.x-s.x+12, Y=s.y+T-29;
        R(g,est==="cerrado"?"#101719":fallo?"#3a1414":"#0f2a2c",X,Y,34,20); if(est==="cerrado"||lod<1) return;
        if(fallo){ R(g,"#ff6a5c",X+3,Y+3,28,2); return; }
        const n=lod>=2?5:3; for(let l=0;l<n;l++){ const v=run?Math.floor(t*1.4+l):l; R(g,l===(run?Math.floor(t*1.4)%n:-1)?"#5eead4":"#3f8c80",X+2,Y+2+l*(16/n),(14+(v*7+i*3)%17),1.1); }
      });
    },
    primer(g,c){
      const {s,t,run,est,lod}=c; if(est==="cerrado"||!run||lod<1) return;
      // cápsula que viaja por el tubo solo mientras hay trabajo
      const f=(t*.2)%1, x=s.x-20+f*(s.w+40); B(g,"#f4d78f",x-7,s.y+3.4,14,5.6,2.4,"#6b4a18",.6); R(g,"#8a6a2c",x-1,s.y+3.4,2,5.6);
    }
  }
});
})();
