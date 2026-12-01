// v593b: el Refugio vivo se mueve y se siente como la demo v2. Cámara, gestos, bucle, personajes, andares, ascensor y salas son los de v2;
// lo único adaptado es la entrada: las salas, su orden y su geometría salen del corte real (pintaTorreBase) y la gente, de «lectura()».
// REGLA: todo lo que hace un personaje sale de «lectura()», que solo mira campos reales del estado:
//   trabaja   h.trabajan sin «arrancando» (o h.enMarcha) · arranca  h.trabajan con «arrancando», o h.despertando + h.despertar
//   avisada   h.avisados · sinsenal  h.sinSenal · espera  h.esperaA.de · falta  h.espera (silla vacía: no se pinta su cuerpo)
//   libre     monitor «libre» · camilla  monitor «frenado»/«caido»
// Solo se teclea con «trabaja». Una IA libre tiene vida de libre (pasea, café, charla, ascensor), pero nunca entra en la sala de un tema
// ni se sienta a una mesa de trabajo. Máquinas, luces y tubos se mueven siempre. Si este fichero falla, queda la vista clásica.
(function(){
"use strict";
if(window.refugioVivo) return;
const cajaT=document.querySelector(".torre-caja"), torre=document.getElementById("torre"), cab=document.querySelector(".torre-cab");
if(!cajaT||!torre||!cab) return;
const CLAVE="oficina-refugio-clasico";
const lee=()=>{ try{ return localStorage.getItem(CLAVE)==="1"; }catch(e){ return false; } };
const apunta=v=>{ try{ localStorage.setItem(CLAVE,v?"1":"0"); }catch(e){} };

/* ---------- paleta del subsuelo: roca, cobre, verdín y hueso ---------- */
const C={tinta:"#171314",roca:"#2c2421",roca2:"#1d1817",veta:"#4b3a32",cobre:"#b4693a",cobreL:"#e09a63",verdin:"#5fa08c",verdinO:"#35594f",hueso:"#eadfcb",hierro:"#3d3838",hierroL:"#6a6360",madera:"#6d4a33",maderaL:"#94694a"};
const ESTADOS={
  humano:{c:"#fb923c",c2:"#c2410c",luz:["#ffd0b2","#c8794f"]},
  trabaja:{c:"#4ade80",c2:"#15803d",luz:["#ffe9b0","#c9a566"]},
  persona:{c:"#facc15",c2:"#a16207",luz:["#b3e6d6","#4a8a79"]},
  cerrado:{c:"#a8a29e",c2:"#57534e",luz:["#8d8779","#4e4a41"]},
  apagada:{c:"#facc15",c2:"#a16207",luz:["#8d8779","#4e4a41"]},   // v723: hay gente pero nadie trabaja: luz baja
  fallo:{c:"#f87171",c2:"#b91c1c",luz:["#d98080","#6e2f2f"]},
  fija:{c:"#a8a29e",c2:"#57534e",luz:["#f0dfba","#b99c70"]}
};
const FIG={
  Claude:{c:"#d97706",c2:"#92500a",piel:"#f1c9a2",pelo:"#6b3f1d",L:15,bw:15,bh:17,hr:7,dib:"Claude"},
  Cursor:{c:"#0f766e",c2:"#0a4f4a",piel:"#d9a57c",pelo:"#20302e",L:22,bw:9,bh:20,hr:5.6,dib:"Cursor"},
  Coo:{c:"#7c3aed",c2:"#4f239e",piel:"#f6d7bd",pelo:"#2c1d4d",L:9,bw:11,bh:11,hr:9,dib:"Coo"},
  Grok:{c:"#c0397b",c2:"#7f2150",piel:"#c98f66",pelo:"#2b2224",L:15,bw:20,bh:18,hr:6.4,dib:"Grok"},
  Charla:{c:"#d9483b",c2:"#8f2a22",piel:"#a9704c",pelo:"#3a1f28",L:17,bw:12,bh:17,hr:6.3,dib:"Grok"},
  Gus:{c:"#55803f",c2:"#365428",piel:"#e3b48c",pelo:"#2b2a20",L:17,bw:13,bh:18,hr:6,dib:"Otro"},
  Humano:{c:"#f97316",c2:"#b4500e",piel:"#eebd95",pelo:"#3a2a20",L:16,bw:13,bh:18,hr:6.8,dib:"Otro"}
};
const figOtra={c:"#7d6f62",c2:"#514840",piel:"#e3b48c",pelo:"#2b2a20",L:15,bw:14,bh:16,hr:6.5,dib:"Otro"};
const figDe=ia=>FIG[ia]||figOtra;
const rnd=(a,b)=>a+Math.random()*(b-a), clampN=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- estilos, dentro de su propio bloque ---------- */
const st=document.createElement("style"); st.id="refugio-vivo-css"; st.textContent=`
#rv{display:none;background:${C.roca2};color:${C.hueso}}
.torre-caja.rv-on #rv{display:block}
body.tv #rv{display:none!important}
body:not(.tv) .torre-caja.rv-on{position:relative;overflow:hidden}
body:not(.tv) .torre-caja.rv-on::after{display:none}
body:not(.tv) .torre-caja.rv-on #torre{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;visibility:hidden;pointer-events:none}
body:not(.tv) .torre-caja.rv-on #torre *{animation:none!important;transition:none!important}
body:not(.tv) .torre-caja.rv-on #maqueta-btn{display:none}
/* v659 (26/11, Humano: «todo oculto, no quiero nada visible, no quiero ruido visual, quiero mi puto refugio nada más»): por defecto, en
   el PC, SOLO el Refugio, a toda la ventana. Lo demás (cabecera, Te toca, reuniones, Trabajando, Esperando, coord-*, Mi trabajo, cifras,
   Entre IAs, Tus temas, «Update en cocina», contadores y la barra del Refugio) queda oculto tras UN icono
   pequeño abajo a la izquierda (#rv-ver), que lo despliega; se recuerda en este navegador. Lo urgente de PROD (v635) solo pone un punto
   naranja en ese icono. No toca las vistas del móvil (html.mv) ni el modo TV. */
body.rv-solo{overflow:hidden}
/* v668: el «N te tocan» de abajo sigue a la vista (v659 lo había escondido sin que nadie lo pidiera), por encima de los zoom del Refugio, no encima */
body.rv-solo #pc-tocan{bottom:86px}
body.rv-solo header,body.rv-solo .saltar,body.rv-solo .pie-atajos,body.rv-solo main>*:not(#det-torre),body.rv-solo #movil-nav,body.rv-solo #reu-aviso,body.rv-solo #det-torre>summary,body.rv-solo .torre-cab,body.rv-solo .rv-barra{display:none!important}
body.rv-solo:not(.tv) main #det-torre{display:block!important}
body.rv-solo .torre-caja.rv-on{position:fixed;inset:0;z-index:15;margin:0;max-width:none;border:0;border-radius:0;box-shadow:none}
#rv-ver{position:fixed;z-index:16;left:10px;bottom:10px;width:28px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:7px;background:rgba(20,19,17,.5);color:#e9dfcf;opacity:.45;cursor:pointer}
#rv-ver:hover,#rv-ver:focus-visible{opacity:1}
#rv-ver:focus-visible{outline:2px solid #fff;outline-offset:1px}
#rv-ver svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
#rv-ver i{display:none;position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:#f97316;box-shadow:0 0 0 1.5px #141311}
body.rv-solo #rv-ver.urge{opacity:.9}
body.rv-solo #rv-ver.urge i{display:block}
html.mv #rv-ver,body.tv #rv-ver,#rv-ver[hidden]{display:none}
#rv-salir{flex:none;min-height:32px;padding:3px 10px;border:1px solid #6a5a4c;border-radius:6px;background:transparent;color:${C.hueso};font:inherit;font-weight:700;cursor:pointer}
#rv-salir:hover{background:#3a302a}
#rv-pizarra{flex:none;min-height:32px;padding:3px 10px;border:1px solid #6a5a4c;border-radius:6px;background:transparent;color:${C.hueso};font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}
#rv-pizarra:hover{background:#3a302a}
#rv-fb{flex:none;min-height:32px;padding:3px 10px;border:1px solid #6a5a4c;border-radius:6px;background:transparent;color:${C.hueso};font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}
#rv-fb:hover{background:#3a302a}
#rv-pizarra:focus-visible,#rv-fb:focus-visible{outline:3px solid #fff;outline-offset:1px}
@media (pointer:coarse),(max-width:700px){#rv-pizarra,#rv-fb,#rv-salir{min-height:44px}}
body.rv-lleno{overflow:hidden}
body.rv-lleno header,body.rv-lleno .pie-atajos,body.rv-lleno main>*:not(#det-torre),body.rv-lleno #movil-nav{display:none!important}
body.rv-lleno:not(.tv) main #det-torre{display:block!important}   /* v620: la portada lo esconde sin «Ver todo» (index.html v399) */
body.rv-lleno .torre-caja.rv-on{position:fixed;inset:0;z-index:15;margin:0;max-width:none;border:0;border-radius:0;box-shadow:none}
body.rv-lleno .torre-cab{display:none}
.rv-aj{margin:0;padding:14px 18px 6px;border:0}
.rv-aj legend{padding:0;font-weight:800}
.rv-aj label{display:flex;gap:10px;align-items:flex-start;min-height:44px;margin-top:8px;padding:9px 11px;border:1px solid var(--line);border-radius:8px;cursor:pointer}
.rv-aj label:has(input:checked){border-color:var(--ink)}
.rv-aj small{display:block;color:var(--muted);font-size:12.5px}
.rv-aj-nota{margin:0;padding:6px 18px 16px;color:var(--muted);font-size:12.5px}
.rv-barra{display:flex;align-items:center;gap:6px;min-height:40px;padding:4px 8px;background:#211b19;border-bottom:1px solid #000;font-size:13px}
.rv-toca{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:7px;min-height:32px;padding:3px 9px;border:0;border-radius:6px;background:#2f2724;color:${C.hueso};font:inherit;text-align:left;cursor:pointer}
.rv-toca.hay{background:${C.cobreL};color:#2a1508;font-weight:700}
.rv-toca span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rv-toca b{flex:none;font-variant-numeric:tabular-nums}
#rv .rv-barra>#update{flex:0 1 auto;min-width:0;flex-wrap:nowrap;gap:6px;margin:0;padding:2px 8px;min-height:32px;border:1px solid #6a5a4c;border-radius:6px;background:transparent;color:#d3c6b4;font-size:12.5px;line-height:1.3}   /* v809b: #update en la franja del Edificio */
#rv .rv-barra>#update .up-txt{flex:0 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rv .rv-barra>#update:is(.up-lista,.up-pospuesta,.up-estrenando,.up-estrenada){border-color:${C.cobreL};color:#fff}
#rv .rv-barra>#update .up-btn{padding:2px 9px;font-size:12px;white-space:nowrap}
#rv .rv-barra>#update .up-auto{margin-left:2px;font-size:12px}
body.rv-solo #rv>#update{position:fixed;top:10px;right:14px;z-index:16;display:flex;align-items:center;flex-wrap:nowrap;gap:6px;margin:0;padding:3px 10px;min-height:30px;max-width:min(560px,70vw);border:1px solid #6a5a4c;border-radius:8px;background:rgba(33,27,25,.92);color:#d3c6b4;font-size:12.5px;line-height:1.3}   /* v809d: suelta con «solo el Refugio» */
body.rv-solo #rv>#update[hidden]{display:none}
body.rv-solo #rv>#update .up-txt{flex:0 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
body.rv-solo #rv>#update:is(.up-lista,.up-pospuesta,.up-estrenando,.up-estrenada){border-color:${C.cobreL};color:#fff}
body.rv-solo #rv>#update .up-btn{padding:2px 9px;font-size:12px;white-space:nowrap}
body.rv-solo #rv>#update .up-auto{margin-left:2px;font-size:12px}
@media (max-width:760px){#rv .rv-barra>#update .up-auto,body.rv-solo #rv>#update .up-auto{display:none}}
.rv-cuenta{flex:none;display:flex;gap:9px;padding:0 4px;font-variant-numeric:tabular-nums;white-space:nowrap;color:#d3c6b4}
.rv-cuenta b{color:#fff}
.rv-vista{position:relative;overflow:hidden;background:${C.roca2};cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;outline-offset:-3px}
.rv-vista.arrastra{cursor:grabbing}
.rv-vista>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.rv-salas-marco{position:absolute;inset:0;overflow:hidden;pointer-events:none}.rv-salas{position:absolute;inset:0;transform-origin:0 0;will-change:transform;pointer-events:none}
.rv-sala{position:absolute;left:0;top:0;display:block;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:inherit;pointer-events:auto;border-radius:2px;overflow:visible}
.rv-sala:hover{box-shadow:inset 0 0 0 2px rgba(255,255,255,.55)}
.rv-sala:focus-visible{outline:3px solid #fff;outline-offset:-3px;box-shadow:inset 0 0 0 6px rgba(224,154,99,.9)}
.rv-placa{position:absolute;left:calc(5px*var(--e,1));right:calc(5px*var(--e,1));top:calc(5px*var(--e,1));display:flex;gap:calc(4px*var(--e,1));align-items:flex-start;min-width:0;pointer-events:none}
.rv-nom{flex:0 1 auto;min-width:0;padding:0 calc(6px*var(--e,1));border-radius:calc(3px*var(--e,1));background:rgba(251,249,244,.96);color:#2b2622;font-size:calc(11.5px*var(--e,1));font-weight:750;line-height:calc(18px*var(--e,1));white-space:normal;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow-wrap:anywhere;box-shadow:0 1px 0 rgba(0,0,0,.5)}
.rv-est{flex:none;margin-left:auto;height:calc(18px*var(--e,1));max-width:58%;padding:0 calc(6px*var(--e,1));border-radius:calc(9px*var(--e,1));background:#fbf9f4;color:#2b2622;font-size:calc(10.5px*var(--e,1));font-weight:800;line-height:calc(18px*var(--e,1));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 1px 0 rgba(0,0,0,.5),inset 0 0 0 1.5px var(--c,#a8a29e)}
/* v732 (diseño): «Te toca» destaca con el acento de Humano (relleno, texto blanco, 5.2:1); «Esperando…/Falta…» neutro (piedra, 9:1); los demás igual */
.rv-est.toca{background:var(--humano,#c2410c);color:#fff;box-shadow:0 1px 0 rgba(0,0,0,.5),inset 0 0 0 1.5px #fb923c}
.rv-est.espera{background:#e7e5e4;color:#44403c;font-weight:700;box-shadow:0 1px 0 rgba(0,0,0,.5),inset 0 0 0 1.5px #a8a29e}
.rv-tiempo{position:absolute;left:calc(7px*var(--e,1));right:calc(7px*var(--e,1));top:calc(26px*var(--e,1));height:calc(12px*var(--e,1));display:flex;align-items:center;gap:calc(5px*var(--e,1));pointer-events:none}
.rv-tiempo i{position:relative;flex:1;height:calc(6px*var(--e,1));background:rgba(14,13,12,.82);border-radius:1px;overflow:hidden}
.rv-tiempo i::after{content:"";position:absolute;inset:1px;width:calc(var(--p) - 2px);background:repeating-linear-gradient(90deg,#4ade80 0 5px,#22c55e 5px 7px)}
.rv-tiempo em{font-style:normal;font-size:calc(10px*var(--e,1));font-weight:700;color:#1d1715;background:rgba(245,238,226,.9);padding:0 calc(3px*var(--e,1));border-radius:2px;font-variant-numeric:tabular-nums}
.rv-globo{position:absolute;left:62%;top:calc(27px*var(--e,1));width:calc(36px*var(--e,1));height:calc(38px*var(--e,1));margin-left:calc(-18px*var(--e,1));pointer-events:none;animation:rv-flota 1.5s ease-in-out infinite}
.rv-globo svg{position:absolute;inset:0;width:100%;height:100%;fill:#fff;stroke:#201a15;stroke-width:1.6}
.rv-globo b{position:absolute;left:0;right:0;top:calc(4px*var(--e,1));text-align:center;color:#c2410c;font-size:calc(17px*var(--e,1));font-weight:900;line-height:calc(22px*var(--e,1))}
@keyframes rv-flota{50%{transform:translateY(-4px)}}
.rv-sala.lejos .rv-tiempo em{display:none}
/* v636 (Humano, capturas del móvil: «en los pisos de tres salas no se ve la etiqueta de ninguna»): «lejos» (sala de menos de 110 px en
   pantalla) escondía también el NOMBRE, y en el móvil toda sala de un piso de tres mide ~92 px con el zoom de partida. Ahora el nombre
   se queda, recortado con «…» como en las demás, y el estado se reduce a un punto de su color para dejarle sitio. */
.rv-sala.lejos .rv-nom{padding:0 calc(4px*var(--e,1))}
.rv-sala.lejos .rv-est{width:calc(9px*var(--e,1));height:calc(9px*var(--e,1));padding:0;font-size:0;border-radius:50%;background:var(--c,#a8a29e);box-shadow:0 0 0 1.5px #fbf9f4,0 1px 0 1.5px rgba(0,0,0,.5)}
.rv-sala.lejos .rv-est.toca{background:#fb923c}.rv-sala.lejos .rv-est.espera{background:#a8a29e}
@media (max-width:560px){.rv-cuenta .opc{display:none}}
@media (prefers-reduced-motion:reduce){.rv-globo{animation:none}}
`; document.head.appendChild(st);

/* ---------- la página ---------- */
const rv=document.createElement("div"); rv.id="rv";
rv.innerHTML=`<div class="rv-barra"><button type="button" class="rv-toca" id="rv-toca"><b id="rv-n">0</b><span id="rv-txt">Nada te espera</span></button><button type="button" id="rv-pizarra" title="Tu pizarra: el kanban de tu despacho, con ＋ Nuevo tema" aria-label="Tu pizarra: kanban y añadir tarea">📋 Pizarra ＋</button><button type="button" id="rv-fb" title="Feedback: un error, una idea o algo raro de la oficina" aria-label="Feedback: apuntar un error, una sugerencia o algo raro" aria-haspopup="dialog">💬 Feedback</button><div class="rv-cuenta" id="rv-cuenta"></div><button type="button" id="rv-salir" hidden>Salir (Esc)</button></div>
<div class="rv-vista" id="rv-vista" role="group" tabindex="0" aria-label="Refugio: cada sala es un tema; pulsa una para abrir su hilo. Flechas para moverte, más y menos para acercar."><canvas id="rv-lienzo" aria-hidden="true"></canvas><div class="rv-salas-marco" id="rv-salas-marco"><div class="rv-salas" id="rv-salas"></div></div>
</div>`;
cab.insertAdjacentElement("afterend",rv);
const vista=rv.querySelector("#rv-vista"), lienzo=rv.querySelector("#rv-lienzo"), capaSalas=rv.querySelector("#rv-salas");
// v745: en un portátil sin HDR y a 1080p como mucho: perfil de pintado de este equipo (perfil-pintado.js; lo dice /api/estado)
const perfilP=window.PerfilPintado?window.PerfilPintado.crea(window):null, perfilAct=()=>perfilP?perfilP.actual():null;
// v730: HDR y P3 automáticos: clases html.hdr / html.p3 (cambian solas si cambias de monitor); con P3 el lienzo va en display-p3 (si no, sRGB)
const mqHdr=matchMedia("(dynamic-range: high)"), mqP3=matchMedia("(color-gamut: p3)"), marcaGama=()=>{ const h=document.documentElement.classList, p=perfilAct(); h.toggle("hdr",mqHdr.matches&&(!p||p.hdr)); h.toggle("p3",mqP3.matches); };
marcaGama(); for(const m of [mqHdr,mqP3]) m.addEventListener("change",marcaGama);
// v741 (G-app): capa WebGPU HDR de las luces encima del lienzo; solo con navigator.gpu y pantalla HDR (si no, no hace nada: v730)
const lucesHdr=window.LucesHDR?window.LucesHDR.instala({lienzo,win:window,permitido:()=>{ const p=perfilAct(); return !p||p.hdr; }}):null;
const g=(mqP3.matches&&(()=>{ try{ return lienzo.getContext("2d",{alpha:false,colorSpace:"display-p3"}); }catch(e){ return null; } })())||lienzo.getContext("2d",{alpha:false});
const menosMov=matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- utilidades del subsuelo ---------- */
const R=(c,x,y,w,h,q=g)=>{ q.fillStyle=c; q.fillRect(x,y,w,h); };
const P=(q,c,p)=>{ q.fillStyle=c; q.beginPath(); q.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) q.lineTo(p[i],p[i+1]); q.closePath(); q.fill(); };
const L=(q,c,w,a,b,d,e)=>{ q.strokeStyle=c; q.lineWidth=w; q.lineCap="round"; q.beginPath(); q.moveTo(a,b); q.lineTo(d,e); q.stroke(); };
const O=(q,c,x,y,r)=>{ q.fillStyle=c; q.beginPath(); q.arc(x,y,r,0,7); q.fill(); };
const B=(q,c,x,y,w,h,r=1.5,borde=C.tinta)=>{ q.beginPath(); q.roundRect(x,y,w,h,r); q.fillStyle=c; q.fill(); if(borde){ q.strokeStyle=borde; q.lineWidth=1; q.stroke(); } };
const hash=s=>{ let h=7; for(const c of String(s)) h=(h*31+c.charCodeAt(0))>>>0; return h; };
const nombre=x=>typeof x==="string"?x:(x&&(x.ia||x.quien))||"";
const corta=(s,n)=>{ s=String(s||""); return s.length>n?s.slice(0,n-1)+"…":s; };


/* ---------- utilidades de dibujo (v2) ---------- */
function rect(g,c,x,y,w,h){g.fillStyle=c;g.fillRect(x,y,w,h);}
function poli(g,c,p){g.fillStyle=c;g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill();}
function caja(g,c,x,y,w,h,r=1.5,borde="#1c1712",bw=1){g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=c;g.fill();if(borde){g.strokeStyle=borde;g.lineWidth=bw;g.stroke();}}
function circ(g,c,x,y,r){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill();}
function mezcla(a,b,t){const h=s=>[1,3,5].map(i=>parseInt(s.substr(i,2),16)),A=h(a),B=h(b);return "rgb("+A.map((v,i)=>Math.round(v+(B[i]-v)*t)).join(",")+")";}
function linea(g,c,w,x0,y0,x1,y1){g.strokeStyle=c;g.lineWidth=w;g.lineCap="round";g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();}

/* ---------- LA VERDAD: qué dice el estado de cada IA en cada sala ---------- */
const PESO={trabaja:6,arranca:5,sinsenal:4,avisada:3,espera:2};
function genteDeHilos(hs){
  const m=new Map(), falta=new Set();
  const pon=(ia,est,x={})=>{ if(!ia) return; const v=m.get(ia); if(!v||PESO[est]>PESO[v.est]) m.set(ia,{ia,est,...x}); };
  hs.forEach(h=>{
    const vivo=h.estado!=="cerrado"&&h.estado!=="olvidado", dicen=new Set();
    // las de Grok trabajan fuera: sin su señal «con ello» están avisadas, no trabajando (la misma regla que el panel de equipo)
    const fuera=ia=>typeof BOTS_GROK!=="undefined"&&BOTS_GROK.includes(ia);
    (h.trabajan||[]).forEach(x=>{ const ia=nombre(x); dicen.add(ia); pon(ia,x&&x.arrancando?"arranca":fuera(ia)&&!(x&&x.senal)?"avisada":"trabaja",{desde:(x&&x.desde)||0}); });
    (h.enMarcha||[]).forEach(x=>{ const ia=nombre(x); if(!dicen.has(ia)) pon(ia,fuera(ia)?"avisada":"trabaja",{desde:0}); });
    if(!vivo) return;
    if(h.despertando) (h.despertar||[]).forEach(ia=>pon(nombre(ia),"arranca"));
    (h.sinSenal||[]).forEach(x=>pon(nombre(x),"sinsenal"));
    (h.avisados||[]).forEach(x=>pon(nombre(x),"avisada"));
    if(h.esperaA&&h.esperaA.de) pon(nombre(h.esperaA.de),"espera",{a:h.esperaA.proceso?"un proceso":h.esperaA.quien});
    // v671: «⏳» = la IA ya contestó y dejó un envío/fecha programado (Coo, «Programado para el 27/11 a las 08:00»): no falta nadie, se espera a la fecha
    if(/^⏳/.test(String(h.motivo||""))) return;
    (h.espera||[]).forEach(x=>falta.add(nombre(x)));
  });
  const gente=[...m.values()];
  return {gente,falta:[...falta].filter(x=>x&&!m.has(x))};
}
// v714: un tema sin nada vivo (cerrado) o un informe/cierre interno de coordinación (proyecto del canal) no es trabajo: fuera del edificio
const INTERNO=/\b(cierre|informe|resumen|balance|parte)\b[^·]*\bcoordinaci/i;
function fueraDeSalas(t){
  if(!t) return false;
  if(t.estado==="cerrado"&&!t.vivos) return true;   // v714b: solo lo cerrado; lo olvidado/aparcado sigue a la vista
  return /^canal\b/i.test(String(t.proyecto||""))&&INTERNO.test(String(t.titulo||""));
}
// v714: fuera de horario, lo aparcado espera a mañana (horarioLaboral del estado)
const horaAbre=hl=>String((hl&&(hl.abreTxt||hl.abre))||"").trim();
// v714: sin trabajo real, la sala dice a quién espera según el estado (auditor «encargo abierto a X», guardián «falta Y»)
const SOMBRA_APAGADA="rgba(6,8,14,.5)";   // v727: capa de la sala «apagada» (nadie trabajando)
function esperaDeHilo(u){
  if(!u) return "";
  const a=/encargo abierto a ([A-ZÁÉÍÓÚ][\wáéíóúñ]*)/.exec(String(u.motivo||"")), f=/falta ([A-ZÁÉÍÓÚ][\wáéíóúñ]*)/.exec(String(u.cajaPor||""));
  const q=a?a[1]:u.dueno&&u.dueno.tipo==="ia"&&u.dueno.quien?u.dueno.quien:"";
  if(q) return "Esperando a "+q+(f&&f[1]!==q?" — falta "+f[1]:"");
  return f?"Falta "+f[1]:"";
}
function lectura(j,salas){
  const temas=window.__temas||[], porSala={}, enTemas=new Set(), tuyos=new Set((j.deTi||[]).map(d=>d.hilo).filter(Boolean));
  salas.forEach(s=>{
    porSala[s.id]={gente:[],falta:[],vis:"quieta"};
    if(s.kind!=="tema") return;
    const t=temas.find(x=>(x.hilos||[]).includes(s.abrir)), hs=j.hilos.filter(h=>t?(t.hilos||[]).includes(h.ts):h.ts===s.abrir);
    const r=genteDeHilos(hs), vivos=hs.filter(h=>h.estado!=="cerrado"&&h.estado!=="olvidado"), est=vivos.map(h=>h.estado);
    const fallo=est.includes("parado")||est.includes("frenado")||vivos.some(h=>(h.sinSenal||[]).length)||hs.some(h=>(h.terminaron||[]).some(x=>x&&x.rc));
    // v609: «te toca» sale de la misma lista que la barra (deTi): lo resuelto, delegado o quitado no puede decir una cosa arriba y otra en la sala
    r.toca=hs.some(h=>tuyos.has(h.ts)); r.humo=fallo;
    // v723: la luz la da h.trabajan (la misma fuente que el menú): sin nadie trabajando en ninguno de sus hilos, sala apagada (la gente se dibuja igual)
    const alguien=hs.some(h=>(h.trabajan||[]).length);
    r.vis=fallo?"fallo":r.toca?"humano":!alguien?(vivos.length?"apagada":"cerrado"):r.gente.some(p=>p.est==="trabaja")?"trabaja":"espera";
    const u=hs.find(h=>h.ts===s.abrir)||hs[0], ea=vivos.map(h=>h.esperaA).find(x=>x&&(x.proceso||x.quien)), aQuien=ea?(ea.proceso?"Esperando a un proceso":"Esperando a "+ea.quien):"";
    try{ r.chip=u&&typeof estDe==="function"?estDe(u):""; }catch(e){ r.chip=""; }
    // v727: aparcado fuera de horario, estDe ya dice «Te toca a las 08:30» o «Esperando a X»: no se borra para caer en «Nadie trabajando»
    if(!r.toca&&!vivos.some(h=>h.aparcado)&&/te toca/i.test(r.chip||"")) r.chip="";
    // v727: la sala se llama como el título actual del hilo (h.titulo), no como el tema con que nació (h.tema / h.tituloOriginal)
    if(u&&u.titulo&&s.titulo!==u.titulo) s.titulo=s.t=u.titulo;
    // el rótulo no puede decir «trabajando» de quien aún no trabaja
    if(/trabajando/i.test(r.chip||"")||!r.chip){ const de=e=>r.gente.filter(p=>p.est===e).map(p=>p.ia), tr=de("trabaja"), ar=de("arranca"), av=de("avisada"), ss=de("sinsenal");
      r.chip=tr.length?tr.join(" y ")+" trabajando":ar.length?ar.join(" y ")+" despertando":av.length?av.join(" y ")+(av.length>1?" avisadas":" avisada"):ss.length?ss.join(" y ")+" sin señal":aQuien||(r.chip&&!/trabajando/i.test(r.chip)?r.chip:esperaDeHilo(u)||"Nadie trabajando"); }
    const ds=r.gente.filter(p=>p.est==="trabaja"&&p.desde).map(p=>p.desde); r.desde=ds.length?Math.min(...ds):0;
    r.gente.forEach(p=>enTemas.add(p.ia)); porSala[s.id]=r;
  });
  const git=(j.monis||[]).filter(m=>m.rol==="Cursor del canal git");
  if(porSala.servidores){ const q=porSala.servidores; q.gente=git.map(m=>({ia:m.ia||"Cursor",est:"trabaja",desde:m.desde||0})); q.vis=git.length?"trabaja":"quieta"; q.chip=git.length?git.length+" en marcha":"sin agentes"; q.desde=git.length?Math.min(...git.map(m=>m.desde||Date.now())):0; git.forEach(m=>enTemas.add(m.ia||"Cursor")); }
  const unicos=(ms)=>[...new Set(ms.map(m=>m.ia))].filter(ia=>ia&&!enTemas.has(ia));
  const caidos=(j.monis||[]).filter(m=>m.estado==="frenado"||m.estado==="caido");
  if(porSala.enfermeria){ porSala.enfermeria.gente=unicos(caidos).map(ia=>({ia,est:"camilla"})); porSala.enfermeria.vis=caidos.length?"fallo":"quieta"; porSala.enfermeria.chip=caidos.length?caidos.length+" en camilla":"nadie"; }
  const fuera=new Set(caidos.map(m=>m.ia));
  // libres: el equipo entero (como el panel de equipo), menos quien tiene sala, camilla o un monitor que dice que está con algo
  // v723: libre = no está en ningún h.trabajan (trabajandoAhora del servidor), ni en camilla ni con un agente del canal git
  (j.trabajandoAhora||[]).forEach(ia=>fuera.add(nombre(ia)));
  (j.hilos||[]).forEach(h=>(h.trabajan||[]).forEach(x=>fuera.add(nombre(x))));
  git.forEach(m=>fuera.add(m.ia||"Cursor"));
  const equipo=typeof EQUIPO!=="undefined"?EQUIPO:[...new Set((j.monis||[]).map(m=>m.ia))];
  const libres=equipo.filter(ia=>!fuera.has(ia));
  const hl=j.horarioLaboral&&j.horarioLaboral.fuera?j.horarioLaboral:null, abre=horaAbre(hl);
  if(porSala.comedor){ porSala.comedor.gente=libres.map(ia=>({ia,est:"libre"})); porSala.comedor.chip=hl?(abre?"Empieza "+abre:"Fuera de horario"):libres.length?libres.join(", ")+(libres.length>1?" libres":" libre"):"nadie libre"; porSala.comedor.vis=libres.length?"quieta":"cerrado"; }
  if(porSala.despacho){ const n=(j.deTi||[]).length, nm=hl?(+hl.n||0):0; porSala.despacho.vis=n||nm?"humano":"quieta"; porSala.despacho.toca=n>0; porSala.despacho.chip=n?"te esperan "+n:nm?nm+(nm>1?" esperan":" espera")+" a "+(abre||"mañana"):"al día"; porSala.despacho.pila=n||nm;
    // v659: las tres columnas de la pizarra del despacho (las del kanban del dibujo antiguo, v67): por hacer, en marcha, hecho hoy
    const hs=j.hilos||[], hoy0=new Date().setHours(0,0,0,0); porSala.despacho.kan=[hs.filter(h=>["humano","parado","frenado","espera_ia","olvidado"].includes(h.estado)).length,hs.filter(h=>["marcha","pausa"].includes(h.estado)).length,hs.filter(h=>h.estado==="cerrado"&&h.desde>=hoy0).length]; }
  if(typeof alarmasDeSala==="function") salas.forEach(s=>{ if(s.kind==="tema") return; try{ const a=alarmasDeSala(s.kind); if(a&&a.length){ porSala[s.id].alarma=true; porSala[s.id].vis="fallo"; porSala[s.id].humo=true; porSala[s.id].chip="🔥 "+a[0]+(a.length>1?" (+"+(a.length-1)+")":""); }   /* v736: el rojo dice por qué */ }catch(e){} });
  return porSala;
}

// v736: «Servidores · bloques entre IAs (canal git) —»: sin motivo, el «—» no es del título
function tituloSala(t){ return String(t||"").replace(/\s*—(?:\s[\s\S]*)?$/,"").trim(); }
/* ---------- geometría: la lee del corte clásico (mismas salas, mismo orden, mismos nombres) ---------- */
let salas=[], pisos=[], mundo={w:1200,h:800,y0:0}, datos={}, J0=null;
const TIPOS=["oficina","reuniones","taller","archivo","pruebas","correo"], TIPOS_V605=["descanso","mantenimiento"], TODOS_TIPOS=[...TIPOS.filter(t=>t!=="oficina"),...TIPOS_V605];
// v605: tres de cada cuatro temas conservan el tipo de siempre (hash % 6); el cuarto pasa a uno de los dos nuevos, con un segundo hash independiente.
// «oficina» no tiene arte propio: quien caía ahí pasa de forma fija a pruebas, descanso o mantenimiento.
const hash2=s=>{ let h=2166136261; for(const c of String(s)){ h^=c.charCodeAt(0); h=Math.imul(h,16777619); } return h>>>0; };
const tipoBase=id=>{ const k=hash2(id); if(k%4===0) return TIPOS_V605[(k>>>2)%2]; const t=TIPOS[hash(id)%TIPOS.length]; return t==="oficina"?["pruebas",...TIPOS_V605][(k>>>3)%3]:t; };
// Sin dos iguales contiguas en la misma planta: la de la derecha prueba el siguiente tipo. Una vez vista, una sala no cambia de tipo mientras la página siga abierta.
const tipoFijado=new Map();
function reparteTipos(ss){
  const porPlanta=new Map(); ss.forEach(s=>{ if(!porPlanta.has(s.r)) porPlanta.set(s.r,[]); porPlanta.get(s.r).push(s); });
  for(const fila of porPlanta.values()){
    fila.sort((a,b)=>a.x-b.x);
    fila.forEach((s,i)=>{ if(s.kind!=="tema") return;
      if(tipoFijado.has(s.id)){ s.tipo=tipoFijado.get(s.id); return; }
      const izq=fila[i-1]&&fila[i-1].tipo, der=fila[i+1]&&tipoFijado.get(fila[i+1].id), i0=TODOS_TIPOS.indexOf(tipoBase(s.id));
      for(let d=0;d<TODOS_TIPOS.length;d++){ const t=TODOS_TIPOS[(i0+d)%TODOS_TIPOS.length]; if(t!==izq&&t!==der){ s.tipo=t; break; } }
      tipoFijado.set(s.id,s.tipo);
    });
  }
}
// v593c: el corte se monta una vez fuera del documento, se le lee la geometría y se vacía
const docFuera=document.implementation.createHTMLDocument(""), hostFuera=docFuera.createElement("div");
let geoFuera=null;
const leeSalas=()=>geoFuera||[];
function extraeSalas(raiz){
  const SUP0=typeof SUP==="number"?SUP:210, out=[];
  raiz.querySelectorAll(".corte .sala-g").forEach(n=>{
    const r=n.querySelector(":scope > rect"); if(!r) return;
    const x=+r.getAttribute("x"), y=+r.getAttribute("y"), w=+r.getAttribute("width"), h=+r.getAttribute("height");
    if(!(w>0&&h>0)||y<SUP0) return;
    const tit=((n.querySelector(":scope > title")||{}).textContent||"").trim(), abrir=n.getAttribute("data-abrir")||"";
    const kind=/^Comedor/.test(tit)?"comedor":/^Despacho/.test(tit)?"despacho":/^Enfermer/.test(tit)?"enfermeria":/^Servidores/.test(tit)?"servidores":abrir?"tema":"otra";
    if(kind==="otra") return;
    // v714: lo cerrado y los informes internos de coordinación no ocupan sala de trabajo
    if(kind==="tema"&&fueraDeSalas((window.__temas||[]).find(t=>(t.hilos||[]).includes(abrir)))) return;
    const temaT=kind==="tema"?((window.__temas||[]).find(t=>(t.hilos||[]).includes(abrir))||{}).titulo:"";
    const id=kind==="tema"?"t:"+abrir:kind, tipo=kind==="tema"?tipoBase(id):kind==="enfermeria"?"banquillo":kind;
    const nst=Math.max(1,Math.min(4,Math.floor((w-100)/105)));
    out.push({id,kind,abrir,x,y,w,h,suelo:y+h-16,fy:y+h-16,tipo,fija:kind!=="tema",t:temaT||tituloSala(tit),titulo:temaT||tituloSala(tit),st:Array.from({length:nst},(_,i)=>Math.round(x+66+(w-132)*(i+.5)/nst))});
  });
  const fs=[...new Set(out.map(s=>s.suelo))].sort((a,b)=>a-b); out.forEach(s=>{ s.r=fs.indexOf(s.suelo); });
  reparteTipos(out);
  return out;
}
const visV2=(s,d)=>{ const v=(d&&d.vis)||"quieta"; if(v==="espera") return "persona"; if(v==="quieta") return "fija"; if(v==="cerrado"&&s.fija) return "fija"; return v; };

/* ---------- el subsuelo: escalera y hueco del ascensor (la roca la pinta refugio-exterior.js) ---------- */
// v607: caja de escalera de hormigón con descansillos, zancas, peldaños con mamperlán, balaustres y pasamanos; el hueco lleva guías, anillos, contrapeso y portal en cada planta.
function tramoEscalera(q,xa,ya,xb,yb){
  const n=Math.max(8,Math.round(Math.abs(yb-ya)/9)), dx=(xb-xa)/n, dy=(yb-ya)/n, an=Math.abs(dx)+.8;
  P(q,"#2c2a2b",[xa,ya+3,xb,yb+3,xb,yb+14,xa,ya+14]); L(q,"#111012",1.1,xa,ya+14,xb,yb+14);
  for(let k=0;k<n;k++){ const sx=xa+dx*k, sy=ya+dy*k, x=Math.min(sx,sx+dx); R("#47423f",x,sy+1.6,an,dy,q); R("#a29a8c",x,sy,an,1.7,q); R("#d2cabb",x,sy,an,.5,q); R("rgba(0,0,0,.28)",x,sy+dy-.5,an,.6,q); }
  for(let k=0;k<=n;k+=2){ const sx=xa+dx*k, sy=ya+dy*k; L(q,"#59636a",.8,sx,sy,sx,sy-14); }
  L(q,"#101214",2.4,xa,ya-14,xb,yb-14); L(q,"#8fa0a6",1.3,xa,ya-14.4,xb,yb-14.4); L(q,"#dfe8ea",.4,xa,ya-15,xb,yb-15);
}
const ladoLuz=i=>{ const a=8+15, b=ROCA-6-15; return i===0?b:(i-1)%2===0?a:b; };   // el lado contrario a donde llega el tramo de arriba
function pintaEscalera(q){
  if(!pisos.length) return; const x0=8, x1=ROCA-6, top=ext?ext.Y:pisos[0]-126, bot=pisos[pisos.length-1]+12, an=x1-x0+6, gr=q.createLinearGradient(x0,0,x1,0);
  gr.addColorStop(0,"#2b2828"); gr.addColorStop(.5,"#343030"); gr.addColorStop(1,"#242122"); q.fillStyle=gr; q.fillRect(x0-3,top,an,bot-top);
  // tablero del encofrado: juntas y berenjenos de hormigón visto
  q.fillStyle="rgba(0,0,0,.2)"; for(let y=top+18;y<bot;y+=30) q.fillRect(x0-3,y,an,.8); for(let x=x0+14;x<x1;x+=32) q.fillRect(x,top,.7,bot-top);
  q.fillStyle="rgba(255,240,220,.05)"; for(let y=top+19;y<bot;y+=30) q.fillRect(x0-3,y,an,.6); q.fillStyle="#141213"; for(let y=top+9;y<bot;y+=30) for(let x=x0+6;x<x1;x+=16) q.fillRect(x,y,1,1);
  q.strokeStyle="#000"; q.lineWidth=2; q.strokeRect(x0-3,top,an,bot-top);
  if(ext){ const y=ext.Y; R(C.hierro,x0-3,y,an,3,q); tramoEscalera(q,ESC1,y,ESC0,pisos[0]); }
  pisos.forEach((y,i)=>{
    R("#1a1819",x0-3,y+4,an,4,q); R("#6d6861",x0-3,y,an,4,q); R("#b6ae9f",x0-3,y,an,1,q);
    // aplique de pared del descansillo y placa de planta
    const lx=ladoLuz(i); B(q,"#2c2f31",lx-5,y-71,10,5,1.5,"#0c0d0e"); P(q,"#b9b2a2",[lx-4,y-66,lx+4,y-66,lx+6,y-61,lx-6,y-61]);
    B(q,"#d8d2c3",lx-6.5,y-52,13,9,1,"#25211e"); q.fillStyle="#2a2522"; q.font="800 6.5px 'Segoe UI',sans-serif"; q.textAlign="center"; q.textBaseline="middle"; q.fillText(String(i+1),lx,y-47.2);
    if(i===pisos.length-1) return; const ida=i%2===0; tramoEscalera(q,ida?x0:x1,y,ida?x1:x0,pisos[i+1]);
  });
}
function pintaHueco(q){
  if(!pisos.length) return; const x=ROCA, w=ASC, top=ext?ext.Y-66:pisos[0]-126, bot=pisos[pisos.length-1]+12, gr=q.createLinearGradient(x,0,x+w,0);
  gr.addColorStop(0,"#15181b"); gr.addColorStop(.5,"#272c31"); gr.addColorStop(1,"#14171a"); q.fillStyle=gr; q.fillRect(x,top,w,bot-top);
  // anillos de la estructura con remaches
  for(let y=top+10;y<bot;y+=44){ R("#0d0f11",x,y+3,w,1.2,q); R("#3a4148",x,y,w,3,q); R("#59626a",x,y,w,.7,q); q.fillStyle="#12151a"; for(let k=x+4;k<x+w-2;k+=6) q.fillRect(k,y+1,1,1); }
  // arriostrado en cruz entre anillos
  q.strokeStyle="rgba(95,106,114,.34)"; q.lineWidth=.9; q.beginPath(); for(let y=top+13;y<bot-44;y+=44){ q.moveTo(x+2,y); q.lineTo(x+w-2,y+41); q.moveTo(x+w-2,y); q.lineTo(x+2,y+41); } q.stroke();
  // guías de la cabina y del contrapeso, con sus grapas
  for(const gx of [x+3,x+w-5]){ R("#0c0e10",gx-.6,top,3.2,bot-top,q); R("#8a959c",gx,top,2,bot-top,q); R("#d4dde1",gx,top,.5,bot-top,q); for(let y=top+6;y<bot;y+=22) R("#4b535a",gx-1.5,y,5,2,q); }
  R("#5e676e",x+w-16,top,1.1,bot-top,q); R("#5e676e",x+w-7.6,top,1.1,bot-top,q);
  q.strokeStyle="#050505"; q.lineWidth=2.4; q.strokeRect(x,top,w,bot-top);
  // portal de cada planta: dintel, jambas de acero y umbral
  pisos.forEach(y=>{ R("#0b0c0e",x,y+4,w,3,q); R("#59616a",x,y,w,4,q); R("#b4bdc2",x,y,w,.9,q); R("#23272b",x+4,y-74,w-8,12,q); R("#778189",x+4,y-74,w-8,1,q); R("#3e454c",x+1,y-74,3,74,q); R("#3e454c",x+w-4,y-74,3,74,q); R("#8e989f",x+1,y-74,.7,74,q); R("#8e989f",x+w-1.7,y-74,.7,74,q); });
}

/* ---------- personajes (v2) ---------- */
function miembro(g,col,w,x0,y0,x1,y1){linea(g,"#1a1410",w+1.7,x0,y0,x1,y1);linea(g,col,w,x0,y0,x1,y1);}
function persona(g,ia,x,y,dir,pose,ph,lleva,ops){
  if(window.RefugioPersonajes){ window.RefugioPersonajes.pinta(g,ia,x,y,dir,pose,ph,lleva,ops); return; }   // v606
  const P=figDe(ia);ia=P.dib;
  g.save();g.translate(x,y);
  g.fillStyle="rgba(0,0,0,.3)";g.beginPath();g.ellipse(0,0,P.bw*.75+1,2.6,0,0,7);g.fill();
  g.scale(dir,1);
  const sit=pose==="sit"||pose==="bench",andar=pose==="walk",sw=andar?Math.sin(ph):0,bote=andar?Math.abs(Math.cos(ph))*1.3:pose==="stand"?Math.sin(ph*.35)*.35:0;
  const cad=sit?P.L*.55+6:P.L;
  const hy=-cad-bote;
  if(sit){
    if(pose==="sit"){rect(g,"#2b2723",-P.bw/2-5,hy-P.bh*.75,3,P.bh*.8);rect(g,"#3c3630",-P.bw/2-5,hy+1,P.bw+5,3);rect(g,"#26221e",-2,hy+4,2.4,-hy-5);rect(g,"#26221e",-7,-1.6,13,1.6);}
    miembro(g,"#39352f",3.4,-1,hy+1,P.bw/2+5,hy+1);miembro(g,"#39352f",3.4,P.bw/2+5,hy+1,P.bw/2+5,-1.5);rect(g,"#17130f",P.bw/2+3,-2,7,2);
  }else{
    miembro(g,"#2f2b27",3.6,-2,hy,-2-sw*P.L*.5,-1.4);rect(g,"#17130f",-4-sw*P.L*.5,-2.2,6.4,2.2);
    miembro(g,"#403a33",3.6,2,hy,2+sw*P.L*.5,-1.4);rect(g,"#17130f",sw*P.L*.5,-2.2,6.4,2.2);
  }
  const top=hy-P.bh, bx=-P.bw/2;
  const hombro=top+3.5;
  if(!sit) miembro(g,P.c2,3,bx+1,hombro,bx-1-sw*5,hombro+P.bh*.62);
  if(ia==="Claude"){g.beginPath();g.moveTo(bx+2.5,top);g.quadraticCurveTo(bx-3,hy-3,bx+.5,hy+2);g.lineTo(-bx-.5,hy+2);g.quadraticCurveTo(-bx+3,hy-3,-bx-2.5,top);g.closePath();g.fillStyle=P.c;g.fill();g.strokeStyle="#1a1410";g.lineWidth=1;g.stroke();rect(g,"#fbe8c8",-1,top+1,2,P.bh);}
  else if(ia==="Cursor"){caja(g,P.c,bx,top,P.bw,P.bh+7,2);linea(g,"#5eead4",.9,2,top+2,2,hy+5);}
  else if(ia==="Coo"){g.beginPath();g.ellipse(0,top+P.bh/2,P.bw/2+.7,P.bh/2+1.4,0,0,7);g.fillStyle=P.c;g.fill();g.strokeStyle="#1a1410";g.lineWidth=1;g.stroke();}
  else if(ia==="Grok"){g.beginPath();g.moveTo(bx,top+1);g.lineTo(-bx,top+1);g.lineTo(-bx-3,hy+1);g.lineTo(bx+3,hy+1);g.closePath();g.fillStyle=P.c;g.fill();g.strokeStyle="#1a1410";g.lineWidth=1;g.stroke();rect(g,"#f6e6ee",-2,top+2,4,5);poli(g,P.c2,[-1.5,top+6,1.5,top+6,0,top+13]);}
  else{caja(g,P.c,bx,top,P.bw,P.bh+1,3);rect(g,"#fff1e2",-2,top+1,4,3);}
  const hc=top-P.hr+1.5;
  rect(g,P.piel,-1.7,top-2.5,3.4,3.5);
  circ(g,"#1a1410",1,hc,P.hr+.7);circ(g,P.piel,1,hc,P.hr);
  g.fillStyle=P.pelo;
  if(ia==="Claude"){g.beginPath();g.arc(1,hc,P.hr,Math.PI*.98,Math.PI*1.98);g.fill();circ(g,"#1a1410",-2,hc-P.hr-2,3.5);circ(g,P.pelo,-2,hc-P.hr-2,2.8);}
  else if(ia==="Cursor"){g.beginPath();g.moveTo(-5.4,hc-1);g.lineTo(7.4,hc-1);g.lineTo(2,hc-13);g.closePath();g.fillStyle="#14b8a6";g.fill();g.strokeStyle="#1a1410";g.lineWidth=1;g.stroke();rect(g,"#0a4f4a",-5.6,hc-2,13.2,2.4);}
  else if(ia==="Coo"){g.beginPath();g.arc(1,hc,P.hr,Math.PI,Math.PI*2);g.fill();g.strokeStyle="#e9e3f8";g.lineWidth=1.8;g.beginPath();g.arc(1,hc,P.hr+1,Math.PI*1.05,Math.PI*1.95);g.stroke();caja(g,"#e9e3f8",-9.5,hc-3,3.6,6.4,1.2);}
  else if(ia==="Grok"){rect(g,P.pelo,-5.4,hc-P.hr-2.2,12.8,5.4);g.beginPath();g.moveTo(-1,hc+2);g.lineTo(7.4,hc+1.5);g.quadraticCurveTo(6,hc+7.6,1,hc+6.6);g.quadraticCurveTo(-2,hc+5,-1,hc+2);g.fill();}
  else{g.beginPath();g.arc(1,hc,P.hr,Math.PI*1.03,Math.PI*1.9);g.fill();g.strokeStyle="#1a1410";g.lineWidth=1;g.strokeRect(1.8,hc-1.8,3.6,2.6);}
  circ(g,"#1a1410",4,hc-.4,.95);
  const tecleo=pose==="sit"?Math.sin(ph*2.4)*1.2:0;
  if(sit) miembro(g,P.c2,3,1,hombro+1,P.bw/2+7,hombro+6+tecleo);
  else if(lleva){miembro(g,P.c2,3,-bx-1,hombro,-bx+4,hombro+7);caja(g,"#f2c230",-bx+1,hombro+4,10,8,1);rect(g,"#c2931a",-bx+1,hombro+4,10,2);}
  else if(pose==="wave"){miembro(g,P.c2,3,-bx-1,hombro,-bx+4,hombro-7-Math.sin(ph*1.6)*3);}
  else miembro(g,P.c2,3,-bx-1,hombro,-bx+1+sw*5,hombro+P.bh*.62);
  g.restore();
}
function burbuja(g,x,y,tipo){
  caja(g,"#fff",x-9,y-16,18,14,4,"#1a1410",1.1);poli(g,"#fff",[x-3,y-2.6,x+3,y-2.6,x,y+2]);linea(g,"#1a1410",1,x-3,y-2,x,y+2);linea(g,"#1a1410",1,x+3,y-2,x,y+2);
  if(tipo==="persona"){poli(g,"#a16207",[x-3.5,y-13.5,x+3.5,y-13.5,x,y-9.5]);poli(g,"#a16207",[x,y-9.5,x+3.5,y-5,x-3.5,y-5]);}
  else if(tipo==="avisada"){g.fillStyle="#2563eb";g.beginPath();g.arc(x,y-10,3.5,Math.PI,0);g.lineTo(x+4.5,y-6);g.lineTo(x-4.5,y-6);g.closePath();g.fill();circ(g,"#2563eb",x,y-4.8,1.1);}
  else if(tipo==="fallo"){rect(g,"#b91c1c",x-1.2,y-13.5,2.4,6);rect(g,"#b91c1c",x-1.2,y-6,2.4,2.2);}
  else if(tipo==="humano"){g.fillStyle="#c2410c";g.font="800 10px 'Segoe UI',sans-serif";g.textAlign="center";g.fillText("?",x,y-5.4);}
  else{[-4,0,4].forEach(d=>circ(g,"#57534e",x+d,y-9,1.2));}
}

/* ---------- salas con profundidad (v2) ---------- */
function carcasa(g,s,est){
  const {x,y,w,h}=s,d=20,by=y+27,fy=y+h-37,base=y+h-5,on=est!=="cerrado";
  const e=ESTADOS[est]||ESTADOS.trabaja,[l1,l2]=s.fija&&est==="fija"?["#f0dfba","#b99c70"]:e.luz;
  rect(g,"#0e0d0c",x,y,w,h);
  const gp=g.createLinearGradient(0,by,0,fy);gp.addColorStop(0,l1);gp.addColorStop(1,l2);
  g.fillStyle=gp;g.fillRect(x+d,by,w-2*d,fy-by);
  poli(g,mezcla(l2,"#1c1712",.46),[x,y+12,x+w,y+12,x+w-d,by,x+d,by]);
  poli(g,mezcla(l2,"#1c1712",.34),[x,y+12,x+d,by,x+d,fy,x,base]);
  poli(g,mezcla(l2,"#1c1712",.42),[x+w,y+12,x+w-d,by,x+w-d,fy,x+w,base]);
  const suelo=s.tipo==="servidores"?"#3c4450":s.tipo==="recepcion"?"#8b7a68":"#a08a6d";
  poli(g,suelo,[x+d,fy,x+w-d,fy,x+w,base,x,base]);
  g.strokeStyle="rgba(30,22,14,.3)";g.lineWidth=.8;
  const nl=Math.round(w/34);
  for(let i=0;i<=nl;i++){const a=x+d+(w-2*d)*i/nl,b=x+w*i/nl;g.beginPath();g.moveTo(a,fy);g.lineTo(b,base);g.stroke();}
  for(const f of [.2,.46,.76]){const yy=fy+(base-fy)*f,a=x+d*(1-f),bb=x+w-d*(1-f);g.beginPath();g.moveTo(a,yy);g.lineTo(bb,yy);g.stroke();}
  rect(g,"rgba(40,28,16,.32)",x+d,fy-5,w-2*d,5);rect(g,"rgba(255,255,255,.1)",x+d,fy-6,w-2*d,1);
  rect(g,"#3b3631",x,y,w,12);rect(g,"#6b6157",x,y+12,w,2);
  for(let px=x+8;px<x+w-8;px+=46){rect(g,"#4a443d",px,y+3,1.5,8);}
  rect(g,"#57504a",x,y+5,w,2.6);rect(g,"#7a4a3a",x,y+8.4,w,1.5);
  for(let lx=x+70;lx<x+w-30;lx+=150){
    rect(g,"#2a2622",lx-11,y+14,22,5);
    if(on){const c=g.createLinearGradient(0,y+19,0,fy+18);c.addColorStop(0,"rgba(255,246,196,.34)");c.addColorStop(1,"rgba(255,246,196,0)");g.fillStyle=c;g.beginPath();g.moveTo(lx-10,y+19);g.lineTo(lx+10,y+19);g.lineTo(lx+58,fy+18);g.lineTo(lx-58,fy+18);g.closePath();g.fill();rect(g,"#fff8d0",lx-9,y+19,18,2);}
  }
  caja(g,"#7f8a93",x+d+2,fy-52,20,52,1,"#2a2622");rect(g,"rgba(190,220,240,.5)",x+d+5,fy-47,14,24);rect(g,"#2a2622",x+d+17,fy-22,2,5);
  caja(g,"#7f8a93",x+w-d-22,fy-52,20,52,1,"#2a2622");rect(g,"rgba(190,220,240,.5)",x+w-d-19,fy-47,14,24);rect(g,"#2a2622",x+w-d-19,fy-22,2,5);
  rect(g,e.c,x,y+h-5,w,3);
}
const planta=(g,x,y,e=1)=>{poli(g,"#b45f3c",[x-6*e,y-10*e,x+6*e,y-10*e,x+4*e,y,x-4*e,y]);g.fillStyle="#3f8a45";for(const[a,b]of [[-7,-20],[0,-25],[7,-20],[-3,-16],[4,-15]]){g.beginPath();g.ellipse(x+a*e,y+b*e,2.8*e,6*e,a/10,0,7);g.fill();}};
const cuadro=(g,x,y,w,h,c)=>{caja(g,"#f5f2ea",x,y,w,h,1,"#3b3631",1.4);rect(g,c,x+2.5,y+2.5,w-5,h-5);};
const repisa=(g,x,y,w)=>{rect(g,"#5a4632",x,y,w,3);for(let i=0;i<w-7;i+=7){const a=(i*7+x)%5;rect(g,["#c0504d","#4f81bd","#9bbb59","#f2c230","#8064a2"][a],x+2+i,y-9-(a%3),5,9+(a%3));}};
const reloj=(g,x,y)=>{circ(g,"#3b3631",x,y,9.5);circ(g,"#fff",x,y,8);linea(g,"#3b3631",1.4,x,y,x+3,y+2);linea(g,"#c0392b",1,x,y,x,y-6);};
const mesa=(g,x,fy,w=70)=>{rect(g,"rgba(0,0,0,.2)",x-w/2,fy-1,w,3);caja(g,"#7b5a3e",x-w/2,fy-27,w,5,1.5,"#231a13");rect(g,"#4e3f31",x-w/2+3,fy-22,3,22);rect(g,"#4e3f31",x+w/2-6,fy-22,3,22);rect(g,"#6a4f38",x+w/2-24,fy-22,18,14);rect(g,"#4e3f31",x+w/2-20,fy-16,10,1.3);};
const pantalla=(g,x,y)=>{caja(g,"#22262b",x-11,y-16,22,15,1.5,"#0e0d0c");rect(g,"#22262b",x-2,y-1,4,3);rect(g,"#22262b",x-6,y+1,12,1.5);};

function muebles(g,s,est){
  const {x,y,w,fy}=s,by=y+27,wf=fy-37,on=est!=="cerrado";
  const dx=x+50,dw=w-100;
  if(s.tipo==="oficina"){
    for(let i=0;i<Math.floor(dw/110);i++){const a=dx+18+i*110;[cuadro,repisa,reloj][(i+s.r)%3]===cuadro?cuadro(g,a,by+6,28,20,["#5b7fb5","#c0504d","#9bbb59"][i%3]):(i+s.r)%3===1?repisa(g,a,by+22,44):reloj(g,a+12,by+18);}
    s.st.forEach(c=>{mesa(g,c+16,fy);pantalla(g,c+18,fy-28);rect(g,"#f5f2ea",c+32,fy-30,11,3);rect(g,"#c9a35a",c+2,fy-31,5,4);});
    rect(g,"#8a9097",x+w-58,fy-34,22,34);linea(g,"#2a2622",1,x+w-58,fy-17,x+w-36,fy-17);planta(g,x+46,fy);
  }
  if(s.tipo==="reuniones"){
    const cx=x+w/2;caja(g,"#fbfaf6",cx-74,by+1,148,44,2,"#3b3631",2);rect(g,"#9aa4ad",cx-66,by+38,132,1.4);
    rect(g,"#5b7fb5",cx-64,by+6,48,2.6);rect(g,"#c0504d",cx+22,by+6,34,2.6);
    caja(g,"#7b5a3e",x+58,fy-23,w-116,8,4,"#201a15",1.5);rect(g,"#4e3f31",x+84,fy-15,5,15);rect(g,"#4e3f31",x+w-89,fy-15,5,15);
    [-1,0,1].forEach(i=>{rect(g,"#f5f2ea",cx+i*72-8,fy-26,16,3);});caja(g,"#2b2f36",cx-7,fy-33,14,9,2);planta(g,x+44,fy);repisa(g,x+w-122,by+28,50);
  }
  if(s.tipo==="taller"){
    caja(g,"#4a5058",x+40,fy-24,w-80,10,2,"#14110e",1.4);rect(g,"#2b2f36",x+44,fy-21,w-88,4);
    for(let lx=x+56;lx<x+w-50;lx+=46){rect(g,"#343a42",lx,fy-14,4,14);}
    caja(g,"#b5772e",x+46,fy-66,40,42,2,"#14110e",1.4);rect(g,"#7d5220",x+51,fy-61,30,8);caja(g,"#8e959d",x+w-92,fy-70,46,46,2,"#14110e",1.4);rect(g,"#2b2f36",x+w-84,fy-62,30,16);
    for(let i=0;i<4;i++)rect(g,"#d9b36a",x+96+i*16,by+18+(i%2)*3,12,10);rect(g,"#5a4632",x+92,by+29,76,3);
  }
  if(s.tipo==="archivo"){
    for(let i=0;i<Math.floor(dw/56);i++){const a=dx+i*56;caja(g,"#6b5a45",a,by+2,50,wf-by+33,1,"#201a15",1.2);for(let f=0;f<4;f++){rect(g,"#463a2c",a+2,by+6+f*17,46,14);for(let k=0;k<7;k++)rect(g,["#e8dfc9","#c9b98f","#d9a25c","#9db4c7"][(k*3+f+i)%4],a+4+k*6,by+7+f*17+(k%3),5,13-(k%3));}}
    caja(g,"#7a6a55",x+w-92,fy-14,36,12,1,"#201a15");circ(g,"#201a15",x+w-86,fy-1,2.4);circ(g,"#201a15",x+w-62,fy-1,2.4);
  }
  if(s.tipo==="pruebas"){
    s.st.forEach((c,i)=>{caja(g,"#d7dade",c-34,fy-27,76,7,1,"#2a2622");rect(g,"#8f969e",c-30,fy-20,4,20);rect(g,"#8f969e",c+34,fy-20,4,20);
      caja(g,"#2c3138",c-20,fy-58,44,30,2,"#0e0d0c");rect(g,"#0d1a14",c-16,fy-54,36,22);caja(g,"#8d6b47",c+28,fy-40,8,12,1);circ(g,"#d33",c+32,fy-43,2);});
    for(let i=0;i<Math.floor(dw/82);i++){cuadro(g,dx+12+i*82,by+4,36,17,["#6fa8dc","#93c47d","#e6b8af"][i%3]);}
    planta(g,x+w-44,fy);
  }
  if(s.tipo==="correo"){
    rect(g,"#8a6b48",x+36,by+1,w-72,7);rect(g,"#b08d63",x+36,by+1,w-72,2);
    for(let i=0;i<Math.floor((w-80)/34);i++){const a=x+42+i*34;rect(g,"#8a6b48",a+11,by+8,5,12);caja(g,"#9c8466",a,by+20,27,30,1,"#231a13",1.1);rect(g,"#1e1712",a+4,by+23,19,8);rect(g,"#f5f2ea",a+6,by+26,15,5);rect(g,"#e2d3b4",a+4,by+35,19,2);rect(g,"#e2d3b4",a+4,by+41,19,2);}
    s.st.forEach(c=>{mesa(g,c+14,fy,58);rect(g,"#f2efe6",c+2,fy-30,22,4);rect(g,"#e6dcc6",c+4,fy-33,18,3);});
  }
  if(s.tipo==="comedor"){
    caja(g,"#6b4c33",x+46,fy-34,150,34,1,"#1e1712",1.3);rect(g,"#d6cfbf",x+42,fy-37,158,4);
    for(let i=0;i<3;i++)caja(g,"#3a2c1f",x+52+i*48,fy-28,40,22,1,"#1e1712");
    caja(g,"#3e4247",x+58,fy-58,26,21,2,"#0e0d0c");rect(g,"#c9c6bb",x+62,fy-54,18,6);rect(g,"#1b1a18",x+68,fy-46,6,8);caja(g,"#fff",x+95,fy-44,8,7,1,"#333");caja(g,"#fff",x+108,fy-44,8,7,1,"#333");
    repisa(g,x+52,by+24,130);
    [.56,.8].forEach(f=>{const cx=x+w*f;caja(g,"#eceae4",cx-40,fy-23,80,5,2,"#201a15");rect(g,"#888",cx-2.5,fy-18,5,18);rect(g,"#777",cx-16,fy-1.4,32,1.4);rect(g,"#c0504d",cx-18,fy-27,9,4);caja(g,"#fff",cx+9,fy-29,7,6,1,"#444");});
    caja(g,"#c0392b",x+w-96,fy-64,36,64,3,"#201a15",1.5);rect(g,"#9ad8f0",x+w-90,fy-58,24,28);for(let f=0;f<3;f++)for(let k=0;k<3;k++)rect(g,["#f2c230","#e8eef2","#4f81bd"][(f+k)%3],x+w-88+k*7.5,fy-55+f*9,5,7);rect(g,"#201a15",x+w-90,fy-22,24,7);
  }
  if(s.tipo==="despacho"){
    const cx=x+w/2;caja(g,"#2d4a68",x+46,by+2,84,50,1,"#3b3631",2.4);
    const gv=g.createLinearGradient(0,by+2,0,by+52);gv.addColorStop(0,"#ffd9a0");gv.addColorStop(1,"#7fb4d4");g.fillStyle=gv;g.fillRect(x+49,by+5,78,44);rect(g,"#3b3631",x+87,by+3,2,48);
    for(let i=0;i<5;i++)rect(g,"#40506a",x+52+i*15,by+44-(i*7%17),12,8+(i*7%17));
    caja(g,"#f4efe2",x+w-122,by+2,76,48,1,"#5a4632",2);for(let i=0;i<3;i++){rect(g,"#c9c2b3",x+w-118+i*24,by+7,21,2);for(let k=0;k<3-(i%2);k++)rect(g,["#fbbf24","#93c5fd","#86efac"][(i+k)%3],x+w-117+i*24,by+12+k*11,19,9);}
    caja(g,"#8a5a36",cx-66,fy-32,132,8,3,"#201a15",1.5);rect(g,"#6b452a",cx-58,fy-24,9,24);rect(g,"#6b452a",cx+49,fy-24,9,24);rect(g,"#7a4e2e",cx+10,fy-24,38,16);
    caja(g,"#22262b",cx-15,fy-58,34,25,2,"#0e0d0c");rect(g,"#22262b",cx-1,fy-34,6,2);planta(g,x+44,fy,1.15);
  }
  if(s.tipo==="banquillo"){
    caja(g,"#5b6b72",x+50,fy-22,w-110,8,3,"#1c1712",1.4);caja(g,"#71858d",x+50,fy-44,w-110,22,3,"#1c1712",1.4);rect(g,"#3f4a50",x+60,fy-14,5,14);rect(g,"#3f4a50",x+w-74,fy-14,5,14);
    for(let i=0;i<3;i++)caja(g,"#8fa3ab",x+60+i*((w-132)/3),fy-40,(w-146)/3,16,3,"#3f4a50");
    cuadro(g,x+w/2-22,by+2,44,22,"#a8c6b8");reloj(g,x+58,by+13);planta(g,x+w-46,fy);
  }
  if(s.tipo==="recepcion"){
    const cx=x+w*.42;caja(g,"#7b5a3e",cx-110,fy-34,220,34,2,"#201a15",1.6);rect(g,"#c8a982",cx-114,fy-38,228,5);rect(g,"#5e4530",cx-104,fy-26,208,2);
    pantalla(g,cx-50,fy-38);caja(g,"#d1d5d8",cx+36,fy-44,20,6,1,"#333");circ(g,"#e8b923",cx+70,fy-41,3.5);
    for(let i=0;i<4;i++)rect(g,"#c9a35a",x+78+i*32,by+4,20,28);
    caja(g,"#1b1a18",cx-58,by+2,116,20,2,"#3b3631",2);g.fillStyle="#ffe7a3";g.font="800 11px 'Segoe UI',sans-serif";g.textAlign="center";g.fillText("RECEPCIÓN",cx,by+16);
    planta(g,x+50,fy,1.3);planta(g,x+w-168,fy,1.3);
    caja(g,"#b9dbe8",x+w-118,fy-72,74,72,1,"#39424a",2.4);rect(g,"#39424a",x+w-82,fy-72,2,72);
  }
  if(s.tipo==="visitas"){
    caja(g,"#6f4e7a",x+60,fy-28,150,12,4,"#1c1712",1.4);caja(g,"#8a6596",x+60,fy-46,150,20,5,"#1c1712",1.4);rect(g,"#3e2b45",x+68,fy-16,5,16);rect(g,"#3e2b45",x+196,fy-16,5,16);
    caja(g,"#22262b",x+w-150,by+4,76,44,2,"#0e0d0c",1.5);caja(g,"#7b5a3e",x+w-160,fy-18,96,18,1,"#201a15");
    cuadro(g,x+76,by+2,46,24,"#d9a25c");planta(g,x+w-46,fy);reloj(g,x+160,by+15);
  }
  if(s.tipo==="servidores"){
    for(let i=0;i<Math.floor((w-90)/16);i++)caja(g,"#171b21",x+44+i*16,by-1,15,wf-by+22,1,"#0a0c0f");
    for(let i=0;i<Math.floor((w-120)/52);i++){if(i%6===5)continue;const a=x+56+i*52;caja(g,"#1c2128",a,fy-58,46,58,1,"#0b0d10",1.2);rect(g,"#2f3742",a+2,fy-56,42,2.5);for(let f=0;f<8;f++)rect(g,f%3?"#2a313a":"#252b33",a+3,fy-51+f*6.3,40,4.4);}
    rect(g,"#6b7685",x+50,by-3,w-100,4);linea(g,"#f2c230",1,x+50,by-1,x+w-50,by-1);
  }
  if(!on){g.fillStyle="rgba(8,10,16,.52)";g.fillRect(x,y,w,s.h);for(let i=0;i<5;i++){rect(g,"rgba(40,38,34,.45)",x+s.w*.32,by+6+i*12,s.w*.36,8);}caja(g,"#d8d3c7",x+w/2-30,by+12,60,20,2,"#2a2622",1.4);g.fillStyle="#2b2622";g.font="800 10.5px 'Segoe UI',sans-serif";g.textAlign="center";g.fillText("CERRADO",x+w/2,by+26);}
}

/* ---------- partes vivas (v2): las máquinas van siempre; lo que parece trabajo, solo si alguien trabaja ---------- */
function humo(g,s,t,cx){
  for(let i=0;i<7;i++){const f=((t*.32+i/7)%1),y=s.fy-44-f*62,x=cx+Math.sin(f*7+i)*(5+f*11),r=4+f*13;g.fillStyle="rgba(58,54,54,"+(.5*(1-f)).toFixed(3)+")";g.beginPath();g.arc(x,y,r,0,7);g.fill();}
}
function vivas(g,s,est,t,mov){
  const {x,y,w,fy}=s,by=y+27,dS=datos[s.id]||{},run=(dS.gente||[]).some(p=>p.est==="trabaja"),amb=est!=="cerrado",fal=est==="fallo",tt=mov?t:1.3;
  if(s.tipo==="oficina"){s.st.forEach((c,i)=>{const on=run;rect(g,on?(Math.sin(tt*5+i*2)>.86?"#b8ffd0":"#6ef58a"):fal?"#7a2d2d":"#3a4048",c+9,fy-42,18,11);if(on)for(let l=0;l<3;l++)rect(g,"#14532d",c+11,fy-40+l*3,6+((tt*4+l*3+i)|0)%10,1);});}
  if(s.tipo==="reuniones"){const cx=x+w/2;g.strokeStyle="#e05a47";g.lineWidth=2.2;g.beginPath();const pts=[[-62,29],[-40,20],[-18,26],[10,10],[34,18],[62,5]],n=run?Math.min(pts.length,2+((tt*1.1)%5|0)):pts.length;pts.slice(0,n).forEach((p,i)=>i?g.lineTo(cx+p[0],by+p[1]):g.moveTo(cx+p[0],by+p[1]));g.stroke();if(run)circ(g,"#5cf27a",cx,fy-29,1.6+Math.sin(tt*5)*.6);}
  if(s.tipo==="taller"){
    const a=x+44,bw=w-88,paso=74;rect(g,"#3c4148",a,fy-21,bw,4);
    for(let d=0;d<bw;d+=9)rect(g,"#1a1d21",a+((d+(amb?tt*30:0))%bw),fy-21,2,4);
    for(let i=0;i<Math.ceil(bw/paso);i++){const px=a+((i*paso+(amb?tt*30:6))%bw);caja(g,i%2?"#d9b36a":"#c79a52",px-7,fy-34,16,13,1,"#3a2a12",1);rect(g,"#f5f2ea",px-3,fy-30,8,5);}
    g.save();g.translate(x+66,fy-44);g.rotate(amb?tt*2:.4);g.strokeStyle="#2b2f36";g.lineWidth=3;for(let k=0;k<4;k++){g.rotate(Math.PI/4);g.beginPath();g.moveTo(-10,0);g.lineTo(10,0);g.stroke();}circ(g,"#d3a45d",0,0,6);circ(g,"#2b2f36",0,0,2);g.restore();
    rect(g,amb?(Math.sin(tt*6)>0?"#5cf27a":"#1f6b39"):fal?"#ef4444":"#555",x+w-58,fy-58,5,5);
  }
  if(s.tipo==="archivo"){const on=amb;const px=x+70+((Math.sin(tt*.7)+1)/2)*(w-170);if(on){rect(g,"#7d8896",x+60,y+24,w-120,2);caja(g,"#d9b36a",px-8,y+27,18,11,1,"#3a2a12");}}
  if(s.tipo==="pruebas"){s.st.forEach((c,i)=>{g.strokeStyle=fal?"#ef4444":est==="cerrado"?"#2f5e49":"#57f39a";g.lineWidth=1.3;g.beginPath();for(let k=0;k<=36;k++){const v=fal?(k%9<2?-7:3):Math.sin(k*.45+(amb?tt*5:0)+i)*(amb?7:1.4);k?g.lineTo(c-16+k,fy-43+v):g.moveTo(c-16,fy-43+v);}g.stroke();});}
  if(s.tipo==="correo"){const n=3;for(let i=0;i<n;i++){const f=amb?((tt*.28+i/n)%1):.3+i*.2;caja(g,"#e8c26a",x+42+f*(w-100),by+1.5,17,5.5,2.4,"#5a431a",.9);}s.st.forEach((c,i)=>{if(run&&Math.sin(tt*2.4+i*2)>.4)rect(g,"#f2efe6",c+2,fy-38-(tt*7%6),20,3);});}
  if(s.tipo==="comedor"&&mov){for(let i=0;i<3;i++){const f=(t*.45+i/3)%1;g.fillStyle="rgba(255,255,255,"+(.5*(1-f)).toFixed(3)+")";g.beginPath();g.arc(x+71+Math.sin(f*7)*3,y+s.h-82-f*22,2+f*3,0,7);g.fill();}}
  if(s.tipo==="despacho"){const cx=x+w/2,pila=dS.pila||0;rect(g,pila?"#ffb36b":"#9ad8f0",cx-12,fy-55,28,18);for(let i=0;i<pila;i++)caja(g,"#fff",cx+26+(i%2),fy-36-i*4,26,3.6,.5,"#9a8f7c",.7);if(pila){const v=mov?Math.sin(t*5)*.5+.5:1;circ(g,"rgba(249,115,22,"+(.2+v*.28).toFixed(3)+")",x+w-34,y+24,12);circ(g,"#f97316",x+w-34,y+24,4.4);}}
  if(s.tipo==="visitas"){rect(g,mov&&Math.sin(t*3)>.3?"#8fd3f0":"#6fb2d4",x+w-146,by+8,68,36);for(let l=0;l<3;l++)rect(g,"rgba(255,255,255,.7)",x+w-140,by+13+l*7,24+((tt*2+l*3)|0)%34,2);}
  if(s.tipo==="recepcion"){const cx=x+w-81,a=mov?(t*.7)%Math.PI:.6;linea(g,"#39424a",2,cx+Math.cos(a)*32,fy-36,cx-Math.cos(a)*32,fy-36);linea(g,"#39424a",1.5,cx+Math.cos(a+Math.PI/2)*32,fy-40,cx-Math.cos(a+Math.PI/2)*32,fy-32);}
  if(s.tipo==="servidores"){
    const cols=["#5cf27a","#5cc8f2","#f2c230"];for(let i=0;i<Math.floor((w-120)/52);i++){if(i%6===5)continue;const a=x+56+i*52;for(let f=0;f<8;f++){if((f+i)%3===0)continue;const on=!mov||Math.sin(t*(2.7+(i%4))+f*1.7+i)>-.2;rect(g,on?cols[(i+f)%3]:"#1a2028",a+6,fy-50+f*6.3,2.4,2.2);rect(g,on?cols[(i+f+1)%3]:"#1a2028",a+11,fy-50+f*6.3,2.4,2.2);}}
    for(const fx of [x+w-40,x+40]){g.save();g.translate(fx,y+40);circ(g,"#2a313a",0,0,12);g.rotate(tt*5);g.fillStyle="#8fa3b8";for(let k=0;k<4;k++){g.rotate(Math.PI/2);g.beginPath();g.moveTo(0,0);g.lineTo(-3,-10);g.lineTo(3,-10);g.fill();}g.restore();}
  }
  if(fal) alarma(g,s,t,mov);
}
function alarma(g,s,t,mov){
  const {x,y,w,fy}=s;
  {
    const p=mov?(Math.sin(t*5.2)+1)/2:.7;g.fillStyle="rgba(230,40,40,"+(.08+p*.2).toFixed(3)+")";g.fillRect(x,y,w,s.h);
    const bx=x+w-46,byy=y+22;circ(g,"#5a1a1a",bx,byy,6);circ(g,mov&&p<.3?"#7f1d1d":"#ef4444",bx,byy,4.5);
    if(mov){g.save();g.beginPath();g.rect(x,y,w,s.h);g.clip();g.translate(bx,byy);g.rotate(t*3.4);g.fillStyle="rgba(255,70,60,.2)";g.beginPath();g.moveTo(0,0);g.arc(0,0,70,-.35,.35);g.closePath();g.fill();g.restore();}
    const hx=s.st[0]+18;humo(g,s,mov?t:1.7,hx);
    if(mov&&(t*7%1)<.34){for(let i=0;i<3;i++)rect(g,"#ffe08a",hx-8+rnd(0,16),fy-46+rnd(0,12),1.6,1.6);}
  }
}

/* ---------- vida: actores, ascensor y escaleras (v2) ---------- */
const LX=ROCA+ASC/2, ESC0=14, ESC1=ROCA-14, RELLANO=ROCA-24;
const asc={y:0,estado:"quieto",puerta:0,t:0,q:[],dentro:[],destino:0};
const bichos={gato:{x:0,d:1,v:17,pausa:0,mimo:0},robot:{x:0,d:1}};
let actores=[], prevTrab={}, primera=true, relojV=0;
const GLOBO={arranca:"avisada",avisada:"avisada",sinsenal:"fallo",espera:"persona"};
const PMED=(RefugioArte.PUERTA.p0+RefugioArte.PUERTA.p1)/2, PSUELTO=.34;
let nav=null, ext=null, ultimaSinc=0, saltoSinc=false; const puertasV=new Map();
const yDe=r=>r===-1&&ext?ext.Y:pisos[r];   // v602: la planta -1 es el exterior
const puertaV=id=>{ let p=puertasV.get(id); if(!p){ p={a:0,uso:new Set(),t:0}; puertasV.set(id,p); } return p; };
function plan(de,fa,x){
  if(!nav) return [{k:"walk",x}];
  return nav.ruta({r:de.r,x:de.x},{r:fa,x},{preferir:Math.random()<.45?"escalera":"ascensor"})||[];
}
const puestosDe=s=>{ const a=RefugioArte.de(s.tipo); return a&&a.puestos?a.puestos(s):s.st.map(x=>({x:x-2,p:.5})); };
function sitioDe(s,est,i,n){
  if(est==="trabaja"){ const ps=puestosDe(s), c=ps[i%ps.length]; return {x:c.x+(i>=ps.length?26:0),pose:"sit",p:c.p}; }
  if(est==="libre") return {x:Math.round(s.x+s.w*(.56+.24*(i%2))-20+(i>>1)*16),pose:"bench",p:.3};
  if(est==="camilla") return {x:Math.round(s.x+62+i*Math.min(62,(s.w-110)/Math.max(1,n))),pose:"bench",p:.5};
  const paso=Math.min(58,(s.w-110)/Math.max(1,n));
  return {x:Math.round(s.x+s.w-48-(n-1-i)*paso),pose:"stand",p:.2+(i%3)*.07};
}
function suelta(e){
  const iba=asc.dentro.some(c=>c.a===e);
  asc.q=asc.q.filter(c=>c.a!==e); asc.dentro=asc.dentro.filter(c=>c.a!==e); e.enAsc=false; e.q=[]; e.habla=false;
  if(e.puerta){ puertaV(e.puerta).uso.delete(e); e.puerta=null; }
  if(iba) e.x=LX;
  if(pisos.length){ let k=0; pisos.forEach((y,i)=>{ if(Math.abs(y-e.y)<Math.abs(pisos[k]-e.y)) k=i; }); if(ext&&Math.abs(ext.Y-e.y)<Math.abs(pisos[k]-e.y)) k=-1; e.y=yDe(k); e.r=k; }
  if(nav) e.x=nav.sacaDeHueco(e.r,e.x);
}
const destinoRelevo=(s,ia)=>{ const o=actores.find(x=>x.ia===ia&&x.sala.id===s.id); return o?o.x-16:s.st[0]+16; };
function colocaGente(){
  const quiere=[];
  salas.forEach(s=>{ const d=datos[s.id]; if(!d) return; const por={}; d.gente.forEach(p=>{ const k=p.est==="trabaja"?"t":p.est==="libre"?"l":p.est==="camilla"?"c":"o"; (por[k]=por[k]||[]).push(p); });
    Object.values(por).forEach(l=>l.forEach((p,i)=>quiere.push({...p,sala:s,sitio:sitioDe(s,p.est,i,l.length)}))); });
  const resto=[...actores], pares=[], nuevos=[];
  const toma=(q,f)=>{ const k=resto.findIndex(e=>e.ia===q.ia&&f(e)); return k<0?null:resto.splice(k,1)[0]; };
  quiere.forEach(q=>{ const e=toma(q,x=>x.sala.id===q.sala.id&&!x.yendo); if(e) pares.push([q,e]); else nuevos.push(q); });
  nuevos.forEach(q=>pares.push([q,toma(q,x=>!x.yendo)||toma(q,()=>true)]));
  const relevo={}; salas.forEach(s=>{ const ahora=new Set((datos[s.id]?.gente||[]).filter(p=>p.est==="trabaja").map(p=>p.ia)), antes=prevTrab[s.id]||new Set(), entra=[...ahora].filter(x=>!antes.has(x)), sale=[...antes].filter(x=>!ahora.has(x)); if(entra.length&&sale.length) sale.forEach(ia=>{ relevo[ia+"@"+s.id]=entra[0]; }); });
  const instant=primera||saltoSinc||document.hidden||menosMov.matches||ligeroPedido(), vivos=[]; saltoSinc=false;   // v602: al abrir o al volver tras un rato, cada cual ya está en su sitio, sin desfile
  const planta_=(e,q)=>{ e.x=q.sitio.x; e.y=q.sala.fy; e.r=q.sala.r; e.q=[]; e.pose=q.sitio.pose; e.dir=1; e.lleva=false; e.p=e.pObj=q.sitio.p; };
  pares.forEach(([q,e])=>{
    if(!e){ e={ia:q.ia,x:ext?ext.X0:LX,y:ext?ext.Y:q.sala.fy,r:ext?-1:q.sala.r,dir:1,pose:"walk",ph:rnd(0,6),q:[],lleva:false,enAsc:false,b:0,sala:q.sala}; if(instant) planta_(e,q); else e.q=plan(e,q.sala.r,q.sitio.x); e.destX=q.sitio.x; }
    else if(e.sala.id!==q.sala.id||e.yendo){
      const de=e.sala, B0=relevo[e.ia+"@"+de.id]; suelta(e); e.lleva=!!B0;
      if(instant) planta_(e,q); else e.q=[...(B0?[{k:"walk",x:destinoRelevo(de,B0)},{k:"do",pose:"stand",dur:.9,fn(){ e.lleva=false; }}]:[]),...plan(B0?{r:e.r,x:destinoRelevo(de,B0)}:e,q.sala.r,q.sitio.x)];
      e.destX=q.sitio.x;
    }
    else if(q.est==="libre"&&e.est==="libre"){ if(instant) planta_(e,q); }
    else if(e.est!==q.est||e.destX!==q.sitio.x){ suelta(e); e.lleva=false; if(instant) planta_(e,q); else e.q=plan(e,q.sala.r,q.sitio.x); e.destX=q.sitio.x; }
    e.sala=q.sala; e.est=q.est; e.a=q.a; e.sitio=q.sitio; e.yendo=false; e.libre=q.est==="libre"; vivos.push(e);
  });
  // los que ya no están en ninguna sala se van por el ascensor (sin inventar adónde)
  resto.forEach(e=>{ if(instant) return; if(e.yendo){ vivos.push(e); return; } const B0=relevo[e.ia+"@"+e.sala.id]; suelta(e); e.lleva=!!B0; e.est="sale"; e.libre=false; e.yendo=true; e.q=[...(B0?[{k:"walk",x:destinoRelevo(e.sala,B0)},{k:"do",pose:"stand",dur:.9,fn(){ e.lleva=false; }}]:[]),...(ext?plan(B0?{r:e.r,x:destinoRelevo(e.sala,B0)}:e,-1,ext.X0):plan(B0?{r:e.r,x:destinoRelevo(e.sala,B0)}:e,e.r,LX)),{k:"fin"}]; vivos.push(e); });
  actores=vivos; prevTrab={}; salas.forEach(s=>{ prevTrab[s.id]=new Set((datos[s.id]?.gente||[]).filter(p=>p.est==="trabaja").map(p=>p.ia)); }); primera=false;
}
// Vida de libre: solo por el comedor, el rellano y el ascensor. Nunca entra en la sala de un tema ni usa una mesa de trabajo.
function vidaLibre(a,dt){
  if(a.pose==="walk") a.pose="stand";
  a.espera=(a.espera===undefined?rnd(.4,2.5):a.espera)-dt; if(a.espera>0) return; a.espera=rnd(.8,2.4);
  const c=a.sala, paseo=()=>rnd(c.x+50,c.x+c.w-120), r=Math.random();
  if(a.r!==c.r||(nav&&nav.zonaDe(a.r,a.x)!==nav.zonaDe(c.r,c.x+1))){ a.q=plan(a,c.r,paseo()); return; }
  if(r<.3){ a.q=[{k:"walk",x:c.x+71+rnd(-10,34)},{k:"do",pose:"stand",dur:rnd(2.4,4.4),mira:-1},{k:"walk",x:paseo()}]; return; }
  if(r<.52){ const m=c.x+c.w*(Math.random()<.5?.56:.8)-20; a.q=[{k:"walk",x:m},{k:"do",pose:"bench",dur:rnd(4,8)},{k:"do",pose:"stand",dur:.25}]; return; }
  if(r<.78){ const o=actores.find(x=>x!==a&&x.libre&&!x.q.length&&!x.enAsc&&x.r===a.r&&x.sala===c);
    if(o){ const m=clampN((a.x+o.x)/2,c.x+60,c.x+c.w-120), dur=rnd(3,5.5); a.q=[{k:"walk",x:m-13},{k:"do",pose:"stand",dur,habla:true,mira:1}]; o.q=[{k:"walk",x:m+13},{k:"do",pose:"stand",dur,habla:true,mira:-1}]; o.espera=rnd(.8,2); return; } }
  if(r>.84&&pisos.length>1&&nav&&nav.zonaDe(c.r,c.x+1)===1){ let f=Math.floor(Math.random()*pisos.length); if(f===a.r) f=(f+1)%pisos.length; a.q=[...plan(a,f,RELLANO),{k:"do",pose:"stand",dur:rnd(1.2,2.6)},...plan({r:f,x:RELLANO},c.r,paseo())]; return; }
  a.q=[{k:"walk",x:paseo()},{k:"do",pose:"stand",dur:rnd(1.8,4.2)}];
}
function pasoActor(a,dt){
  a.ph+=dt*(a.pose==="walk"?9:3);
  if(a.b>0) a.b=Math.max(0,a.b-dt*1.8);
  const t=a.q[0];
  if(a.p===undefined) a.p=a.pObj=(a.sitio&&a.sitio.p)||PSUELTO;
  const sig=a.q[1]; a.pObj=t&&(t.k==="puerta"||(t.k==="walk"&&sig&&sig.k==="puerta"))?PMED:!t||a.q.length===1?((a.sitio&&a.sitio.p)||PSUELTO):PSUELTO;
  a.p+=(a.pObj-a.p)*Math.min(1,dt*3.4);
  if(!t){ a.habla=false; if(a.libre) vidaLibre(a,dt); else if(a.sitio){ a.pose=a.sitio.pose; if(a.pose==="sit") a.dir=1; } return; }
  if(t.k==="fin"){ a.fuera=true; a.q=[]; return; }
  if(t.k==="walk"){
    const d=t.x-a.x; a.pose="walk"; a.habla=false; a.dir=d>=0?1:-1; const paso=46*dt;
    if(Math.abs(d)<=paso){ a.x=t.x; a.q.shift(); if(!a.q.length) a.pose="stand"; } else a.x+=Math.sign(d)*paso;
    a.y=yDe(a.r);
  }else if(t.k==="puerta"){
    const pu=puertaV(t.id); if(!t.pedida){ t.pedida=true; pu.uso.add(a); a.puerta=t.id; }
    a.dir=t.x>=a.x?1:-1; a.habla=false;
    if(pu.a<.86||Math.abs(a.p-PMED)>.05){ a.pose="stand"; return; }
    const d=t.x-a.x, paso=46*dt; a.pose="walk"; a.y=yDe(a.r);
    if(Math.abs(d)<=paso){ a.x=t.x; pu.uso.delete(a); a.puerta=null; a.q.shift(); } else a.x+=Math.sign(d)*paso;
  }else if(t.k==="climb"){
    if(t.p===undefined){ t.p=0; t.x0=a.x; t.y0=yDe(a.r); t.y1=yDe(t.to); a.dir=t.x>=a.x?1:-1; }
    t.p=Math.min(1,t.p+dt/1.5); a.pose="walk"; a.x=t.x0+(t.x-t.x0)*t.p; a.y=t.y0+(t.y1-t.y0)*t.p;
    if(t.p>=1){ a.r=t.to; a.y=t.y1; a.q.shift(); }
  }else if(t.k==="lift"){
    if(!t.pedido){ t.pedido=true; asc.q.push({a,de:a.r,a_:t.to}); }
    if(a.enAsc){ a.x+=(a.plaza-a.x)*Math.min(1,dt*7); a.pose=Math.abs(a.plaza-a.x)>.8?"walk":"stand"; a.dir=a.plaza>=a.x?1:-1; }
    else { const i=asc.q.findIndex(c=>c.a===a), ox=LX-15-Math.max(0,i)*9, d=ox-a.x; if(Math.abs(d)>.8){ a.x+=Math.sign(d)*Math.min(Math.abs(d),46*dt); a.pose="walk"; a.dir=Math.sign(d); } else { a.pose="stand"; a.dir=1; } }
  }else if(t.k==="do"){
    a.pose=t.pose; a.habla=!!t.habla; if(t.mira) a.dir=t.mira;
    if(t.dur!==undefined){ t.dur-=dt; if(t.dur<=0){ t.fn&&t.fn(); a.habla=false; a.q.shift(); } } else a.q.shift();
  }
}
function pasoAscensor(dt){
  const l=asc; if(!pisos.length) return;
  if(l.estado==="quieto"){
    if(l.dentro.length){ l.destino=l.dentro[0].a_; l.estado="mueve"; }
    else if(l.q.length){ l.destino=l.q[0].de; l.estado="mueve"; }
  }else if(l.estado==="mueve"){
    const o=yDe(l.destino), d=o-l.y, p=150*dt;
    if(Math.abs(d)<=p){ l.y=o; l.estado="abre"; } else l.y+=Math.sign(d)*p;
    l.dentro.forEach(c=>{ c.a.y=l.y; });
  }else if(l.estado==="abre"){
    l.puerta=Math.min(1,l.puerta+dt*3.2);
    if(l.puerta>=1){
      for(const c of l.dentro.filter(c=>c.a_===l.destino)){ c.a.enAsc=false; c.a.r=c.a_; c.a.y=yDe(c.a_); c.a.q.shift(); }
      l.dentro=l.dentro.filter(c=>c.a_!==l.destino);
      for(const c of l.q.filter(c=>c.de===l.destino).slice(0,4-l.dentro.length)){ c.a.enAsc=true; c.a.plaza=LX-9+l.dentro.length*7; c.a.y=l.y; l.dentro.push(c); }
      l.q=l.q.filter(c=>!c.a.enAsc); l.t=.85; l.estado="espera";
    }
  }else if(l.estado==="espera"){ l.t-=dt; if(l.t<=0) l.estado="cierra"; }
  else if(l.estado==="cierra"){ l.puerta=Math.max(0,l.puerta-dt*3.2); if(l.puerta<=0) l.estado="quieto"; }
}
function paso(dt){
  relojV+=dt;
  actores.forEach(a=>pasoActor(a,dt)); actores=actores.filter(a=>!a.fuera); pasoAscensor(dt);
  puertasV.forEach(p=>{ if(p.uso.size){ p.t=.3; p.a=Math.min(1,p.a+dt*3.6); } else if(p.t>0) p.t-=dt; else p.a=Math.max(0,p.a-dt*2.6); });
  const cg=salas.find(s=>s.kind==="comedor"), gt=bichos.gato;
  if(cg){ if(!gt.x) gt.x=cg.x+240; if(gt.pausa>0) gt.pausa-=dt; else { gt.x+=gt.d*gt.v*dt; if(gt.x>cg.x+cg.w-110){ gt.d=-1; gt.pausa=rnd(1,3); } if(gt.x<cg.x+230){ gt.d=1; gt.pausa=rnd(1,3); } } }
  const sv=salas.find(s=>s.kind==="servidores"), rb=bichos.robot;
  if(sv){ if(!rb.x) rb.x=sv.x+60; rb.x+=rb.d*26*dt; if(rb.x>sv.x+sv.w-60) rb.d=-1; if(rb.x<sv.x+40) rb.d=1; }
}

/* ---------- cámara (v2) ---------- */
let vw=0, vh=0, dpr=1, dprB=1, encuadrada=false;   // v748: dprB = la de mide (reposo); dpr = la de PINTADO (2/3 al mover la cámara)
const cam={x:600,y:600,z:.6}, obj={x:600,y:600,z:.6};
const EDIF_W=1200;
// v602: el exterior llena siempre la pantalla; el tope de alejar es ver el edificio entero con su ladera y su cielo
const zTodo=()=>ext?Math.min(vw/(EDIF_W+70),vh/(mundo.yEd1-mundo.yEd0)):Math.min(vw/mundo.w,vh/mundo.h);
// v625 (Humano: «en horizontal el edificio queda cortado»): con el móvil apaisado (html.apaisado, index.html) se puede alejar hasta ver
// el edificio ENTERO de alto (zTodo), aunque a los lados se vea más ladera; en vertical y en el PC, el tope de siempre
const apaisado=()=>document.documentElement.classList.contains("apaisado");
const zMin=()=>apaisado()&&ext?Math.min(zTodo(),Math.max(vw/mundo.w,vh/mundo.h,44/146)):Math.max(vw/mundo.w,vh/mundo.h,Math.min(zTodo(),.9),44/146);
const zMax=()=>Math.max(vw<600?2.1:2.6,Math.min(vw/200,vh/150));   // v622: de cerca, una sala llena la pantalla
function ajusta(c){
  const Wm=mundo.w, Hm=mundo.h, y0=mundo.y0;
  c.z=clampN(c.z,zMin(),zMax());
  const hx=vw/2/c.z, hy=vh/2/c.z;
  const x0m=mundo.x0||0; let a=x0m+hx, b=x0m+Wm-hx; if(Wm*c.z<=vw){ a=b=x0m+Wm/2; } c.x=clampN(c.x,Math.min(a,b),Math.max(a,b));
  let d=y0+hy, e=y0+Hm-hy; if(Hm*c.z<=vh){ d=e=y0+Hm/2; } c.y=clampN(c.y,Math.min(d,e),Math.max(d,e));
}
function vistaInicial(){
  // v602: de entrada se ve el exterior y el subsuelo a la vez, en escritorio y en móvil
  if(ext&&apaisado()){ vistaTodo(); }   // v625: el móvil apaisado, el edificio entero (al girarlo, también: «oficina-apaisado»)
  else if(ext&&vw<=860){ obj.z=Math.max(zMin(),.5); obj.x=Math.max(vw/2/obj.z-150,190); obj.y=ext.Y+vh*.25/obj.z; }
  else if(ext){ obj.z=Math.max(zMin(),zTodo()); obj.x=EDIF_W/2; obj.y=mundo.yEd0+vh/2/obj.z; }
  else { obj.z=zMin(); obj.x=mundo.w/2; obj.y=mundo.y0+mundo.h/2; }
  ajusta(obj); Object.assign(cam,obj);
}
const aPantalla=(x,y)=>[(x-cam.x)*cam.z+vw/2,(y-cam.y)*cam.z+vh/2];
let zoomVivo=false;
// v607: los rótulos de sala se mueven con UNA transformación de su capa, sin tocar 17 botones por fotograma.
// v623 (Humano: «los carteles que se adapten también cuando se amplía o se reduce, ahora el cambio es brusco»): con zoom se recolocan
// a su tamaño real en cada fotograma. Antes la capa entera se escalaba como una imagen (el texto crecía y menguaba) y al parar
// volvía de golpe a su tamaño de letra. Solo el arrastre sin zoom sigue moviendo la capa con una transformación.
let baseDOM=null; const ROT_MIN=.7, ROT_MAX=1.8;
// v666b (Humano: al reordenarse las salas «saltan de golpe» a su sitio nuevo): cada sala que cambia de sitio se desliza del viejo al
// nuevo en DESL_MS (suave al salir y al llegar). Solo se pinta desplazada (lienzo con una traslación, rótulo con el mismo desplazamiento);
// su sitio de verdad (navegación, gente, capas) ya es el nuevo, así que no se rehace ninguna capa ni lámina. Sin animación con menos
// movimiento, con el bucle parado, al abrir o al volver tras un rato.
const DESL_MS=420, desl=new Map();
function offDe(s){ const d=desl.get(s.id); if(!d) return null; const p=(ahoraMs()-d.t0)/DESL_MS; if(p>=1||!(p>=0)){ desl.delete(s.id); return null; } const k=1-p*p*(3-2*p); return [d.dx*k,d.dy*k]; }
function colocaSalas(){
  const prim=capaSalas.firstElementChild;
  // v624: solo se mueve la capa entera si el zoom es EXACTAMENTE el de la última colocación (antes, con menos de 1/10000 de diferencia; y
  // el bucle solo recolocaba si x+y+z cambiaba más de 0,0005: al final de cada zoom el lienzo seguía y los rótulos se quedaban atrás)
  if(!desl.size&&baseDOM&&prim===baseDOM.n&&baseDOM.vw===vw&&baseDOM.vh===vh&&cam.z===baseDOM.z){
    const tx=(baseDOM.x-cam.x)*cam.z, ty=(baseDOM.y-cam.y)*cam.z; capaSalas.style.transform=`translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px)`; return; }
  capaSalas.style.transform="none"; baseDOM={n:prim,x:cam.x,y:cam.y,z:cam.z,vw,vh};
  // v624 (Humano: «los rótulos no escalan a la vez que el zoom»): placas, barras de tiempo y globos crecen con el edificio en el mismo
  // fotograma (--e = zoom), con tope para que de lejos se lean y de cerca no tapen la sala. Antes, siempre del mismo tamaño en pantalla.
  const e=clampN(cam.z,ROT_MIN,ROT_MAX).toFixed(4); if(capaSalas._e!==e){ capaSalas._e=e; capaSalas.style.setProperty("--e",e); }
  capaSalas.querySelectorAll(".rv-sala").forEach(b=>{ const s=salas[+b.dataset.i]; if(!s) return; const o=offDe(s), [px,py]=aPantalla(s.x+(o?o[0]:0),s.y+(o?o[1]:0)), w=s.w*cam.z, h=s.h*cam.z;
    b.style.transformOrigin="0 0"; b.style.transform=`translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; if(b._w!==w||b._h!==h){ b._w=w; b._h=h; b.style.width=w.toFixed(1)+"px"; b.style.height=h.toFixed(1)+"px"; }
    const lej=w<110; if(b.classList.contains("lejos")!==lej) b.classList.toggle("lejos",lej); });
}
function mide(){   // v637: a pantalla completa, sin la franja de arriba que deja la barra de estado (pwa.js: padding-top = safe-area)
  const ancho=vista.clientWidth||rv.clientWidth; if(!ancho) return;
  const movil=innerWidth<=860, barra=rv.querySelector(".rv-barra"), alto=Math.round((ext?mundo.yEd1-mundo.yEd0:mundo.h)*ancho/(ext?EDIF_W:mundo.w)), tope=apaisado()?Math.max(160,innerHeight-barra.offsetHeight):movil?Math.max(340,innerHeight-150):Math.max(420,innerHeight-96), objetivo=(lleno||soloOn()?Math.max(apaisado()?160:200,innerHeight-barra.offsetHeight-(parseFloat(getComputedStyle(cajaT).paddingTop)||0)):movil||apaisado()?tope:Math.min(alto,tope))+"px";   // v625: apaisado, la caja cabe en la pantalla
  if(vista.style.height!==objetivo) vista.style.height=objetivo;
  const nw=vista.clientWidth, nh=vista.clientHeight, nd0=Math.min(2,devicePixelRatio||1), nd=window.PerfilPintado?window.PerfilPintado.dprEfectivo(nd0,nw,nh,perfilAct()):nd0; if(!nw||!nh) return;   // v745: en el portátil ≤1920x1080 px
  if(nw!==vw||nh!==vh||nd!==dprB){ vw=nw; vh=nh; dprB=nd; dpr=nd; lienzo.width=Math.round(vw*dpr); lienzo.height=Math.round(vh*dpr); }
  if(!encuadrada&&salas.length){ vistaInicial(); encuadrada=true; } else { ajusta(obj); ajusta(cam); }
  colocaSalas(); despierta();
}
function ajustaYa(){ if(!corre()){ Object.assign(cam,obj); colocaSalas(); pintaQuieto(); } else despierta(); }
/* v620 (Humano: «cuando aumento y disminuyo el cambio no es fluido, es hyper radical»): el zoom se ancla a lo que SE VE bajo el
   cursor (la cámara, no el destino) y el bucle lo acerca en escala logarítmica con ese punto quieto en cada fotograma, con un tope de
   velocidad. Antes x, y y z se acercaban cada una por su lado: el punto bajo el cursor se iba de lado y volvía, y varias muescas
   seguidas daban un primer fotograma de golpe. */
const VZ=2.6;   // tope de velocidad del zoom: ln(z) por segundo (a 60 Hz, ≤4,4 % por fotograma)
let ancla=null;
function zoomEn(f,sx=vw/2,sy=vh/2){
  const vivo=corre(), b=vivo?cam:obj, z=clampN(obj.z*f,zMin(),zMax()), wx=(sx-vw/2)/b.z+b.x, wy=(sy-vh/2)/b.z+b.y;
  obj.z=z; obj.x=wx-(sx-vw/2)/z; obj.y=wy-(sy-vh/2)/z; ajusta(obj); ancla=vivo?{sx,sy,wx,wy}:null; ajustaYa();
}
// Un paso de cámara hacia obj. Con ancla, el punto (wx,wy) sigue en (sx,sy); si obj ha cambiado por otra vía (arrastre, flechas,
// foco, ver todo), el ancla ya no lleva a obj y se suelta: x e y vuelven a acercarse solas, como antes.
function pasoCam(dt,k){
  if(ancla){ const t={z:obj.z,x:ancla.wx-(ancla.sx-vw/2)/obj.z,y:ancla.wy-(ancla.sy-vh/2)/obj.z}; ajusta(t); if(Math.abs(t.x-obj.x)>.5||Math.abs(t.y-obj.y)>.5||Math.abs(t.z-obj.z)>1e-6) ancla=null; }
  const lz=Math.log(cam.z), lo=Math.log(obj.z), llega=Math.abs(lo-lz)<2e-4, lim=VZ*dt, z=llega?obj.z:Math.exp(lz+clampN((lo-lz)*k,-lim,lim));
  if(ancla){ if(llega){ cam.z=obj.z; cam.x=obj.x; cam.y=obj.y; ancla=null; return; } cam.z=z; cam.x=ancla.wx-(ancla.sx-vw/2)/z; cam.y=ancla.wy-(ancla.sy-vh/2)/z; ajusta(cam); return; }
  cam.z=z; cam.x+=(obj.x-cam.x)*k; cam.y+=(obj.y-cam.y)*k;
}
function verTodo(){ vistaTodo(); ajusta(obj); ajustaYa(); }
const vistaTodo=()=>{ obj.z=Math.max(zMin(),ext?zTodo():0); if(ext){ obj.x=EDIF_W/2; obj.y=mundo.yEd0+vh/2/obj.z; } else { obj.x=mundo.w/2; obj.y=mundo.y0+mundo.h/2; } };

/* ---------- pulsar una sala ---------- */
// v619 (Humano: «quítame el cacharro este y ábreme directamente el hilo cuando le dé»): ya no hay ficha lateral. Un clic o toque
// (sin arrastre) en un tema abre su hilo, lo que hacía el botón «Abrir el tema»; el despacho abre «lo que te espera», como su
// botón; las salas sin hilo (comedor, servidores…) no abren nada.
const botonDe=id=>{ const i=salas.findIndex(s=>s.id===id); return i<0?null:capaSalas.querySelector(`.rv-sala[data-i="${i}"]`); };
function entraSala(id){
  const s=salas.find(x=>x.id===id); if(!s) return;
  const destino=s.kind==="tema"?s.abrir:s.kind==="despacho"?"__temas":""; if(!destino) return;
  if(destino==="__temas") ponLleno(false); if(typeof abrir==="function") abrir(destino);
}

/* ---------- dibujar ---------- */
/* v666 (26/11, Humano: «ahora a ver las alfombras, detalles y puertas que parpadea y popin»; jefe: «que no se rehaga ninguna capa de casco,
   puertas, alfombras ni detalles al parar el zoom ni al reordenar»). Grabado contra la producción a 3826×638 y 2560×1440 (dpr 1,5): en un
   paseo de zoom, arrastre y dos reordenaciones se rehacían 158 capas de las salas y 240 láminas. Causas: (1) el casco, las puertas y la
   alfombra iban en una lámina alineada con la pantalla: con cada zoom, paseo o reordenación (laminas.vacia) se rehacía, y mientras se
   copiaba la vieja escalada (con hasta 2,5 px de error) o se pintaba en vivo: al rehacerla, salto. (2) Las capas de las salas se hacían a
   la escala exacta del zoom (10 escalas) y con el detalle de esa escala (nivel 0-3: textos, notas, agujas del reloj…): al parar, la escala
   nueva se hacía en ese momento y entraban los detalles de golpe. (3) lodAhora (variantes) solo cambiaba al rehacer una lámina: las
   microanimaciones de la pared salían y entraban según qué sala se había rehecho la última.
   Ahora: el casco, las puertas y la alfombra se pintan en vivo en cada fotograma (son ~20 trazos por sala: lo mismo quieta que en marcha,
   sin lámina que rehacer). Las capas de las salas, con TODO el detalle (nivel 3) y solo en DOS escalas fijas (PISOS_S), se dejan hechas
   todas, de todas las salas, en el arranque, y no se tiran mientras la sala exista: al hacer zoom o al parar solo se cambia de una escala
   a otra ya hecha (con fundido), y al reordenar, la capa es de la sala (id, tipo, estado, tamaño), no de su sitio. */
const PISOS_S=innerWidth<=860?[1,2]:[1.5,3], LOD_S=3, escS=zd=>PISOS_S.find(e=>e>=zd*.92)||PISOS_S[PISOS_S.length-1];
const Cp=window.RefugioCapas, Ar=window.RefugioArte, capas=Cp.creaCache({reloj:()=>ahoraMs(),maxPx:innerWidth<=860?50e6:120e6,maxPre:innerWidth<=860?30e6:40e6}), laminas=Cp.creaLaminas(); let extCache=new Map(), ultZoom=0, zPrev=0;
// v626 (pruebas sin GPU): reloj de fotogramas fijo. Solo lo enciende una prueba con refugioVivo.relojFijo(ms): cada fotograma cuenta ms
// (1000/60) para el motor (paso, cámara, modo cámara, rueda y arrastre) aunque el equipo pinte a 6 fps. Por defecto 0: el reloj real.
let relojFijo=0, tFijo=0, nBucle=0; const ahoraMs=()=>relojFijo?tFijo:performance.now();
// Las salas aún sin arte propio usan sus muebles de antes dentro de la caja 3D: la tanda de salas las irá sustituyendo.
function defGenerica(s,est){
  const e=ESTADOS[est]||ESTADOS.fija, [l1,l2]=s.fija&&est==="fija"?["#f0dfba","#b99c70"]:e.luz;
  return {tono:{techo:mezcla(l2,"#1c1712",.62),lado:mezcla(l2,"#1c1712",.36),lado2:mezcla(l2,"#1c1712",.44),suelo:s.tipo==="servidores"?"#3c4450":"#94805f",junta:34},
    capas:[{id:"fondo",p:1,pinta(q,c){ Ar.kit.V(q,l1,l2,0,0,c.w,c.H); Ar.kit.R(q,"rgba(40,28,16,.32)",0,c.H-8,c.w,8); }},
      {id:"muebles",p:.62,pinta(q,c){ q.save(); q.translate(-s.x,-s.y); muebles(q,s,est); q.restore(); }}],
    vivas:{muebles(g,c){ vivas(g,s,est,c.t,c.mov); ambiente(g,s,c.t,c.mov); }}};
}
// v623: profundidad de las lámparas de una sala (van en su capa «primer»): ahí empieza su cono de luz
const pLampara=def=>{ const b=def.capas.find(x=>x.id==="primer"); return b?b.p:-.1; };
const defDe=(s,est)=>Ar.de(s.tipo)||defGenerica(s,est);
const baseDe=(s,est,d,band)=>s.id+"|"+band.id+"|"+est+"|"+(s.tipo==="despacho"?(d.pila||0)+"/"+(d.kan||[]).join("."):0)+"|"+s.w+"x"+s.h;
const pintaBanda=(s,est,band,lod)=>q=>band.pinta(q,{s,w:s.w,h:s.h,H:s.h-5,lod,on:est!=="cerrado",est});
function capaDe(s,est,d,band,S,moviendo){
  return capas.pide(baseDe(s,est,d,band),S,s.w,s.h,pintaBanda(s,est,band,LOD_S),moviendo);
}
// v607: de lejos, las capas seguidas sin nadie entre ellas van fundidas en un solo mapa de bits, con su paralaje relativo ya aplicado
function capaRun(s,est,d,run,S,moviendo){
  const base=s.id+"|run:"+run.map(b=>b.id).join("+")+"|"+est+"|"+(s.tipo==="despacho"?(d.pila||0)+"/"+(d.kan||[]).join("."):0)+"|"+s.w+"x"+s.h, lod=LOD_S, pr=run[run.length-1].p, vx=s.w/2, vy=s.h*.36;
  return capas.pide(base,S,s.w,s.h,q=>{ for(const b of run){ const k=Cp.K(b.p)/Cp.K(pr); q.save(); q.translate(vx*(1-k),vy*(1-k)); q.scale(k,k); b.pinta(q,{s,w:s.w,h:s.h,H:s.h-5,lod,on:est!=="cerrado",est}); q.restore(); } },moviendo);
}
/* v609: modo cámara. Mientras se arrastra o se hace zoom se pintan capas ya hechas, fundidas por tramos de profundidad parecida
   (cada tramo conserva su paralaje) y con las microanimaciones quietas en su último instante. Al parar 150 ms vuelve el detalle con un fundido corto.
   v623 (Humano: «al moverme no se siente del todo bien»): las microanimaciones ya no se paran; solo las capas quietas salen de lo ya hecho. */
const CAM_MS=150, TRAMO_P=-1;   // v622: cada capa con su profundidad (el ojo ya no está en el centro de la sala)
let gesto=0, fotosHoy=0; let ultCam=-1e9, camPrev=null, enCam=false, tCam=0;
const trabajo={camSi:0,camNo:0,vivas:0};   // v623: salas en modo cámara con y sin mapa propio y animaciones pintadas en vivo (refugioVivo.motor().trabajo)
// v620: durante el gesto el nivel de detalle y la escala de las capas se quedan en los del principio: antes, al cruzar un umbral
// (z 0,62 / 1,1 / 1,75) o al pasar a otra escala ya hecha, la sala cambiaba de dibujo de golpe a media rueda. Al parar, el detalle
// nuevo entra al parar (v623: sin fundido, ver modoCamara).
let lodCam=1, Scam=1, lodPintado=1, luzA=1;
// v636: al cambiar el nivel de detalle (sobre todo al parar un zoom) el casco nuevo entra fundido sobre el de antes en FUNDE_MS
const LUZ_Z0=Math.log(.44), LUZ_Z1=Math.log(.68);
function modoCamara(t,mov){
  const a=ahoraMs(); if(camPrev&&(Math.abs(cam.x-camPrev.x)>.02||Math.abs(cam.y-camPrev.y)>.02||Math.abs(cam.z-camPrev.z)>.0005)) ultCam=a;
  camPrev={x:cam.x,y:cam.y,z:cam.z}; const on=mov&&a-ultCam<CAM_MS;
  if(on&&!enCam){ tCam=t; gesto++; lodCam=Cp.nivel(cam.z); Scam=escS(cam.z*dprB); }
  // v623: sin fundido al parar. Fundía desde una foto del último fotograma en marcha y la gente, que sigue andando, dejaba su «sombra»
  // (Humano: «los personajitos a veces también tienen como una sombra»); con las animaciones ya vivas en marcha no hay salto que tapar.
  enCam=on; return on;
}
let vis_=null;
// Tramos de capas seguidas, sin luz ni nadie entre ellas y con profundidad parecida
function tramos(bandas,gente,vivas){ const o=[]; for(let i=0;i<bandas.length;i++){ let u=i; while(u+1<bandas.length&&!(vivas&&vivas[bandas[u].id])&&bandas[i].p-bandas[u+1].p<=TRAMO_P&&!gente.some(c=>c.a.p<bandas[u].p&&c.a.p>=bandas[u+1].p)) u++; o.push(bandas.slice(i,u+1)); i=u; } return o; }
/* v623: con TRAMO_P=-1 cada tramo es UNA capa, y su mapa de cámara (escala 1, sin desplazar) es el mismo que el de capaDe: antes se
   guardaba dos veces con dos nombres, la caché (46 Mpx) se llenaba con la mitad de salas y, al arrastrar, casi todas las salas se
   quedaban sin mapa de cámara y se pintaban capa a capa con sus animaciones en vivo. Ahora comparten el mismo lienzo. La capa de luz
   sigue aparte: en cámara se pinta vacía si la sala está cerrada o de lejos. */
function capaCam(s,est,d,def,run,S,encarga,siCabe){
  if(run.length===1){ const base=baseDe(s,est,d,run[0]);   // v666: también la luz: la misma capa que en reposo (antes otra, «cam:», que también se rehacía)
    if(encarga){ capas.prepara(base,S,s.w,s.h,pintaBanda(s,est,run[0],LOD_S),siCabe); return null; }
    return capas.tiene(base)?capas.pide(base,S,s.w,s.h,()=>{},true):null; }
  const base=s.id+"|cam:"+run.map(b=>b.id).join("+")+"|"+est+"|"+(s.tipo==="despacho"?(d.pila||0)+"/"+(d.kan||[]).join("."):0)+"|"+s.w+"x"+s.h;
  if(encarga){ const lod=LOD_S, pr=run[run.length-1].p, vx=s.w/2, vy=s.h*.36;
    capas.prepara(base,S,s.w,s.h,q=>{ for(const b of run){ const k=Cp.K(b.p)/Cp.K(pr); q.save(); q.translate(vx*(1-k),vy*(1-k)); q.scale(k,k); if(b.luz){ if(est==="cerrado"||est==="apagada"){ q.restore(); continue; } q.globalCompositeOperation="lighter"; } b.pinta(q,{s,w:s.w,h:s.h,H:s.h-5,lod,on:est!=="cerrado",est}); q.restore(); } },siCabe); return null; }
  return capas.tiene(base)?capas.pide(base,S,s.w,s.h,()=>{},true,run.length===1?baseDe(s,est,d,run[0]):base):null;
}
// v636: una capa quieta (pared, muebles, texturas) que acaba de cambiar de mapa de bits entra fundida sobre la vieja en FUNDE_MS.
// La normal: la vieja entera y la nueva encima con alfa creciente (sin hueco a media transición). La luz, que suma, se reparte.
// v636: cuántas capas de las salas que se verían con zoom z (centrado donde mira la cámara) ya están hechas a la escala de ese zoom
function precargado(z){ const S=escS(z*dprB), x0=cam.x-vw/2/z, x1=cam.x+vw/2/z, y0=cam.y-vh/2/z, y1=cam.y+vh/2/z; let si=0, no=0;
  for(const s of salas){ if(s.x>x1||s.x+s.w<x0||s.y>y1||s.y+s.h<y0) continue; const d=datos[s.id]||{}, est=visV2(s,d), def=defDe(s,est); for(const b of def.capas) capas.hay(baseDe(s,est,d,b),S)?si++:no++; }
  return {S,lod:Cp.nivel(z),si,no}; }
function planoF(clave,bmp,pinta,suma){ const f=capas.fundido(clave); if(!f){ pinta(bmp); return; } const a0=g.globalAlpha;
  g.globalAlpha=a0*(suma?1-f.a:1); pinta(f.de); g.globalAlpha=a0*f.a; pinta(bmp); g.globalAlpha=a0; }
const pozoY=()=>(ext?ext.Y:pisos[0]-126)-70;
function capaExt(S){
  if(extCache.has(S)) return extCache.get(S);
  const y=pozoY(), h=pisos[pisos.length-1]+16-y, c=document.createElement("canvas"); c.width=Math.ceil((ROCA+ASC+4)*S); c.height=Math.ceil(h*S); const q=c.getContext("2d"); q.scale(S,S); q.translate(0,-y);
  pintaEscalera(q); pintaHueco(q); extCache.set(S,c); return c;
}
// v607: cada rótulo se compone una vez por escala: fijar la fuente y medir texto en cada fotograma era caro
const rotulos=new Map();
function rotulo(t,c,S){ const k=t+"|"+c+"|"+S; let o=rotulos.get(k); if(o) return o; if(rotulos.size>160) rotulos.clear();
  const m=document.createElement("canvas").getContext("2d"), F="700 9px 'Segoe UI',system-ui,sans-serif"; m.font=F; const w=m.measureText(t).width+7, q=(m.canvas.width=Math.ceil(w*S),m.canvas.height=Math.ceil(10.5*S),m); q.scale(S,S); q.font=F; B(q,c,0,0,w,10.5,2,null); q.fillStyle="#fff"; q.textAlign="center"; q.textBaseline="alphabetic"; q.fillText(t,w/2,8); o={c:q.canvas,w}; rotulos.set(k,o); return o; }
// v714: la franja de arriba de cada sala es del título (.rv-placa: 5px + 2 líneas de 18px, crecen con --e): ningún nombre se pinta debajo
const franjaTitulo=z=>(5+2*18+2)*clampN(z,ROT_MIN,ROT_MAX)/z;
// v737 (los nombres de los del comedor caían en la franja de la sala de abajo): la etiqueta (de y-6e
// a y+4,5e) queda entera dentro de su sala: por los lados, bajo la franja del título y, ahora también, por encima del suelo de abajo
function sitioEtiqueta(x,y,w,e,s,z){ return {x:Math.max(s.x+w/2+2,Math.min(s.x+s.w-w/2-2,x)),y:Math.min(s.y+s.h-4.5*e-1,Math.max(y,s.y+franjaTitulo(z)+6*e))}; }
function etiqueta(x,y,t,c,s){ const e=Math.min(1,1.25/cam.z), o=rotulo(t,c,Math.min(4,Math.ceil(cam.z*e*dprB*2)/2)), w=o.w*e; if(s){ const p=sitioEtiqueta(x,y,w,e,s,cam.z); x=p.x; y=p.y; } g.drawImage(o.c,x-w/2,y-6*e,w,10.5*e); }
// El ambiente del subsuelo: agua por los tubos, pilotos de válvula y ventiladores del rellano. Va siempre, también con todo parado.
function ambiente(q,s,t,mov){
  const {x,y,w}=s, h=hash(s.id), px=x+(((mov?t*34:12)+h)%Math.max(1,w-16));
  rect(q,"rgba(255,214,150,.75)",px,y+5,10,2.4); rect(q,"rgba(140,230,205,.7)",x+w-16-(((mov?t*22:30)+h)%Math.max(1,w-24)),y+8.4,7,1.5);
  circ(q,!mov||Math.sin(t*2.2+h)>-.3?"#5cf27a":"#1f6b39",x+w-9,y+6,1.5);
}
const enMundo=(g,v,p,f)=>{ const k=Cp.K(p); g.save(); g.translate(v.x*(1-k),v.y*(1-k)); g.scale(k,k); f(); g.restore(); };
// Dónde pisa un actor: en su sala, en el rellano o cruzando una puerta (mezcla las dos perspectivas para no dar saltos)
function pieDe(a,vs){
  if(a.r===-1&&ext&&Math.abs(a.y-ext.Y)<1) return {x:a.x,y:ext.alt(a.x),k:.92};
  if(a.puerta){ const pu=nav.porId.get(a.puerta), A=pu.salaA&&salaPorId(pu.salaA), Bq=salaPorId(pu.salaB), f=clampN((a.x-pu.xa)/(pu.xb-pu.xa),0,1);
    const pa=A?Cp.pie(A,vs(A),a.x,a.p):{x:a.x,y:pisos[a.r],k:.92}, pb=Cp.pie(Bq,vs(Bq),a.x,a.p);
    return {x:pa.x+(pb.x-pa.x)*f,y:pa.y+(pb.y-pa.y)*f,k:pa.k+(pb.k-pa.k)*f}; }
  const s=nav&&!a.subiendo?nav.salaEn(a.r,a.x):null; if(s&&Math.abs(a.y-pisos[a.r])<1) return {...Cp.pie(s,vs(s),a.x,a.p===undefined?PSUELTO:a.p),s};
  return {x:a.x,y:a.y,k:.92};
}
const salaPorId=id=>salas.find(s=>s.id===id);
// v615: las puertas de cada sala, en el orden de siempre; se rehace con cada plano de navegación nuevo
let puertasNav=null, puertasSala=new Map();
const puertasDe=s=>{ if(!nav) return []; if(puertasNav!==nav){ puertasNav=nav; puertasSala=new Map(); } let l=puertasSala.get(s.id); if(!l){ l=[]; for(const pu of nav.puertas){ if(pu.r!==s.r) continue; if(pu.salaB===s.id) l.push([pu,0]); else if(pu.salaA===s.id) l.push([pu,1]); } puertasSala.set(s.id,l); } return l; };
const realce=()=>1+clampN((.85-cam.z)/.5,0,.3);   // v607: en la vista general la gente gana presencia sin tocar la escala de cerca
let sinGente=false;   // v666: solo pruebas (refugioVivo.sinGente): no pinta la gente, ni sus nombres ni globos
function pintaActor(a,c){ if(sinGente) return; const kr=c.k*realce(); g.save(); g.translate(c.x,c.y-(a.b?Math.sin(a.b*Math.PI)*5*c.k:0)); g.scale(kr,kr); persona(g,a.ia,0,0,a.dir,a.pose,a.ph,a.lleva,{est:a.est,habla:a.habla,enAsc:a.enAsc}); g.restore(); }
/* v607 ascensor: cables, contrapeso que baja cuando la cabina sube, luces de planta, indicador y puertas de cabina
   v615: es una función para poder pintarlo en una lámina (parado y vacío no cambia: un drawImage en vez de ~70 órdenes) */
function pintaAscensor(q,lod,mov,x0,y0,x1,y1){
  const ly=asc.y, top=ext?ext.Y-153:pisos[0]-126, luzC=asc.puerta>0||asc.dentro.length>0, yP0=ext?ext.Y:pisos[0], yPn=pisos[pisos.length-1], fPos=clampN((ly-yP0)/Math.max(1,yPn-yP0),0,1), cwY=yP0-30+(1-fPos)*(yPn-yP0), sube=asc.estado==="mueve"?Math.sign(yDe(asc.destino)-ly):0, vivoAsc=x1>ROCA&&x0<ROCA+ASC;
  if(vivoAsc){
    for(const dx of [-5,-2,2,5]) linea(q,"#07080a",.9,LX+dx,top,LX+dx,ly-62);
    if(lod>=1){ q.strokeStyle="rgba(205,215,220,.42)"; q.lineWidth=.3; q.setLineDash([1.6,2.4]); q.lineDashOffset=mov?-ly*.6:0; q.beginPath(); for(const dx of [-5,5]){ q.moveTo(LX+dx-.2,top); q.lineTo(LX+dx-.2,ly-62); } q.stroke(); q.setLineDash([]); }
    const cx=ROCA+ASC-15.8; linea(q,"#07080a",.8,cx+4,top,cx+4,cwY); B(q,"#3b4249",cx,cwY,8,44,1,"#080a0c"); for(let k=1;k<7;k++) rect(q,"#1a1e22",cx+.5,cwY+k*6.1,7,.8); rect(q,"#7b858c",cx+.6,cwY+.6,.6,42.8);
    pisos.forEach((y,i)=>{ if(y<y0-10||y-90>y1) return; const cerca=clampN(1-Math.abs(ly-y)/70,0,1), aqui=Math.abs(ly-y)<2;
      if(cerca>.02){ const cg=q.createLinearGradient(0,y-62,0,y); cg.addColorStop(0,"rgba(255,233,184,"+(.3*cerca).toFixed(3)+")"); cg.addColorStop(1,"rgba(255,233,184,0)"); q.fillStyle=cg; q.fillRect(ROCA+4,y-62,ASC-8,62); }
      // indicador: una barra con la posición de la cabina y su sentido
      B(q,"#08090b",LX-15,y-73,30,9,1.5,"#2f353a"); const n=Math.max(2,pisos.length), paso=20/(n-1); for(let k=0;k<n;k++) circ(q,k===i?(aqui?"#8df0c8":"#3b5a50"):"#22272b",LX-13+k*paso,y-68.5,.9); const pt=LX-13+clampN((ly-pisos[0])/Math.max(1,yPn-pisos[0]),0,1)*(n-1)*paso; circ(q,"#ffe9b8",pt,y-68.5,1.15);
      if(sube){ q.fillStyle="#8df0c8"; const ax=LX+11.5, ay=y-68.5, d=sube<0?-1:1; q.beginPath(); q.moveTo(ax-2,ay-d*1.3); q.lineTo(ax+2,ay-d*1.3); q.lineTo(ax,ay+d*1.7); q.fill(); }
      circ(q,aqui&&asc.puerta>.05?"#8df0c8":"#39414a",ROCA+ASC-2.5,y-34,1.2); });
  }
  caja(q,"#b9c1c6",LX-25,ly-61,50,61,2,"#0a0b0c",1.6); rect(q,"#6c757c",LX-25,ly-61,50,3); rect(q,"#e6ecef",LX-25,ly-61,50,.6);
  const fondoC=luzC?"#efe4c6":"#59636a"; rect(q,fondoC,LX-21,ly-56,42,55);
  if(lod>=1){ rect(q,luzC?"#d9caa2":"#4c555b",LX-21,ly-56,42,1.5); for(const k of [-13,-4,5,14]) rect(q,luzC?"rgba(120,96,58,.2)":"rgba(0,0,0,.18)",LX+k,ly-54,.6,50); rect(q,luzC?"#b8a988":"#3d454b",LX-20,ly-22,40,1.3); rect(q,luzC?"#fff7dd":"#7b858c",LX-20,ly-22.6,40,.4); }
  rect(q,luzC?"#fffbe6":"#7c858c",LX-15,ly-56,30,2.2);
  if(luzC){ const gc=q.createLinearGradient(0,ly-54,0,ly); gc.addColorStop(0,"rgba(255,244,200,.6)"); gc.addColorStop(1,"rgba(255,244,200,.04)"); q.fillStyle=gc; q.fillRect(LX-21,ly-54,42,53); }
  rect(q,"#3a4046",LX-21,ly-3,42,3);
  for(const c of asc.dentro) persona(q,c.a.ia,c.a.x,ly,c.a.dir||1,c.a.pose==="walk"?"walk":"stand",c.a.ph,c.a.lleva,{est:c.a.est,enAsc:true});
  const ap=asc.puerta*19, hoja=(xh,wh)=>{ if(wh<=.4) return; rect(q,"#99a4ac",xh,ly-55,wh,54); if(lod>=1){ rect(q,"#c6cfd4",xh,ly-55,Math.min(wh,.7),54); rect(q,"#6f7a82",xh+wh-.6,ly-55,.6,54); if(wh>7){ rect(q,"#2c3338",xh+wh/2-1.5,ly-43,3,12); rect(q,luzC?"#ffeebd":"#566068",xh+wh/2-1,ly-42.5,2,11); } } };
  hoja(LX-21,21-ap); hoja(LX+ap,21-ap); rect(q,"#5a646b",LX-.6-ap,ly-55,1.2,54); rect(q,"#5a646b",LX+ap-.6,ly-55,1.2,54); circ(q,asc.estado==="mueve"?"#8df0c8":luzC?"#ffe9b8":"#566068",LX,ly-58.6,1.6);
  if(asc.puerta>.05){ q.fillStyle="rgba(255,232,170,"+(.26*asc.puerta).toFixed(3)+")"; q.beginPath(); q.moveTo(LX-20,ly); q.lineTo(LX+20,ly); q.lineTo(LX+34,ly+9); q.lineTo(LX-34,ly+9); q.closePath(); q.fill(); }
}
function dibuja(t,mov){
  if(!salas.length||!vw) return; nDibujos++;
  // v616: el modo cámara mira ANTES de borrar: al salir fotografía el último fotograma para el fundido. Antes lo hacía tras pintar el fondo
  // liso y el fundido empezaba desde un lienzo vacío (un destello color roca al acabar cada zoom o pellizco).
  const camara=modoCamara(t,mov), tAmb=t;   // v623: con la cámara en marcha todo sigue animado (antes el paisaje se quedaba en su instante y lo demás con mov apagado)
  const z=cam.z; Cp.ponCamara(z); if(Math.abs(obj.z-zPrev)>1e-4||Math.abs(obj.z-cam.z)>.004){ ultZoom=ahoraMs(); zPrev=obj.z; } const moviendo=camara||ahoraMs()-ultZoom<220; 
  // v748: mientras se ARRASTRA con un dedo/ratón y la cámara está en marcha (y el bucle vivo) se pinta a 2/3
  // del dpr (mín. 1): ~44 % de los píxeles. Al soltar, o con el ratón quieto CAM_MS, vuelve a dprB. No con la rueda ni el pellizco: su
  // frenada suave deja fotogramas «quietos» (<0,5 px) aún en marcha y el salto de nitidez caía en uno (lod-suave v636, quieto v660).
  { const arr=!!raf&&camara&&punteros.size===1, dP=arr?Math.max(1,dprB*2/3):dprB;
    if(dP!==dpr){ dpr=dP; lienzo.width=Math.round(vw*dpr); lienzo.height=Math.round(vh*dpr); } }
  g.setTransform(dpr,0,0,dpr,0,0); g.fillStyle=C.roca2; g.fillRect(0,0,vw,vh);
  const meteo=ext?ext.fondo(g,cam,vw,vh,dpr,tAmb,mov):null;
  g.setTransform(dpr*z,0,0,dpr*z,(vw/2-cam.x*z)*dpr,(vh/2-cam.y*z)*dpr); g.imageSmoothingEnabled=true;
  // v624 (Humano: «las luces siguen fallando»): la luz entra y sale con el zoom (fundido suave entre z 0,44 y 0,68, en escala logarítmica como el zoom), no con el nivel de detalle:
  // antes iba con el del principio del gesto y al parar se encendía o apagaba de golpe toda la luz del edificio
  { const u=clampN((Math.log(z)-LUZ_Z0)/(LUZ_Z1-LUZ_Z0),0,1); luzA=u*u*(3-2*u); }
  const S=escS(z*dprB), lod=lodPintado=camara?lodCam:Cp.nivel(z), x0=cam.x-vw/2/z-4, x1=cam.x+vw/2/z+4, y0=cam.y-vh/2/z-4, y1=cam.y+vh/2/z+4;
  const T={a:dpr*z,ox:(vw/2-cam.x*z)*dpr,oy:(vh/2-cam.y*z)*dpr,W:lienzo.width,H:lienzo.height}, movL=moviendo&&!!raf; laminas.fotograma(movL?0:raf?(ivFrame<9?1:3):Infinity);   // v615: un dibujo suelto (menos movimiento, arrastre sin bucle) siempre exacto
  // v622: con la cámara en marcha no se rehace ninguna lámina: el ojo es el mismo para todas las salas y se mueve en cada fotograma, así que
  // una lámina rehecha ya no vale en el siguiente (pintar el casco en vivo es más barato que rehacerlo y copiarlo). Se rehacen al parar,
  // v623: unas pocas por fotograma (1 con monitor rápido, 3 a 60 Hz); las demás se pintan en vivo mientras tanto. Antes, al parar se
  // rehacían todas en el mismo fotograma: un tirón.
  if(ext){ ext.tierra(g,z,dprB,x0,y0,x1,y1,moviendo,ahoraMs()); ext.veloFranja(g,x0,x1,z); }   // v639: con el zoom, para que el fundido de arriba mida ~40 px en pantalla
  { const Sp=Math.min(2,Math.ceil(z*dprB)), cp=capaExt(Sp), py=pozoY(), a=Math.max(x0,0), b=Math.max(y0,py), c=Math.min(x1,ROCA+ASC+4), d=Math.min(y1,pisos[pisos.length-1]+16); if(c>a&&d>b) g.drawImage(cp,a*Sp,(b-py)*Sp,(c-a)*Sp,(d-b)*Sp,a,b,c-a,d-b); }
  if(ext){ const noche=meteo&&meteo.fr==="noche";   // v615: en modo cámara la boca, la polea y la veleta están quietas: una lámina
    ext.entradaAtras(g,tAmb,mov,asc.y,noche); }   // v623: la boca, la polea y la veleta siguen moviéndose también con la cámara en marcha
  // v623: el trabajo de fondo cabe en el fotograma del monitor (Humano tiene uno de 240 Hz: 4,2 ms por fotograma; 3 ms de capas más el
  // dibujo se pasaban y daban tirones al parar). 30 % del intervalo real entre fotogramas, entre 0,6 y 3 ms.
  const presu=Math.min(3,Math.max(.6,ivFrame*.3));
  if(!moviendo) capas.trabaja(presu); else capas.trabaja(0);
  fotosHoy=0; const vis=vis_={x0,y0,x1,y1}, fugas=new Map(), vs=s=>{ let v=fugas.get(s.id); if(!v){ v=Cp.fuga(s,cam); fugas.set(s.id,v); } return v; };
  // reparto: cada actor en su sala; quien cruza puerta, rellano o escalera va después, sin recorte
  const porSala=new Map(), fuera=[];
  for(const a of actores){ if(a.enAsc||a.fuera) continue; if(a.x+50<x0||a.x-50>x1||a.y<y0-30||a.y-80>y1) continue; const c=pieDe(a,vs); c.a=a; if(c.s&&!a.puerta){ if(!porSala.has(c.s.id)) porSala.set(c.s.id,[]); porSala.get(c.s.id).push(c); } else fuera.push(c); }
  const conGlobo=[], tonos=new Map(), lucesV=[];
  const offs=new Map();
  for(const s of salas){
    const o=offDe(s), ox=o?o[0]:0, oy=o?o[1]:0; if(o) offs.set(s.id,o);
    if(s.x+ox>x1||s.x+s.w+ox<x0||s.y+oy>y1||s.y+s.h+oy<y0) continue;
    const nG=conGlobo.length; if(o){ g.save(); g.translate(ox,oy); }   // v666b: la sala (y su gente) se pinta donde va camino de su sitio
    const d=datos[s.id]||{}, est=visV2(s,d), v=vs(s), def=defDe(s,est), gente=(porSala.get(s.id)||[]).sort((a,b)=>b.a.p-a.a.p); tonos.set(s.id,def.tono);
    if(lucesHdr&&def.capas.some(b=>b.luz)) lucesV.push({x:s.x+ox+s.w/2,y:s.y+oy+s.h*.25,r:Math.min(s.w,s.h)*.45,est});   // v741: halo de su lámpara en la capa HDR
    // v615: casco y puertas en perspectiva en una lámina por sala (un drawImage en vez de unas 15 órdenes); lleva su propio recorte,
    // así que va antes del recorte de la sala para no recortar dos veces el borde suavizado
    // v666: casco, puertas y alfombra en vivo (antes una lámina por sala que se rehacía con cada zoom, paseo o reordenación)
    { const pus=puertasDe(s); g.save(); g.beginPath(); g.rect(s.x,s.y,s.w,s.h); g.clip(); Ar.casco(g,s,v,def.tono,LOD_S); for(const [pu,lado] of pus) Ar.puertaLateral(g,s,v,lado,puertaV(pu.id).a,def.tono,LOD_S); g.restore(); }
    g.save(); g.beginPath(); g.rect(s.x,s.y,s.w,s.h); g.clip();
    let ig=0; const hasta=p=>{ while(ig<gente.length&&gente[ig].a.p>=p) pintaActor(gente[ig].a,gente[ig++]); };
    const bandas=def.capas, vivaDe=b=>def.vivas&&def.vivas[b.id];
    const grupos=camara?tramos(bandas,gente,def.vivas):null, Sx=camara?Scam:S; let hechoCam=false;
    if(camara){ const mapas=new Map(); hechoCam=grupos.every(r=>{ const b=capaCam(s,est,d,def,r,Scam); if(b) mapas.set(r,b); return !!b; });
      trabajo[hechoCam?"camSi":"camNo"]++;
      if(hechoCam) for(const r of grupos){ hasta(r[0].p); const bu=r[r.length-1], fv=vivaDe(bu), cl=r.length===1?baseDe(s,est,d,bu):""; if(bu.luz&&r.length===1){ if(luzA>0&&est!=="cerrado"&&est!=="apagada"){ g.save(); g.globalCompositeOperation="lighter"; g.globalAlpha=luzA; planoF(cl,mapas.get(r),b=>Cp.planoInclinado(g,s,v,pLampara(def),bu.p,b),true); if(mqHdr.matches){ g.globalAlpha=luzA*.4; planoF(cl,mapas.get(r),b=>Cp.planoInclinado(g,s,v,pLampara(def),bu.p,b),true); } g.restore(); } } else planoF(cl,mapas.get(r),b=>Cp.plano(g,s,v,bu.p,b,vis)); if(fv) trabajo.vivas++, enMundo(g,v,bu.p,()=>fv(g,{s,H:s.h-5,t:mov?t:1.3,mov,lod:LOD_S,est,run:(d.gente||[]).some(p=>p.est==="trabaja"),fallo:est==="fallo"})); }   // v623: en vivo, con su reloj (antes, una foto quieta por gesto)
    }
    if(!hechoCam) for(let bi=0;bi<bandas.length;bi++){
      let band=bandas[bi]; hasta(band.p);
      if(band.luz&&(est==="cerrado"||est==="apagada"||luzA<=0)) continue;
      if(TRAMO_P>=0&&lod===0&&!band.luz){ let u=bi; while(u+1<bandas.length&&!bandas[u+1].luz&&!vivaDe(bandas[u])&&!gente.some(c=>c.a.p<bandas[u].p&&c.a.p>=bandas[u+1].p)) u++;
        if(u>bi){ Cp.plano(g,s,v,bandas[u].p,capaRun(s,est,d,bandas.slice(bi,u+1),Sx,moviendo),vis); bi=u; band=bandas[u]; const fv=vivaDe(band); if(fv) enMundo(g,v,band.p,()=>fv(g,{s,H:s.h-5,t:mov?t:1.3,mov,lod:LOD_S,est,run:(d.gente||[]).some(p=>p.est==="trabaja"),fallo:est==="fallo"})); continue; } }
      const bmp=capaDe(s,est,d,band,Sx,moviendo), cl=baseDe(s,est,d,band);
      if(band.luz){ g.save(); g.globalCompositeOperation="lighter"; g.globalAlpha=luzA; planoF(cl,bmp,b=>Cp.planoInclinado(g,s,v,pLampara(def),band.p,b),true); if(mqHdr.matches){ g.globalAlpha=luzA*.4; planoF(cl,bmp,b=>Cp.planoInclinado(g,s,v,pLampara(def),band.p,b),true); } g.restore(); } else planoF(cl,bmp,b=>Cp.plano(g,s,v,band.p,b,vis));
      const f=def.vivas&&def.vivas[band.id]; if(f) trabajo.vivas++, enMundo(g,v,band.p,()=>f(g,{s,H:s.h-5,t:mov?t:1.3,mov,lod:LOD_S,est,run:(d.gente||[]).some(p=>p.est==="trabaja"),fallo:est==="fallo"}));
    }
    hasta(-9);
    // v607: quien está sentado queda tras su mesa de cintura para abajo; cara, brazos y manos se repintan por encima del mueble
    for(const c of gente){ const a=c.a; if(a.pose!=="sit"||a.q.length) continue; const F=window.RefugioPersonajes.figura(a.ia), k=c.k*realce(), corte=c.y-(F.L*.55+6)*k+1; g.save(); g.beginPath(); g.rect(c.x-44*k,c.y-96*k,88*k,corte-(c.y-96*k)); g.clip(); pintaActor(a,c); g.restore(); }
    if(s.kind==="comedor"&&bichos.gato.x){ const gt=bichos.gato, c=Cp.pie(s,v,gt.x,.16), em=gt.mimo?(ahoraMs()-gt.mimo)/1000:9, jy=em<.6?-16*Math.sin(Math.PI*em/.6):0; g.save(); g.translate(c.x,c.y+jy*c.k); g.scale(gt.d*c.k,c.k); g.fillStyle="#2e2622"; g.beginPath(); g.ellipse(0,-5,8,4,0,0,7); g.fill(); circ(g,"#2e2622",8,-9,3.6); poli(g,"#2e2622",[5.5,-11.5,7.5,-15,9,-12]); poli(g,"#2e2622",[8.5,-12,11,-15,11.5,-10.5]); linea(g,"#2e2622",1.5,-8,-6,-12,-12+(mov?Math.sin(t*3)*2:0)); const p=gt.pausa<=0&&mov?Math.sin(t*9)*2:0; rect(g,"#2e2622",-5+p,-2,1.8,2); rect(g,"#2e2622",4-p,-2,1.8,2); g.restore();
      // v673: el easter egg v60 (pulsar al gato: salta, maúlla y suelta un corazón) vuelve en el lienzo; ver mimaGato
      if(em<1.5){ g.save(); g.globalAlpha=Math.max(0,Math.min(1,em/.3,(1.5-em)/1.2)); g.translate(c.x,c.y-(26+em*12)*c.k); g.scale(c.k,c.k); g.textAlign="center"; g.font="12px 'Segoe UI Emoji',system-ui,sans-serif"; g.fillText("❤️",0,0); g.font="900 8px 'Segoe UI',system-ui,sans-serif"; g.fillStyle="#c2410c"; g.fillText("¡Miau!",14,-6); g.restore(); } }
    if(s.kind==="servidores"&&bichos.robot.x){ const c=Cp.pie(s,v,bichos.robot.x,.14); g.fillStyle="#d6dbe0"; g.beginPath(); g.ellipse(c.x,c.y-3.5,11,3.6,0,0,7); g.fill(); g.strokeStyle="#3b3f44"; g.lineWidth=1.1; g.stroke(); circ(g,mov&&Math.sin(t*5)>0?"#5cf27a":"#1f6b39",c.x,c.y-5,1.3); }
    // silla vacía de quien se espera: se ve que falta, no que está
    const ps=puestosDe(s); (d.falta||[]).slice(0,3).forEach((ia,i)=>{ const u=ps[Math.min(i,ps.length-1)], c=Cp.pie(s,v,u.x+(i>=ps.length?(i-ps.length+1)*18:0),u.p); g.save(); g.setLineDash([2.5,2.5]); g.strokeStyle="rgba(255,250,235,.72)"; g.lineWidth=1.1; g.beginPath(); g.ellipse(c.x,c.y-34*c.k,6.2*c.k,6.2*c.k,0,0,7); g.stroke(); g.beginPath(); g.roundRect(c.x-7*c.k,c.y-27*c.k,14*c.k,18*c.k,3); g.stroke(); g.restore(); if(z>.5) conGlobo.push({falta:ia,x:c.x,y:c.y+7,s}); });
    if(est==="apagada") rect(g,SOMBRA_APAGADA,s.x,s.y,s.w,s.h);   // v727: sin nadie trabajando, luz baja de verdad (sin lámparas y ~50 % más oscura); rótulo y chip van en HTML encima
    if(Ar.de(s.tipo)&&est==="cerrado"){ rect(g,"rgba(8,10,16,.5)",s.x,s.y,s.w,s.h); caja(g,"#d8d3c7",s.x+s.w/2-30,s.y+s.h*.42,60,20,2,"#2a2622",1.4); g.fillStyle="#2b2622"; g.font="800 10.5px 'Segoe UI',sans-serif"; g.textAlign="center"; g.fillText("CERRADO",s.x+s.w/2,s.y+s.h*.42+14); }
    if(Ar.de(s.tipo)&&est==="fallo") alarma(g,s,t,mov);
    g.restore();
    gente.forEach(c=>conGlobo.push(c));
    if(o){ g.restore(); for(let i=nG;i<conGlobo.length;i++){ conGlobo[i].x+=ox; conGlobo[i].y+=oy; } }
  }
  // v609: en reposo se dejan listas las capas de TODAS las salas, también las que no se ven: al alejar ya están hechas
  // v617: las que no se ven, a escala de vista general (cualquier escala vale para el modo cámara, que coge la más cercana): a la escala del
  // zoom de cerca, todas juntas pasaban del tope de la caché, que tiraba las capas de la sala que se está viendo y se veía borrosa cada ~2 s.
  // Y solo si caben sin tirar nada (si no, se hacían y tiraban sin parar).
  // v666: TODAS las salas en las DOS escalas fijas (primero la de ahora de lo que se ve), sin «siCabe»: el tope de la caché (120 Mpx en el
  // PC) cabe de sobra con las dos y prepara() las marca como usadas, así que no se tiran. Sin precarga de la escala siguiente (ya está).
  // v794b: con v746 lo importante va solo en su planta (sala 3 veces más ancha) y todas las salas a las dos escalas ya no caben en el tope:
  // se hacían y tiraban sin parar (de cerca a dpr 2, 2440 rehechas en 20 s). Sin «siCabe» solo lo imprescindible: lo que se ve a la escala
  // de ahora y todas a la escala menor (la del modo cámara); el resto (lo que no se ve a la escala mayor) solo si cabe sin tirar nada.
  if(!camara&&nDibujos%10===0){ const fuera=a=>a.x>x1||a.x+a.w<x0||a.y>y1||a.y+a.h<y0, orden=[...salas].sort((a,b)=>(fuera(b)?0:1)-(fuera(a)?0:1)), S0=Math.min(...PISOS_S); for(const Sp of [S,S0,...PISOS_S.filter(e=>e!==S&&e!==S0)]) for(const s of orden){ if(Sp===S&&Sp!==S0&&fuera(s)) continue; const d=datos[s.id]||{}, est=visV2(s,d), def=defDe(s,est); tramos(def.capas,[],def.vivas).forEach(r=>capaCam(s,est,d,def,r,Sp,true,Sp!==S0&&fuera(s))); }
    if(S!==S0) for(const s of orden){ if(!fuera(s)) continue; const d=datos[s.id]||{}, est=visV2(s,d), def=defDe(s,est); tramos(def.capas,[],def.vivas).forEach(r=>capaCam(s,est,d,def,r,S,true,true)); } }
  pintaAscensor(g,lod,mov,x0,y0,x1,y1);   // v666: en vivo siempre (con gente dentro ya iba así; parado, su lámina se rehacía con cada zoom)
  /* la luz del descansillo se enciende al paso de quien sube o baja */
  if(x0<ROCA){ const conLuz=new Set(); for(const a of actores){ if(a.enAsc||a.x>ROCA+4) continue; if(a.q[0]&&a.q[0].k==="climb"){ conLuz.add(a.r); conLuz.add(a.q[0].to); } else conLuz.add(a.r); }
    pisos.forEach((y,i)=>{ if(y<y0||y-90>y1) return; const on=conLuz.has(i), lx=ladoLuz(i); circ(g,on?"#fff0c6":"#5e5a52",lx,y-64,2); if(on){ g.save(); g.beginPath(); g.rect(5,y-74,ROCA-8,76); g.clip(); g.fillStyle="rgba(255,231,176,.13)"; g.beginPath(); g.moveTo(lx-5,y-61); g.lineTo(lx+5,y-61); g.lineTo(lx+32,y); g.lineTo(lx-32,y); g.closePath(); g.fill(); g.fillStyle="rgba(255,236,190,.16)"; g.beginPath(); g.ellipse(lx,y+1,30,3,0,0,7); g.fill(); g.restore(); } }); }
  /* quien cruza una puerta pasa por dentro del marco: primero él, luego la jamba de delante */
  fuera.sort((a,b)=>b.a.p-a.a.p).forEach(c=>{ pintaActor(c.a,c); conGlobo.push(c); });
  if(nav) for(const pu of nav.puertas){ if(!puertaV(pu.id).uso.size) continue; for(const [id,lado] of [[pu.salaA,1],[pu.salaB,0]]){ const s=id&&salaPorId(id); if(s&&tonos.has(s.id)){ g.save(); const o=offs.get(s.id); if(o) g.translate(o[0],o[1]); g.beginPath(); g.rect(s.x-1,s.y,s.w+2,s.h); g.clip(); Ar.jamba(g,s,vs(s),lado,tonos.get(s.id)); g.restore(); } } }
  if(ext){ ext.entradaDelante(g,puertaV("pX").a); ext.delante(g,x0,x1); ext.clima(g,tAmb,camara||mov,x0,y0,x1,y1,z); }
  if(lucesHdr) lucesHdr.pinta(lucesV,T,luzA);   // v741: las luces van a la capa HDR antes de globos y nombres (el texto no pasa por ella)
  /* globos y nombres, siempre encima */
  const aN=clampN((z-.5)/.1,0,1);
  if(!sinGente) for(const c of conGlobo){
    if(c.falta){ g.globalAlpha=aN; etiqueta(c.x,c.y,"falta "+c.falta,"#3a3431",c.s); g.globalAlpha=1; continue; }
    const a=c.a, P=figDe(a.ia), reposo=!a.q.length, sent=a.pose==="sit"||a.pose==="bench", cabeza=window.RefugioPersonajes?c.y-(window.RefugioPersonajes.alto(a.ia,sent)+3)*c.k*realce():c.y-(sent?P.L*.55+6:P.L)*c.k-(P.bh+P.hr*2+6)*c.k;
    if(a.habla) burbuja(g,c.x+2,cabeza,"charla");
    else if(reposo&&GLOBO[a.est]) burbuja(g,c.x+2,cabeza,GLOBO[a.est]);
    else if(reposo&&a.est==="camilla"&&mov){ g.fillStyle="#3a4a52"; g.font="800 10px 'Segoe UI',sans-serif"; g.textAlign="center"; const f=(t*.5+a.ph)%1; g.globalAlpha=1-f; g.fillText("z",c.x+8+f*6,cabeza+12-f*10); g.globalAlpha=1; }
    const extra=z<1.15||!reposo?"":a.est==="espera"&&a.a?" · espera a "+corta(a.a,16):a.est==="avisada"?" · avisada":a.est==="arranca"?" · despertando":a.est==="sinsenal"?" · sin señal":"";
    // v620: los nombres entran y salen con un fundido entre z 0,5 y 0,6 (antes aparecían de golpe al pasar de 0,55 a media rueda)
    if(aN>0){ g.globalAlpha=aN; if(a.r===-1) etiqueta(c.x,c.y+7,a.ia,P.c2); else if(a.r===a.sala.r&&a.x>=a.sala.x) etiqueta(c.x,c.y+7,a.ia+extra,P.c2,a.sala); g.globalAlpha=1; }
  }
}

/* ---------- bucle (v2): pausa con la pestaña oculta o fuera de pantalla; quieto con menos movimiento ---------- */
const activo=()=>cajaT.classList.contains("rv-on")&&!document.body.classList.contains("tv");
// «ligero» automático lo dispara el coste del SVG clásico, que aquí no se anima: solo manda el ligero pedido a mano (tecla L).
const ligeroPedido=()=>{ try{ return localStorage.getItem("oficina-ligero")==="1"; }catch(e){ return false; } };
let enPantalla=true, raf=0, ult=0, ivFrame=16.7, costeMs=0, salta=false, nDibujos=0, lleno=false, scrollAntes=0;
const corre=()=>activo()&&!document.hidden&&enPantalla&&!menosMov.matches&&!ligeroPedido();
function pintaQuieto(){ if(activo()&&!document.hidden) dibuja(1,false); }
function bucle(ms){
  raf=0; if(!corre()){ Object.assign(cam,obj); colocaSalas(); pintaQuieto(); return; }
  raf=requestAnimationFrame(bucle); nBucle++; if(relojFijo){ tFijo+=relojFijo; ms=tFijo; }
  const dt=Math.min(.05,(ms-ult)/1000||.016); if(ms>ult) ivFrame=ivFrame*.9+Math.min(50,Math.max(2,ms-ult))*.1; ult=ms;
  paso(dt);
  const k=1-Math.pow(.0012,dt), antes=cam.x+cam.y+cam.z, cx0=cam.x, cy0=cam.y, cz0=cam.z;
  pasoCam(dt,k);
  const zv=Math.abs(obj.z-cam.z)>.004, fin=zoomVivo&&!zv; if(zv!==zoomVivo) capaSalas.style.willChange=zv?"transform":""; zoomVivo=zv;   // v609: durante el zoom los rótulos los escala el compositor, sin repintar su texto
  const mueve=Math.abs(cam.x+cam.y+cam.z-antes)>.0005||cam.x!==cx0||cam.y!==cy0||cam.z!==cz0;   // v624: con cualquier cambio (los rótulos ya lo siguen: el lienzo no se salta ese fotograma)
  if(desl.size||fin||cam.x!==cx0||cam.y!==cy0||cam.z!==cz0) colocaSalas();   // v666b: mientras se deslizan, los rótulos van con ellas   // v624: cualquier cambio, por pequeño que sea (el lienzo lo pinta)
  // si el equipo va justo, pinta un fotograma de cada dos: el movimiento sigue a su velocidad real.
  // v620: nunca con la cámara en marcha (ahí se pinta lo ya hecho y cuesta poco): la media del coste venía del reposo y, al empezar
  // cada zoom, el lienzo iba a saltos de dos pasos mientras los rótulos (DOM) seguían a cada fotograma.
  if(!mueve&&!zoomVivo&&ahoraMs()-ultCam>CAM_MS&&costeMs>14&&(salta=!salta)) return;
  const t0=performance.now(); dibuja(relojV,true); costeMs=costeMs*.92+(performance.now()-t0)*.08;
}
function despierta(){ if(corre()){ if(!raf){ ult=ahoraMs(); raf=requestAnimationFrame(bucle); } } else { Object.assign(cam,obj); colocaSalas(); pintaQuieto(); } }
document.addEventListener("visibilitychange",despierta);
if(menosMov.addEventListener) menosMov.addEventListener("change",despierta);
new IntersectionObserver(es=>{ enPantalla=es.some(e=>e.isIntersecting); despierta(); },{rootMargin:"60px"}).observe(vista);
new ResizeObserver(()=>mide()).observe(rv);
addEventListener("resize",mide);

/* ---------- del estado al dibujo ---------- */
let claveGeo="", claveDatos="";
const tonoChip=(c,toca)=>/^te (toca|esperan)\b/i.test(String(c||""))||(toca&&!/^(esperando|falta)\b/i.test(String(c||"")))?" toca":/^(esperando|falta)\b/i.test(String(c||""))?" espera":"";   // v732: jerarquía del chip
const attr=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function pintaSalasDOM(){
  const conFoco=document.activeElement&&capaSalas.contains(document.activeElement)?document.activeElement.dataset.id:null;   // v610: repintar no quita el foco a quien va con teclado
  capaSalas.innerHTML=salas.map((s,i)=>{ const d=datos[s.id]||{}, e=ESTADOS[visV2(s,d)]||ESTADOS.fija, min=d.desde?Math.max(0,Math.round((Date.now()-d.desde)/60e3)):0, p=Math.min(100,Math.round(min/90*100));
    return `<button type="button" class="rv-sala" data-i="${i}" data-id="${attr(s.id)}" aria-label="${attr(s.titulo+(d.chip?": "+d.chip:""))}" title="${attr(s.titulo)}"><span class="rv-placa"><span class="rv-nom" title="${attr(s.titulo)}">${attr(s.titulo)}</span>${d.chip?`<span class="rv-est${tonoChip(d.chip,d.toca)}" style="--c:${e.c}">${attr(d.chip)}</span>`:""}</span>${d.desde?`<span class="rv-tiempo" title="Tiempo real que lleva trabajando"><i style="--p:${p}%"></i><em>${min} min</em></span>`:""}${d.toca&&s.kind==="tema"?`<span class="rv-globo" aria-hidden="true"><svg viewBox="0 0 36 38"><path d="M6 2h24a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4h-8l-4 6-4-6H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z"/></svg><b>?</b></span>`:""}</button>`; }).join("");
  colocaSalas();
  if(conFoco){ sinSeguir=true; (botonDe(conFoco)||vista).focus({preventScroll:true}); setTimeout(()=>{ sinSeguir=false; },0); }
}
function pintaBarra(j){
  const de=j.deTi||[], n=de.length, t=rv.querySelector("#rv-toca");
  t.classList.toggle("hay",n>0); rv.querySelector("#rv-n").textContent=n; rv.querySelector("#rv-txt").textContent=n?(n>1?"Te tocan: ":"Te toca: ")+(de[0].titulo||de[0].texto||"un tema"):"Nada te espera";
  const cuenta=e=>{ const v=new Set(); Object.values(datos).forEach(d=>(d.gente||[]).forEach(p=>{ if(p.est===e) v.add(p.ia); })); return v.size; };
  const f=Object.values(datos).filter(d=>d.humo).length;
  rv.querySelector("#rv-cuenta").innerHTML=`<span><b>${cuenta("trabaja")}</b> trabajan</span><span class="opc"><b>${cuenta("avisada")+cuenta("arranca")}</b> avisadas</span>${f?`<span><b>${f}</b> con fallo</span>`:""}`;
}
function sincroniza(j,forzar){
  if(!j||!j.hilos||!activo()) return; marcaUrgente(j);
  { const ah=Date.now(); if(ultimaSinc&&ah-ultimaSinc>45e3) saltoSinc=true; ultimaSinc=ah; }
  const ss=leeSalas(); if(!ss.length) return;
  const nuevos=lectura(j,ss), geo=JSON.stringify(ss.map(s=>[s.id,s.x,s.y,s.w,s.h,s.titulo])), cl=JSON.stringify(Object.entries(nuevos).map(([k,d])=>[k,d.vis,d.chip,d.desde?Math.floor((Date.now()-d.desde)/60e3):0,d.pila,d.kan,d.humo,d.toca,(d.falta||[]),(d.gente||[]).map(p=>[p.ia,p.est,p.a])]))+JSON.stringify((j.deTi||[]).slice(0,1).map(d=>d&&(d.titulo||d.texto)));   // v610: la barra enseña el título del primero: si cambia, se repinta
  if(!forzar&&geo===claveGeo&&cl===claveDatos) return;
  const cambiaGeo=geo!==claveGeo, viejas=salas; salas=ss; datos=nuevos; J0=j;
  if(cambiaGeo){
    // v666b: desde donde se ve ahora (también si iba a medio deslizarse) hasta su sitio nuevo
    if(claveGeo&&!primera&&!saltoSinc&&corre()){ const t0=ahoraMs(), de=new Map(); for(const s of viejas){ const o=offDe(s); de.set(s.id,[s.x+(o?o[0]:0),s.y+(o?o[1]:0)]); } desl.clear();
      for(const s of ss){ const a=de.get(s.id); if(a&&(Math.abs(a[0]-s.x)>.5||Math.abs(a[1]-s.y)>.5)) desl.set(s.id,{dx:a[0]-s.x,dy:a[1]-s.y,t0}); } } else desl.clear();
    pisos=[...new Set(ss.map(s=>s.suelo))].sort((a,b)=>a-b); const y0=Math.max(0,Math.min(...ss.map(s=>s.y))-34), h=Math.max(...ss.map(s=>s.y+s.h))+24-y0;
    mundo={w:typeof W==="number"?W:1200,h,y0};
    if(window.RefugioExterior){ ext=window.RefugioExterior.crea({W:mundo.w,ROCA,ASC,pisos,salas:ss}); const b=ext.bordes; mundo={x0:b.x0,y0:b.y0,w:b.x1-b.x0,h:b.y1-b.y0,yEd0:ext.Y-226,yEd1:Math.max(...ss.map(s=>s.y+s.h))+34}; }
    // v645 (26/11, Humano, vídeo del PC a 3840×2160 al 150 %: «todo carga de golpe» y «las puertas parpadean»): cualquier cambio de
    // estado reordena las salas (PRIO, index.html) y cambia esta geometría; aquí se tiraba la caché de capas ENTERA (capas.vacia): cada
    // sala se repintaba de golpe en un fotograma a escala barata y luego se afinaba, sin fundido, y se perdía la precarga de v636 (por eso
    // en las pruebas, con datos quietos, v636 pasaba). Las capas son de la sala (id, tipo, estado, ancho×alto), no de su sitio: valen
    // aunque se mueva; las de salas que ya no están salen solas de la caché. Y puertasV.clear() cerraba de golpe toda puerta abierta: las
    // que siguen en el mismo hueco conservan su apertura y se cierran con su animación (quien las cruzaba se recoloca abajo).
    // Las láminas sí se tiran: su clave no lleva la posición de la sala (fuga = la cámara) y una sala movida se copiaría en su sitio viejo.
    extCache.clear(); laminas.vacia(); const navAntes=nav; nav=window.RefugioNav.crea({salas:ss,pisos,ROCA,ASC,exterior:ext?ext.navegacion:null});
    for(const [id,p] of [...puertasV]){ const a=navAntes&&navAntes.porId.get(id), b=nav.porId.get(id); if(a&&b&&a.r===b.r&&a.m0===b.m0&&a.m1===b.m1) p.uso.clear(); else puertasV.delete(id); } asc.q=[]; asc.dentro=[]; asc.estado="quieto"; asc.puerta=0; asc.destino=clampN(asc.destino,0,pisos.length-1); asc.y=pisos[asc.destino];
    actores.forEach(e=>{ const n=ss.find(x=>x.id===e.sala.id); e.q=[]; e.enAsc=false; e.habla=false; e.destX=null; e.puerta=null; if(n){ e.sala=n; e.r=n.r; e.y=n.fy; e.x=clampN(e.x,n.x+24,n.x+n.w-24); } else { e.r=clampN(e.r,0,pisos.length-1); e.y=pisos[e.r]; if(nav) e.x=nav.sacaDeHueco(e.r,clampN(e.x,...nav.limites(e.r))); } });
    mide();
  }
  claveGeo=geo; claveDatos=cl; colocaGente(); pintaSalasDOM(); pintaBarra(j); rv.dataset.censo=String(actores.length); despierta();
}

/* ---------- gestos (v2) ---------- */
const punteros=new Map(); let pinza=0, ini=null, arrastrado=false, sinSeguir=false, pulsando=false, finRueda=0, ruedaFuera=0, pulsada=null;
vista.addEventListener("pointerdown",e=>{ if(e.pointerType==="mouse"&&e.button!==0){ pulsando=true; setTimeout(()=>{ if(!punteros.size) pulsando=false; },0); return; } pulsando=true; punteros.set(e.pointerId,{x:e.clientX,y:e.clientY}); arrastrado=false; ini={x:e.clientX,y:e.clientY}; pulsada=punteros.size===1?e.target.closest(".rv-sala"):null; if(punteros.size===2){ const [a,b]=[...punteros.values()]; pinza=Math.hypot(a.x-b.x,a.y-b.y); } });
addEventListener("pointermove",e=>{
  if(!punteros.has(e.pointerId)) return; const p=punteros.get(e.pointerId), dx=e.clientX-p.x, dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY;
  if(punteros.size===2){ const [a,b]=[...punteros.values()], d=Math.hypot(a.x-b.x,a.y-b.y), r=vista.getBoundingClientRect(); if(pinza) zoomEn(d/pinza,(a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top); pinza=d; arrastrado=true; return; }
  if(!arrastrado&&Math.hypot(e.clientX-ini.x,e.clientY-ini.y)<7) return;
  arrastrado=true; ultCam=ahoraMs(); vista.classList.add("arrastra"); const yAntes=obj.y; obj.x-=dx/obj.z; obj.y-=dy/obj.z; ajusta(obj); cam.x=obj.x; cam.y=obj.y; colocaSalas(); if(!corre()) pintaQuieto();
  // v610: en móvil, lo que la cámara ya no puede recorrer en vertical mueve la página (el Refugio ocupa casi toda la pantalla y no debe atraparla)
  if(e.pointerType==="touch"&&!lleno&&Math.abs(dy)>=Math.abs(dx)){ const resto=dy+(obj.y-yAntes)*obj.z; if(Math.abs(resto)>.5) scrollBy({top:-resto,behavior:"instant"}); }
});
const sueltaP=e=>{ if(!punteros.delete(e.pointerId)) return; const pu=pulsada; pulsada=null; if(pu&&!pu.isConnected&&!arrastrado&&e.type==="pointerup"&&!punteros.size) entraSala(pu.dataset.id);   /* v610: el estado repintó la sala entre pulsar y soltar: el navegador ya no daría el clic */ if(punteros.size<2) pinza=0; vista.classList.remove("arrastra"); setTimeout(()=>{ if(!punteros.size){ arrastrado=false; pulsando=false; } },0); };
addEventListener("pointerup",sueltaP); addEventListener("pointercancel",sueltaP);
// La rueda acerca y aleja como en v2; en el tope, o si ya venías bajando la página, la rueda sigue moviendo la página.
addEventListener("wheel",e=>{ if(!vista.contains(e.target)) ruedaFuera=ahoraMs(); },{passive:true,capture:true});
vista.addEventListener("wheel",e=>{
  const ahora=ahoraMs(); ultCam=ahora;   // v609: el gesto sigue vivo aunque la cámara haya llegado al tope
  if(ahora-ruedaFuera<320||ahora<finRueda){ finRueda=ahora+320; return; }
  const f=Math.exp(-e.deltaY*.0014), z=clampN(obj.z*f,zMin(),zMax());
  if(Math.abs(z-obj.z)<1e-4){ finRueda=ahora+320; return; }
  e.preventDefault(); const r=vista.getBoundingClientRect(); zoomEn(f,e.clientX-r.left,e.clientY-r.top);
},{passive:false});
// el foco de un botón no debe desplazar el escenario por dentro (solo se mueve la cámara)
[vista,capaSalas,rv.querySelector("#rv-salas-marco"),cajaT].forEach(n=>n.addEventListener("scroll",()=>{ if(!activo()) return; n.scrollTop=0; n.scrollLeft=0; }));   // en la vista clásica, la caja sí se desliza
vista.addEventListener("focusin",e=>{ const b=e.target.closest&&e.target.closest(".rv-sala"); if(!b||sinSeguir||pulsando) return; const s=salas[+b.dataset.i]; if(!s) return; const [px,py]=aPantalla(s.x,s.y), w=s.w*cam.z, h=s.h*cam.z; if(px<4||py<4||px+w>vw-4||py+h>vh-4){ obj.x=s.x+s.w/2; obj.y=s.y+s.h/2; ajusta(obj); ajustaYa(); } });
vista.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  if(e.key==="+"||e.key==="="){ e.preventDefault(); e.stopPropagation(); zoomEn(1.25); }
  else if(e.key==="-"){ e.preventDefault(); e.stopPropagation(); zoomEn(.8); }
  else if(e.key==="0"){ e.preventDefault(); e.stopPropagation(); verTodo(); }   // v726: encajar con «0» (antes, botón abajo a la derecha)
  else if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)){
    e.preventDefault(); e.stopPropagation(); const act=e.target.closest(".rv-sala");
    if(act){ const s=salas[+act.dataset.i], cx=s.x+s.w/2; let mejor=-1, dm=1e9;
      salas.forEach((o,i)=>{ if(o===s) return; const ox=o.x+o.w/2; let ok=false, d=0;
        if(e.key==="ArrowLeft"){ ok=o.r===s.r&&ox<cx; d=cx-ox; } if(e.key==="ArrowRight"){ ok=o.r===s.r&&ox>cx; d=ox-cx; }
        if(e.key==="ArrowUp"){ ok=o.r===s.r-1; d=Math.abs(ox-cx); } if(e.key==="ArrowDown"){ ok=o.r===s.r+1; d=Math.abs(ox-cx); }
        if(ok&&d<dm){ dm=d; mejor=i; } });
      if(mejor>=0){ const b=capaSalas.querySelector(`.rv-sala[data-i="${mejor}"]`); if(b) b.focus({preventScroll:true}); }
    } else { const p=70/obj.z; if(e.key==="ArrowLeft") obj.x-=p; if(e.key==="ArrowRight") obj.x+=p; if(e.key==="ArrowUp") obj.y-=p; if(e.key==="ArrowDown") obj.y+=p; ajusta(obj); ajustaYa(); }
  }
});
// v726: encajar también con doble clic en el fondo (no sobre una sala)
vista.addEventListener("dblclick",e=>{ if(e.target.closest(".rv-sala")) return; verTodo(); });
rv.addEventListener("click",e=>{
  e.stopPropagation();
  if(e.target.closest("#rv-salir")){ ponLleno(false); return; }
  // v629 (25/11, Humano: «he perdido la opción de poder añadir tareas desde mi pizarra de mi despacho»): el kanban del despacho (v94,
  // con «＋ Nuevo tema») solo se abría pulsando la pizarra del dibujo antiguo; el Refugio no la tenía. Botón propio en la barra.
  if(e.target.closest("#rv-pizarra")){ ponLleno(false); if(typeof abreKanban==="function") abreKanban(); return; }
  // v631 (25/11: «mete un botón de feedback arriba para que puedan poner cosillas ellos también»): public/feedback.js
  if(e.target.closest("#rv-fb")){ if(window.feedbackOficina) window.feedbackOficina.abre(e.target.closest("#rv-fb")); return; }
  if(e.target.closest("#rv-toca")){ ponLleno(false); if(typeof abrir==="function") abrir("__temas"); return; }
  if(!arrastrado&&mimaGato(e)) return;
  const b=e.target.closest(".rv-sala"); if(!b||arrastrado) return; const s=salas[+b.dataset.i];
  // v659: la pizarra del despacho abre el kanban grande (como la del dibujo antiguo, v67); con «solo el Refugio» (lo demás oculto, donde
  // «lo que te espera» no se ve), todo el despacho
  if(s&&s.tipo==="despacho"&&(soloOn()||enPizarra(s,e))){ ponLleno(false); if(typeof abreKanban==="function") abreKanban(); return; }
  if(s) entraSala(s.id);
});
// v673 (Humano: «el gato ya no reacciona al pulsarlo»): el egg v60 de index.html escucha «.corte .gato», pero desde v593 el SVG del
// Refugio está oculto y sin puntero (v593c: ni siquiera en el documento) y el gato se pinta en el lienzo (bichos.gato, comedor). Si el
// clic cae sobre él (pantalla → mundo, como enPizarra): maúlla (miau() de index.html), salta y suelta un corazón; el comedor no abre nada.
function mimaGato(e){
  const s=salas.find(x=>x.kind==="comedor"), gt=bichos.gato; if(!s||!gt.x) return false;
  const r=vista.getBoundingClientRect(), wx=(e.clientX-r.left-vw/2)/cam.z+cam.x, wy=(e.clientY-r.top-vh/2)/cam.z+cam.y;
  const c=Cp.pie(s,Cp.fuga(s,cam),gt.x,.16), rx=Math.max(14*c.k,12/cam.z), ry=Math.max(12*c.k,12/cam.z), cx=c.x+3*gt.d*c.k, cy=c.y-8*c.k;
  if(Math.abs(wx-cx)>rx||Math.abs(wy-cy)>ry) return false;
  gt.mimo=ahoraMs(); gt.pausa=Math.max(gt.pausa,1.6); try{ if(typeof miau==="function") miau(); }catch(err){}
  despierta(); if(!corre()) setTimeout(pintaQuieto,1600); return true;
}
// v659: ¿el clic cae en la pizarra? Se deshace la cámara (pantalla → mundo) y la perspectiva de la pared del fondo (p=1, como Cp.plano)
function enPizarra(s,e){
  const P=window.RefugioDespacho; if(!P) return false; const r=vista.getBoundingClientRect(), wx=(e.clientX-r.left-vw/2)/cam.z+cam.x, wy=(e.clientY-r.top-vh/2)/cam.z+cam.y;
  const v=Cp.fuga(s,cam), k=Cp.K(1), lx=(wx-v.x)/k+v.x-s.x, ly=(wy-v.y)/k+v.y-s.y, z=P.pizarra(s.w);
  return lx>=z.px-4&&lx<=z.px+z.pw+4&&ly>=z.py-4&&ly<=z.py+z.ph+6;
}

/* ---------- pantalla completa (v593c): el Refugio ocupa la ventana, como la demo ---------- */
// v620: la pantalla completa abre el Refugio aunque esté plegado (se vuelve a plegar al salir) y aunque la portada lo esconda tras
// «Ver todo lo demás» (regla de index.html v399): antes, F desde la portada dejaba la pantalla en negro. real = pantalla completa del
// navegador también (F y «Modo TV», como el modo TV de siempre); el botón solo llena la ventana.
let plegadoAntes=null, pantallaReal=false;
// v809b: en el Edificio (rv-lleno) main se esconde
// entera y con ella la línea #update («✔ Al día · vNNN», «Actualizar ahora», la casilla): pasa a la franja de arriba, tras «Te toca»,
// y vuelve a su sitio al salir. Es el mismo nodo: index.html lo pinta y escucha sus clics igual.
let casaUpdate=null;
function llevaUpdate(si){
  const u=document.getElementById("update"), b=rv.querySelector(".rv-barra"); if(!u||!b) return;
  // v809d: con «solo el Refugio» (body.rv-solo) la franja también se esconde: la línea va suelta, arriba a la derecha (CSS #rv>#update)
  const solo=!!(document.body&&document.body.classList&&document.body.classList.contains("rv-solo")), dest=solo?rv:b;
  if(si){ if(u.parentNode===dest) return; if(!casaUpdate){ casaUpdate=document.createComment("update"); u.before(casaUpdate); } if(solo) rv.appendChild(u); else rv.querySelector("#rv-toca").after(u); }
  else if(casaUpdate&&(u.parentNode===b||u.parentNode===rv)) casaUpdate.after(u);
}
function ponLleno(si,real){
  if(si===lleno||(si&&!activo())) return; if(si) scrollAntes=scrollY;
  const det=document.getElementById("det-torre");
  if(si&&det){ plegadoAntes=!det.open; det.open=true; } else if(!si&&det&&plegadoAntes){ det.open=false; } if(!si) plegadoAntes=null;
  if(si&&real){ try{ if(!document.fullscreenElement) document.documentElement.requestFullscreen().then(()=>{ pantallaReal=lleno; },()=>{}); }catch(e){} }
  if(!si&&pantallaReal){ pantallaReal=false; try{ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); }catch(e){} }
  lleno=si; document.body.classList.toggle("rv-lleno",si); rv.querySelector("#rv-salir").hidden=!si; llevaUpdate(si||document.body.classList.contains("rv-solo"));   // v809c: también en «solo el Refugio»
  encuadrada=false; mide(); if(si) vista.focus({preventScroll:true}); else scrollTo(0,scrollAntes);
}
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||!lleno) return;
  if(document.body.classList.contains("abierto")||[...document.querySelectorAll(".modal-ov,#ayuda,#buscador,#munecos")].some(m=>m.getClientRects().length)) return;
  e.preventDefault(); e.stopImmediatePropagation(); ponLleno(false);
},true);
// v616 (Humano: «la pantalla completa con F se ve el antiguo»): con el diseño Nuevo, F (y «Modo TV» del buscador de acciones) abren
// la pantalla completa de este Refugio, la del botón; el modo TV de index.html cambia al Clásico. Con Clásico, todo como antes.
// v620 (Humano, con v619: «la pantalla completa dándole a F sigue saliendo oficina antigua»): con el diseño Nuevo, TODO lo que pide el
// modo TV de index.html acaba aquí: F (también con un hilo abierto, si no se está escribiendo), «Modo TV» del buscador y la dirección
// con ?tv=1, que al cargar llamaba a modoTV(true) y pasaba al Clásico. modoTV es global (declaración de función): se sustituye.
document.addEventListener("keydown",e=>{
  if(e.key.toLowerCase()!=="f"||e.ctrlKey||e.metaKey||e.altKey||!activo()) return;
  if(e.target.closest&&e.target.closest("input,textarea,select,[contenteditable]")) return;
  e.preventDefault(); e.stopImmediatePropagation(); if(!e.repeat) ponLleno(!lleno,true);
},true);
document.addEventListener("fullscreenchange",()=>{ if(!document.fullscreenElement&&pantallaReal){ pantallaReal=false; if(lleno) ponLleno(false); } });
if(typeof modoTV==="function"){ const tvClasico=modoTV; window.modoTV=si=>{ if(lee()) return tvClasico(si); si=si===undefined?!lleno:!!si; ponLleno(si,true); }; }

/* ---------- v659: solo el Refugio (lo demás, tras un icono) ---------- */
const CLAVE_VER="oficina.soloRefugio"   /* «0»: lo demás a la vista; sin nada, solo el Refugio (no es «oficina.verTodo», el «Ver todo» de v399) */, verBtn=document.createElement("button");
verBtn.type="button"; verBtn.id="rv-ver"; verBtn.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h9"/></svg><i></i>`; document.body.appendChild(verBtn);
const leeVer=()=>{ try{ return localStorage.getItem(CLAVE_VER)==="0"; }catch(e){ return false; } };
const soloOn=()=>document.body.classList.contains("rv-solo");
function aplicaSolo(){
  const puede=cajaT.classList.contains("rv-on")&&!document.body.classList.contains("tv")&&!document.documentElement.classList.contains("mv")&&!document.documentElement.classList.contains("mv-fuera"), si=puede&&!leeVer();   // p0b: «La oficina entera» del móvil (mv-fuera) lo enseña todo
  verBtn.hidden=!puede; const txt=si?"Ver lo demás (te toca, temas, cifras…)":"Ocultar lo demás: solo el Refugio";
  verBtn.title=txt; verBtn.setAttribute("aria-label",txt+(si&&verBtn.classList.contains("urge")?" · hay algo urgente de PROD":"")); verBtn.setAttribute("aria-pressed",String(!si));
  if(si===soloOn()) return;
  document.body.classList.toggle("rv-solo",si); llevaUpdate(si||lleno);   // v809c: en «solo el Refugio» main>* se esconde y #update con ella: a la franja de arriba
  if(si){ const det=document.getElementById("det-torre"); if(det) det.open=true; scrollTo(0,0); }
  encuadrada=false; if(vw||si) mide();
}
verBtn.addEventListener("click",()=>{ const ver=soloOn(); try{ localStorage.setItem(CLAVE_VER,ver?"0":"1"); }catch(e){} aplicaSolo(); });
new MutationObserver(aplicaSolo).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
function marcaUrgente(j){ const u=!!(j&&(j.hilos||[]).some(h=>h.urgenteProd&&h.caja==="toca"&&!h.juntado)); if(verBtn.classList.contains("urge")!==u){ verBtn.classList.toggle("urge",u); aplicaSolo(); } }

/* ---------- ajustes: diseño del Refugio (se recuerda en este equipo; misma clave de siempre) ---------- */
const usaVivo=()=>!lee()&&!document.body.classList.contains("tv");
function paraMotor(){ cancelAnimationFrame(raf); raf=0; lienzo.width=1; lienzo.height=1; vw=0; vh=0; encuadrada=false; capas.vacia(); laminas.vacia(); extCache.clear(); capaSalas.innerHTML=""; geoFuera=null; primera=true; }
function aplicaModo(){
  const vivo=usaVivo(), j=typeof J!=="undefined"?J:null;
  if(!vivo) ponLleno(false);
  cajaT.classList.toggle("rv-on",vivo); aplicaSolo();
  if(vivo){ torre.innerHTML=""; claveGeo=""; if(j){ ultimoSalas=""; pintaTorre(j); } mide(); }
  else { paraMotor(); if(j&&!torre.querySelector(".corte")){ ultimoSalas=""; pintaTorre(j); } }
}
function cierraAjustes(){ const m=document.getElementById("rv-ajustes"); if(m){ m.remove(); const b=document.getElementById("rv-ajustes-btn"); if(b) b.focus({preventScroll:true}); } }
function abreAjustes(){
  if(document.getElementById("rv-ajustes")) return; const clasico=lee(), m=document.createElement("div"); m.id="rv-ajustes"; m.className="modal-ov"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-labelledby","rv-aj-tit");
  m.innerHTML=`<div class="mu-caja"><div class="mu-cab"><h3 id="rv-aj-tit">Ajustes</h3><button class="fi-x" type="button" data-cerrar aria-label="Cerrar ajustes">×</button></div><fieldset class="rv-aj"><legend>Diseño del Refugio</legend><label><input type="radio" name="rv-diseno" value="nuevo"${clasico?"":" checked"}><span><b>Nuevo</b><small>El subsuelo vivo, con personajes y cámara.</small></span></label><label><input type="radio" name="rv-diseno" value="clasico"${clasico?" checked":""}><span><b>Clásico</b><small>El corte de siempre.</small></span></label></fieldset><p class="rv-aj-nota">Se recuerda en este equipo.</p></div>`;
  m.addEventListener("change",e=>{ if(e.target.name!=="rv-diseno") return; apunta(e.target.value==="clasico"); aplicaModo(); });
  m.addEventListener("click",e=>{ if(e.target===m||e.target.closest("[data-cerrar]")) cierraAjustes(); });
  m.addEventListener("keydown",e=>{ e.stopPropagation(); if(e.key==="Escape") cierraAjustes(); });
  document.body.appendChild(m); m.querySelector("input:checked").focus();
}
(function(){ const der=document.querySelector(".cab-der"), ref=document.getElementById("atajos-btn"); if(der){ const b=document.createElement("button"); b.className="icono"; b.id="rv-ajustes-btn"; b.type="button"; b.title="Ajustes"; b.setAttribute("aria-label","Ajustes"); b.textContent="⚙"; b.onclick=abreAjustes; der.insertBefore(b,ref&&ref.parentNode===der?ref:null); }
  if(typeof ACCIONES!=="undefined") ACCIONES.push({t:"Ajustes: diseño del Refugio (Nuevo / Clásico)",ico:"⚙",f:abreAjustes,k:"ajustes diseño refugio nuevo clasico antiguo vista"}); })();
let tvAntes=document.body.classList.contains("tv");
new MutationObserver(()=>{ const tv=document.body.classList.contains("tv"); if(tv!==tvAntes){ tvAntes=tv; aplicaModo(); } }).observe(document.body,{attributes:true,attributeFilter:["class"]});

/* ---------- entrada: la llama pintaTorre al acabar; y cada 2 s se mira el estado (avisada, arrancando y sin señal no repintan el corte) ---------- */
window.refugioVivo={ lleno:si=>ponLleno(si), fuera:()=>usaVivo()?hostFuera:null, manda:usaVivo, tieneGeo:()=>!!geoFuera, tomaGeo:()=>{ geoFuera=extraeSalas(hostFuera); hostFuera.innerHTML=""; }, motor:()=>({lienzo,dprPinta:dpr,vivo:usaVivo(),raf:!!raf,dibujos:nDibujos,fotogramas:nBucle,camara:enCam,lod:lodPintado,capas:capas.info(),laminas:laminas.info(),trabajo:{...trabajo},lienzo:[lienzo.width,lienzo.height],nodosTorre:torre.querySelectorAll("*").length,lleno}), ajustes:abreAjustes, pinta:j=>{ setTimeout(()=>{ try{ if(perfilP&&perfilP.recibe(j)){ marcaGama(); mide(); }   /* v745 */ sincroniza(j); }catch(e){ console.error("refugio vivo:",e); } },0); }, censo:()=>actores.filter(e=>!e.yendo).map(e=>({ia:e.ia,sala:e.sala.titulo,salaId:e.sala.id,est:e.est,pose:e.q.length?(e.pose==="walk"?"anda":e.pose):e.pose,gesto:window.RefugioPersonajes?window.RefugioPersonajes.gestoDe(e.pose,{est:e.est,habla:e.habla,enAsc:e.enAsc},window.RefugioPersonajes.figura(e.ia)):"",enRuta:e.q.length>0,x:Math.round(e.x),fila:e.r,filaSala:e.sala.r,a:e.a||""})), salas:()=>salas.map(s=>({id:s.id,titulo:s.titulo,tipo:s.tipo,...(datos[s.id]||{})})), enfoca:id=>{ const s=salas.find(x=>x.id===id); if(!s) return false; obj.z=zMax(); obj.x=s.x+Math.min(s.w,vw/obj.z)/2; obj.y=s.y+s.h/2; ajusta(obj); ajustaYa(); return true; }, mueve:(dx,dy)=>{ obj.x+=dx/obj.z; obj.y+=dy/obj.z; ajusta(obj); ajustaYa(); }, lectura:genteDeHilos, fueraDeSalas, franjaTitulo, transito:()=>actores.filter(e=>e.q.length).map(e=>({ia:e.ia,puerta:e.puerta||null,enAsc:!!e.enAsc,carpeta:!!e.lleva,yendo:!!e.yendo,x:Math.round(e.x),y:Math.round(e.y)})), coste:()=>+costeMs.toFixed(2), precargado, sinGente:v=>(sinGente=!!v), relojFijo:ms=>{ ms=Math.max(0,+ms||0); if(ms&&!relojFijo){ tFijo=performance.now(); ult=tFijo; } else if(!ms&&relojFijo) ult=performance.now(); relojFijo=ms; return relojFijo; }, mira:(x,y,z)=>{ obj.z=z; obj.x=x; obj.y=y; ajusta(obj); Object.assign(cam,obj); colocaSalas(); despierta(); }, exterior:()=>ext&&{Y:ext.Y,X0:ext.X0,bordes:ext.bordes,alt:ext.alt,...ext.info()}, llegada:ia=>{ const e=actores.find(x=>x.ia===ia); return e?{r:e.r,x:Math.round(e.x),enRuta:e.q.length>0,est:e.est,sala:e.sala.id}:null; }, camara:()=>({cam:{...cam},obj:{...obj},zMin:zMin(),zMax:zMax(),vw,vh}), gato:()=>{ const s=salas.find(x=>x.kind==="comedor"), gt=bichos.gato; if(!s||!gt.x) return null; const c=Cp.pie(s,Cp.fuga(s,cam),gt.x,.16), [px,py]=aPantalla(c.x+3*gt.d*c.k,c.y-8*c.k), r=vista.getBoundingClientRect(); return {x:r.left+px,y:r.top+py,wx:c.x,wy:c.y,mimo:gt.mimo,sala:s.id}; }, /* v673: el gato en pantalla (pruebas) */ capas:()=>capas.info(), nav:()=>nav, simula:(seg,dt=.03)=>{ let mal=0, n=0; for(let i=0;i<seg/dt;i++){ paso(dt); n++; for(const a of actores){ if(a.enAsc||!nav) continue; const h=nav.enMuro(a.r,a.x); if(h&&(a.puerta!==h.id||puertaV(h.id).a<.5)) mal++; } } return {pasos:n,mal,actores:actores.length}; }, manda_a:(ia,id)=>{ const e=actores.find(x=>x.ia===ia), s=salas.find(x=>x.id===id); if(!e||!s) return false; suelta(e); e.q=plan(e,s.r,s.x+s.w/2); return e.q.length; }, ascensor:()=>({puerta:asc.puerta,estado:asc.estado,y:Math.round(asc.y),dentro:asc.dentro.length,cola:asc.q.length}), sitios:()=>salas.map(s=>{ const o=offDe(s); return {id:s.id,x:s.x,y:s.y,vx:s.x+(o?o[0]:0),vy:s.y+(o?o[1]:0)}; }), /* v666b: dónde se pinta cada sala (pruebas) */ puertas:()=>[...puertasV].map(([id,p])=>({id,a:+p.a.toFixed(3),uso:p.uso.size})) };   // v645: apertura de cada puerta (pruebas)
setInterval(()=>{ if(!document.hidden&&activo()&&typeof J!=="undefined"&&J) sincroniza(J); },2000);
addEventListener("oficina-apaisado",()=>setTimeout(()=>{ encuadrada=false; mide(); },80));   // v625: al girar el móvil, se encuadra de nuevo
aplicaModo();
})();
