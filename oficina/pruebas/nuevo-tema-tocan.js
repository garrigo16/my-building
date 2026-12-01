// nuevo-tema-tocan.js - v747: «Nuevo tema» discreto en la zona «Te tocan» de abajo a la derecha, como extra pequeño que no compite.
// En Edge headless (CDP, perfil temporal, /api/estado inventado; no se envía nada), con clics de ratón de verdad:
//   · PC 1400×900 con 3 temas que te tocan: encima del botón «3 te tocan» sale «＋ Nuevo tema», pequeño (letra ≤ 13 px, mucho más bajo
//     que el botón naranja y sin su fondo naranja), alineado con él abajo a la derecha;
//   · al pulsarlo se abre el flujo de siempre (v94): el kanban (#kgr) con el formulario «＋ Nuevo tema» ya abierto y el foco en «Tema»;
//     al enviarlo va a POST /api/tema (el mismo endpoint del kanban), no a otro;
//   · sin nada que te toque sigue saliendo (es un extra) y en el móvil (vista A) no sale.
// Antes: no hay enlace (rojo). Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
let modo = "dentro", n = 0;
function hilo(ts, titulo, caja) {
  const t = Real.now();
  return { ts, titulo, tema: titulo, proyecto: "Oficina", url: "", estado: caja === "toca" ? "humano" : "marcha", caja, cajaPor: "", teToca: caja === "toca" ? "¿OK?" : "", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [{ quien: "Claude", texto: "¿Te parece bien?", t: t - 6e4 }], n: 3, desde: t - 6e4 * (10 + +ts.slice(-1)), temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "¿Te parece bien?", t: t - 6e4 }, sf: {}, dueno: {} };
}
function estado() {
  const t = Real.now() + (++n);
  const hilos = modo === "nada" ? [hilo("500.4", "Trabajando en algo", "trabajando")] : [hilo("500.1", "Credenciales del ERP", "toca"), hilo("500.2", "Ofertas del cliente", "toca"), hilo("500.3", "Carla por DM", "toca"), hilo("500.4", "Trabajando en algo", "trabajando")];
  return { listo: true, t, hilos, monis: ["Claude", "Cursor", "Coo"].map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: { k: "clave-prueba" }, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 747, update: {}, rendimiento: {}, horarioLaboral: { fuera: false, hoy: "08:30-18:00" } };
}
const MIRA = `(()=>{ const e=document.getElementById('pc-nuevo-tema'), b=document.getElementById('pc-tocan');
  if(!e||e.hidden||getComputedStyle(e).display==='none') return {ve:false};
  const r=e.getBoundingClientRect(), cs=getComputedStyle(e), rb=b&&!b.hidden?b.getBoundingClientRect():null;
  return {ve:true,txt:e.innerText.replace(/\\s+/g,' ').trim(),r:[r.left,r.top,r.right,r.bottom],h:r.height,fs:parseFloat(cs.fontSize),bg:cs.backgroundColor,
    rb:rb?[rb.left,rb.top,rb.right,rb.bottom]:null,hb:rb?rb.height:0,vw:innerWidth,vh:innerHeight,cx:r.left+r.width/2,cy:r.top+r.height/2}; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v747: «＋ Nuevo tema» discreto en la zona «Te tocan» (abajo a la derecha) con el flujo de siempre");
  const hay = await conNavegador("nuevo-tema-tocan", estado, async ({ ev, abre, manda, sesion, hasta, errores }) => {
    const clic = async (x, y) => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await manda("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }, sesion()); await espera(250); };
    let pcAbierto = false;
    const pc = async () => { if (pcAbierto) return; modo = "dentro"; await abre(1400, 900, 1, false); await espera(800); pcAbierto = true; };
    await prueba("v747: PC: «＋ Nuevo tema» DEBAJO de «3 te tocan» sin tocarlo (v749), pequeño y sin fondo naranja", async () => {
      await pc();
      const m = await ev(MIRA); if (!m.ve) throw new Error("no sale «Nuevo tema» en la zona «Te tocan»");
      igual(/Nuevo tema/.test(m.txt), true, "texto «" + m.txt + "»");
      if (!m.rb) throw new Error("no sale el botón «N te tocan»");
      if (m.fs > 13) throw new Error("letra demasiado grande: " + m.fs + " px");
      if (!(m.h < m.hb * 0.6)) throw new Error(`no es discreto: ${m.h} px de alto frente a ${m.hb} del botón naranja`);
      if (m.r[1] < m.rb[3] + 8) throw new Error("v749: no está debajo del botón «te tocan» con ≥ 8 px de aire: " + JSON.stringify([m.r, m.rb]));
      if (m.r[3] > m.vh) throw new Error("se sale por abajo de la ventana: " + JSON.stringify(m.r));
      if (Math.abs(m.r[2] - m.rb[2]) > 2) throw new Error("no está alineado a la derecha con el botón: " + JSON.stringify([m.r, m.rb]));
      const c = (m.bg.match(/[\d.]+/g) || []).map(Number); if (c.length >= 3 && (c.length < 4 || c[3] > .5) && c[0] > 150 && c[0] > c[1] + 40) throw new Error("compite con el botón: fondo naranja " + m.bg);
    });
    await prueba("v747: al pulsarlo abre el kanban con el formulario «Nuevo tema» abierto y el foco en «Tema»", async () => {
      await pc(); const m = await ev(MIRA); if (!m.ve) throw new Error("no sale «Nuevo tema»");
      await clic(m.cx, m.cy); await espera(300);
      const k = await ev(`(()=>{ const g=document.getElementById('kgr'), f=g&&g.querySelector('.kg-nuevo'); return {kg:!!g&&!g.hidden,form:!!f&&!f.hidden,foco:document.activeElement&&document.activeElement.name||''}; })()`);
      igual(k, { kg: true, form: true, foco: "titulo" }, "kanban y formulario");
    });
    await prueba("v747: el formulario envía al flujo de siempre: POST /api/tema", async () => {
      await pc();
      const r = await ev(`(async()=>{ const llamadas=[], f0=window.fetch; window.fetch=(u,o)=>{ llamadas.push([String(u),(o&&o.method)||'GET',o&&o.body||'']); return f0(u,o); };
        const f=document.querySelector('#kgr .kg-nuevo'); f.elements.titulo.value='Permisos de Lourdes'; f.requestSubmit(); await new Promise(r=>setTimeout(r,600));
        window.fetch=f0; const t=llamadas.find(l=>/\\/api\\/tema$/.test(l[0])); return t?[t[1],JSON.parse(t[2]).titulo]:null; })()`);
      igual(r, ["POST", "Permisos de Lourdes"], "llamada a /api/tema");
      await ev("cierraKanban(),1");
    });
    await prueba("v747: sin nada que te toque sigue saliendo, abajo a la derecha", async () => {
      await pc(); modo = "nada"; await ev("carga().then(()=>1)"); await espera(900);
      const m = await ev(MIRA); if (!m.ve) throw new Error("no sale sin temas que te toquen");
      if (m.rb) throw new Error("sale el botón «te tocan» sin nada");
      if (m.r[2] < m.vw - 60 || m.r[3] < m.vh - 60) throw new Error("no está abajo a la derecha: " + JSON.stringify(m.r));
    });
    await prueba("v747: móvil (vista A): no sale", async () => {
      modo = "dentro"; pcAbierto = false; await abre(375, 812, 3, true); await hasta("window.mvVistas&&mvVistas.listo()", "la vista A"); await espera(900);
      igual((await ev(MIRA)).ve, false, "«Nuevo tema» del PC en el móvil");
    });
    await prueba("v747: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba «Nuevo tema» en «Te tocan»");
};
