// movil-vistas.js - v625: las tres VISTAS DEL MÓVIL, de producción (del prototipo v623: rama worktree-agent-a85ebeaaa3fd251e2).
// Humano (24/11): «todo este relleno fuera; el objetivo es que esté mi edificio de IAs, no mirar texto». La pantalla ES el Refugio (a
// pantalla completa, el de refugio-vivo.js) y encima, lo mínimo de «Te toca». Cuál se usa lo decide index.html (window.oficinaMovil:
// MOVIL_POR_DEFECTO o lo elegido en este dispositivo con /?movil=a|b|c|clasico); con «clasico» este fichero no hace nada.
//   A · Burbuja: solo el edificio y una burbuja «N te tocan» (abajo). La burbuja abre una hoja corta con los temas; un tema, su hilo.
//                Lo demás (y ↻ Actualizar) tras ≡ (arriba a la izquierda).
//   B · Cinta:   arriba, una cinta de tarjetas «te toca» que se desliza; tocar una lleva la cámara a su sala y asoma un resumen con
//                «Leer y contestar» y 📌. Abajo, una barra: «N te tocan · N trabajando · N esperando» (abre lo demás) y ↻.
//   C · Faros:   un faro numerado por tema al borde (fila abajo en apaisado); tocar uno lleva la cámara a su sala y abre el hilo en
//                la mitad de abajo (a la derecha en apaisado) con el edificio a la vista. ⋯ lo demás, ↻ actualizar.
// ESCRITURAS DE VERDAD sin duplicar nada: el hilo es el panel de siempre de index.html (abrir/cerrar): responder, dar OK, opciones,
// 📌 Fijar, Slack y la gestión son los suyos. El 📌 de B usa [data-fija] (el mismo manejador). ↻ es abreActualizar() (v625).
// ATRÁS: cada hoja o página se apunta en oficinaAtras (index.html) como cualquier otra vista; tocar una sala del edificio abre el
// detalle de cada propuesta (se envuelve abrir()). En horizontal (html.apaisado) cada una tiene su colocación.
(function(){
"use strict";
// v724 (menú coherente): reglas puras del menú, antes del return de abajo para poder probarlas sin DOM (pruebas/menu-util.js).
//  · cajaMenu: un tema aparcado fuera de horario que te toca (aparcado.caja "toca") y que no espera a nadie va a «Te toca» con
//    «a las HH:MM»; si no, la caja del servidor.  · dedupMenu: un tema por título+proyecto (el más reciente, con «×N»).
//  · fueraDelMenu: los cerrados y los informes internos de coordinación de los canales no salen.
const hhmm=v=>{ if(v==null||v==="") return ""; if(typeof v==="number"){ const d=new Date(v); return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); } const m=String(v).match(/(\d{1,2}):(\d{2})/); return m?m[1].padStart(2,"0")+":"+m[2]:String(v); };
function cajaMenu(h){ h=h||{}; const a=h.aparcado;
  if(a&&a.caja==="toca"&&!(h.esperaA&&h.esperaA.quien)){ const x=hhmm(a.hasta)||hhmm(a.abreTxt); return {caja:"toca",et:x?"a las "+x:""}; }
  return {caja:h.caja,et:""}; }
const normaMenu=s=>String(s||"").replace(/^[\p{Extended_Pictographic}️\s]+/u,"").replace(/\s+/g," ").trim().toLowerCase();
const tMenu=h=>Number(h.tSlack||h.t||h.desde||0);
function dedupMenu(hs){ const m=new Map();
  for(const h of hs||[]){ const k=normaMenu(h.titulo||h.tema)+"|"+normaMenu(h.proyecto); const o=m.get(k);
    if(!o) m.set(k,{h,n:1}); else { o.n++; if(tMenu(h)>tMenu(o.h)) o.h=h; } }
  return [...m.values()].map(({h,n})=>n>1?Object.assign({},h,{n}):h); }
function fueraDelMenu(h){ h=h||{}; if(h.estado==="cerrado") return true; const t=String(h.titulo||h.tema||"");
  return /^canal/i.test(String(h.proyecto||"").trim())&&/cierre|informe|resumen|balance|parte/i.test(t)&&/coordinaci/i.test(t); }
// v728: buscador (filtraMenu, por título/persona/proyecto, sin tildes), agrupar por estado/persona/proyecto
// (agrupaMenu; persona = h.persona o lo de antes de « · » en el título), «Actualizar la app» arriba solo con versión nueva
// (dondeActualizar: estadoActualizar(J).aplicar de index.html; si no, al pie y discreta) y «Abrir/Contestar» en cada fila (accionesMenu).
const sinTilde=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
const personaMenu=h=>{ h=h||{}; if(h.persona) return String(h.persona).trim(); const t=String(h.titulo||h.tema||"").replace(/^[\p{Extended_Pictographic}️\s]+/u,""), i=t.indexOf(" · "); return i>0?t.slice(0,i).trim():"Sin persona"; };
const proyectoMenu=h=>String((h&&h.proyecto)||"").trim()||"Sin proyecto";
const textoMenu=h=>sinTilde([h&&h.titulo,h&&h.tema,personaMenu(h),h&&h.proyecto].filter(Boolean).join(" "));
const coincideMenu=(texto,q)=>sinTilde(q).split(/\s+/).filter(Boolean).every(p=>String(texto||"").includes(p));
const filtraMenu=(hs,q)=>(hs||[]).filter(h=>coincideMenu(textoMenu(h),q));
const MODOS_MENU=["estado","persona","proyecto"], ESTADOS_MENU={toca:"Te toca",trabajando:"Trabajando",esperando:"Esperando a otros",cerrado:"Cerrados hoy"};
function agrupaMenu(hs,modo){ const k=modo==="persona"?personaMenu:modo==="proyecto"?proyectoMenu:(h=>{ const c=cajaMenu(h).caja; return ESTADOS_MENU[c]||c||"Otros"; });
  const m=new Map(); for(const h of hs||[]){ const g=k(h); if(!m.has(g)) m.set(g,[]); m.get(g).push(h); }
  const gs=[...m].map(([nombre,hs])=>({nombre,hs})); if(modo==="persona"||modo==="proyecto") gs.sort((a,b)=>b.hs.length-a.hs.length||a.nombre.localeCompare(b.nombre,"es")); return gs; }
const dondeActualizar=e=>e&&e.aplicar?"arriba":"pie";
const escMenu=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const accionesMenu=ts=>`<div class="mv-acc"><button type="button" class="mv-acc-b" data-mv-abre="${escMenu(ts)}">Abrir</button><button type="button" class="mv-acc-b" data-mv-contesta="${escMenu(ts)}">Contestar</button></div>`;
window.menuUtil={cajaMenu,dedupMenu,fueraDelMenu,personaMenu,textoMenu,coincideMenu,filtraMenu,agrupaMenu,dondeActualizar,accionesMenu,MODOS_MENU};
const r=document.documentElement, M=window.oficinaMovil;
// v664 (26/11, Humano: «yo lo que quería era solo el refugio y luego un menú funcional, con el resto de cosas que pudiera mirarlo como
// la versión móvil, pero en pc»). En el PC (vista clásica, sin pantalla táctil) este mismo fichero pone, sobre el Refugio a toda la
// ventana de v659 (body.rv-solo, refugio-vivo.js), un botón «Menú» con texto abajo a la izquierda (en vez del icono #rv-ver, que sigue
// existiendo y es el que pliega o despliega la página de antes). «Menú» abre «Lo demás» del móvil (Te toca, Actualizar, Fijados,
// Trabajando, Esperando, Cerrados hoy, las IAs y «La oficina entera») en un panel a la izquierda, con el Refugio a la vista; se cierra
// con «Cerrar», con Esc o con F, y se recuerda abierto o cerrado en este navegador. F con solo el Refugio abre o cierra el menú (con lo
// demás a la vista, F sigue siendo la pantalla completa del Refugio). Lo urgente de PROD sigue poniendo el punto, ahora en «Menú».
const PC=!!(M&&M.modo==="clasico"&&!M.esMovil);
if(!M||!(PC||/^[abc]$/.test(M.modo))||window.mvVistas) return;
const V=M.modo, $=s=>document.querySelector(s), NOMBRE={a:"A · Burbuja",b:"B · Cinta",c:"C · Faros"};
const escH=s=>(typeof esc==="function"?esc:(x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))))(s);
const limpia=s=>String(s||"").replace(/^[\p{Extended_Pictographic}️\s]+/u,"").replace(/\*([^*\n]+)\*/g,"$1").trim();
const haceT=t=>{ if(!t) return ""; const m=Math.max(0,Math.round((Date.now()-t)/60e3)); if(m<1) return "ahora"; if(m<60) return m+" min"; const h=Math.floor(m/60); return h<24?h+" h":Math.floor(h/24)+" d"; };
const I={menu:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',cerrar:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  arriba:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',mas:'<svg class="mv-i" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  ir:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',atras:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  rec:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',pc:'<svg class="mv-i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  ok:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',edif:'<svg class="mv-i" viewBox="0 0 24 24"><path d="M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h2M14 8h2M8 12h2M14 12h2"/></svg>'};

/* ---------- estilos ---------- */
document.head.insertAdjacentHTML("beforeend",`<style id="movil-vistas">
html.mv{--mv-marcha:#16a34a;--mv-espera:#a16207;--mv-cerrado:#8a857b;--mv-top:env(safe-area-inset-top,0px);--mv-bot:env(safe-area-inset-bottom,0px)}
@media (prefers-color-scheme:dark){html.mv:not([data-theme="light"]){--mv-marcha:#4ade80;--mv-espera:#facc15;--mv-cerrado:#a8a29e}}
html.mv[data-theme="dark"]{--mv-marcha:#4ade80;--mv-espera:#facc15;--mv-cerrado:#a8a29e}
html.mv .rv-barra,html.mv #rv-salir{display:none!important}
#mv{font:15px/1.4 var(--fuente,system-ui);color:var(--ink)}
#mv[hidden],#mv [hidden]{display:none!important}
.mv-i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#mv h2,#mv h3{text-transform:none;font-family:var(--fuente,system-ui);border:0;background:none}
#mv h2{color:var(--ink);font-weight:750}
#mv button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#mv :focus-visible{outline:3px solid var(--humano);outline-offset:2px}
#mv-cargando{position:fixed;inset:0;z-index:16;display:grid;place-items:center;background:#0e0d0c;color:#cdbfa9;font-size:15px;transition:opacity .4s}
#mv-cargando.fuera{opacity:0;pointer-events:none}
.mv-redondo{position:fixed;z-index:17;width:48px;height:48px;border-radius:50%;border:0;display:grid;place-items:center;background:var(--panel);color:var(--ink);box-shadow:var(--sombra-alta)}
.mv-redondo:active{transform:scale(.96)}
.mv-vivo{position:absolute;right:3px;top:3px;width:10px;height:10px;border-radius:50%;background:var(--mv-marcha);box-shadow:0 0 0 2px var(--panel)}
body.oficina-caida .mv-vivo{background:#ef4444}
[data-act-punto]:not(.mv-redondo){position:relative}
[data-act-punto].hay::after{content:"";position:absolute;right:2px;top:2px;width:11px;height:11px;border-radius:50%;background:var(--humano);box-shadow:0 0 0 2px var(--panel)}
/* hojas (abajo) y páginas (pantalla completa): por debajo del panel del tema (z 20-21), que se abre encima */
.mv-velo{position:fixed;inset:0;z-index:18;background:rgba(8,7,6,.42)}
.mv-hoja{position:fixed;z-index:19;left:0;right:0;bottom:0;max-height:78dvh;display:flex;flex-direction:column;background:var(--panel);border-radius:20px 20px 0 0;box-shadow:var(--sombra-alta);padding-bottom:var(--mv-bot);animation:mv-sube .28s cubic-bezier(.2,.9,.25,1)}
@keyframes mv-sube{from{transform:translateY(40%);opacity:.4}}
.mv-asa{flex:none;align-self:center;width:40px;height:5px;margin:8px 0 2px;border-radius:3px;background:var(--line)}
.mv-hoja-cab{flex:none;display:flex;align-items:center;gap:8px;padding:6px 8px 8px 18px}
.mv-hoja-cab h2{flex:1;min-width:0;margin:0;font-size:18px;letter-spacing:-.01em;line-height:1.25}
.mv-hoja-cuerpo{overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.mv-ico{width:44px;height:44px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:none}
.mv-ico:active{background:var(--panel-2)}
.mv-pagina{position:fixed;z-index:19;left:0;right:0;top:var(--vv-arriba,0px);height:var(--vv-alto,100dvh);display:flex;flex-direction:column;background:var(--bg);animation:mv-entra .26s cubic-bezier(.2,.9,.25,1)}
@keyframes mv-entra{from{transform:translateX(30%);opacity:.3}}
.mv-pag-cab{flex:none;display:flex;align-items:center;gap:4px;min-height:56px;padding:calc(var(--mv-top) + 4px) 8px 4px 4px;background:var(--panel);border-bottom:1px solid var(--line)}
.mv-pag-cab h2{flex:1;min-width:0;margin:0;font-size:17px}
.mv-pag-cuerpo{flex:1;overflow:auto;overscroll-behavior:contain;padding:12px 16px calc(var(--mv-bot) + 24px)}
/* filas: una línea de título y una de por qué */
.mv-filas{padding:0 0 10px}
.mv-fila{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;padding:9px 16px;border:0;background:none;text-align:left}
.mv-fila:active{background:var(--panel-2)}
.mv-fila+.mv-fila{border-top:1px solid var(--line)}
.mv-fila .mv-txt{flex:1;min-width:0}
.mv-fila b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:15.5px;font-weight:650;line-height:1.25;white-space:normal;overflow:hidden;overflow-wrap:anywhere}
.mv-fila small{display:block;margin-top:1px;color:var(--muted);font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mv-fila .mv-hace{flex:none;color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums}
.mv-punto{flex:none;width:10px;height:10px;border-radius:50%;background:var(--humano)}
.mv-punto.esp{background:var(--mv-espera)}.mv-punto.tra{background:var(--mv-marcha)}.mv-punto.cer{background:var(--mv-cerrado)}
.mv-vacio{margin:0;padding:16px;color:var(--muted)}
.mv-grupo{margin:4px 0 18px}
.mv-grupo h3{display:flex;justify-content:space-between;margin:0 0 6px;padding:0 2px;font-size:13px;font-weight:700;color:var(--muted)}
.mv-tarjeta{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.mv-tarjeta .mv-fila{padding-left:14px;padding-right:14px}
/* v728: menú útil (buscador, agrupar, Abrir/Contestar) */
.mv-herr{display:flex;flex-direction:column;gap:8px;margin:0 0 12px}
.mv-busca{width:100%;box-sizing:border-box;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit;font-size:16px}
.mv-agrupa{display:flex;gap:6px}
.mv-agrupa button{flex:1;min-height:40px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink);font:inherit;font-size:14px}
.mv-agrupa button[aria-pressed="true"]{background:var(--panel-2);border-color:var(--muted);font-weight:650}
.mv-fm+.mv-fm{border-top:1px solid var(--line)}
#mv .mv-fm[hidden],#mv .mv-grupo[hidden]{display:none}
.mv-acc{display:flex;flex-wrap:wrap;gap:8px;padding:0 14px 10px}
.mv-acc-b{min-height:36px;padding:4px 14px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--ink);font:inherit;font-size:13.5px;cursor:pointer}
.mv-acc-b:active{background:var(--panel-2)}
#mv .mv-deti{background:none;border:0;border-radius:0;box-shadow:none;padding:0 14px 12px;transform:none;gap:0}
.mv-act-pie .mv-fila{min-height:44px;opacity:.7}
.mv-ias{display:flex;flex-wrap:wrap;gap:8px;padding:12px 14px}
.mv-ia{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px;border-radius:99px;background:var(--panel-2);font-size:13.5px}
.mv-ia i{width:8px;height:8px;border-radius:50%;background:var(--mv-cerrado)}
.mv-ia.trabaja i{background:var(--mv-marcha)}
.mv-vistas{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:10px}
.mv-vistas button{min-height:44px;padding:4px 6px;border:1px solid var(--line);border-radius:10px;background:var(--panel-2);font-size:13.5px;font-weight:650}
.mv-vistas button[aria-pressed="true"]{border-color:var(--humano);background:var(--humano-bg);color:var(--humano)}
.mv-nota{margin:8px 2px 0;color:var(--muted);font-size:12.5px}
.mv-btn{flex:1;min-height:48px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel-2);font-weight:650;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.mv-btn.pri{background:var(--humano);border-color:var(--humano);color:var(--on-humano,#fff)}
.mv-botones{display:flex;gap:8px}
/* «Volver al edificio» (con la oficina entera a la vista) */
#mv-volver{position:fixed;z-index:26;left:50%;bottom:calc(var(--mv-bot) + 74px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;min-height:48px;padding:0 18px 0 14px;border:0;border-radius:99px;background:var(--ink);color:var(--bg)!important;font-weight:700;box-shadow:var(--sombra-alta)}
/* v634: en solo lectura, «Atender desde aquí» arriba (el Refugio a pantalla completa tapa la franja de la página) */
#mv-turno{position:fixed;z-index:17;left:50%;top:calc(var(--mv-top) + 16px);transform:translateX(-50%);display:flex;align-items:center;gap:6px;max-width:calc(100vw - 150px);min-height:44px;padding:0 16px;border:0;border-radius:99px;background:var(--humano);color:var(--on-humano,#fff)!important;font-weight:750;font-size:14.5px;white-space:nowrap;box-shadow:0 6px 16px -4px rgba(0,0,0,.55)}
#mv-turno:disabled{opacity:.7}
html.mv-b #mv-turno{top:auto;bottom:calc(var(--mv-bot) + 76px)}
/* ===== A · Burbuja ===== */
#mv-a-menu{left:12px;top:calc(var(--mv-top) + 12px)}
#mv-a-burbuja{position:fixed;z-index:17;right:16px;bottom:calc(var(--mv-bot) + 18px);display:flex;align-items:center;gap:10px;min-height:60px;padding:0 20px 0 8px;border:0;border-radius:99px;background:var(--humano);color:var(--on-humano,#fff)!important;font-weight:750;font-size:16px;box-shadow:0 6px 16px -4px rgba(0,0,0,.55),0 2px 4px rgba(0,0,0,.3)}
#mv-a-burbuja .mv-n{display:grid;place-items:center;min-width:44px;height:44px;padding:0 8px;border-radius:99px;background:rgba(0,0,0,.16);font-size:21px;font-variant-numeric:tabular-nums}
#mv-a-burbuja.cero{background:var(--panel);color:var(--muted)!important;box-shadow:var(--sombra-alta)}
#mv-a-burbuja.cero .mv-n{background:var(--panel-2);color:var(--mv-marcha)}
/* ===== B · Cinta ===== */
#mv-b-cinta{position:fixed;z-index:17;left:0;right:0;top:calc(var(--mv-top) + 8px);display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 12px 10px;scrollbar-width:none}
#mv-b-cinta::-webkit-scrollbar{display:none}
.mv-chip{flex:none;scroll-snap-align:start;width:min(78vw,290px);min-height:64px;display:flex;align-items:center;gap:10px;padding:8px 12px;border:2px solid transparent;border-radius:14px;background:var(--panel);box-shadow:var(--sombra-alta);text-align:left}
.mv-chip .mv-n{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--humano);color:var(--on-humano,#fff);font-weight:800;font-size:14px}
.mv-chip .mv-txt{min-width:0}
.mv-chip b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14.5px;line-height:1.25}
.mv-chip small{display:block;color:var(--muted);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mv-chip.sel{border-color:var(--humano)}
.mv-chip.nada{width:auto;color:var(--muted)}
#mv-b-pie{position:fixed;z-index:17;left:12px;right:12px;bottom:calc(var(--mv-bot) + 12px);display:flex;align-items:center;gap:4px;min-height:52px;padding:0 4px 0 0;border-radius:16px;background:var(--panel);box-shadow:var(--sombra-alta);font-size:14.5px}
#mv-b-resumen{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 8px 0 16px;border:0;background:none;text-align:left}
#mv-b-resumen .mv-vivo{position:static;flex:none;box-shadow:none}
#mv-b-resumen .mv-txt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink-2)}
#mv-b-resumen .mv-txt b{color:var(--ink)}
#mv-b-act{flex:none;width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:12px;background:var(--panel-2)}
#mv-b-asoma .mv-hoja-cuerpo{padding:0 18px 16px}
#mv-b-asoma p{margin:0 0 14px;color:var(--ink-2);font-size:15px}
#mv-b-asoma .mv-btn[data-fija]{flex:none;width:52px;padding:0}
#mv-b-asoma .mv-btn[data-fija].on{border-color:var(--humano);background:var(--humano-bg)}
/* ===== C · Faros ===== */
#mv-c-faros{position:fixed;z-index:17;right:10px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:10px;padding:8px 6px;border-radius:99px;background:rgba(14,13,12,.62)}
.mv-faro{position:relative;width:46px;height:46px;border-radius:50%;border:0;display:grid;place-items:center;background:var(--humano);color:var(--on-humano,#fff)!important;font-weight:800;font-size:16px;font-variant-numeric:tabular-nums}
.mv-faro.sel{box-shadow:0 0 0 3px #fff}
.mv-faro.ok{background:#2a2725;color:#4ade80!important}
#mv-c-menu{right:12px;top:calc(var(--mv-top) + 12px)}
#mv-c-act{right:12px;top:calc(var(--mv-top) + 70px)}
html.mv-c body.abierto #velo{opacity:0;pointer-events:none}
html.mv-c body #panel{top:auto;bottom:0;height:56dvh;width:100%;border-radius:18px 18px 0 0;transform:translateY(105%);box-shadow:0 -10px 30px rgba(0,0,0,.35)}
html.mv-c body.abierto #panel{transform:none}
html.mv-c.teclado body #panel{top:var(--vv-arriba,0px);bottom:auto;height:var(--vv-alto,100dvh);border-radius:0}
/* ===== APAISADO: el edificio entero a la izquierda; lo abierto, a la derecha ===== */
html.mv.apaisado .mv-pagina,html.mv.apaisado .mv-hoja{left:auto;right:0;width:min(62vw,560px)}
html.mv.apaisado .mv-hoja{top:0;bottom:0;max-height:none;height:var(--vv-alto,100dvh);border-radius:16px 0 0 16px;animation-name:mv-entra}
html.mv.apaisado .mv-asa{display:none}
html.mv.apaisado .mv-pag-cab{min-height:48px;padding-top:max(var(--mv-top),2px);padding-bottom:2px}
html.mv.apaisado #mv-b-asoma{top:auto;height:auto;bottom:12px;right:12px;width:min(46vw,380px);border-radius:16px}
html.mv.apaisado #mv-b-cinta{left:auto;right:0;width:58vw}
html.mv.apaisado .mv-chip{width:min(40vw,250px);min-height:56px}
html.mv.apaisado #mv-b-pie{left:auto;width:min(46vw,380px)}
html.mv.apaisado #mv-c-faros{top:auto;bottom:calc(var(--mv-bot) + 10px);right:auto;left:50%;transform:translateX(-50%);flex-direction:row}
html.mv.apaisado #mv-volver{bottom:14px}
html.mv-c.apaisado body #panel{top:var(--vv-arriba,0px);bottom:auto;left:auto;right:0;width:min(72vw,720px);height:var(--vv-alto,100dvh);border-radius:16px 0 0 16px;transform:translateX(105%);grid-template-columns:minmax(0,1fr) minmax(230px,46%)}
html.mv-c.apaisado body.abierto #panel{transform:none}
html.mv-c.apaisado.teclado body #panel{width:100%;border-radius:0;grid-template-columns:minmax(0,1fr) minmax(300px,52%)}
@media (prefers-reduced-motion:reduce){.mv-hoja,.mv-pagina{animation:none}#mv-cargando{transition:none}}
</style>`);
/* v664: el menú del PC (solo con PC: el móvil no cambia) */
if(PC) document.head.insertAdjacentHTML("beforeend",`<style id="menu-pc">
#mv-pc-menu{position:fixed;z-index:17;left:14px;bottom:14px;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 18px 0 12px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:rgba(20,19,17,.82);color:#f1e9dc!important;font-weight:700;font-size:15px;box-shadow:0 6px 18px -6px rgba(0,0,0,.6);backdrop-filter:blur(6px)}
#mv-pc-menu:hover{background:rgba(32,30,27,.92)}
#mv-pc-menu:focus-visible{outline:2px solid #fff;outline-offset:2px}
#mv-pc-menu .mv-i{width:20px;height:20px}
#mv-pc-menu kbd{margin-left:2px;padding:1px 6px;border:1px solid rgba(255,255,255,.25);border-radius:5px;font:600 11.5px var(--fuente,system-ui);color:#cdbfa9;background:none}
#mv-pc-menu .mv-pc-urge{position:absolute;top:-4px;right:-4px;width:12px;height:12px;border-radius:50%;background:#f97316;box-shadow:0 0 0 2px #141311}
#rv-ver{display:none!important}   /* (el icono de v659 sigue en la página y es el que pliega o despliega; se ve «Menú» o «Volver al Refugio») */
#mv-demas.pc{left:0;right:auto;top:0;height:100dvh;width:min(440px,calc(100vw - 32px));border-right:1px solid var(--line);box-shadow:12px 0 40px -12px rgba(0,0,0,.55);animation-name:mv-entra-izq}
@keyframes mv-entra-izq{from{transform:translateX(-30%);opacity:.3}}
#mv-demas.pc .mv-pag-cab{padding:8px 10px 8px 20px;min-height:58px}
#mv-demas.pc .mv-pag-cab h2{font-size:19px}
.mv-pc-cerrar{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel-2);font-weight:650}
.mv-pc-cerrar .mv-i{width:18px;height:18px}
.mv-pc-cerrar kbd{font:600 11px var(--fuente,system-ui);color:var(--muted)}
#mv-volver.pc{left:14px;bottom:14px;transform:none;z-index:17;min-height:44px}
#mv-demas.pc .mv-fila{min-height:52px;cursor:pointer}
#mv-demas.pc .mv-fila:hover{background:var(--panel-2)}
</style>`);
/* v633: el CHAT de la A (el hilo abierto) sin apretar. Humano (25/11): «el chat aún un poco apretado»; en sus capturas la
   conversación quedaba en ~2 líneas entre la cabecera (título + Fijar/Slack/✕ + «Gestionar el tema») y la tarjeta de acción.
   - cabecera de UNA línea: título cortado, 📌 ↗ ⋯ (Gestionar) ✕ como iconos de 44 px; se pliega al subir por la conversación;
   - burbujas casi a todo el ancho (texto ≥ 90 % de la pantalla), letra de 16 px con interlineado 1.5;
   - la caja de escribir, abajo y compacta: plantillas en una fila que se desliza, texto + «Enviar» al lado, a quién despiertas
     debajo; mide lo que se ve (--vv-alto: con el teclado, lo de encima) y respeta la zona segura; nunca tapa el último mensaje;
   - la tarjeta de acción (OK / No / Cámbialo) en UNA línea: la pregunta cortada y los botones; tocar la pregunta la despliega
     (con un borrador que aprobar sale desplegada: no se aprueba lo que no se ve).
   Solo con html.mv-a (el móvil en la A): el PC y las otras vistas no cambian. */
if(V==="a") document.head.insertAdjacentHTML("beforeend",`<style id="movil-a-chat">
html.mv-a body #panel{top:var(--vv-arriba,0px);bottom:auto;height:var(--vv-alto,100dvh);width:100%;border-left:0;box-shadow:none;padding-top:0}
/* (v637: la zona segura de arriba ya la lleva la cabecera de la A, --mv-top, y el ⋯ se coloca con ella: sin el padding-top de pwa.js, que la contaba dos veces) */
html.mv-a body #panel>.p-cab{display:flex;flex-wrap:nowrap;align-items:center;gap:2px;min-height:52px;padding:calc(var(--mv-top) + 4px) 4px 4px 12px}
html.mv-a body #panel .p-cab h3{flex:1 1 auto;flex-basis:auto;order:0;min-width:0;margin:0;font-size:15.5px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.mv-a body #panel .p-cab>*:not(h3){flex:none}
html.mv-a body #panel #p-fijar,html.mv-a body #panel #p-slack{width:44px;min-width:44px;height:44px;min-height:44px;padding:0!important;border:0;background:none;box-shadow:none;font-size:0!important;line-height:0;display:inline-grid;place-items:center}
html.mv-a body #panel #p-fijar::before{content:"📌";font-size:18px;line-height:1}
html.mv-a body #panel #p-fijar:not(.sec)::before{filter:grayscale(1);opacity:.7}
html.mv-a body #panel #p-slack::before{content:"↗";font-size:20px;font-weight:700;line-height:1;color:var(--ink-2)}
html.mv-a body #panel .p-cab .cerrar{width:44px;height:44px;min-width:44px;font-size:26px}
html.mv-a body #panel .p-cab{flex-wrap:nowrap}
html.mv-a body #panel .p-cab h3{flex:1 1 0;display:block;-webkit-line-clamp:unset}
html.mv-a body #panel #p-mas-btn{width:44px;min-width:44px;height:44px;min-height:44px;padding:0;border:0;background:none;box-shadow:none;justify-content:center;border-radius:12px}
html.mv-a body #panel #p-mas-btn .pm-i{font-size:22px;color:var(--ink-2)}
html.mv-a body #panel #p-mas-btn .pm-t{display:none}
html.mv-a body #panel #p-mas-btn[aria-expanded="true"]{background:var(--panel-2)}
html.mv-a body #panel>#p-mas{right:8px;width:calc(100% - 16px);max-height:calc(100% - var(--mas-top,60px) - 16px)}
html.mv-a body #panel>#p-mas :is(button,a.btn,summary:not(#p-mas>summary)){min-height:44px}
html.mv-a body #panel>#p-mas>#p-otros{padding:10px 12px!important;border:0!important;background:none!important;flex-wrap:wrap!important;gap:6px!important}
html.mv-a body #panel>#p-mas>#p-otros>b{flex-basis:100%;width:auto!important;font-size:var(--t-xs);color:var(--muted)}
html.mv-a body #panel #p-sig{gap:6px;min-height:52px;padding:4px 6px 4px 10px}
html.mv-a body #panel #p-sig .sig-hace{display:none}
html.mv-a body #panel #p-sig .sig-t{font-size:14.5px}
html.mv-a body #panel #p-sig .sig-b{min-height:44px;padding:0 12px}
html.mv-a body #panel.mv-plegada>:is(.p-cab,#p-otros,#p-mas,#p-sig){display:none}
html.mv-a body #panel.mv-plegada>.p-msgs{padding-top:calc(var(--mv-top) + 8px)}
html.mv-a body #panel>.p-msgs{padding:8px 4px 10px;gap:8px;min-height:0;overflow-x:hidden}
html.mv-a body #panel .msg{max-width:100%;padding:9px 10px;border-radius:14px 14px 14px 4px}
html.mv-a body #panel .msg.Humano{max-width:calc(100% - 20px);margin-left:auto;border-radius:14px 14px 4px 14px}
html.mv-a body #panel .msg .q{font-size:12.5px}
html.mv-a body #panel .msg .c{font-size:16px;line-height:1.5}
html.mv-a body #panel .resumen-hilo{padding:8px 10px}
html.mv-a body #panel>.p-resp{flex:none;max-height:50%;overflow:auto;overscroll-behavior:contain;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-auto-flow:row dense;column-gap:6px;row-gap:6px;align-items:end;padding:6px 6px calc(6px + var(--mv-bot))}
html.mv-a body #panel>.p-resp>*{grid-column:1/-1;min-width:0}
html.mv-a body #panel>.p-resp>#p-plantillas,html.mv-a body #panel>.p-resp>.para,html.mv-a body #panel>.p-resp>.bots{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:0}
html.mv-a body #panel>.p-resp>div.para .para-nota{flex-basis:auto;white-space:nowrap}
html.mv-a body #panel>.p-resp>textarea{grid-column:1/3;order:1;min-height:48px;height:48px;max-height:30vh;font-size:16px;line-height:1.4;padding:11px 12px;resize:none;field-sizing:content}
html.mv-a body #panel>.p-resp>.fila2{grid-column:3;order:1;flex-direction:column;align-items:stretch;gap:2px}
html.mv-a body #panel>.p-resp>.fila2 #p-enviar{min-height:48px;padding:0 14px;white-space:nowrap}
html.mv-a body #panel>.p-resp>.fila2 .aviso{display:none}
html.mv-a body #panel>.p-resp>.para{grid-column:2/-1;order:2}
html.mv-a body #panel>.p-resp>#p-plantillas{grid-column:1;order:2;overflow:visible}
html.mv-a body #panel>.p-resp>.para .para-et{display:none}
html.mv-a body #panel #p-plantillas .pl-lista{position:fixed;left:8px;right:8px;bottom:calc(var(--mv-bot,0px) + 120px);width:auto;min-width:0;max-width:none;max-height:50vh}
html.mv-a body #panel #p-plantillas .pl-menu>summary{min-height:44px}
html.mv-a body #panel>.p-resp>.res{order:4}
html.mv-a body #panel>.p-resp .pl-chip .mu-op,html.mv-a body #panel>.p-resp .pl-chip .pl-x,html.mv-a body #panel>.p-resp .para button{min-height:44px}
html.mv-a.teclado body #panel>.p-resp>:is(#p-plantillas,.bots:not(:has(.dec-j))){display:none}
html.mv-a.teclado body #panel>:is(#p-otros,#p-mas,#p-sig){display:none}
/* la tarjeta de acción, en una línea: la pregunta (cortada; tocarla despliega) y sus botones */
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr)){display:flex;flex-wrap:nowrap;align-items:center;gap:6px;margin:0;padding:6px 6px 6px 10px;overflow-x:auto;scrollbar-width:none}
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr))>:not(.dec-t,.dec-fila,.dec-o){display:none}
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr)) .dec-t{flex:1 1 0;min-width:72px;font-size:14px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr)) .dec-fila{display:flex;flex:none;flex-wrap:nowrap;gap:4px}
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr)) .dec-fila .btn{flex:none;min-height:44px;padding:0 10px;font-size:14px;white-space:nowrap}
html.mv-a body #panel:not(.mv-dec-abierta) #p-bots .dec-j:not(:has(.chat-borr,.correo,.dec-borr)) .dec-o{flex:none;width:min(70vw,260px);min-height:44px;max-height:64px;overflow:hidden}
html.mv-a body #panel #p-bots .dec-j .dec-t{cursor:pointer}
html.mv-a body #panel #p-bots .dec-j:not(.dec-hecho) .dec-t::before{content:"▸ ";color:var(--muted)}
html.mv-a body #panel.mv-dec-abierta #p-bots .dec-j:not(.dec-hecho) .dec-t::before{content:"▾ "}
html.mv-a body #panel.mv-dec-abierta #p-bots .dec-j{max-height:45vh;overflow:auto}
html.mv-a body #panel>.p-resp>.p-escribir{min-height:44px;padding:0 6px}
/* horizontal: la conversación a la izquierda (más ancha y con la misma letra) y la caja a la derecha, como en v625 */
html.mv-a.apaisado body #panel{grid-template-columns:minmax(0,1fr) minmax(290px,40%)}
html.mv-a.apaisado body #panel>.p-cab{min-height:48px;padding:max(var(--mv-top),2px) 4px 2px 14px}
html.mv-a.apaisado body #panel>.p-resp{display:flex;flex-direction:column;gap:6px;max-height:none;padding:6px 10px calc(6px + var(--mv-bot))}
html.mv-a.apaisado body #panel>.p-resp>textarea{height:auto;min-height:72px}
html.mv-a.apaisado body #panel>.p-resp>.fila2{flex-direction:row;align-items:center}
html.mv-a.apaisado body #panel #p-fijar,html.mv-a.apaisado body #panel #p-slack{height:44px;min-height:44px}
html.mv-a.apaisado body #panel :is(button,a.btn,summary){min-height:44px}
</style>`);

/* ---------- datos: los de la página (J), sin pedir nada más ---------- */
const hilos=()=>(typeof J!=="undefined"&&J&&Array.isArray(J.hilos))?J.hilos:[];
const deCaja=c=>dedupMenu(hilos().filter(h=>!h.juntado&&!fueraDelMenu(h)&&cajaMenu(h).caja===c));   // v724
function toca(){ const orden=((typeof J!=="undefined"&&J&&J.deTi)||[]).map(d=>d.hilo);
  return deCaja("toca").sort((a,b)=>{ const ia=orden.indexOf(a.ts), ib=orden.indexOf(b.ts); return (ia<0?99:ia)-(ib<0?99:ib)||(b.desde||0)-(a.desde||0); }); }
const porque=h=>cajaMenu(h).et||limpia(h.teToca||h.cajaPor||h.motivo||"");
const aQuien=h=>{ const e=h.esperaA; if(e&&e.quien) return "a "+e.quien+(e.t?" · "+haceT(e.t):""); if(e&&e.proceso) return "a "+e.proceso; return limpia(h.cajaPor||h.motivo); };
const titulo=h=>limpia(h.titulo||h.tema)||"Tema";
const busca=ts=>hilos().find(h=>h.ts===ts)||null;

/* ---------- el edificio: el Refugio a pantalla completa, siempre debajo ---------- */
let fuera=false;   // «Ver la oficina entera»: la vista clásica un momento (ATRÁS o «Volver al edificio» vuelven)
function llena(){
  if(fuera||!r.classList.contains("mv")) return false;
  if(document.body.classList.contains("rv-lleno")) return true;
  if(!window.refugioVivo||!window.refugioVivo.lleno) return false;
  window.refugioVivo.lleno(true); return document.body.classList.contains("rv-lleno");
}
// la cámara a la sala del tema, sin acercarse del todo (se ve la sala entera y su gente); «subir» la deja por encima de una hoja
// («lado»: px que se corre a la izquierda, para que la sala no quede detrás de un panel a la derecha; «div»: cuánto se aleja)
function enfoca(ts,subir=0,lado=0,div=0){
  try{ const rv=window.refugioVivo; if(!rv||!rv.enfoca("t:"+ts)) return false;
    const c=rv.camara&&rv.camara(); if(c&&rv.mira){ const z=Math.max(c.zMin,c.obj.z/(div||(r.classList.contains("apaisado")?3:2))); rv.mira(c.obj.x+lado/z,c.obj.y+subir/z,z); } return true; }catch(e){ return false; }
}

/* ---------- capas (ATRÁS las cierra de una en una: oficinaAtras) ---------- */
const capa=document.createElement("div"); capa.id="mv"; document.body.appendChild(capa);
capa.innerHTML=`<div id="mv-cargando"${PC?" hidden":""}>Abriendo el Refugio…</div><div class="mv-velo" id="mv-velo" hidden></div><div id="mv-vista"></div>
${PC?`<section class="mv-pagina pc" id="mv-demas" role="dialog" aria-label="Menú" hidden><div class="mv-pag-cab"><h2>Menú</h2><button class="mv-pc-cerrar" type="button" data-mv-cierra="mv-demas" aria-label="Cerrar el menú (Esc)">${I.cerrar}<span>Cerrar</span><kbd>Esc</kbd></button></div><div class="mv-pag-cuerpo" id="mv-demas-cuerpo"></div></section>`
  :`<section class="mv-pagina" id="mv-demas" aria-label="Lo demás" hidden><div class="mv-pag-cab"><button class="mv-ico" type="button" data-mv-cierra="mv-demas" aria-label="Volver al edificio">${I.atras}</button><h2>Lo demás</h2></div><div class="mv-pag-cuerpo" id="mv-demas-cuerpo"></div></section>`}
<button type="button" id="mv-volver"${PC?' class="pc"':""} hidden>${I.edif}<span>${PC?"Volver al Refugio":"Volver al edificio"}</span></button>
<button type="button" id="mv-turno" data-atender-aqui hidden title="Coger el turno: contestar desde este equipo">Atender desde aquí</button>`;
const hojas=[];   // las que se abren con velo
function abreCapa(id,{velo=false}={}){ const el=document.getElementById(id); if(!el) return; el.hidden=false; if(velo){ hojas.push(id); $("#mv-velo").hidden=false; } }
function cierraCapa(id){ const el=document.getElementById(id); if(!el||el.hidden) return; el.hidden=true; const i=hojas.indexOf(id); if(i>=0) hojas.splice(i,1); if(!hojas.length) $("#mv-velo").hidden=true; if(alCerrar[id]) alCerrar[id](); }
const alCerrar={};
const visible=id=>{ const e=document.getElementById(id); return !!(e&&!e.hidden); };
function apunta(id){ try{ window.oficinaAtras&&window.oficinaAtras.registra({n:"mv:"+id,abierta:()=>visible(id),cierra:()=>cierraCapa(id)}); }catch(e){} }
document.addEventListener("click",e=>{ const b=e.target.closest&&e.target.closest("[data-mv-cierra]"); if(b) cierraCapa(b.dataset.mvCierra); });
$("#mv-velo").addEventListener("click",()=>{ const id=hojas[hojas.length-1]; if(id) cierraCapa(id); });

/* ---------- abrir un tema: el panel de siempre (responder, OK, Fijar…) ---------- */
let abrirBase=null, sel="";
function abreHilo(ts){ if(!ts||!busca(ts)) return; const f=PC?window.abrir:abrirBase; if(typeof f==="function") f(ts); }   // (v664: en el PC, el abrir() de siempre, sin envolver)
// tocar una sala o el despacho del edificio: el detalle de cada propuesta
function envuelveAbrir(){
  if(PC) return true;
  if(abrirBase||typeof window.abrir!=="function") return !!abrirBase;
  abrirBase=window.abrir;
  window.abrir=function(ts){
    if(fuera||!r.classList.contains("mv")) return abrirBase.apply(this,arguments);
    if(ts==="__temas"){ setTimeout(llena,0); return abreLista(); }
    return abreTema(String(ts));
  };
  return true;
}

/* ---------- lo demás (fuera del edificio) ---------- */
const filaTema=(h,cl,txt)=>`<button class="mv-fila" type="button" data-mv-hilo="${escH(h.ts)}"><span class="mv-punto ${cl}"></span><span class="mv-txt"><b title="${escH(titulo(h))}">${escH(titulo(h))}${h.n>1?` ×${h.n}`:""}</b><small>${escH(txt)}</small></span><span class="mv-hace">${escH(haceT(h.desde))}</span></button>`;
const lista=(hs,cl,txt,vacio="Nada.")=>`<div class="mv-tarjeta">${hs.length?hs.map(h=>filaTema(h,cl,txt(h))).join(""):`<p class="mv-vacio">${vacio}</p>`}</div>`;
// v728: en el menú cada fila lleva «Abrir/Contestar» (y, en Te toca, el botón principal de pintaBotones) y su texto para el buscador
const filaMenu=(h,cl,txt,mas)=>`<div class="mv-fm" data-busca="${escH(textoMenu(h))}">${filaTema(h,typeof cl==="function"?cl(h):cl,txt)}${accionesMenu(h.ts)}${mas?mas(h):""}</div>`;
const listaM=(hs,cl,txt,vacio="Nada.",mas)=>`<div class="mv-tarjeta">${hs.length?hs.map(h=>filaMenu(h,cl,txt(h),mas)).join(""):`<p class="mv-vacio">${vacio}</p>`}</div>`;
function pintaDemas(){
  const tra=deCaja("trabajando"), esp=deCaja("esperando"), hoy=new Date(); hoy.setHours(0,0,0,0);
  const cer=hilos().filter(h=>h.caja==="cerrado"&&(h.desde||0)>=hoy.getTime());
  const fs=typeof fijados==="function"?fijados():[], fij=fs.map(k=>hilos().find(h=>typeof claveNota==="function"&&claveNota(h)===k&&h.estado!=="cerrado")).filter(Boolean);
  const monis=(typeof J!=="undefined"&&J&&J.monis)||[];
  const ias=monis.map(m=>`<span class="mv-ia${/trabaj|ocupad|marcha/.test(String(m.estado||""))?" trabaja":""}"><i></i>${escH(m.nombre||m.ia||"")}</span>`).join("");
  const caida=document.body.classList.contains("oficina-caida");
  // v728: herramientas (buscador + agrupar) una sola vez; al repintar solo cambia #mv-demas-lista y el texto buscado se conserva
  const cu=$("#mv-demas-cuerpo"); if(!cu.querySelector("#mv-demas-lista")) cu.innerHTML=`<div class="mv-herr"><input id="mv-busca" class="mv-busca" type="search" placeholder="Buscar por tema, persona o proyecto" aria-label="Buscar en el menú" autocomplete="off"><div class="mv-agrupa" role="group" aria-label="Agrupar">${MODOS_MENU.map(m=>`<button type="button" data-mv-agrupa="${m}">Por ${m}</button>`).join("")}</div></div><div id="mv-demas-lista"></div>`;
  const modo=modoMenu(); cu.querySelectorAll("[data-mv-agrupa]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mvAgrupa===modo)));
  const t=toca(), est=(()=>{ try{ return typeof estadoActualizar==="function"&&typeof J!=="undefined"&&J?estadoActualizar(J):null; }catch(e){ return null; } })();
  const act=dondeActualizar(est)==="arriba"?`<div class="mv-grupo"><div class="mv-tarjeta"><button class="mv-fila" type="button" data-abre-actualizar data-act-punto>${I.rec}<span class="mv-txt"><b>Actualizar la app</b><small>hay una versión nueva${est&&est.version?": "+escH(est.version):""}</small></span>${I.ir}</button></div></div>`:"";
  const conBot=h=>{ const b=typeof pintaBotones==="function"?(()=>{ try{ return pintaBotones(h,"okb"); }catch(e){ return ""; } })():""; return b?`<div class="deti mv-deti" data-hilo="${escH(h.ts)}">${b}</div>`:""; };
  const txtDe=h=>h.caja==="cerrado"?limpia(h.cajaPor||h.motivo):cajaMenu(h).caja==="esperando"?aQuien(h):limpia(h.cajaPor||h.motivo);
  const clDe=h=>({trabajando:"tra",esperando:"esp",cerrado:"cer"}[h.caja==="cerrado"?"cerrado":cajaMenu(h).caja]||"");
  const grupo=(nombre,n,hs,cl,txt,vacio,extra="")=>`<div class="mv-grupo" data-mv-filtra${extra}><h3><span>${nombre}</span><span>${n}</span></h3>${listaM(hs,cl,txt,vacio)}</div>`;
  const vistos=new Set(), resto=[...tra,...esp,...cer].filter(h=>!vistos.has(h.ts)&&vistos.add(h.ts));
  $("#mv-demas-lista").innerHTML=
    (caida?`<div class="mv-grupo"><div class="mv-tarjeta"><p class="mv-vacio">⚠️ La oficina no contesta ahora mismo: lo que ves es lo último que llegó.</p></div></div>`:"")+
    `<div class="mv-grupo" data-mv-filtra${PC?' id="mv-pc-toca"':""}><h3><span>Te toca</span><span>${t.length}</span></h3>${listaM(t,"",h=>porque(h),"Nada te espera: las IAs se apañan solas.",conBot)}</div>`+
    act+
    (fij.length?grupo("📌 Fijados",fij.length,fij,"",h=>porque(h)||limpia(h.cajaPor)):"")+
    (modo==="estado"
      ?grupo("Trabajando",tra.filter(h=>(h.trabajan||[]).length).length/* v723: la misma fuente que salas y Comedor (h.trabajan) */,tra,"tra",h=>limpia(h.cajaPor||h.motivo))+
       grupo("Esperando a otros",esp.length,esp,"esp",aQuien)+
       grupo("Cerrados hoy",cer.length,cer,"cer",h=>limpia(h.cajaPor||h.motivo),"Ninguno todavía.")
      :agrupaMenu(resto,modo).map(g=>grupo(escH(g.nombre),g.hs.length,g.hs,clDe,h=>(ESTADOS_MENU[h.caja==="cerrado"?"cerrado":cajaMenu(h).caja]||"")+" · "+txtDe(h))).join("")||`<div class="mv-grupo"><div class="mv-tarjeta"><p class="mv-vacio">Nada más ahora mismo.</p></div></div>`)+
    (ias?`<div class="mv-grupo"><h3><span>Las IAs</span></h3><div class="mv-tarjeta mv-ias">${ias}</div></div>`:"")+
    `<div class="mv-grupo"><h3><span>Datos, Mi trabajo, Esta semana, coordinador…</span></h3><div class="mv-tarjeta"><button class="mv-fila" type="button" id="mv-entera">${I.pc}<span class="mv-txt"><b>La oficina entera</b><small>${PC?"la página de antes, con todo; «Volver al Refugio» la cierra":"la vista de siempre; ATRÁS vuelve al edificio"}</small></span>${I.ir}</button></div></div>`+
    (PC?"":`<div class="mv-grupo"><h3><span>Vista del móvil en este dispositivo</span></h3><div class="mv-tarjeta"><div class="mv-vistas" role="group" aria-label="Vista del móvil">${["a","b","c","clasico"].map(v=>`<button type="button" data-mv-vista="${v}" aria-pressed="${v===V}">${v==="clasico"?"Clásica":v.toUpperCase()}</button>`).join("")}</div></div>
      <p class="mv-nota">Ahora: ${escH(NOMBRE[V])}. Se guarda solo en este dispositivo · <a href="/movil-propuestas">comparar las tres</a></p></div>`)+
    (act?"":`<div class="mv-grupo mv-act-pie"><div class="mv-tarjeta"><button class="mv-fila" type="button" data-abre-actualizar data-act-punto>${I.rec}<span class="mv-txt"><b>Actualizar la app</b><small>recargar; ahora no hay versión nueva</small></span></button></div></div>`);
  filtraFilas();
  try{ if(typeof pintaActualizar==="function"&&typeof J!=="undefined"&&J) pintaActualizar(J); }catch(e){}
}
// v728: filtra lo ya pintado (sin repintar el estado): oculta filas que no casan y grupos que se quedan vacíos
function filtraFilas(){ const i=$("#mv-busca"), q=i?i.value:""; const l=$("#mv-demas-lista"); if(!l) return;
  l.querySelectorAll(".mv-fm").forEach(f=>{ f.hidden=!coincideMenu(f.dataset.busca,q); });
  l.querySelectorAll(".mv-grupo[data-mv-filtra]").forEach(g=>{ const fs=g.querySelectorAll(".mv-fm"); g.hidden=!!q.trim()&&fs.length>0&&![...fs].some(f=>!f.hidden); }); }
const CLAVE_AGRUPA="oficina.menuAgrupa";
function modoMenu(){ try{ const m=localStorage.getItem(CLAVE_AGRUPA); return MODOS_MENU.includes(m)?m:"estado"; }catch(e){ return "estado"; } }
document.addEventListener("input",e=>{ if(e.target&&e.target.id==="mv-busca") filtraFilas(); });
document.addEventListener("click",e=>{ const t=e.target; if(!t.closest) return;
  const g=t.closest("#mv [data-mv-agrupa]"); if(g){ try{ localStorage.setItem(CLAVE_AGRUPA,g.dataset.mvAgrupa); }catch(x){} pintaDemas(); return; }
  const a=t.closest("#mv [data-mv-abre]"); if(a){ abreTema(a.dataset.mvAbre,true); return; }
  const c=t.closest("#mv [data-mv-contesta]"); if(c){ abreTema(c.dataset.mvContesta,true);
    setTimeout(()=>{ const i=document.querySelector("#panel .pb-in")||document.getElementById("p-txt"); if(i){ try{ i.focus(); i.scrollIntoView&&i.scrollIntoView({block:"center"}); }catch(x){} } },250); } });
function abreDemas(){ pintaDemas(); $("#mv-demas-cuerpo").scrollTop=0; abreCapa("mv-demas"); }
document.addEventListener("click",e=>{
  const t=e.target; if(!t.closest) return;
  const f=t.closest("#mv [data-mv-hilo]"); if(f){ abreTema(f.dataset.mvHilo,true); return; }
  const v=t.closest("#mv [data-mv-vista]"); if(v){ M.elige(v.dataset.mvVista); return; }
  if(t.closest("#mv-entera")){ salAOficina(); return; }
  if(t.closest("#mv-volver")){ vuelveAlEdificio(); return; }
});
// «La oficina entera» un momento: fuera la vista del móvil (sin recargar), y ATRÁS o el botón vuelven al edificio
// (v664, en el PC: el icono de v659, #rv-ver, despliega la página de antes y «Volver al Refugio» la vuelve a plegar)
const soloRv=()=>document.body.classList.contains("rv-solo"), pulsaVer=()=>{ const b=document.getElementById("rv-ver"); if(b) b.click(); };
function salAOficina(){
  if(PC){ cierraCapa("mv-demas"); if(soloRv()) pulsaVer(); scrollTo(0,0); return; }
  fuera=true; cierraCapa("mv-demas"); r.classList.add("mv-fuera"); r.classList.remove("mv","mv-"+V);   // p0b: mv-fuera, para que v659 (solo el Refugio) no esconda la oficina entera
  if(window.refugioVivo&&window.refugioVivo.lleno&&document.body.classList.contains("rv-lleno")) window.refugioVivo.lleno(false);
  $("#mv-vista").hidden=true; $("#mv-volver").hidden=false; scrollTo(0,0);
}
function vuelveAlEdificio(){
  if(PC){ if(!soloRv()) pulsaVer(); return; }
  if(!fuera) return; fuera=false; r.classList.remove("mv-fuera"); r.classList.add("mv","mv-"+V); $("#mv-volver").hidden=true; $("#mv-vista").hidden=false;
  if(typeof cerrar==="function"&&document.body.classList.contains("abierto")) cerrar();
  llena();
}

/* ---------- las tres propuestas ---------- */
let abreTema=ts=>{ enfoca(ts); abreHilo(ts); }, abreLista=()=>abreDemas(), pinta=()=>{};
const vista=$("#mv-vista");

if(V==="a"){
  vista.innerHTML=`<button class="mv-redondo" id="mv-a-menu" type="button" aria-label="Lo demás y actualizar" data-act-punto>${I.menu}<span class="mv-vivo"></span></button>
   <button id="mv-a-burbuja" type="button"><span class="mv-n" id="mv-a-n">–</span><span id="mv-a-txt">Te toca</span></button>`;
  capa.insertAdjacentHTML("beforeend",`<section class="mv-hoja" id="mv-a-hoja" aria-label="Te toca" hidden><span class="mv-asa"></span><div class="mv-hoja-cab"><h2 id="mv-a-hoja-tit">Te toca</h2><button class="mv-ico" type="button" data-mv-cierra="mv-a-hoja" aria-label="Cerrar">${I.cerrar}</button></div><div class="mv-hoja-cuerpo"><div class="mv-filas" id="mv-a-lista"></div></div></section>`);
  const pintaHoja=()=>{ const t=toca(); $("#mv-a-hoja-tit").textContent=t.length?(t.length===1?"Te toca 1 tema":`Te tocan ${t.length} temas`):"Nada te espera";
    $("#mv-a-lista").innerHTML=t.length?t.map(h=>filaTema(h,"",porque(h))).join(""):`<p class="mv-vacio">Las IAs se apañan solas ahora mismo.</p>`; };
  $("#mv-a-menu").onclick=abreDemas;
  abreLista=()=>{ pintaHoja(); abreCapa("mv-a-hoja",{velo:true}); };
  $("#mv-a-burbuja").onclick=abreLista;
  // v633: cada hilo se abre con la cabecera a la vista y la tarjeta de acción plegada
  const pan=document.getElementById("panel"), msgs=document.getElementById("p-msgs");
  // (en el móvil no hay Enter que envíe ni Mayús: el texto de ayuda, corto, para que quepa en la caja de una línea)
  const txt=document.getElementById("p-txt"); if(txt) txt.placeholder="Escribe tu respuesta…";
  abreTema=(ts,desdeLista)=>{ if(desdeLista) cierraCapa("mv-a-hoja"); if(pan) pan.classList.remove("mv-plegada","mv-dec-abierta"); enfoca(ts); abreHilo(ts); };
  // tocar la pregunta de la tarjeta la despliega o la pliega (los botones siguen siendo los de siempre)
  document.addEventListener("click",e=>{ if(fuera||!pan||!e.target.closest) return; if(e.target.closest("#panel #p-bots .dec-j:not(.dec-hecho) .dec-t")) pan.classList.toggle("mv-dec-abierta"); });
  // la cabecera se pliega al subir por la conversación y vuelve al bajar (o abajo del todo)
  if(msgs){ let antes=0; msgs.addEventListener("scroll",()=>{ if(fuera||r.classList.contains("apaisado")) return; const y=msgs.scrollTop, abajo=msgs.scrollHeight-msgs.clientHeight-y<40;
    if(abajo||y>antes+12) pan.classList.remove("mv-plegada"); else if(y<antes-12) pan.classList.add("mv-plegada");
    if(abajo||Math.abs(y-antes)>12) antes=y; },{passive:true}); addEventListener("oficina-apaisado",()=>pan.classList.remove("mv-plegada")); }
  pinta=()=>{ const n=toca().length, b=$("#mv-a-burbuja"), hay=hilos().length>0;
    $("#mv-a-n").textContent=hay?n:"–"; $("#mv-a-txt").textContent=n?(n===1?"te toca":"te tocan"):"al día"; b.classList.toggle("cero",!n);
    b.setAttribute("aria-label",n?`Te tocan ${n} temas`:"Nada te espera"); if(visible("mv-a-hoja")) pintaHoja(); };
}

if(V==="b"){
  vista.innerHTML=`<div id="mv-b-cinta" role="list" aria-label="Te toca"></div>
   <div id="mv-b-pie"><button id="mv-b-resumen" type="button" aria-label="Lo demás"><span class="mv-vivo"></span><span class="mv-txt" id="mv-b-txt">Cargando…</span>${I.arriba}</button><button id="mv-b-act" type="button" aria-label="Actualizar la app" data-abre-actualizar data-act-punto>${I.rec}</button></div>`;
  capa.insertAdjacentHTML("beforeend",`<section class="mv-hoja" id="mv-b-asoma" aria-label="Resumen del tema" hidden><span class="mv-asa"></span><div class="mv-hoja-cab"><h2 id="mv-b-asoma-tit"></h2><button class="mv-ico" type="button" data-mv-cierra="mv-b-asoma" aria-label="Cerrar">${I.cerrar}</button></div>
   <div class="mv-hoja-cuerpo"><p id="mv-b-asoma-txt"></p><div class="mv-botones"><button class="mv-btn pri" type="button" id="mv-b-leer">Leer y contestar</button><button class="mv-btn" type="button" id="mv-b-fija" aria-label="Fijar">📌</button></div></div></section>`);
  $("#mv-b-resumen").onclick=abreDemas;
  // (el 📌 lo maneja index.html con [data-fija], en captura y sin dejar pasar el clic: aquí solo se repinta después)
  addEventListener("click",e=>{ if(e.target.closest&&e.target.closest("#mv-b-fija")) setTimeout(()=>{ const h=busca(sel); if(h) pintaAsoma(h); },60); },true);
  alCerrar["mv-b-asoma"]=()=>{ sel=""; pinta(); };
  const pintaAsoma=h=>{ $("#mv-b-asoma-tit").textContent=titulo(h); $("#mv-b-asoma-txt").textContent=(h.caja==="toca"?porque(h):limpia(h.cajaPor||h.motivo))+(h.desde?" · hace "+haceT(h.desde):"");
    const f=$("#mv-b-fija"), k=typeof claveNota==="function"?claveNota(h):""; if(k){ f.hidden=false; f.dataset.fija=k; const on=typeof fijados==="function"&&fijados().includes(k); f.classList.toggle("on",on); f.title=on?"Quitar de fijados":"Fijar"; f.setAttribute("aria-label",f.title); } else f.hidden=true; };
  const asoma=ts=>{ const h=busca(ts); if(!h) return; sel=ts; enfoca(ts,Math.round(innerHeight*.08)); pinta(); pintaAsoma(h); abreCapa("mv-b-asoma"); };
  $("#mv-b-leer").onclick=()=>{ const ts=sel; cierraCapa("mv-b-asoma"); abreHilo(ts); };
  abreTema=(ts,desdeLista)=>desdeLista?abreHilo(ts):asoma(ts);
  abreLista=()=>{ $("#mv-b-cinta").scrollTo({left:0,behavior:"smooth"}); };
  $("#mv-b-cinta").addEventListener("click",e=>{ const c=e.target.closest(".mv-chip[data-ts]"); if(c) asoma(c.dataset.ts); });
  pinta=()=>{ const t=toca(), hay=hilos().length>0;
    $("#mv-b-cinta").innerHTML=!hay?"":t.length?t.map((h,i)=>`<button class="mv-chip${h.ts===sel?" sel":""}" role="listitem" type="button" data-ts="${escH(h.ts)}"><span class="mv-n">${i+1}</span><span class="mv-txt"><b>${escH(titulo(h))}</b><small>${escH(porque(h))}</small></span></button>`).join(""):`<div class="mv-chip nada">${I.ok} Nada te espera</div>`;
    $("#mv-b-txt").innerHTML=hay?`<b>${t.length}</b> te ${t.length===1?"toca":"tocan"} · <b>${deCaja("trabajando").length}</b> trabajando · <b>${deCaja("esperando").length}</b> esperando`:"Sin datos de la oficina";
    if(visible("mv-b-asoma")&&sel){ const h=busca(sel); if(h) pintaAsoma(h); } };
}

if(V==="c"){
  vista.innerHTML=`<button class="mv-redondo" id="mv-c-menu" type="button" aria-label="Lo demás">${I.mas}<span class="mv-vivo"></span></button>
   <button class="mv-redondo" id="mv-c-act" type="button" aria-label="Actualizar la app" data-abre-actualizar data-act-punto>${I.rec}</button>
   <nav id="mv-c-faros" aria-label="Te toca"></nav>`;
  $("#mv-c-menu").onclick=abreDemas;
  const divide=ts=>{ if(!busca(ts)) return; sel=ts; if(r.classList.contains("apaisado")) enfoca(ts,0,Math.round(Math.min(innerWidth*.72,720)/2),4.5); else enfoca(ts,Math.round(innerHeight*.27)); abreHilo(ts); pinta(); };
  abreTema=(ts,desdeLista)=>{ if(desdeLista) cierraCapa("mv-demas"); divide(ts); };
  abreLista=()=>{ const t=toca(); if(t.length) divide(t[0].ts); else abreDemas(); };
  $("#mv-c-faros").addEventListener("click",e=>{ const f=e.target.closest(".mv-faro[data-ts]"); if(f) divide(f.dataset.ts); });
  pinta=()=>{ const t=toca().slice(0,7), hay=hilos().length>0, ab=document.body.classList.contains("abierto")?(typeof abierto!=="undefined"?abierto:""):""; sel=ab||"";
    $("#mv-c-faros").innerHTML=!hay?"":t.length?t.map((h,i)=>`<button class="mv-faro${h.ts===sel?" sel":""}" type="button" data-ts="${escH(h.ts)}" aria-label="${escH((i+1)+": "+titulo(h))}">${i+1}</button>`).join(""):`<span class="mv-faro ok" role="img" aria-label="Nada te espera">${I.ok}</span>`; };
  new MutationObserver(()=>pinta()).observe(document.body,{attributes:true,attributeFilter:["class"]});   // (el faro del tema abierto, marcado)
}

/* ---------- v664: el menú del PC ---------- */
let sincroniza=()=>{};
if(PC){
  vista.innerHTML=`<button type="button" id="mv-pc-menu" aria-controls="mv-demas" aria-expanded="false" title="Abrir el menú (F)">${I.menu}<span>Menú</span><kbd>F</kbd><i class="mv-pc-urge" hidden></i></button>`;
  const btn=$("#mv-pc-menu"), urge=btn.querySelector(".mv-pc-urge"), CLAVE_MENU="oficina.menuPC";
  const guarda=si=>{ try{ localStorage.setItem(CLAVE_MENU,si?"1":"0"); }catch(e){} };
  const leeMenu=()=>{ try{ return localStorage.getItem(CLAVE_MENU)==="1"; }catch(e){ return false; } };
  const abierto=()=>visible("mv-demas");
  const encima=()=>document.body.classList.contains("abierto")||[...document.querySelectorAll(".modal-ov,#ayuda,#buscador,#munecos,#kgr,#act-hoja,#rv-ajustes")].some(m=>!m.hidden&&m.getClientRects().length);
  const abreMenu=()=>{ if(btn.hidden) return; abreDemas(); guarda(true); sincroniza(); setTimeout(()=>{ const c=document.querySelector("#mv-demas .mv-pc-cerrar"); if(c) c.focus({preventScroll:true}); },30); };
  const cierraMenu=()=>{ cierraCapa("mv-demas"); };
  alCerrar["mv-demas"]=()=>{ guarda(false); sincroniza(); if(!btn.hidden) btn.focus({preventScroll:true}); };
  btn.onclick=()=>abierto()?cierraMenu():abreMenu();
  // «Menú» solo con el Refugio a toda la ventana (rv-solo); con la página de antes desplegada, «Volver al Refugio»; con el diseño Clásico o
  // el modo TV (el icono de v659 escondido), nada
  sincroniza=()=>{
    const v=document.getElementById("rv-ver"), puede=!!(v&&!v.hidden)&&!document.body.classList.contains("tv"), solo=puede&&soloRv();
    if(btn.hidden===solo) btn.hidden=!solo;
    if(!solo&&abierto()) $("#mv-demas").hidden=true;   // (sin guardar: al volver al Refugio, como estaba)
    const vo=$("#mv-volver"), ver=puede&&!soloRv(); if(vo.hidden===ver) vo.hidden=!ver;
    btn.setAttribute("aria-expanded",String(abierto()));
    const u=!!(v&&v.classList.contains("urge")); if(urge.hidden===u) urge.hidden=!u;
    const txt=(abierto()?"Cerrar el menú":"Abrir el menú")+" (F)"+(u?" · hay algo urgente de PROD":""); if(btn.title!==txt){ btn.title=txt; btn.setAttribute("aria-label",txt); }
  };
  let vigila=null, restaurado=false;
  const mira=()=>{ const v=document.getElementById("rv-ver"); if(v&&vigila!==v){ vigila=v; new MutationObserver(sincroniza).observe(v,{attributes:true,attributeFilter:["class","hidden"]}); }
    sincroniza(); if(!restaurado&&!btn.hidden){ restaurado=true; if(leeMenu()&&!abierto()) abreDemas(), sincroniza(); } };
  new MutationObserver(mira).observe(document.body,{attributes:true,attributeFilter:["class"]});
  // Esc cierra el menú (lo de encima, un tema o una ventana, se cierra antes); F lo abre o lo cierra. En captura y en window: antes que
  // la F de refugio-vivo.js (pantalla completa, que con solo el Refugio apenas cambiaba nada) y que los atajos de index.html
  addEventListener("keydown",e=>{
    if(btn.hidden||e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.key==="Escape"){ if(!abierto()||encima()) return; e.preventDefault(); e.stopImmediatePropagation(); cierraMenu(); return; }
    if(String(e.key).toLowerCase()!=="f"||encima()) return;
    if(e.target&&e.target.closest&&e.target.closest("input,textarea,select,[contenteditable]")) return;
    e.preventDefault(); e.stopImmediatePropagation(); if(!e.repeat) abierto()?cierraMenu():abreMenu();
  },true);
  abreLista=()=>abreMenu();
  mira();
  window.mvMenuPC={ abre:abreMenu, cierra:cierraMenu, abierto };
}

/* ---------- arranque y refresco ---------- */
if(!PC){
["mv-demas","mv-a-hoja","mv-b-asoma"].forEach(id=>{ if(document.getElementById(id)) apunta(id); });
try{ window.oficinaAtras&&window.oficinaAtras.registra({n:"mv:fuera",abierta:()=>visible("mv-volver"),cierra:()=>vuelveAlEdificio()}); }catch(e){}
}
let ultT=-1;
function repinta(){ const t=(typeof J!=="undefined"&&J&&J.t)||0;
  { const b=$("#mv-turno"), ro=!PC&&!fuera&&typeof soloLectura==="function"&&soloLectura(); if(b&&b.hidden===ro) b.hidden=!ro; }   // v634
  if(t===ultT) return; ultT=t; try{ pinta(); if(visible("mv-demas")) pintaDemas(); if(typeof pintaActualizar==="function"&&J) pintaActualizar(J); }catch(e){ console.error("vista del móvil:",e); } }
// el Refugio tarda en estar: se espera (sin bloquear nada) y se mantiene a pantalla completa (Esc o el despacho lo sacarían)
let listo=false;
const tic=setInterval(()=>{
  envuelveAbrir();
  if(PC){ sincroniza(); repinta(); return; }   // (v664: en el PC no hay que llenar nada ni pantalla de carga)
  if(llena()&&!listo){ listo=true; $("#mv-cargando").classList.add("fuera"); setTimeout(()=>{ const c=$("#mv-cargando"); if(c) c.hidden=true; },450); }
  repinta();
},400);
new MutationObserver(()=>{ if(listo&&!fuera&&r.classList.contains("mv")&&!document.body.classList.contains("rv-lleno")) setTimeout(llena,0); }).observe(document.body,{attributes:true,attributeFilter:["class"]});
// si el Refugio no puede (navegador sin lienzo, error): a los 12 s, la oficina de siempre, con aviso
if(!PC) setTimeout(()=>{ if(!listo){ clearInterval(tic); r.classList.remove("mv","mv-"+V); capa.hidden=true; try{ toast("No he podido abrir el Refugio: te enseño la oficina de siempre"); }catch(e){} } },12000);
window.mvVistas={ modo:PC?"pc":V, abreDemas, abreLista:()=>abreLista(), abreTema:ts=>abreTema(ts), toca, cajaMenu, dedupMenu, fueraDelMenu, listo:()=>listo, fuera:()=>fuera };
})();
