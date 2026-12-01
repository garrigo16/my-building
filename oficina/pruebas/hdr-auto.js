// hdr-auto.js - v730: HDR y P3 detectados solos (mejor calidad en un monitor HDR).
// La página mira (dynamic-range: high) y (color-gamut: p3) y lo deja como clases `hdr` y `p3` en <html> (con listener: si cambias de
// monitor, cambia sola). Con P3 los acentos van en color(display-p3 …) y el lienzo del edificio se pide en display-p3 (si el navegador
// no puede, sigue en sRGB sin error). En SDR todo queda exactamente igual. Edge/Chrome headless por CDP con la media query emulada.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now();
  const hilos = Array.from({ length: 4 }, (_, i) => ({ ts: "300." + i, titulo: "Tema " + i, tema: "Tema " + i, proyecto: "Oficina", url: "", estado: "marcha", caja: "trabajando", motivo: "", espera: [], enMarcha: ["Claude"], trabajan: [], ultimo: t - 60000 }));
  return { listo: true, t, hilos, monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: {}, turno: {}, semana: [], historial: {}, consumo: {} };
}
const LEE = `(()=>{ const h=document.documentElement, cs=getComputedStyle(h), cv=document.getElementById('rv-lienzo'), q=cv&&cv.getContext('2d'), at=q&&q.getContextAttributes?q.getContextAttributes():{};
  return { hdr:h.classList.contains('hdr'), p3:h.classList.contains('p3'), humano:cs.getPropertyValue('--humano').trim(), marcha:cs.getPropertyValue('--marcha').trim(), espacio:at.colorSpace||'srgb', mqHdr:matchMedia('(dynamic-range: high)').matches }; })()`;

module.exports = async ({ prueba }) => {
  console.log("v730: HDR y P3 automáticos (clases en <html>, acentos P3, lienzo display-p3); en SDR todo igual");
  const hay = await conNavegador("hdr-auto", estado, async ({ ev, abre, errores, manda, sesion, hasta }) => {
    const media = (dr, cg) => manda("Emulation.setEmulatedMedia", { features: [{ name: "dynamic-range", value: dr }, { name: "color-gamut", value: cg }, { name: "prefers-color-scheme", value: "light" }] }, sesion());
    const recarga = async () => { await manda("Page.reload", {}, sesion()); await espera(300); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)&&refugioVivo.motor().raf&&refugioVivo.salas().length>0", "la página recargada"); };
    await abre(1400, 900, 1, false, true);
    await media("standard", "srgb"); await recarga();
    const sdr = await ev(LEE);
    await prueba("v730: SDR: sin clases hdr ni p3 en <html>", async () => { if (sdr.hdr || sdr.p3) throw new Error(JSON.stringify(sdr)); });
    await prueba("v730: SDR: los acentos se quedan exactamente como antes (--humano #c2410c, --marcha #15803d) y el lienzo en sRGB", async () => {
      if (sdr.humano !== "#c2410c" || sdr.marcha !== "#15803d" || sdr.espacio !== "srgb") throw new Error(JSON.stringify(sdr)); });
    await media("high", "p3"); await espera(300);
    const vivo = await ev(LEE);
    await prueba("v730: al pasar a un monitor HDR+P3 sin recargar, <html> gana p3 y hdr si el navegador emula dynamic-range (listener)", async () => { if (vivo.hdr !== vivo.mqHdr || !vivo.p3) throw new Error(JSON.stringify(vivo)); });
    await recarga();
    const hp = await ev(LEE);
    await prueba("v730: HDR+P3: <html> tiene p3, y hdr igual a (dynamic-range: high) (este headless no lo emula: entonces sin hdr)", async () => { if (hp.hdr !== hp.mqHdr || !hp.p3) throw new Error(JSON.stringify(hp)); });
    await prueba("v730: HDR+P3: los acentos van en color(display-p3 …)", async () => { if (!/display-p3/.test(hp.humano) || !/display-p3/.test(hp.marcha)) throw new Error(JSON.stringify(hp)); });
    await prueba("v730: HDR+P3: el lienzo del edificio se pide en display-p3 (o se queda en sRGB sin error)", async () => {
      if (hp.espacio !== "display-p3" && hp.espacio !== "srgb") throw new Error(JSON.stringify(hp));
      const s = await ev("(()=>{ const c=document.getElementById('rv-lienzo'); return 'colorSpace' in (c.getContext('2d').getContextAttributes()||{}); })()");
      if (s && hp.espacio !== "display-p3") throw new Error("el navegador sabe display-p3 y el lienzo sigue en sRGB"); });
    await media("standard", "srgb"); await espera(300);
    const vuelta = await ev(LEE);
    await prueba("v730: al volver a SDR, se quitan las clases", async () => { if (vuelta.hdr || vuelta.p3) throw new Error(JSON.stringify(vuelta)); });
    await prueba("v730: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba HDR/P3");
};
