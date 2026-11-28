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
@media (prefers-reduced-motion:reduce){ #pc-tocan{transition:none} }`;
document.head.appendChild(st);
const b=document.createElement("button");
b.type="button"; b.id="pc-tocan"; b.hidden=true; b.innerHTML=`<span class="pc-n"></span><span class="pc-t"></span>`;
document.body.appendChild(b);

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
function pinta(){
  const n=enPC()?toca().length:0;
  if(!n){ if(!b.hidden) b.hidden=true; return; }
  b.querySelector(".pc-n").textContent=n; b.querySelector(".pc-t").textContent=n===1?"te toca":"te tocan";
  const s=siguiente(), tit=s?String(s.titulo||s.tema||"").trim():"";
  b.title=(n===1?"Te toca 1 tema":`Te tocan ${n} temas`)+(tit?` · abrir «${tit}»`:"");
  b.setAttribute("aria-label",b.title); b.hidden=false;
  // con un tema abierto, a la izquierda del panel (su ancho cambia según la pantalla: se mide; offsetWidth no cuenta la animación)
  const p=document.getElementById("panel"), der=document.body.classList.contains("abierto")&&p?p.offsetWidth+20:20; if(b.style.right!==der+"px") b.style.right=der+"px";
}
b.addEventListener("click",()=>{ const s=siguiente(); if(!s||typeof window.abrir!=="function") return; window.abrir(s.ts); setTimeout(pinta,0); });
setInterval(pinta,500); pinta();
new MutationObserver(()=>pinta()).observe(document.body,{attributes:true,attributeFilter:["class"]});
window.tocanPC={ toca, siguiente, pinta };
})();
