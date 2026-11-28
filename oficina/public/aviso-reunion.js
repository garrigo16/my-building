/* aviso-reunion.js - v639 (26/11, Humano): un aviso FIJO arriba, en el móvil y en el PC, con las reuniones que ya trae /api/estado.reuniones
   (calendario.js, v113):
     · 15 min antes:          «📅 X en 15 min · Unirse» («Unirse» = el enlace de Meet, solo si lo hay y es https);
     · durante la reunión:    «En reunión hasta HH:MM» (hora de Madrid; si se solapan, hasta la que acaba más tarde);
     · 5 min antes, por voz:  «Reunión X en 5 minutos», una vez por reunión, solo con la voz activa (🔊, apagada si no la enciendes;
                              se guarda en este navegador).
   Solo en tu horario laboral (v635: j.horarioLaboral.fuera = fuera; si el servidor no lo dice, L-J 8:30-18:00 y V 8:30-15:30 de Madrid)
   y NUNCA para eventos de todo el día. La caja «📅 Reuniones» de v113 sigue igual; esto es la franja de arriba.
   PC: franja a todo el ancho (la cabecera y el panel del tema bajan 40 px). Móvil (vistas A/B/C): una píldora arriba, a la derecha del
   botón de menú; con un tema abierto a pantalla completa se esconde (taparía su cabecera) y vuelve al cerrarlo.
   Para probar: avisoReunion.calcula(reuniones, ahora, fuera) es puro; avisoReunion.pinta(ahora) pinta con J. */
