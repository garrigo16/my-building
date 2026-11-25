// refugio-reloj.js - v626: esperas del Refugio contadas en FOTOGRAMAS del motor, no en milisegundos de reloj. En un equipo sin GPU
// (Edge headless a ~6,5 fps) 1,5 s de espera eran ~10 fotogramas: el zoom no llegaba, la caché no se llenaba y el modo cámara se
// apagaba entre fotograma y fotograma (150 ms). Con refugioVivo.relojFijo(1000/60) cada fotograma cuenta 16,7 ms para el motor, y
// estas esperas aguardan los fotogramas que daría un equipo a 60 Hz: la prueba mide lo mismo en cualquier equipo, solo tarda más.
// No es un fichero de casos (no exporta una función): correr.js no lo carga.
"use strict";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MS = 1000 / 60;
function reloj(ev) {
  const fotos = () => ev("refugioVivo.motor().fotogramas");
  // aguarda los fotogramas que caben en «ms» a 60 Hz; si el motor deja de dar fotogramas 6 s seguidos, falla
  const esperaF = async (ms) => { const n = Math.max(1, Math.round(ms / MS)), f0 = await fotos(); let f = f0, ult = f0, t = Date.now();
    while (f - f0 < n) { await espera(20); f = await fotos(); if (f !== ult) { ult = f; t = Date.now(); } else if (Date.now() - t > 6000) throw new Error("el motor del Refugio no da fotogramas"); } };
  // como hasta(), con el plazo en fotogramas (los de «ms» a 60 Hz)
  const hastaF = async (expr, q, ms = 8000) => { const n = Math.round(ms / MS), f0 = await fotos(); let ult = f0, t = Date.now();
    for (;;) { if (await ev(expr)) return; const f = await fotos(); if (f - f0 > n) throw new Error("no llega: " + q + ` (${f - f0} fotogramas)`);
      if (f !== ult) { ult = f; t = Date.now(); } else if (Date.now() - t > 6000) throw new Error("no llega: " + q + " (el motor no da fotogramas)"); await espera(20); } };
  const fija = (on = true) => ev(`refugioVivo.relojFijo(${on ? MS : 0})`);
  return { esperaF, hastaF, fija, MS };
}
module.exports = { reloj };
