// aviso-reunion.js - v639 (26/11, Humano): aviso fijo arriba, en el móvil y en el PC, con las reuniones de /api/estado.reuniones:
// 15 min antes «📅 X en 15 min · Unirse» (enlace de Meet si lo hay), durante «En reunión hasta HH:MM», voz 5 min antes si la voz está
// activa, solo en horario laboral y nunca para eventos de todo el día.
// En Edge headless (CDP, perfil temporal, /api/estado inventado; no se envía nada; la voz es un speechSynthesis falso que apunta lo dicho):
//   · PC 1400×900: a 15 min, la franja arriba del todo con «📅 Daily Proyecto en 15 min · Unirse» y el enlace de Meet; la cabecera no queda tapada;
//   · durante: «En reunión hasta HH:MM» (hora de Madrid);
//   · sin Meet: sin «Unirse»; solo un evento de todo el día: nada; a 40 min: nada; fuera de horario: nada;
//   · voz: a 4 min, con la voz apagada no dice nada; encendida (🔊) lo dice UNA vez; a 7 min, no;
//   · móvil 375×812 (vista A): la píldora arriba, dentro de la pantalla, sin pisar el botón de menú ni dar scroll de lado.
// Antes: no hay aviso (rojo). Después: verde.
"use strict";
const fs = require("fs"), path = require("path");
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
const MIN = 60e3;
let reus = [], fuera = false, n = 0;
const FMT = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Madrid" });
function estado() {
  const t = Real.now() + (++n);
  return { listo: true, t, hilos: [], monis: ["Claude", "Cursor", "Coo"].map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, casa: "", version: 639, update: {}, rendimiento: {},
    reuniones: reus.map((r) => ({ ...r })), horarioLaboral: fuera ? { fuera: true, abre: t + 3600e3, abreTxt: "mañana 8:30", n: 0, cola: [] } : { fuera: false, hoy: "08:30-18:00" } };
}
const reu = (titulo, desdeMin, durMin, extra, base) => { const t = (base || Real.now()) + desdeMin * MIN; return { t, fin: t + durMin * MIN, titulo, todoDia: false, meet: null, lugar: null, uid: "u-" + titulo, ...(extra || {}) }; };
const MIRA = `(()=>{ const a=document.getElementById('reu-aviso'); if(!a||a.hidden||getComputedStyle(a).display==='none') return {ve:false};
  const r=a.getBoundingClientRect(), l=a.querySelector('a.ra-unir'), h=document.querySelector('body>header'), m=document.getElementById('mv-a-menu');
  return {ve:true,txt:(a.querySelector('.ra-t').textContent+(l?' · '+l.textContent:'')).replace(/\\s+/g,' ').trim(),href:l?l.href:null,r:[r.left,r.top,r.right,r.bottom],vw:document.documentElement.clientWidth,vh:innerHeight,
    header:h&&getComputedStyle(h).display!=='none'?h.getBoundingClientRect().top:null,menu:m?(()=>{ const q=m.getBoundingClientRect(); return [q.left,q.top,q.right,q.bottom]; })():null,
    scrollX:document.documentElement.scrollWidth>innerWidth+1,dicho:(window.__dicho||[]).slice()}; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v639: aviso fijo de reunión arriba (móvil y PC): 15 min antes, durante, voz a los 5 min, solo en horario y sin los de todo el día");
  const hay = await conNavegador("aviso-reunion", estado, async ({ ev, abre, hasta, errores, manda, sesion }) => {
    const foto = async (q) => { if (!process.env.V639_CAPTURAS) return; const { data } = await manda("Page.captureScreenshot", { format: "png" }, sesion()); fs.writeFileSync(path.join(process.env.V639_CAPTURAS, q + ".png"), Buffer.from(data, "base64")); };
    const pon = async (lista, f = false) => { reus = lista; fuera = f; await ev("carga().then(()=>1)"); await ev("window.avisoReunion&&avisoReunion.pinta(),1").catch(() => {}); await espera(400); return ev(MIRA); };
    const vozFalsa = "window.__dicho=[]; Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speak:u=>window.__dicho.push(u.text),cancel(){}}}); 1";
    await abre(1400, 900, 1, false); await ev(vozFalsa); await ev("localStorage.removeItem('oficina-voz'),1");
    await prueba("v639: PC, 15 min antes: «📅 Daily Proyecto en 15 min · Unirse», fija arriba, con el enlace de Meet y sin tapar la cabecera", async () => {
      await ev("scrollTo(0,0),1"); await espera(150);
      const m = await pon([reu("Daily Proyecto", 14.6, 30, { meet: "https://meet.google.com/abc-defg-hij" })]);
      if (!m.ve) throw new Error("no sale el aviso de la reunión");
      igual(m.txt, "📅 Daily Proyecto en 15 min · Unirse", "texto"); igual(m.href, "https://meet.google.com/abc-defg-hij", "enlace");
      if (m.r[1] > 1 || m.r[0] > 1 || m.r[2] < m.vw - 1) throw new Error("no está fija arriba a todo el ancho: " + JSON.stringify(m.r));
      await foto("reunion-pc");
      if (m.header !== null && m.header < m.r[3] - 1) throw new Error(`la cabecera (top ${m.header}) queda debajo del aviso (hasta ${m.r[3]})`);
      await ev("scrollTo(0,600),1"); await espera(200); const m2 = await ev(MIRA); if (!m2.ve || m2.r[1] > 1) throw new Error("al bajar, el aviso no sigue arriba"); await ev("scrollTo(0,0),1");
    });
    await prueba("v639: PC, durante la reunión: «En reunión hasta HH:MM» (hora de Madrid)", async () => {
      const r = reu("Daily Proyecto", -10, 25); const m = await pon([r]);
      igual(m.txt, `En reunión hasta ${FMT.format(new Date(r.fin))}`, "texto");
    });
    await prueba("v639: PC, sin Meet no hay «Unirse»; a 40 min y un evento de todo el día, nada", async () => {
      igual((await pon([reu("Revisión SAP", 9, 30)])).txt, "📅 Revisión SAP en 9 min", "sin Meet");
      igual((await pon([reu("Comité", 40, 30, { meet: "https://meet.google.com/x" })])).ve, false, "a 40 min no sale");
      igual((await pon([reu("Vacaciones de Marta", -60, 24 * 60, { todoDia: true }), reu("Festivo", 5, 24 * 60, { todoDia: true })])).ve, false, "todo el día no sale");
    });
    await prueba("v639: PC fuera de horario: ni aviso ni «en reunión»", async () => {
      igual((await pon([reu("Daily Proyecto", 10, 30, { meet: "https://meet.google.com/abc" })], true)).ve, false, "a 10 min fuera de horario");
      igual((await pon([reu("Daily Proyecto", -5, 30)], true)).ve, false, "durante, fuera de horario");
    });
    // v642: determinista. Antes fallaba a veces en la suite completa: el 🔊 se encendía con «Daily Proyecto» a 4,2 min aún en J, y si el
    // repintado propio de la página (cada 15 s, o tras su carga() de cada 15 s) caía entre el clic y la carga de «Planning», también
    // decía «Reunión Daily Proyecto en 5 minutos» (dos frases). Y con la página lenta, los 4,2 min podían bajar de 4 («en 4 minutos»).
    // Ahora: el reloj de la página queda FIJO (Date.now = T0) durante la prueba, las reuniones van respecto a T0, y antes de encender
    // la voz se quitan las reuniones (al encenderla no hay nada que decir); la frase se espera por condición, no por tiempo.
    await prueba("v639: voz 5 min antes: apagada no dice nada; encendida lo dice una vez; a 7 min, no", async () => {
      const T0 = Real.now();
      await ev(`window.__nowReal=window.__nowReal||Date.now; Date.now=()=>${T0}; window.__dicho=[]; 1`);
      try {
        igual((await pon([reu("Daily Proyecto", 4.2, 30, null, T0)])).dicho, [], "con la voz apagada");
        await pon([]);   // sin reuniones en J antes de encender la voz
        await ev("Object.keys(localStorage).filter(k=>k.startsWith('reu-voz:')).forEach(k=>localStorage.removeItem(k)),1");
        await ev("document.querySelector('[data-reu-voz]').click(),1"); await ev("window.__dicho=[];1");
        igual(await ev("localStorage.getItem('oficina-voz')"), "1", "el 🔊 enciende la voz");
        const r = reu("Planning", 4.2, 30, null, T0); await pon([r]);
        await hasta("(window.__dicho||[]).length>0", "la voz de «Planning»");
        await pon([r]); await pon([r]);
        igual((await ev(MIRA)).dicho, ["Reunión Planning en 5 minutos"], "lo dice una vez");
        await ev("window.__dicho=[];1"); igual((await pon([reu("Otra", 7, 30, null, T0)])).dicho, [], "a 7 min aún no");
      } finally {
        await ev("localStorage.removeItem('oficina-voz'); if(window.__nowReal){ Date.now=window.__nowReal; delete window.__nowReal; } 1");
      }
    });
    await prueba("v639: móvil 375×812 (vista A): la píldora arriba, en pantalla, sin pisar el menú ni dar scroll de lado", async () => {
      reus = [reu("Daily Proyecto", 14.6, 30, { meet: "https://meet.google.com/abc-defg-hij" })]; fuera = false;
      await abre(375, 812, 3, true); await hasta("window.mvVistas&&mvVistas.listo()", "la vista A"); await espera(900);
      const m = await ev(MIRA); if (!m.ve) throw new Error("no sale en el móvil");
      igual(m.txt, "📅 Daily Proyecto en 15 min · Unirse", "texto");
      if (m.r[0] < 0 || m.r[2] > m.vw || m.r[1] < 0 || m.r[3] > 120) throw new Error("fuera de la pantalla o no arriba: " + JSON.stringify(m.r));
      if (m.menu && m.r[0] < m.menu[2] && m.menu[0] < m.r[2] && m.r[1] < m.menu[3] && m.menu[1] < m.r[3]) throw new Error("pisa el botón de menú: " + JSON.stringify([m.r, m.menu]));
      await foto("reunion-movil"); igual(m.scrollX, false, "scroll de lado");
    });
    await prueba("v639: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba el aviso de reunión");
};