(function(){
"use strict";
const r=document.documentElement, MIN=60e3, CLAVE_VOZ="oficina-voz";
const FMT=new Intl.DateTimeFormat("es-ES",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Europe/Madrid"});
const hhmm=t=>FMT.format(new Date(t));
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const okMeet=u=>typeof u==="string"&&/^https:\/\/[^\s"'<>]+$/.test(u);

// el horario por defecto de v635, por si el servidor no manda j.horarioLaboral (versión vieja)
function fueraPorDefecto(ahora){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Madrid",weekday:"short",hour:"2-digit",minute:"2-digit",hour12:false}).formatToParts(new Date(ahora)).map(x=>[x.type,x.value]));
  const d=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(p.weekday), m=(+p.hour%24)*60+(+p.minute);
  const fr=d>=1&&d<=4?[510,1080]:d===5?[510,930]:null; return !fr||m<fr[0]||m>=fr[1];
}
const fueraDe=(j,ahora)=>j&&j.horarioLaboral&&typeof j.horarioLaboral.fuera==="boolean"?(j.horarioLaboral.fuera&&!j.horarioLaboral.apagado):fueraPorDefecto(ahora);

// → null (nada que enseñar) o { ahora:{titulo,fin}|null, pronto:{titulo,min,meet,t,uid}|null, voz:{clave,texto}|null }
function calcula(reus,ahora,fuera){
  if(fuera||!Array.isArray(reus)) return null;
  const vale=reus.filter(x=>x&&!x.todoDia&&Number.isFinite(+x.t)&&Number.isFinite(+x.fin)&&+x.fin>+x.t);
  const en=vale.filter(x=>x.t<=ahora&&ahora<x.fin).sort((a,b)=>b.fin-a.fin)[0]||null;
  const pr=vale.filter(x=>x.t>ahora&&x.t-ahora<=15*MIN&&(!en||x.t>=en.t)).sort((a,b)=>a.t-b.t)[0]||null;
  if(!en&&!pr) return null;
  const pronto=pr?{titulo:String(pr.titulo||"Reunión"),min:Math.max(1,Math.ceil((pr.t-ahora)/MIN)),meet:okMeet(pr.meet)?pr.meet:null,t:pr.t,uid:String(pr.uid||"")}:null;
  const voz=pr&&pr.t-ahora<=5*MIN?{clave:"reu-voz:"+(pr.uid||pr.titulo)+"|"+pr.t,texto:`Reunión ${String(pr.titulo||"").trim()||"sin título"} en ${pronto.min} ${pronto.min===1?"minuto":"minutos"}`}:null;
  return { ahora:en?{titulo:String(en.titulo||"Reunión"),fin:en.fin}:null, pronto, voz };
}
// el texto de la franja (lo mismo que se ve, sin HTML)
function texto(c){ if(!c) return "";
  const p=c.pronto?`📅 ${c.pronto.titulo} en ${c.pronto.min} min${c.pronto.meet?" · Unirse":""}`:"";
  return c.ahora?`En reunión hasta ${hhmm(c.ahora.fin)}${p?" · después: "+p:""}`:p; }

const st=document.createElement("style");
st.textContent=`
#reu-aviso{position:fixed;z-index:46;top:0;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:12px;min-height:40px;
  padding:6px 56px 6px 16px;padding-top:calc(6px + var(--sa-t,0px));background:#1d4ed8;color:#fff;font:650 14.5px/1.3 var(--fuente,system-ui);
  box-shadow:0 2px 10px rgba(0,0,0,.25)}
#reu-aviso.en{background:#7c2d12}
#reu-aviso[hidden]{display:none}
#reu-aviso .ra-t{display:flex;align-items:baseline;gap:0 .3em;white-space:nowrap;min-width:0}
#reu-aviso .ra-tit{overflow:hidden;text-overflow:ellipsis;min-width:0}
#reu-aviso .ra-cuando{flex:none}
#reu-aviso .ra-u{white-space:nowrap;flex:none}
#reu-aviso a.ra-unir{color:#fff;font-weight:800;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
#reu-aviso .ra-voz{position:absolute;right:8px;top:calc(50% + var(--sa-t,0px)/2);transform:translateY(-50%);min-width:36px;min-height:32px;border:0;border-radius:99px;background:rgba(255,255,255,.18);color:#fff;font-size:16px;cursor:pointer}
html.reu-aviso-on:not(.mv) body{margin-top:40px}
html.reu-aviso-on:not(.mv) #panel{top:40px;height:calc(100% - 40px)}
html.mv body.abierto #reu-aviso{display:none}
html.mv #reu-aviso{left:84px;right:12px;top:calc(var(--sa-t,0px) + 12px);padding:8px 50px 8px 14px;border-radius:16px;min-height:44px;justify-content:flex-start}
html.mv #reu-aviso .ra-voz{top:50%;min-width:40px;min-height:40px}
html.mv #reu-aviso{font-size:14px;gap:8px}
@media (max-width:640px){ html:not(.mv) #reu-aviso{font-size:13.5px;padding-right:52px} }`;
document.head.appendChild(st);
const caja=document.createElement("div");
caja.id="reu-aviso"; caja.setAttribute("role","status"); caja.setAttribute("aria-live","polite"); caja.hidden=true;
caja.innerHTML=`<span class="ra-t"></span><span class="ra-u"></span><button type="button" class="ra-voz" data-reu-voz></button>`;
document.body.appendChild(caja);

const leeVoz=()=>{ try{ return localStorage.getItem(CLAVE_VOZ)==="1"; }catch(e){ return false; } };
const ponVoz=v=>{ try{ if(v) localStorage.setItem(CLAVE_VOZ,"1"); else localStorage.removeItem(CLAVE_VOZ); }catch(e){} };
function pintaVoz(){ const on=leeVoz(); document.querySelectorAll("[data-reu-voz]").forEach(b=>{ b.textContent=on?"🔊":"🔈"; b.title=on?"Aviso de voz de reuniones: encendido (5 min antes)":"Aviso de voz de reuniones: apagado"; b.setAttribute("aria-label",b.title); b.setAttribute("aria-pressed",on?"true":"false"); }); }
// en el PC, también junto a la campanita de avisos
{ const av=document.getElementById("aviso-btn"); if(av&&!document.getElementById("voz-btn")){ const v=document.createElement("button"); v.className="icono"; v.id="voz-btn"; v.type="button"; v.dataset.reuVoz=""; av.after(v); } }
document.addEventListener("click",e=>{ const b=e.target.closest&&e.target.closest("[data-reu-voz]"); if(!b) return; const on=!leeVoz(); ponVoz(on); pintaVoz();
  if(on){ try{ const u=new SpeechSynthesisUtterance("Aviso de voz de reuniones activado"); u.lang="es-ES"; speechSynthesis.speak(u); }catch(err){} } });
pintaVoz();

const dichas=new Set();
function habla(v){
  if(!v||!leeVoz()||dichas.has(v.clave)) return false;
  let ya=false; try{ ya=!!localStorage.getItem(v.clave); localStorage.setItem(v.clave,"1"); }catch(e){} dichas.add(v.clave); if(ya) return false;
  try{ const u=new SpeechSynthesisUtterance(v.texto); u.lang="es-ES"; window.speechSynthesis.speak(u); window.__reuVozDicha=(window.__reuVozDicha||[]).concat(v.texto); return true; }catch(e){ return false; }
}
let ultimo="";
function pinta(ahora=Date.now()){
  const j=(typeof J!=="undefined"&&J)||null, c=j?calcula(j.reuniones,ahora,fueraDe(j,ahora)):null;
  if(!c){ if(!caja.hidden){ caja.hidden=true; r.classList.remove("reu-aviso-on"); ultimo=""; } return null; }
  const p=c.pronto, html=c.ahora
    ?`<span class="ra-cuando">En reunión hasta ${esc(hhmm(c.ahora.fin))}</span>${p?` <span class="ra-cuando">· después:</span> <span class="ra-tit">📅 ${esc(p.titulo)}</span> <span class="ra-cuando">en ${p.min} min</span>`:""}`
    :`<span class="ra-tit">📅 ${esc(p.titulo)}</span> <span class="ra-cuando">en ${p.min} min</span>`;
  const unir=p&&p.meet?`<span aria-hidden="true">·</span> <a class="ra-unir" href="${esc(p.meet)}" target="_blank" rel="noopener">Unirse</a>`:"";
  const k=html+"|"+unir+"|"+(c.ahora?1:0);
  if(k!==ultimo){ ultimo=k; caja.querySelector(".ra-t").innerHTML=html; caja.querySelector(".ra-u").innerHTML=unir; caja.classList.toggle("en",!!c.ahora); caja.title=texto(c); }
  if(caja.hidden){ caja.hidden=false; r.classList.add("reu-aviso-on"); }
  habla(c.voz); return c;
}
setInterval(()=>{ try{ pinta(); }catch(e){} },15e3);
{ let ultT=-1; setInterval(()=>{ const t=(typeof J!=="undefined"&&J&&J.t)||0; if(t!==ultT){ ultT=t; try{ pinta(); }catch(e){} } },800); }
window.avisoReunion={ calcula, texto, pinta, fueraPorDefecto };
})();
