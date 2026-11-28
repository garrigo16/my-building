/* feedback.js - v631 (25/11, pedido: «mete un botón de feedback arriba para que puedan poner cosillas ellos también»).
   «💬 Feedback» (barra del Refugio, junto a «📋 Pizarra ＋») abre un formulario corto: tipo (error / sugerencia / cosa rara),
   texto (obligatorio) y una captura opcional (pegada con Ctrl+V o elegida; PNG o JPEG, 2 MB como mucho). «Guardar» lo deja en
   ~/.oficina/feedback/ (POST /api/feedback, oficina/feedback.js) y lo dice a la vista: «Guardado ✔». «Enviar» lo sube a la rama
   feedback/<autor> del repo de la instalación; si no se puede, se queda en local y lo dice en una línea. No depende del turno:
   también en solo lectura. Teclado: Tab dentro del formulario, Esc cierra y el foco vuelve al botón. */
(function(){
"use strict";
const MAX=2*1024*1024, LS="oficina-feedback-autor";
const TIPO={error:"🐞 Error",sugerencia:"💡 Sugerencia",rara:"🤔 Cosa rara"};
let hoja=null, velo=null, origen=null, cap=null, info={autor:"",auto:false,destino:"",n:0,notas:[]}, ocupado=false;
const $=s=>hoja.querySelector(s);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clave=()=>{ try{ return (typeof J!=="undefined"&&J&&J.envio&&J.envio.k)||""; }catch(e){ return ""; } };
const lsLee=()=>{ try{ return localStorage.getItem(LS)||""; }catch(e){ return ""; } };
const lsPon=v=>{ try{ localStorage.setItem(LS,v); }catch(e){} };

const st=document.createElement("style"); st.id="feedback-css"; st.textContent=`
#fb-velo{position:fixed;inset:0;z-index:70;background:rgba(10,9,8,.45)}
#fb-hoja{position:fixed;z-index:71;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;
  background:var(--panel,#fffdf9);color:var(--ink,#1d1b18);border:1px solid var(--line-2,#d9d2c5);border-radius:12px;box-shadow:0 18px 48px rgba(0,0,0,.35);font-size:14.5px}
#fb-hoja[hidden],#fb-velo[hidden]{display:none}
#fb-hoja form{display:flex;flex-direction:column;gap:12px;padding:16px 18px 18px}
.fb-cab{display:flex;align-items:center;gap:8px}
.fb-cab h2{flex:1;margin:0;font-size:18px}
.fb-sub{margin:-4px 0 0;color:var(--muted,#6f6a60);font-size:13px}
#fb-hoja button,.fb-adjunta{min-height:36px;padding:6px 14px;border:1px solid var(--line-2,#d9d2c5);border-radius:8px;background:var(--panel-2,#faf8f4);color:inherit;font:inherit;font-weight:650;cursor:pointer}
#fb-hoja button:hover,.fb-adjunta:hover{background:var(--hover,#f6f2ea)}
#fb-hoja .fb-guardar{background:var(--ink,#1d1b18);color:var(--panel,#fff);border-color:var(--ink,#1d1b18)}
#fb-hoja button:focus-visible,#fb-hoja textarea:focus-visible,#fb-hoja input:focus-visible,.fb-adjunta:focus-within,.fb-tipos label:focus-within{outline:3px solid #c2410c;outline-offset:2px}
.fb-x{min-width:36px;padding:0!important}
.fb-tipos{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;border:0}
.fb-tipos legend{padding:0 0 6px;font-weight:700}
.fb-tipos label{display:flex;align-items:center;gap:6px;min-height:36px;padding:4px 12px;border:1px solid var(--line-2,#d9d2c5);border-radius:999px;cursor:pointer}
.fb-tipos label:has(input:checked){border-color:var(--ink,#1d1b18);background:var(--hover,#f6f2ea);font-weight:700}
.fb-campo{display:flex;flex-direction:column;gap:5px;font-weight:700}
.fb-campo input,.fb-campo textarea{font:inherit;font-weight:400;padding:8px 10px;border:1px solid var(--line-2,#d9d2c5);border-radius:8px;background:var(--panel,#fff);color:inherit}
.fb-campo textarea{min-height:110px;resize:vertical}
.fb-como{margin:0;font-size:13px;color:var(--muted,#6f6a60)}
.fb-cap{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;color:var(--muted,#6f6a60)}
.fb-adjunta{display:inline-flex;align-items:center;position:relative;color:var(--ink,#1d1b18)}
.fb-adjunta input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
#fb-cap-ver{max-width:100%;max-height:160px;align-self:flex-start;border:1px solid var(--line,#e5e0d5);border-radius:6px}
#fb-estado{margin:0;min-height:1.4em;font-weight:700}
#fb-estado.ok{padding:10px 12px;border-radius:8px;background:#dcfce7;color:#14532d;font-size:16px}
#fb-estado.mal{color:#b91c1c}
.fb-pie{display:flex;flex-wrap:wrap;gap:8px}
#fb-lista summary{cursor:pointer;font-weight:700;min-height:28px}
#fb-ol{margin:8px 0 0;padding-left:20px;font-size:13px;max-height:220px;overflow:auto}
#fb-ol li{margin:0 0 6px}
#fb-ol small{color:var(--muted,#6f6a60)}
@media (pointer:coarse),(max-width:700px){#fb-hoja button,.fb-adjunta,.fb-tipos label,.fb-campo input{min-height:44px}#fb-lista summary{min-height:44px;display:flex;align-items:center}}
`; document.head.appendChild(st);

function monta(){
  if(hoja) return;
  velo=document.createElement("div"); velo.id="fb-velo"; velo.hidden=true;
  hoja=document.createElement("div"); hoja.id="fb-hoja"; hoja.hidden=true;
  hoja.setAttribute("role","dialog"); hoja.setAttribute("aria-modal","true"); hoja.setAttribute("aria-labelledby","fb-tit");
  hoja.innerHTML=`<form id="fb-form" novalidate>
<div class="fb-cab"><h2 id="fb-tit">💬 Feedback</h2><button type="button" class="fb-x" data-fb-cerrar aria-label="Cerrar (Esc)" title="Cerrar (Esc)">✕</button></div>
<p class="fb-sub">Un error, una idea o algo raro de la oficina. Se guarda en este equipo; no depende del turno.</p>
<fieldset class="fb-tipos"><legend>Tipo</legend>
<label><input type="radio" name="tipo" value="error" checked> 🐞 Error</label><label><input type="radio" name="tipo" value="sugerencia"> 💡 Sugerencia</label><label><input type="radio" name="tipo" value="rara"> 🤔 Cosa rara</label></fieldset>
<label class="fb-campo" id="fb-autor-l" hidden>Tu nombre<input name="autor" autocomplete="name" maxlength="40"></label>
<p class="fb-como" id="fb-como" hidden></p>
<label class="fb-campo">Qué pasa<textarea name="texto" rows="5" maxlength="4000" required aria-required="true" placeholder="Cuéntalo con tus palabras. Puedes pegar una captura con Ctrl+V."></textarea></label>
<div class="fb-cap"><span class="fb-adjunta">📎 Captura (opcional)<input type="file" name="captura" accept="image/png,image/jpeg" aria-label="Adjuntar una captura (PNG o JPEG, hasta 2 MB)"></span><span id="fb-cap-txt">PNG o JPEG, hasta 2 MB. También con Ctrl+V.</span><button type="button" id="fb-cap-quita" hidden>Quitar captura</button></div>
<img id="fb-cap-ver" alt="Captura adjunta" hidden>
<p id="fb-estado" role="status" aria-live="polite"></p>
<div class="fb-pie"><button type="submit" class="fb-guardar">Guardar</button><button type="button" id="fb-enviar">📤 Enviar</button><button type="button" data-fb-cerrar>Cerrar</button></div>
<details id="fb-lista"><summary>Tus notas de feedback (<span id="fb-n">0</span>)</summary><ol id="fb-ol"></ol></details>
</form>`;
  document.body.appendChild(velo); document.body.appendChild(hoja);
  velo.addEventListener("click",cierra);
  hoja.addEventListener("click",e=>{ e.stopPropagation(); if(e.target.closest("[data-fb-cerrar]")) cierra(); else if(e.target.closest("#fb-cap-quita")) quitaCap(); else if(e.target.closest("#fb-enviar")) enviar(); });
  $("#fb-form").addEventListener("submit",e=>{ e.preventDefault(); guardar(); });
  $("input[name=captura]").addEventListener("change",e=>{ const f=e.target.files&&e.target.files[0]; if(f) ponCap(f); e.target.value=""; });
  hoja.addEventListener("paste",e=>{
    const it=[...((e.clipboardData&&e.clipboardData.items)||[])].find(x=>x.kind==="file"&&/^image\//.test(x.type));
    if(!it) return; e.preventDefault(); const f=it.getAsFile(); if(f) ponCap(f);
  });
  hoja.addEventListener("keydown",e=>{
    e.stopPropagation();   // los atajos de la página (F, G, P…) no se disparan escribiendo aquí
    if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); guardar(); return; }
    if(e.key!=="Tab") return;
    const fs=[...hoja.querySelectorAll("button,input,textarea,summary,[tabindex]:not([tabindex='-1'])")].filter(x=>!x.disabled&&x.getClientRects().length&&!(x.type==="radio"&&!x.checked));
    if(!fs.length) return; const a=fs[0], z=fs[fs.length-1];
    if(e.shiftKey&&document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey&&document.activeElement===z){ e.preventDefault(); a.focus(); }
  });
}
// Esc: en la ventana (antes que los Esc de la página), solo si el formulario está abierto
window.addEventListener("keydown",e=>{ if(e.key==="Escape"&&hoja&&!hoja.hidden){ e.preventDefault(); e.stopImmediatePropagation(); cierra(); } },true);

function di(t,cl){ const p=$("#fb-estado"); p.textContent=t; p.className=cl||""; }
function pintaInfo(){
  const conNombre=!!info.autor;
  $("#fb-autor-l").hidden=conNombre; $("#fb-como").hidden=!conNombre;
  if(conNombre) $("#fb-como").textContent="Como: "+info.autor;
  else if(!$("input[name=autor]").value) $("input[name=autor]").value=lsLee();
  $("#fb-enviar").textContent=info.destino?"📤 Enviar a "+info.destino:"📤 Enviar";
  $("#fb-enviar").title="Subir tus notas a la rama feedback/<tu nombre> del repo de esta instalación";
  $("#fb-n").textContent=String(info.n||0);
  $("#fb-ol").innerHTML=(info.notas||[]).map(n=>`<li><b>${esc(TIPO[n.tipo]||n.tipo)}</b> ${esc(n.texto)}${n.captura?" 📎":""}<br><small>${esc(String(n.fecha||"").slice(0,16).replace("T"," "))} · ${esc(n.autor)}${n.version?" · "+esc(n.version):""}</small></li>`).join("")||"<li><small>Aún no hay ninguna.</small></li>";
}
async function cargaInfo(){
  try{ const j=await (await fetch("/api/feedback",{cache:"no-store"})).json(); if(j&&j.ok){ info=j; pintaInfo(); } }catch(e){}
}
function abre(btn){
  monta(); origen=btn||document.getElementById("rv-fb"); di("");
  velo.hidden=false; hoja.hidden=false; pintaInfo(); cargaInfo();
  setTimeout(()=>{ const t=$("textarea[name=texto]"); if(t) t.focus(); },0);
}
function cierra(){
  if(!hoja||hoja.hidden) return;
  hoja.hidden=true; velo.hidden=true;
  if(origen&&document.contains(origen)) try{ origen.focus(); }catch(e){}
}
function quitaCap(){ cap=null; const i=$("#fb-cap-ver"); i.hidden=true; i.removeAttribute("src"); $("#fb-cap-quita").hidden=true; $("#fb-cap-txt").textContent="PNG o JPEG, hasta 2 MB. También con Ctrl+V."; }
function ponCap(f){
  if(!/^image\/(png|jpeg)$/.test(f.type||"")){ di("La captura tiene que ser PNG o JPEG.","mal"); return; }
  if(f.size>MAX){ di("La captura pasa de 2 MB: recórtala o haz una más pequeña.","mal"); return; }
  const r=new FileReader();
  r.onload=()=>{ const u=String(r.result||""); const m=u.match(/^data:(image\/(?:png|jpeg));base64,(.*)$/); if(!m){ di("No he podido leer la captura.","mal"); return; }
    cap={tipo:m[1],datos:m[2]}; const i=$("#fb-cap-ver"); i.src=u; i.hidden=false; $("#fb-cap-quita").hidden=false;
    $("#fb-cap-txt").textContent="Captura lista ("+Math.max(1,Math.round(f.size/1024))+" KB)."; di(""); };
  r.onerror=()=>di("No he podido leer la captura.","mal");
  r.readAsDataURL(f);
}
async function post(cuerpo){
  const r=await fetch("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({k:clave(),...cuerpo})});
  let j={}; try{ j=await r.json(); }catch(e){} return {code:r.status,j:j||{}};
}
async function guardar(){
  if(ocupado) return;
  const t=$("textarea[name=texto]"), texto=t.value.trim(), autor=info.autor?"":$("input[name=autor]").value.trim();
  if(!texto){ di("Escribe qué pasa (el texto es obligatorio).","mal"); t.focus(); return; }
  if(!info.autor&&!autor){ di("Escribe tu nombre para saber de quién es.","mal"); $("input[name=autor]").focus(); return; }
  const tipo=(hoja.querySelector("input[name=tipo]:checked")||{}).value||"error";
  ocupado=true; const b=$(".fb-guardar"); b.disabled=true; di("Guardando…");
  try{
    const {code,j}=await post({tipo,texto,autor,captura:cap||undefined});
    if(!j.ok){ di((j.error?"No se ha guardado: "+j.error:"No se ha guardado ("+code+")")+".","mal"); if(j.pideNombre){ info.autor=""; pintaInfo(); } return; }
    if(autor) lsPon(autor);
    t.value=""; quitaCap(); di("Guardado ✔","ok");
    info.n=j.n||((info.n||0)+1); info.notas=[j.nota].concat(info.notas||[]).slice(0,50); pintaInfo(); $("#fb-lista").open=true;
    if(j.auto||info.auto) enviar(true);
  }catch(e){ di("No se ha guardado: la oficina no contesta.","mal"); }
  finally{ ocupado=false; b.disabled=false; }
}
async function enviar(trasGuardar){
  const b=$("#fb-enviar"); b.disabled=true;
  const antes=trasGuardar?"Guardado ✔ · ":""; di(antes+"Enviando…",trasGuardar?"ok":"");
  try{ const {j}=await post({enviar:true}); di(antes+(j.linea||(j.ok?"Enviado ✔":"Se queda guardado en local.")),j.ok||trasGuardar?"ok":"mal"); }
  catch(e){ di(antes+"Se queda guardado en local: la oficina no contesta.",trasGuardar?"ok":"mal"); }
  finally{ b.disabled=false; }
}
window.feedbackOficina={abre,cierra};
})();
