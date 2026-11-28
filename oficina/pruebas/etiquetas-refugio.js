// etiquetas-refugio.js - v636 (25/11, Humano, capturas del móvil 20:19 y 20:22): en los pisos de tres salas no se ve el rótulo de
// ninguna con el zoom de partida (vista general); en los de dos, sí. Con algo más de zoom aparecen. Causa: colocaSalas() ponía la clase
// «lejos» a toda sala de menos de 110 px de ancho en pantalla, y «lejos» escondía el nombre (y el estado). Una sala de un piso de tres
// mide un tercio del edificio: en el móvil (≈95 px) se quedaba sin nombre; en las de dos (≈140 px), no.
// Se mira con el zoom de partida, en escritorio (1400×900) y en el móvil (375×812): cada sala tiene su nombre visible, no vacío, de
// al menos unas letras, dentro de su sala y sin pisar el de otra ni su propio estado.
// Antes: rojo. Después: verde. Edge headless por CDP, perfil temporal y datos inventados; no se envía nada.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
const PROY = ["Salesforce", "Oficina", "Relevo", "Aely", "Datos"], IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"], ESTS = ["marcha", "humano", "parado", "espera_ia", "pausa", "humano"];
function estado() {
  const t = Real.now(), n = 14;
  const hilos = Array.from({ length: n }, (_, i) => { const est = ESTS[i % ESTS.length], ia = IAS[i % IAS.length], tit = i % 3 ? "Contactos duplicados en la cuenta " + i : "Tema " + i;
    return { ts: "300." + i, titulo: tit, tema: tit, proyecto: PROY[(i * 3) % PROY.length], url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: est === "espera_ia" ? ["Marta"] : [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 636, update: {}, rendimiento: {} };
}
// por sala (en pantalla): piso, ancho, nombre (texto, ancho y caja) y estado
const MIRA = `(()=>{ const v=document.getElementById('rv-vista').getBoundingClientRect(), out=[];
  for(const b of document.querySelectorAll('#rv-salas .rv-sala')){ const r=b.getBoundingClientRect(); if(r.right<v.left+2||r.left>v.right-2||r.bottom<v.top+2||r.top>v.bottom-2) continue;
    const n=b.querySelector('.rv-nom'), e=b.querySelector('.rv-est'), cn=n&&getComputedStyle(n).display!=='none'?n.getBoundingClientRect():null, ce=e&&getComputedStyle(e).display!=='none'?e.getBoundingClientRect():null;
    out.push({id:b.dataset.id,piso:Math.round(r.top),w:+r.width.toFixed(1),sala:[r.left,r.top,r.right,r.bottom],nom:n?n.textContent.trim():'',nw:cn?+cn.width.toFixed(1):0,cn:cn&&[cn.left,cn.top,cn.right,cn.bottom],ce:ce&&ce.width>0?[ce.left,ce.top,ce.right,ce.bottom]:null}); }
  return out; })()`;
const pisa = (a, b) => a && b && a[0] < b[2] - .5 && b[0] < a[2] - .5 && a[1] < b[3] - .5 && b[1] < a[3] - .5;
function revisa(salas) {
  const malos = [], porPiso = new Map(); salas.forEach((s) => { if (!porPiso.has(s.piso)) porPiso.set(s.piso, []); porPiso.get(s.piso).push(s); });
  const tres = [...porPiso.values()].filter((f) => f.length >= 3);
  if (!tres.length) throw new Error("el estado de prueba no tiene ningún piso de tres salas: " + JSON.stringify([...porPiso.values()].map((f) => f.length)));
  for (const s of salas) { const q = `${s.id} (${s.w} px, piso de ${porPiso.get(s.piso).length})`;
    if (!s.nom) { malos.push(q + ": sin texto"); continue; }
    if (!s.cn || s.nw < 24) { malos.push(q + `: el nombre no se ve (${s.nw} px)`); continue; }
    if (s.cn[0] < s.sala[0] - .5 || s.cn[2] > s.sala[2] + .5) malos.push(q + ": el nombre se sale de su sala");
    if (pisa(s.cn, s.ce)) malos.push(q + ": el nombre pisa su estado");
    for (const o of salas) if (o !== s && (pisa(s.cn, o.cn) || pisa(s.cn, o.ce))) malos.push(q + ": el nombre pisa el rótulo de " + o.id); }
  return { malos, tres: tres.map((f) => f.map((s) => s.w)) };
}

module.exports = async ({ prueba, igual }) => {
  console.log("v636: en los pisos de tres salas cada sala enseña su rótulo con el zoom de partida (escritorio y móvil)");
  const hay = await conNavegador("etiquetas-refugio", estado, async ({ ev, abre, errores, manda, sesion }) => {
    for (const [q, w, h, dpr, movil] of [["escritorio 1400×900", 1400, 900, 1, false], ["móvil 375×812", 375, 812, 3, true]]) {
      await prueba(`v636: ${q}, zoom de partida: cada sala (también las de los pisos de tres) tiene su rótulo visible y sin solaparse`, async () => {
        await abre(w, h, dpr, movil); await espera(1500);
        const c = await ev("refugioVivo.camara()"); if (Math.abs(c.cam.z - c.obj.z) > .004) throw new Error("la cámara no está quieta");
        const { malos, tres } = revisa(await ev(MIRA));
        if (process.env.V636_CAPTURAS) { const { data } = await manda("Page.captureScreenshot", { format: "png" }, sesion()); require("fs").writeFileSync(require("path").join(process.env.V636_CAPTURAS, `etiquetas-${movil ? "movil" : "escritorio"}.png`), Buffer.from(data, "base64")); }
        if (process.env.V636_VER) console.log("      pisos de tres (anchos px):", JSON.stringify(tres), "z", c.cam.z.toFixed(3));
        igual(malos, [], "rótulos");
      });
    }
    await prueba("v636: el Refugio pinta los rótulos sin errores", async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueban los rótulos del Refugio");
};
