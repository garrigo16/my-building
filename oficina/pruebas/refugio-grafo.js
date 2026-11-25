// refugio-grafo.js - v601: en muchas rutas aleatorias por el Refugio, nadie atraviesa una pared: los muros se cruzan por su puerta y las plantas, por ascensor o escalera.
"use strict";
const path = require("path");
const Nav = require(path.join(__dirname, "..", "public", "refugio-nav.js"));

function edificio(az, conExterior) {
  const pisos = [], salas = [], filas = 3 + Math.floor(az() * 6);
  for (let r = 0; r < filas; r++) {
    const y = 228 + r * 158; pisos.push(y + 130);
    const n = 1 + Math.floor(az() * 4), w = Math.floor((1056 - 6 * (n - 1)) / n);
    for (let i = 0; i < n; i++) salas.push({ id: `s${r}.${i}`, r, x: 132 + i * (w + 6), y, w, h: 146 });
  }
  return Nav.crea({ salas, pisos, ROCA: 74, ASC: 48, exterior: conExterior ? { x0: -392, m0: -14, m1: -2, y: pisos[0] - 164 } : null });
}

module.exports = async ({ prueba, igual }) => {
  console.log("v601: grafo de circulación del Refugio");
  let k = 601; const az = () => { k = k * 16807 % 2147483647; return k / 2147483647; };
  await prueba("v601: 4.000 rutas aleatorias sin atravesar ninguna pared", async () => {
    let rutas = 0, puertas = 0, cambios = 0;
    for (let e = 0; e < 40; e++) {
      const n = edificio(az), punto = () => { const r = Math.floor(az() * n.filas.length), [a, b] = n.limites(r); return { r, x: n.sacaDeHueco(r, a + az() * (b - a)) }; };
      for (let i = 0; i < 100; i++) {
        const de = punto(), a = punto(), q = n.ruta(de, a, { preferir: az() < .5 ? "escalera" : "ascensor" });
        if (!q) throw new Error("sin ruta");
        const m = n.muestrea(de, q), mal = n.valida(m);
        if (mal.length) throw new Error("atraviesa: " + JSON.stringify(mal[0]));
        const f = m[m.length - 1]; igual([f.r, Math.round(f.x)], [a.r, Math.round(a.x)], "llega a su sitio");
        rutas++; puertas += q.filter((t) => t.k === "puerta").length; cambios += q.filter((t) => t.k === "lift" || t.k === "climb").length;
      }
    }
    igual(rutas, 4000, "rutas"); if (!puertas || !cambios) throw new Error("rutas sin puertas o sin cambios de planta");
  });
  await prueba("v602: desde el sendero se llega a cualquier sala cruzando la entrada, y se vuelve a salir por ella", async () => {
    let viajes = 0, ascensor = 0, escalera = 0;
    for (let e = 0; e < 30; e++) {
      const n = edificio(az, true), fuera = { r: -1, x: n.exterior.x0 };
      for (let i = 0; i < 60; i++) {
        const r = Math.floor(az() * (n.filas.length)), [a, b] = n.limites(r), sitio = { r, x: n.sacaDeHueco(r, a + az() * (b - a)) }, pref = az() < .5 ? "escalera" : "ascensor";
        for (const [de, hasta] of [[fuera, sitio], [sitio, fuera]]) {
          const q = n.ruta(de, hasta, { preferir: pref }); if (!q) throw new Error("sin ruta");
          igual(q.filter((t) => t.k === "puerta" && t.id === "pX").length, 1, "cruza la entrada una vez");
          const m = n.muestrea(de, q), mal = n.valida(m); if (mal.length) throw new Error("atraviesa: " + JSON.stringify(mal[0]));
          const f = m[m.length - 1]; igual([f.r, Math.round(f.x)], [hasta.r, Math.round(hasta.x)], "llega");
          ascensor += q.some((t) => t.k === "lift"); escalera += q.some((t) => t.k === "climb"); viajes++;
        }
      }
    }
    igual(viajes, 3600, "viajes"); if (!ascensor || !escalera) throw new Error("no usa ascensor y escalera");
  });
  await prueba("v602: el sendero no se comunica con el interior salvo por la puerta de la entrada", async () => {
    const n = edificio(az, true), p = n.porId.get("pX");
    igual(n.valida([{ r: -1, x: p.xa, via: null }, { r: -1, x: p.x, via: null }]).some((v) => v.que === "atraviesa"), true, "muro de la entrada");
    igual(n.zonaDe(-1, n.exterior.x0) !== n.zonaDe(-1, n.LX), true, "zonas distintas");
  });
  await prueba("v601: la comprobación detecta a quien cruza un muro sin puerta", async () => {
    const n = edificio(az), p = n.puertas.find((x) => x.salaA);
    igual(n.valida([{ r: p.r, x: p.xa, via: null }, { r: p.r, x: p.x, via: null }]).some((v) => v.que === "atraviesa"), true, "muro");
    igual(n.valida([{ r: 0, x: 200, via: null }, { r: 1, x: 200, via: null }]).some((v) => v.que === "cambia de planta"), true, "planta");
  });
};
