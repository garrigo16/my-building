/* tocan-pc.js - v639 (26/11, Humano): en el PC, un botón flotante naranja «N te tocan» abajo a la derecha, como la burbuja de la vista A
   del móvil (movil-vistas.js). Pulsarlo abre el SIGUIENTE tema que te toca: el primero si no hay ninguno abierto; si el abierto es uno
   de ellos, el que va detrás (y del último, vuelta al primero). Mismo orden que el móvil: el de «Te toca» (J.deTi) y luego el más nuevo.
   Fuera de tu horario sigue la regla de v635: lo de trabajo no cuenta (la página ya lo ha pasado a «esperando» con aplicaHorario y aquí,
   además, solo cuenta lo urgente de PROD). Sin nada que te toque, no sale. Solo en el PC: con una vista del móvil (html.mv), en pantallas
   de móvil (≤ 640 px, ahí está la barra de abajo) o en modo TV, no se pinta. Con un tema abierto se corre a la izquierda del panel. */
(function(){
"use strict";
const r=document.documentElement;
const enPC=()=>!r.classList.contains("mv")&&!document.body.classList.contains("tv")&&matchMedia("(min-width:641px)").matches;
const st=document.createElement("style");
st.textContent=`
#pc-tocan{position:fixed;z-index:22;right:20px;bottom:20px;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 18px 0 7px;border:0;border-radius:99px;
  background:var(--humano,#c2410c);color:var(--on-humano,#fff);font:750 15px var(--fuente,system-ui);cursor:pointer;
  box-shadow:0 6px 16px -4px rgba(0,0,0,.45),0 2px 4px rgba(0,0,0,.25);transition:right .25s ease,transform .12s ease}
#pc-tocan:hover{transform:translateY(-1px)}
#pc-tocan:focus-visible{outline:3px solid var(--ink,#111);outline-offset:3px}
#pc-tocan .pc-n{display:grid;place-items:center;min-width:38px;height:38px;padding:0 7px;border-radius:99px;background:rgba(0,0,0,.18);font-size:18px;font-variant-numeric:tabular-nums}
#pc-tocan[hidden]{display:none}
/* v747: «Nuevo tema» discreto (v749: debajo del naranja), como extra: letra pequeña, sin fondo, que no compita con el naranja */
#pc-nuevo-tema{position:fixed;z-index:22;right:20px;bottom:20px;padding:2px 8px;border:0;border-radius:99px;background:transparent;
  color:var(--ink,#333);opacity:.8;font:600 12px var(--fuente,system-ui);cursor:pointer;transition:right .25s ease,opacity .12s ease}
#pc-nuevo-tema:hover,#pc-nuevo-tema:focus-visible{opacity:1;text-decoration:underline}
#pc-nuevo-tema[hidden]{display:none}
@media (prefers-reduced-motion:reduce){ #pc-tocan,#pc-nuevo-tema{transition:none} }`;
document.head.appendChild(st);
const b=document.createElement("button");
b.type="button"; b.id="pc-tocan"; b.hidden=true; b.innerHTML=`<span class="pc-n"></span><span class="pc-t"></span>`;
document.body.appendChild(b);
// v747: «＋ Nuevo tema» reutiliza el flujo de siempre (v94): abre el kanban con su formulario, que publica por POST /api/tema
const nt=document.createElement("button");
nt.type="button"; nt.id="pc-nuevo-tema"; nt.hidden=true; nt.textContent="＋ Nuevo tema"; nt.title="Abrir un tema nuevo"; nt.setAttribute("aria-label",nt.title);
document.body.appendChild(nt);
nt.addEventListener("click",()=>{ if(typeof window.abreKanban!=="function") return; window.abreKanban();
  const f=document.querySelector("#kgr .kg-nuevo"); if(f){ f.hidden=false; if(f.elements.titulo) f.elements.titulo.focus(); } });
// v755: «⚡ Traer ya», igual de
// discreto, a la izquierda de «Nuevo tema» (misma fila, 6 px de aire). POST /api/traer-ya: el servidor dispara a Charla (webhook de
// Grok), como mucho una vez cada 2 min; la respuesta se lee en el propio botón («Pedido a Charla 12:50», «ya pedido hace 40 s», o por qué no).
const ty=document.createElement("button");
ty.type="button"; ty.id="pc-traer-ya"; ty.className="pc-extra"; ty.hidden=true; ty.textContent="⚡ Traer ya"; ty.title="Pedir a Charla que traiga ya lo nuevo (Google Chat, correo)"; ty.setAttribute("aria-label",ty.title);
document.body.appendChild(ty);
st.textContent+=`#pc-traer-ya{position:fixed;z-index:22;right:20px;bottom:20px;padding:2px 8px;border:0;border-radius:99px;background:transparent;
  color:var(--ink,#333);opacity:.8;font:600 12px var(--fuente,system-ui);cursor:pointer;white-space:nowrap}
#pc-traer-ya:hover,#pc-traer-ya:focus-visible{opacity:1;text-decoration:underline}
#pc-traer-ya[hidden]{display:none}`;
let tyVuelta=0;
const hhmm=(t)=>new Date(t).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
let tyPedido=null, tyHasta=0;   // v766: el último pedido (t, hilo) y hasta cuándo manda el mensaje de la respuesta
function tyEstado(){ const js=(typeof J!=="undefined"&&J&&J.traerYa&&J.traerYa.t&&J.traerYa.hilo)?J.traerYa:null;
  const p=(js&&(!tyPedido||js.t>=tyPedido.t))?js:(tyPedido||js); if(!p||!p.t) return "";
  const h=((typeof J!=="undefined"&&J&&J.hilos)||[]).find(x=>x.ts===p.hilo);
  const coo=h&&(h.msgs||[]).some(m=>m.quien==="Coo"&&m.t>p.t);
  // v770: fases de la lectura propia de Google Chat (leyendo → traído N | falló y por qué; al fallar, Coo de respaldo)
  if(p.fase==="leyendo") return "leyendo Google Chat… ("+hhmm(p.t)+")";
  if(p.fase==="traido") return Date.now()-(p.tf||p.t)>600000?"":(p.n?"traído "+p.n+" de Google Chat "+hhmm(p.tf||p.t):"nada nuevo en Google Chat "+hhmm(p.tf||p.t));
  if(p.fase==="fallo"){ if(Date.now()-(p.tf||p.t)>600000) return ""; const m="Google Chat falló: "+(p.motivo||"?");
    if(!/^2/.test(String(p.code||""))||coo) return m; return Date.now()-p.t>240000?m+" · sin respuesta de Coo desde "+hhmm(p.t):m+" · pedido a Coo "+hhmm(p.t); }
  if(coo) return "";
  return Date.now()-p.t>240000?"sin respuesta de Coo desde "+hhmm(p.t):"pedido "+hhmm(p.t)+" (hilo "+p.hilo+")"; }
function tyPon(txt){ if(ty.textContent!==txt){ ty.textContent=txt; ty.title=txt||ty.getAttribute("aria-label"); } }
function tyDice(txt){ ty.textContent=txt; ty.title=txt; tyHasta=Date.now()+15000; clearTimeout(tyVuelta); tyVuelta=setTimeout(pinta,15100); pinta(); }
ty.addEventListener("click",async()=>{ if(ty.disabled) return; ty.disabled=true;
  try{ const k=(typeof J!=="undefined"&&J&&J.envio&&J.envio.k)||"";
    const hl=abiertoAhora()||(toca()[0]||{}).ts||""; const r=await fetch("/api/traer-ya",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({k,hilo:hl})}); const j=await r.json().catch(()=>({}));
    if(j&&j.ok&&j.yaPedido) tyDice(j.fase?`Ya pedido hace ${j.hace} s`:`Ya pedido a Charla hace ${j.hace} s`);
    else if(j&&j.ok&&j.fase){ tyPedido={t:j.t||Date.now(),hilo:j.hilo||hl,fase:j.fase}; tyHasta=0; pinta(); }
    else if(j&&j.ok){ tyPedido={t:j.t||Date.now(),hilo:j.hilo||hl}; tyDice("pedido "+hhmm(tyPedido.t)+" (hilo "+tyPedido.hilo+")"); }
    else tyDice("No pedido: "+((j&&j.error)||("error "+r.status)));
  }catch(e){ tyDice("No pedido: sin conexión con la oficina"); } finally{ ty.disabled=false; } });
// v749: «Nuevo tema» DEBAJO del botón naranja, con 10 px de aire, alineado a su derecha; el naranja se sube lo justo para dejarle sitio (nunca se solapan)
function pintaNuevo(der){ if(!enPC()){ if(!nt.hidden) nt.hidden=true; if(!ty.hidden) ty.hidden=true; if(b.style.bottom) b.style.bottom=""; return; } nt.hidden=false; ty.hidden=false;
  if(nt.style.right!==der+"px") nt.style.right=der+"px";
  { const rt=der+nt.offsetWidth+6, nb0=b.hidden?20:10; if(ty.style.right!==rt+"px") ty.style.right=rt+"px"; if(ty.style.bottom!==nb0+"px") ty.style.bottom=nb0+"px"; }
  const nb=b.hidden?20:10, bb=nb+nt.offsetHeight+10;
  if(nt.style.bottom!==nb+"px") nt.style.bottom=nb+"px"; if(!b.hidden&&b.style.bottom!==bb+"px") b.style.bottom=bb+"px"; }

// lo que te toca ahora (como toca() de movil-vistas.js), con la regla del horario por si acaso
function toca(){
  const j=(typeof J!=="undefined"&&J)||null; if(!j||!Array.isArray(j.hilos)) return [];
  const fueraH=!!(j.horarioLaboral&&j.horarioLaboral.fuera), orden=(j.deTi||[]).map(d=>d.hilo);
  return j.hilos.filter(h=>h.caja==="toca"&&!h.juntado&&(!fueraH||h.urgenteProd))
    .sort((a,c)=>{ const ia=orden.indexOf(a.ts), ic=orden.indexOf(c.ts); return (ia<0?99:ia)-(ic<0?99:ic)||(c.desde||0)-(a.desde||0); });
}
const abiertoAhora=()=>document.body.classList.contains("abierto")&&typeof abierto!=="undefined"?abierto:"";
// el siguiente: detrás del abierto si es uno de ellos; si no, el primero
function siguiente(){ const t=toca(); if(!t.length) return null; const i=t.findIndex(h=>h.ts===abiertoAhora()); return t[i<0?0:(i+1)%t.length]; }
const derecha=()=>{ const p=document.getElementById("panel"); return document.body.classList.contains("abierto")&&p?p.offsetWidth+20:20; };
function pinta(){ pintaNuevo(derecha()); pintaB(); if(Date.now()>=tyHasta||(typeof J!=="undefined"&&J&&J.traerYa&&J.traerYa.t&&J.traerYa.t!==(tyPedido&&tyPedido.t))) tyPon(tyEstado()||"⚡ Traer ya"); }
function pintaB(){
  const n=enPC()?toca().length:0;
  if(!n){ if(!b.hidden) b.hidden=true; return; }
  b.querySelector(".pc-n").textContent=n; b.querySelector(".pc-t").textContent=n===1?"te toca":"te tocan";
  const s=siguiente(), tit=s?String(s.titulo||s.tema||"").trim():"";
  b.title=(n===1?"Te toca 1 tema":`Te tocan ${n} temas`)+(tit?` · abrir «${tit}»`:"");
  b.setAttribute("aria-label",b.title); b.hidden=false;
  // con un tema abierto, a la izquierda del panel (su ancho cambia según la pantalla: se mide; offsetWidth no cuenta la animación)
  const der=derecha(); if(b.style.right!==der+"px") b.style.right=der+"px";
}
b.addEventListener("click",()=>{ const s=siguiente(); if(!s||typeof window.abrir!=="function") return; window.abrir(s.ts); setTimeout(pinta,0); });
setInterval(pinta,500); pinta();
new MutationObserver(()=>pinta()).observe(document.body,{attributes:true,attributeFilter:["class"]});
window.tocanPC={ toca, siguiente, pinta };
})();
