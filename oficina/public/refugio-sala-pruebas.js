// v604: sala «laboratorio de pruebas». Azulejo verde agua, cámara de ensayo acristalada con un brazo que palpa una placa, tablero de resultados, vitrina de matraces y bancos de medida.
// El tablero solo se mueve con alguien trabajando; con alarma, la cámara y el tablero pasan a rojo.
(function(){
"use strict";
const A=window.RefugioArte; if(!A) return; const {R,B,L,O,P,V,azar,cono,tornillos}=A.kit;
const nDe=s=>Math.max(1,Math.min(4,Math.floor((s.w-96)/118)));
const pasoDe=s=>(s.w-96)/nDe(s);
const puestos=s=>Array.from({length:nDe(s)},(_,i)=>({x:Math.round(s.x+50+pasoDe(s)*i),p:.4}));
const camara=w=>{ const cw=Math.min(136,w*.36); return {x:w*.5-cw/2,y:25,w:cw,h:68}; };
const tablero=w=>{ const m=camara(w), x=m.x+m.w+11; return {x,y:30,w:Math.min(82,Math.max(38,w-x-46)),h:44}; };
const LIQ=["#35c9a8","#e8a93a","#6d8df0","#e0668d"];

function matraz(q,x,y,r,k,lod){
  P(q,"rgba(226,244,238,.62)",[x-1.6,y-r*2.3,x+1.6,y-r*2.3,x+1.6,y-r*1.3,x+r,y,x-r,y,x-1.6,y-r*1.3]);
  P(q,k,[x-r*.62,y-r*.62,x+r*.62,y-r*.62,x+r*.94,y-.4,x-r*.94,y-.4]);
  R(q,"#32423f",x-2.1,y-r*2.4,4.2,1);
  if(lod>=2) L(q,"rgba(255,255,255,.72)",.45,x-r*.42,y-r*.45,x-1,y-r*1.25);
}
function fondo(q,c){
  const {w,H,lod,s,on,est}=c, a=azar(s.id+"p"), alarma=est==="fallo";
  V(q,"#b9d2c9","#8cada5",0,0,w,H);
  // azulejo pequeño con piezas sueltas de otro tono
  const paso=lod>=2?7:lod>=1?14:0;
  if(paso){ for(let i=0;i<(lod>=2?70:18);i++){ const x=Math.floor(a()*w/paso)*paso, y=16+Math.floor(a()*(H-40)/paso)*paso; R(q,["#a6c5bb","#c9ded6","#94b8ae"][i%3],x+.4,y+.4,paso-.8,paso-.8); }
    q.beginPath(); for(let y=16;y<H-22;y+=paso){ q.moveTo(0,y); q.lineTo(w,y); } for(let x=0;x<w;x+=paso){ q.moveTo(x,16); q.lineTo(x,H-22); } q.strokeStyle="rgba(58,90,84,.26)"; q.lineWidth=.45; q.stroke(); }
  // franja alta, zócalo oscuro y línea de seguridad
  R(q,"#274a48",0,0,w,16); R(q,"#d9efe7",0,16,w,1.2); R(q,"#1f3c3b",0,H-22,w,22); R(q,"#35c9a8",0,H-23.4,w,1.4);
  // conducto de gases que recorre la pared
  R(q,"#688a84",0,6,w,5); R(q,"#a8c4bd",0,6.8,w,.9); if(lod>=1) for(let x=18;x<w;x+=52){ R(q,"#3c5855",x,4.6,3,7.8); if(lod>=2){ O(q,"#cfe3dc",x+1.5,5.6,.4); O(q,"#cfe3dc",x+1.5,11.4,.4); } }
  // cámara de ensayo: el hueco acristalado que identifica la sala
  const m=camara(w);
  B(q,"#1c2b2b",m.x-5,m.y-5,m.w+10,m.h+10,2.5,"#0d1616",1.2); V(q,alarma?"#3d1718":on?"#123a38":"#121f20",alarma?"#1f0e10":on?"#0b2424":"#0c1516",m.x,m.y,m.w,m.h);
  q.beginPath(); for(let x=m.x+10;x<m.x+m.w;x+=10){ q.moveTo(x,m.y); q.lineTo(x,m.y+m.h); } for(let y=m.y+10;y<m.y+m.h;y+=10){ q.moveTo(m.x,y); q.lineTo(m.x+m.w,y); } q.strokeStyle=alarma?"rgba(240,90,80,.2)":"rgba(90,230,200,.14)"; q.lineWidth=.5; q.stroke();
  // peana y placa bajo prueba
  const cx=m.x+m.w/2, py=m.y+m.h-13;
  P(q,"#44605d",[cx-34,m.y+m.h,cx+34,m.y+m.h,cx+25,py+4,cx-25,py+4]); B(q,"#27554a",cx-22,py-2,44,6.5,.8,"#0c1f1b",.7);
  if(lod>=1) for(let i=0;i<8;i++) B(q,i%3?"#10181a":"#c7a447",cx-19+i*5,py-3.6,3.6,2,.3);
  if(lod>=2){ q.strokeStyle="#7fd0b3"; q.lineWidth=.3; q.beginPath(); for(let i=0;i<7;i++){ q.moveTo(cx-18+i*6,py+.4); q.lineTo(cx-15+i*6,py+3.4); } q.stroke(); }
  // guía del brazo
  R(q,"#58716d",m.x+8,m.y+6,m.w-16,3); if(lod>=1) for(let x=m.x+10;x<m.x+m.w-8;x+=4) R(q,"#2b3b39",x,m.y+7,1.5,1);
  // cristal, reflejos y marco con pernos
  P(q,"rgba(235,255,250,.08)",[m.x+6,m.y,m.x+34,m.y,m.x+8,m.y+m.h,m.x-0,m.y+m.h]); P(q,"rgba(235,255,250,.05)",[m.x+44,m.y,m.x+52,m.y,m.x+26,m.y+m.h,m.x+18,m.y+m.h]);
  if(lod>=2) for(let x=m.x-2;x<=m.x+m.w+2;x+=Math.max(14,(m.w+4)/8)){ O(q,"#7c9490",x,m.y-2.6,.65); O(q,"#7c9490",x,m.y+m.h+2.6,.65); }
  // tablero de resultados: filas de casillas, sin cifras inventadas
  const t=tablero(w);
  B(q,"#172322",t.x-3,t.y-3,t.w+6,t.h+6,1.6,"#071010",1); R(q,on?"#0c1716":"#0e1313",t.x,t.y,t.w,t.h);
  const cc=lod>=1?5:8, f=Math.floor(t.h/(cc+1)), n=Math.floor(t.w/(cc+1));
  for(let y=0;y<f;y++) for(let x=0;x<n;x++) R(q,on?(alarma&&(x*3+y*5)%7===0?"#7a2626":"#174b3e"):"#192120",t.x+1.5+x*(cc+1),t.y+1.5+y*(cc+1),cc,cc);
  // pantallita de procedimiento, gancho de batas y lámina de un matraz
  if(w>500){ const bx=w-Math.min(112,w*.2); for(let i=0;i<3;i++){ const x=bx+i*17; R(q,"#3b4f4c",x,34,2,3); P(q,["#eef5f0","#d9e8e2","#f4dcc5"][i],[x-5,37,x+7,37,x+9,72,x-7,72]); if(lod>=1){ R(q,"rgba(40,70,64,.32)",x+.4,40,1,30); R(q,"#7f9a94",x-3,52,4,3.4); } } }
  if(lod>=2){ const hx=Math.max(44,m.x-36), hy=26; if(m.x>76){ B(q,"#f0e6c8",hx,hy,24,30,.8,"#3b4f4c",.8); matraz(q,hx+12,hy+20,6.4,"#2f7f73",lod); for(let i=0;i<2;i++) R(q,"#5a6f6b",hx+4,hy+23+i*2.5,16-i*5,.8); } }
}
function trasera(q,c){
  const {w,H,lod,s,on}=c, a=azar(s.id+"v");
  // vitrina alta de matraces a la izquierda
  const vx=38, vw=Math.min(74,w*.2); B(q,"#31504c",vx,H-96,vw,96,1.5,"#0f1e1c",1.2); V(q,on?"#2f6159":"#1d3532",on?"#1d423d":"#142624",vx+3,H-92,vw-6,58);
  for(let f=0;f<3;f++){ const y=H-73+f*19; R(q,"#47635e",vx+3,y,vw-6,1.6); for(let x=vx+8;x<vx+vw-6;x+=lod>=1?9:14) matraz(q,x,y,3.1+a()*1.4,LIQ[Math.floor(a()*4)],lod); }
  R(q,"#27413e",vx+vw/2-.5,H-92,1,58); if(lod>=1){ R(q,"#c9dad4",vx+vw/2-4,H-65,2,6); R(q,"#c9dad4",vx+vw/2+2,H-65,2,6); }
  for(let i=0;i<2;i++){ B(q,"#3e5f5a",vx+3+i*(vw/2-1),H-31,vw/2-5,28,1,"#172825",.8); if(lod>=1) R(q,"#b8cdc7",vx+vw/2-7+i*(vw/2-1)-(i?vw/2-11:0),H-20,5,1.2); }
  // botellas de gas encadenadas a la derecha
  const gx=w-74; if(w>300){ [["#2f7f73",0],["#b9842e",15],["#566b9f",30]].forEach(([k,d])=>{ B(q,k,gx+d,H-54,13,54,5,"#101a18",1); R(q,"#d7e7e1",gx+d+2,H-37,9,5); R(q,"#46524f",gx+d+4,H-59,5,5); O(q,"#c9d6d2",gx+d+6.5,H-61,2); if(lod>=1) R(q,"rgba(255,255,255,.22)",gx+d+2.5,H-50,1.4,44); });
    L(q,"#8b9a96",.8,gx-1,H-34,gx+45,H-34); if(lod>=2) for(let x=gx;x<gx+45;x+=2.4) O(q,"#a4b3ae",x,H-34,.5); }
  // centrífuga sobre carrito
  const cfx=vx+vw+10; if(w>400){ B(q,"#566f6a",cfx,H-26,34,26,1,"#16211f"); O(q,"#1a2625",cfx+7,H-2,2); O(q,"#1a2625",cfx+27,H-2,2); B(q,"#dfeae5",cfx+2,H-42,30,16,3,"#2e3f3c"); O(q,"#2e3f3c",cfx+17,H-34,6); O(q,"#92aaa4",cfx+17,H-34,4.4); }
}
function mesa(q,c){
  const {H,lod,s}=c, T=H-27;
  puestos(s).forEach((p,i)=>{
    const x=p.x-s.x, dx=x+8, dw=Math.min(104,pasoDe(s)-20);
    // taburete de laboratorio
    B(q,"#26403d",x-13,T+11,20,3.4,1.6,"#0b1514"); R(q,"#8ea3a0",x-4,T+14,1.8,12); L(q,"#8ea3a0",1,x-10,H-1,x+4,H-1); q.strokeStyle="#6b8480"; q.lineWidth=.7; q.beginPath(); q.ellipse(x-3,H-11,6,1.4,0,0,7); q.stroke();
    // tablero negro de resina y baldosa bajo el banco
    B(q,"#2c3c3a",dx+2,H-22,3,22,.5,"#0b1212"); B(q,"#2c3c3a",dx+dw-30,H-22,3,22,.5,"#0b1212");
    B(q,"#171f20",dx,T,dw,4.5,.8,"#050808"); R(q,"#4b5c5b",dx,T,dw,.8);
    B(q,"#d5e2dc",dx+dw-26,T+4.5,23,22.5,.6,"#25312f",.8); R(q,"#8fa39d",dx+dw-16,T+10,4,1); R(q,"#25312f",dx+dw-25,T+15.5,21,.6);
    // osciloscopio
    B(q,"#3d4e4b",dx+5,T-27,36,27,1.5,"#111a18",1); R(q,"#0c1715",dx+8,T-24,22,15);
    for(let k=0;k<3;k++) O(q,["#d8c49a","#9ab","#d8c49a"][k],dx+36,T-22+k*7,1.6); if(lod>=2) for(let k=0;k<5;k++) R(q,"#1a2523",dx+9+k*4.4,T-6,3,2);
    // matraces y gradilla de tubos de ensayo
    matraz(q,dx+50,T,5.2,LIQ[(i+1)%4],lod);
    const gx=dx+58; if(dw>84){ R(q,"#7d5a3b",gx,T-8,24,1.6); R(q,"#7d5a3b",gx,T-1.6,24,1.6); for(let t=0;t<6;t++){ const k=LIQ[(t+i)%4]; B(q,"rgba(225,240,235,.7)",gx+1.4+t*3.8,T-15,2.6,14,1); R(q,k,gx+1.7+t*3.8,T-9-(t%3)*1.4,2,7+(t%3)*1.4); } }
    // microscopio en el extremo de cada segundo puesto
    if(i%2===0&&dw>94){ const mx=dx+dw-9; B(q,"#2e4441",mx-6,T-2.4,12,2.4,.6); L(q,"#3f5a56",2.4,mx+3,T-3,mx-1,T-20); L(q,"#d6dfda",1.8,mx-1,T-20,mx-5,T-26); R(q,"#79908c",mx-5,T-9,9,1.1); }
    // libreta con hojas y bolígrafo
    if(lod>=1){ R(q,"#efe9d8",dx+6,T-1.5,17,1.5); if(lod>=2) L(q,"#c2562f",.5,dx+9,T-2.2,dx+20,T-3); }
    if(lod>=3){ for(let k=0;k<4;k++) R(q,"#6a7d79",dx+dw-23,T+7+k*1.1,10,.3); O(q,"#d7e7e1",dx+1.5,T+2.2,.5); O(q,"#d7e7e1",dx+dw-1.5,T+2.2,.5); }
  });
}
function primer(q,c){
  const {w,lod,s,on}=c;
  // regleta colgante con enchufes y cables que bajan a cada banco
  R(q,"#223b39",0,1,w,3); if(lod>=1) for(let x=10;x<w;x+=32) B(q,"#d0ddd8",x,1.6,5,1.9,.4);
  puestos(s).forEach((p,i)=>{ const x=p.x-s.x+18; q.strokeStyle=["#c2562f","#2f7f73","#b9842e"][i%3]; q.lineWidth=.9; q.beginPath(); q.moveTo(x,4); q.quadraticCurveTo(x+17,19,x+34,4); q.stroke(); B(q,"#233432",x+14,10,6,3,.8); O(q,on?"#7dffcf":"#3a4a47",x+17,11.5,.7);
    // v624: la lamparita de cada banco, de donde sale su luz
    if(!c.sinLamparas){ L(q,"#223b39",.7,x+30,4,x+30,12); P(q,"#2f4f4b",[x+22,18,x+38,18,x+34,12,x+26,12]); R(q,"#1d302e",x+22,17.4,16,.9); O(q,on?"#eafff6":"#5b6b67",x+30,18.4,1.7); } });
  // v624: la regleta de luz sobre la cámara del centro, de donde sale su luz (antes salía del aire)
  if(!c.sinLamparas){ const a=camara(w).w*.28, cx=w*.5; L(q,"#223b39",.7,cx-a+5,4,cx-a+5,12); L(q,"#223b39",.7,cx+a-5,4,cx+a-5,12); B(q,"#223b39",cx-a,12,2*a,4,1); R(q,on?"#dffff3":"#4b5e5a",cx-a+2,15.2,2*a-4,1); }
  if(lod>=2) for(let x=4;x<w;x+=64){ L(q,"#415b57",.6,x,4,x+5,10); }
}
function luz(q,c){ const {H,s,w}=c, m=camara(w); cono(q,w*.5,16,H,m.w*.28,m.w*.8,"190,255,230",.17); puestos(s).forEach(p=>cono(q,p.x-s.x+48,18,H,8,46,"226,250,240",.13)); }

A.registra("pruebas",{
  tono:{techo:"#223a38",lado:"#7fa39b",lado2:"#6e938b",suelo:"#b8c6bd",junta:18,linea:"rgba(46,76,70,.36)",puerta:"#3d6a63",marco:"#17302d"},
  puestos,
  capas:[{id:"fondo",p:1,pinta:fondo},{id:"trasera",p:.78,pinta:trasera},{id:"luz",p:.6,luz:true,pinta:luz},{id:"mesa",p:.41,pinta:mesa},{id:"primer",p:-.08,pinta:primer}],
  vivas:{
    fondo(g,c){
      const {s,t,mov,run,lod,est}=c, al=est==="fallo", apag=est==="cerrado"; g.save(); g.translate(s.x,s.y);
      const m=camara(s.w), tb=tablero(s.w), cx=m.x+m.w/2, py=m.y+m.h-16;
      // el brazo recorre la placa y baja a tocarla: es la máquina, va siempre salvo cerrada
      const fa=apag?.3:(Math.sin(t*.8)+1)/2, ax=cx-20+fa*40, baja=apag?0:Math.max(0,Math.sin(t*2.6))*5;
      B(g,"#92aaa4",ax-5,m.y+5.5,10,4.2,.8,"#2e403d",.6); R(g,"#c8d8d3",ax-.9,m.y+9,1.8,py-m.y-14+baja); B(g,"#d7a33b",ax-2.2,py-6+baja,4.4,4,.5);
      if(!apag&&baja>4.4){ O(g,al?"#ff7a5a":"#7dffcf",ax,py-1,1.5); }
      if(!apag){ const k=al?"rgba(255,70,60,.5)":"rgba(125,255,207,.3)", y=m.y+10+((t*14)%(m.h-16)); R(g,k,m.x+1,y,m.w-2,.8); O(g,al?(Math.sin(t*8)>0?"#ff5a4a":"#6b1d1d"):"#5cf2b2",m.x+m.w-5,m.y+5,1.2); }
      // casillas: la columna activa avanza solo si hay trabajo real
      if(run||al){ const cc=c.lod>=1?5:8, n=Math.floor(tb.w/(cc+1)), f=Math.floor(tb.h/(cc+1)), col=Math.floor(t*2.2)%n; for(let y=0;y<f;y++) R(g,al?"#ff5a4a":(col*3+y*5)%7?"#46e0a8":"#e8a93a",tb.x+1.5+col*(cc+1),tb.y+1.5+y*(cc+1),cc,cc); }
      g.restore();
    },
    mesa(g,c){
      const {s,t,run,lod,H,est}=c, T=H-27, al=est==="fallo", on=est!=="cerrado"; g.save(); g.translate(s.x,s.y);
      puestos(s).forEach((p,i)=>{
        const dx=p.x-s.x+8, sx=dx+8, sy=T-24;
        R(g,al?"#2c1012":run?"#08291f":"#0c1715",sx,sy,22,15);
        if(on&&(run||al)){ g.strokeStyle=al?"#ff6a55":"#5cf2b2"; g.lineWidth=.7; g.beginPath(); const pasos=lod>=2?22:11, d=22/pasos; for(let k=0;k<=pasos;k++){ const u=al?(k%5<1?-5:1.5):Math.sin(k*d*.6+t*4+i)*4; k?g.lineTo(sx+k*d,sy+7.5+u):g.moveTo(sx,sy+7.5+u); } g.stroke(); }
        // burbujas del matraz
        if(on&&c.mov&&lod>=1) for(let b=0;b<2;b++){ const f=(t*.7+b*.5+i*.3)%1; O(g,"rgba(240,255,250,.8)",dx+50+Math.sin(f*7+b)*1.5,T-1.5-f*3.2,.55); }
        O(g,on?(al?"#ff5a4a":Math.sin(t*2+i)>-.2?"#5cf27a":"#1f5c3b"):"#26302e",dx+36,T-3,.8);
      });
      g.restore();
    }
  }
});
})();
