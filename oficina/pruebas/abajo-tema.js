// abajo-tema.js - v658b (27/11, Humano: «que cuando abra un tema que ya comience desde abajo del todo... ni en medio ni al principio
// ni nada, abajo»). Página de verdad en chrome-headless-shell (PC 1920x1080 y móvil 375x812): al abrir un tema largo, la conversación
// (#p-msgs) queda en el último mensaje y SIGUE ahí aunque después lleguen una imagen, una tarjeta y un repintado; y tras recargarse
// sola la pestaña (versión nueva) con el tema abierto, también abajo. Antes (main): rojo (arriba del todo / a media conversación).
// Datos inventados («PRUEBA v658»). ABAJO_ESTADO=<json de /api/estado> prueba con una copia local del estado real (nunca en el repo);
// ABAJO_CAPTURAS=<carpeta> guarda una captura de cada tamaño.
"use strict";
const fs = require("fs"), path = require("path");
const { conNavegador, buscaNav, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
const TS = "300.1";
const FRASES = ["He revisado el despliegue y el paso a IC sigue pendiente de que acabe la ventana de PROD.", "Vale, lo dejamos para mañana a primera hora; aviso cuando esté.",
  "Texto propuesto para el cliente: «Hola, ¿al final se hizo el cambio? ¿Sigue haciendo falta pasarlo por IC?»", "Comprobado en el sandbox: el valor nuevo aparece en el RecordType y el layout lo enseña bien.",
  "Programado para mañana a las 8:00.", "Hecho. Queda solo confirmar con quien lo pidió."];
function inventado() {
  const t = Real.now(), msgs = [];
  for (let i = 0; i < 30; i++) { const q = ["Coo", "Humano", "Claude"][i % 3]; msgs.push({ quien: q, t: t - (30 - i) * 6e4, texto: (i ? "" : "Hilo: PRUEBA v658 abajo del todo\nObjetivo: probar que el tema abre abajo\n") + FRASES[i % FRASES.length].repeat(1 + (i % 3)) + "\n(mensaje " + (i + 1) + ")" }); }
  const h = { ts: TS, titulo: "PRUEBA v658 abajo del todo", tema: "PRUEBA v658 abajo del todo", proyecto: "Pruebas", url: "", estado: "espera_ia", caja: "trabajando", urgenteProd: false, motivo: "", espera: ["Coo"], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Coo", "Claude"], msgs, n: 40, desde: t - 4e6, temaDesde: t - 4e6, creado: t - 4e6, tSlack: t - 6e4, ult: msgs[msgs.length - 1], sf: {}, dueno: {} };
  return { listo: true, t, hilos: [h], monis: ["Claude", "Cursor", "Coo"].map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 619, update: {}, rendimiento: {} };
}
let ESTADO = null, HILO = TS;
if (process.env.ABAJO_ESTADO) {   // copia local del estado real: el tema con más texto
  ESTADO = JSON.parse(fs.readFileSync(process.env.ABAJO_ESTADO, "utf8")); ESTADO.version = ESTADO.version || 619;
  HILO = process.env.ABAJO_HILO || ESTADO.hilos.slice().sort((a, b) => (b.msgs || []).reduce((s, m) => s + String(m.texto).length, 0) - (a.msgs || []).reduce((s, m) => s + String(m.texto).length, 0))[0].ts;
}
const estado = () => ESTADO || inventado();

module.exports = async ({ prueba, igual }) => {
  console.log("v658b: al abrir un tema, la conversación está abajo del todo aunque carguen cosas tarde (PC y móvil)");
  if (!buscaNav()) { console.log("  ⚠ sin navegador: no se comprueba el scroll del tema"); return; }
  const fondo = "(()=>{const b=document.getElementById('p-msgs');return {d:Math.round(b.scrollHeight-b.clientHeight-b.scrollTop),top:Math.round(b.scrollTop),alto:b.scrollHeight,vis:b.clientHeight}})()";
  // lo que llega tarde: una imagen (0,8 s), una tarjeta en medio de la conversación (1,6 s) y el repintado de cada pocos segundos (2,2 s)
  const tarde = `(()=>{const b=document.getElementById('p-msgs');
    setTimeout(()=>{const c=document.createElement('canvas');c.width=900;c.height=640;const x=c.getContext('2d');x.fillStyle='#4a7';x.fillRect(0,0,900,640);
      const i=new Image();i.style.cssText='display:block;width:100%;height:auto;margin-top:8px';i.src=c.toDataURL();const m=b.querySelectorAll('.msg .c');(m[m.length-1]||b).appendChild(i);},800);
    setTimeout(()=>{const t=document.createElement('div');t.style.cssText='height:320px;border:1px solid #888;border-radius:10px;margin-top:8px';t.textContent='tarjeta que llega tarde';
      const m=b.querySelectorAll('.msg');(m[Math.floor(m.length/2)]||b).appendChild(t);},1600);
    setTimeout(()=>{try{pinta(J)}catch(e){}},2200);})()`;
  const cap = async (manda, S, nombre) => { const dir = process.env.ABAJO_CAPTURAS; if (!dir) return; fs.mkdirSync(dir, { recursive: true });
    const r = await manda("Page.captureScreenshot", { format: "png" }, S); fs.writeFileSync(path.join(dir, nombre), Buffer.from(r.data, "base64")); };
  const ok = await conNavegador("abajo-tema", estado, async ({ ev, manda, hasta, errores, sesion, abre }) => {
    for (const [nom, w, h, dpr, movil] of [["PC 1920x1080", 1920, 1080, 1, false], ["móvil 375x812", 375, 812, 2, true]]) {
      await prueba(`v658b: ${nom}: al abrir un tema largo queda abajo del todo y sigue abajo tras cargar imagen, tarjeta y repintado`, async () => {
        await abre(w, h, dpr, movil, true);
        if (movil) {   // un móvil en vertical de verdad (sin screenOrientation el headless dice «landscape» y sale la vista apaisada)
          await manda("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: true, screenWidth: w, screenHeight: h, screenOrientation: { type: "portraitPrimary", angle: 0 } }, sesion());
          await manda("Page.reload", {}, sesion()); await espera(500); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página en vertical");
          igual(await ev("document.documentElement.classList.contains('apaisado')"), false, "móvil en vertical");
        }
        await espera(800);
        await ev(`abrir(${JSON.stringify(HILO)})`); await hasta("document.body.classList.contains('abierto')&&document.querySelector('#p-msgs .msg')", "el tema abierto");
        await ev(tarde); await espera(3500);
        const v = await ev(fondo);
        await cap(manda, sesion(), (movil ? "movil-375x812" : "pc-1920x1080") + ".png");
        igual([v.alto > v.vis + 200, v.d <= 2], [true, true], "tema largo y abajo del todo tras la carga: " + JSON.stringify(v));
      });
      await prueba(`v658b: ${nom}: tras recargarse sola la pestaña con el tema abierto, abajo del todo (no a media conversación)`, async () => {
        await ev(`sessionStorage.setItem('oficina-vista',JSON.stringify({t:Date.now(),y:0,abierto:${JSON.stringify(HILO)},py:120,pa:document.getElementById('p-msgs').scrollHeight-document.getElementById('p-msgs').clientHeight-document.getElementById('p-msgs').scrollTop<=40}))`);
        await manda("Page.reload", {}, sesion()); await espera(500);
        await hasta("document.body&&document.body.classList.contains('abierto')&&document.querySelector('#p-msgs .msg')", "el tema reabierto tras recargar");
        await espera(2000);
        const v = await ev(fondo);
        igual(v.d <= 2, true, "abajo del todo tras recargar: " + JSON.stringify(v));
      });
    }
    await prueba("v658b: sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  }, path.join(__dirname, "..", "public"));
  if (!ok) console.log("  ⚠ el navegador no arrancó");
};
