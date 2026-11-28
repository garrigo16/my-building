// boton-tetoca.js - v668 (26/11, Humano: «lo de te toca, el botoncito de abajo, lo he perdido... ese me molaba»). v659 («solo el Refugio»)
// escondió sin que nadie lo pidiera el «N te tocan» flotante del PC (#pc-tocan) tras el icono de «ver lo demás». Regla: en la vista
// principal por defecto, con algo que te toca, el botón de abajo se ve (PC 1920x1080 y móvil 375x812, vista A: burbuja) y pulsarlo abre el tema.
// Antes: rojo (PC: oculto por rv-solo). Después: verde. chrome-headless-shell por CDP, perfil temporal, datos inventados.
"use strict";
const fs = require("fs");
const { conNavegador, buscaNav, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now(), ESTS = ["humano", "marcha", "parado", "espera_ia", "humano", "pausa"], IAS = ["Claude", "Cursor", "Coo"];
  const hilos = Array.from({ length: 6 }, (_, i) => { const est = ESTS[i], ia = IAS[i % 3];
    return { ts: "200." + i, titulo: "Asunto inventado " + i, tema: "Asunto inventado " + i, proyecto: "Pruebas", url: "", estado: est, caja: est === "humano" ? "toca" : "trabajando", urgenteProd: est === "humano", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v668: el botón «te toca» de abajo se ve en la vista principal (PC y móvil) y funciona");
  if (!buscaNav()) { console.log("  ⚠ sin navegador: no se comprueba el botón «te toca»"); return; }
  // ¿se ve el botón (con caja, sin ocultar, dentro de la pantalla y recibiendo el puntero) y qué dice?
  const mira = (sel) => `(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b||!b.getClientRects().length||getComputedStyle(b).visibility==='hidden')return null;const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    const e=document.elementFromPoint(x,y);return {dentro:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,abajo:r.top>innerHeight/2,recibe:!!(e&&(e===b||b.contains(e))),w:Math.round(r.width),h:Math.round(r.height),txt:b.textContent.trim()}})()`;
  const ok = await conNavegador("boton-tetoca", estado, async ({ ev, manda, hasta, errores, sesion, abre }) => {
    const esVisible = (v) => !!v && v.dentro && v.abajo && v.recibe && v.h >= 28;
    await prueba("v668: PC 1920x1080 por defecto: el botón «N te tocan» está abajo a la derecha y a mano", async () => {
      await abre(1920, 1080, 1, false, true); await espera(1500);
      const solo = await ev("document.body.classList.contains('rv-solo')");
      await hasta(`!!(${mira("#pc-tocan")})`, "el botón de abajo (#pc-tocan)");
      const v = await ev(mira("#pc-tocan"));
      igual([solo, esVisible(v), /te tocan?/.test(v.txt)], [true, true, true], "con solo el Refugio, el botón se ve: " + JSON.stringify(v));
    });
    await prueba("v668: PC: pulsarlo abre el siguiente tema que te toca", async () => {
      await ev("document.getElementById('pc-tocan').click()"); await espera(500);
      igual(await ev("document.body.classList.contains('abierto')"), true, "tema abierto");
      await ev("typeof cierra==='function'&&cierra()");
    });
    await prueba("v668: móvil 375x812 por defecto: la burbuja «te toca» de abajo se ve y funciona", async () => {
      await abre(375, 812, 2, true, true); await espera(1500);
      await hasta(`!!(${mira("#mv-a-burbuja")})`, "la burbuja de abajo");
      const v = await ev(mira("#mv-a-burbuja"));
      igual(esVisible(v), true, "la burbuja se ve abajo: " + JSON.stringify(v));
      await ev("document.getElementById('mv-a-burbuja').click()"); await espera(500);
      igual(await ev("!document.getElementById('mv-a-hoja').hidden"), true, "la hoja con los temas se abre");
    });
    await prueba("v668: sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, require("path").join(__dirname, "..", "public"));
};
