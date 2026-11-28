// tocan-pc.js - v639 (26/11, Humano): «en el PC, un botón flotante naranja «N te tocan» abajo a la derecha, como el del móvil, que lleve al
// siguiente tema que le toca. Fuera de horario sigue la regla de v635: no cuenta lo de trabajo».
// En Edge headless (CDP, perfil temporal, /api/estado inventado; no se envía nada), con clics de ratón de verdad:
//   · PC 1400×900 en horario, 3 temas te tocan: sale «3 te tocan», naranja, abajo a la derecha; cada clic abre el siguiente en el orden
//     de «Te toca» (J.deTi) y del último vuelve al primero; con el panel abierto se corre a su izquierda y no lo tapa;
//   · fuera de horario (v635) no sale; con uno urgente de PROD, «1 te toca» y abre ese;
//   · nada te toca: no sale; en el móvil (vista A) no sale (allí está la burbuja de siempre).
// Antes: no hay botón (rojo). Después: verde.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
let modo = "dentro", n = 0;
function hilo(ts, titulo, caja, extra) {
  const t = Real.now(), est = caja === "toca" ? "humano" : "marcha";
  return { ts, titulo, tema: titulo, proyecto: "Oficina", url: "", estado: est, caja, cajaPor: caja === "toca" ? "depende de ti" : "", teToca: caja === "toca" ? "¿OK?" : "", motivo: "", espera: [], enMarcha: caja === "toca" ? [] : ["Claude"], trabajan: caja === "toca" ? [] : [{ ia: "Claude", desde: t - 6e4 }], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [{ quien: "Claude", texto: "¿Te parece bien? [te toca: ¿OK?]", t: t - 6e4 }], n: 3, desde: t - 6e4 * (10 + +ts.slice(-1)), temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "¿Te parece bien? [te toca: ¿OK?]", t: t - 6e4 }, sf: {}, dueno: {}, ...(extra || {}) };
}
function estado() {
  const t = Real.now() + (++n);
  const urg = modo === "urgente";
  const hilos = modo === "nada" ? [hilo("400.4", "Trabajando en algo", "trabajando")] : [
    hilo("400.1", "Credenciales SAP", "toca"), hilo("400.2", urg ? "PROD caído: no entra nadie" : "Ofertas SGAG", "toca", urg ? { urgenteProd: "prod-caido" } : null),
    hilo("400.3", "Marta te ha escrito por DM", "toca"), hilo("400.4", "Trabajando en algo", "trabajando")];
  const deTi = modo === "nada" ? [] : [{ tipo: "hilo", hilo: "400.3", titulo: "Marta te ha escrito por DM", texto: "", quien: "Claude", cruzado: [], t }, { tipo: "hilo", hilo: "400.1", titulo: "Credenciales SAP", texto: "", quien: "Claude", cruzado: [], t }, { tipo: "hilo", hilo: "400.2", titulo: "x", texto: "", quien: "Claude", cruzado: [], t }];
  const fuera = modo === "fuera" || urg;
  return { listo: true, t, hilos, monis: ["Claude", "Cursor", "Coo"].map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi, frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 639, update: {}, rendimiento: {},
    horarioLaboral: fuera ? { fuera: true, abre: t + 3600e3, abreTxt: "mañana 8:30", n: 3, cola: [] } : { fuera: false, hoy: "08:30-18:00" } };
}
const MIRA = `(()=>{ const b=document.getElementById('pc-tocan'); if(!b||b.hidden||getComputedStyle(b).display==='none') return {ve:false};
  const r=b.getBoundingClientRect(), p=document.getElementById('panel').getBoundingClientRect(), col=getComputedStyle(b).backgroundColor.match(/\\d+/g).map(Number);
  return {ve:true,txt:b.innerText.replace(/\\s+/g,' ').trim(),r:[r.left,r.top,r.right,r.bottom],vw:innerWidth,vh:innerHeight,col,abierto:document.body.classList.contains('abierto')?abierto:'',panel:[p.left,p.right],cx:r.left+r.width/2,cy:r.top+r.height/2}; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v639: «N te tocan» flotante en el PC: lleva al siguiente tema que te toca y respeta el horario");
  const hay = await conNavegador("tocan-pc", estado, async ({ ev, abre, manda, sesion, hasta, errores }) => {
    const clic = async (x, y) => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await manda("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }, sesion()); await espera(250); };
    const recarga = async (m) => { modo = m; await ev("carga().then(()=>1)"); await espera(900); };
    // v643: cada caso abre la página si no está abierta (con un filtro, p. ej. «v635», solo corre uno y no había página: «cerrar is not defined»)
    let pcAbierto = false;
    const pc = async () => { if (pcAbierto) return; modo = "dentro"; await abre(1400, 900, 1, false); await espera(800); pcAbierto = true; };
    await prueba("v639: PC en horario: «3 te tocan», naranja, abajo a la derecha", async () => {
      await pc();
      const m = await ev(MIRA); if (!m.ve) throw new Error("no sale el botón «N te tocan» en el PC");
      igual(m.txt, "3 te tocan", "texto");
      if (m.r[2] < m.vw - 60 || m.r[3] < m.vh - 60) throw new Error("no está abajo a la derecha: " + JSON.stringify(m.r));
      const [r, g, b] = m.col; if (!(r > 150 && r > g + 40 && g > b)) throw new Error("no es naranja: rgb " + m.col.join(","));
    });
    await prueba("v639: PC: cada clic abre el siguiente que te toca (orden de «Te toca») y del último vuelve al primero", async () => {
      await pc(); const vistos = [];
      for (let i = 0; i < 4; i++) { const m = await ev(MIRA); if (!m.ve) throw new Error("el botón desaparece tras " + i + " clics"); await clic(m.cx, m.cy); vistos.push((await ev(MIRA)).abierto || await ev("document.body.classList.contains('abierto')?abierto:''")); }
      igual(vistos, ["400.3", "400.1", "400.2", "400.3"], "temas abiertos");
    });
    await prueba("v639: PC con un tema abierto: el botón se corre a la izquierda del panel (no lo tapa)", async () => {
      await pc(); if (!(await ev(MIRA)).abierto) { const b = await ev(MIRA); if (b.ve) await clic(b.cx, b.cy); }
      const m = await ev(MIRA); if (!m.abierto) throw new Error("no hay tema abierto");
      if (m.r[2] > m.panel[0] + .5) throw new Error(`el botón (${m.r[0]}-${m.r[2]}) pisa el panel (desde ${m.panel[0]})`);
    });
    await prueba("v639: PC fuera de horario (v635): lo de trabajo no cuenta y el botón no sale", async () => {
      await pc(); await ev("cerrar(),1"); await recarga("fuera");
      const m = await ev(MIRA); igual(m.ve, false, "se ve el botón fuera de horario" + (m.txt ? ` («${m.txt}»)` : ""));
    });
    await prueba("v639: PC fuera de horario con algo urgente de PROD: «1 te toca» y abre ese", async () => {
      await pc(); await recarga("urgente"); const m = await ev(MIRA); if (!m.ve) throw new Error("no sale con lo urgente de PROD");
      igual(m.txt, "1 te toca", "texto"); await clic(m.cx, m.cy); igual((await ev(MIRA)).abierto, "400.2", "abre el urgente");
    });
    await prueba("v639: PC sin nada que te toque: no sale", async () => {
      await pc(); await ev("cerrar(),1"); await recarga("nada"); igual((await ev(MIRA)).ve, false, "se ve sin nada");
    });
    await prueba("v639: móvil (vista A): el botón del PC no sale (está la burbuja de siempre)", async () => {
      modo = "dentro"; pcAbierto = false; await abre(375, 812, 3, true); await hasta("window.mvVistas&&mvVistas.listo()", "la vista A"); await espera(900);
      igual((await ev(MIRA)).ve, false, "botón del PC en el móvil");
      igual(await ev("document.getElementById('mv-a-n').textContent"), "3", "la burbuja del móvil sigue contando");
    });
    await prueba("v639: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba el botón «N te tocan» del PC");
};
