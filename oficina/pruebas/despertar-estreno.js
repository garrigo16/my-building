// despertar-estreno.js - v587: reiniciar la oficina para estrenar código, con el turno y el latido de más de 15 min, adelantaba
// «desde» a ahora y el despertar pendiente de una IA se perdía hasta el siguiente mensaje. La marca local turno-visto.json
// distingue «este equipo ya lo tenía y se reinicia» de «acaba de ganarlo».
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const S = require("../server.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v587: un reinicio con el turno no pierde el despertar pendiente");
  const SHA = "0609e89d2f1d5ca12597af4cd58770bfab77b402", OTRO = "1111111111111111111111111111111111111111";
  const ahora = Date.parse("2026-11-23T15:00:00Z"), min = (m) => ahora - m * 60e3, H2 = 2 * 3600e3;
  const ini = { equipo: "casa", de: "", mio: false, sabido: false };
  const marca = (o = {}) => ({ de: "casa", sha: SHA, t: min(2), desde: min(90), ...o });
  const d = (m, lat = { casa: min(20) }, sha = SHA, prev = ini, de = "casa") => S.desdeTurno(prev, de, "casa", lat, ahora, m, sha);

  await prueba("v587: reinicio del MISMO equipo con latido de 20 min: conserva su «desde» y el despertar pendiente sigue vivo", () => {
    igual(d(marca()), min(90), "conserva el desde de antes del reinicio");
    igual(min(30) > d(marca()), true, "lo escrito hace 30 min pasa el corte");
    igual(d(null), ahora, "sin marca (no se sabe): como antes, desde ahora");
  });
  await prueba("v587: coger el turno de otro equipo no relanza trabajo viejo", () => {
    const antes = { equipo: "casa", de: "portatil", mio: false, sabido: true, desde: min(120) };
    igual(d(marca(), { casa: min(1) }, SHA, antes), ahora, "en marcha: el turno pasa a este equipo");
    igual(d(marca({ de: "portatil" }), { portatil: min(3), casa: min(1) }), ahora, "la última vez lo tenía el otro, aunque haya latido reciente");
    igual(d(marca(), { casa: min(20) }, OTRO), ahora, "la etiqueta se volvió a poner: hubo un cambio de turno");
    igual(d(marca({ t: min(30) }), { casa: min(20), portatil: min(10) }), ahora, "el otro latió después de la marca: lo tuvo mientras esta oficina no estaba");
    igual(d(marca({ desde: min(10) })), min(10), "reinicio tras ganarlo hace 10 min: lo de antes de ganarlo sigue fuera");
  });
  await prueba("v587: un apagado largo no despierta un aluvión: tope de 2 h", () => {
    igual(d(marca({ desde: 1 })), ahora - H2, "aunque lo tuviera desde siempre, solo las últimas 2 h");
    igual(d(marca({ desde: 1 }), { casa: min(5) }), ahora - H2, "también con latido reciente si hay marca");
    igual(d(marca({ t: ahora - H2 - 1000 })), ahora, "la oficina lleva más de 2 h sin mirar: no es un reinicio");
    igual(d(marca({ t: ahora + 10 * 60e3 })), ahora, "una marca del futuro (reloj cambiado) no vale");
  });
  await prueba("v587: de punta a punta con leerTurno: la marca sobrevive al reinicio y el latido viejo ya no pierde el despertar", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oficina-v587-")), f = path.join(dir, "turno-visto.json"), antes = S.verTurno();
    const seg = (m) => Math.floor((Date.now() - m * 60e3) / 1000);
    const ls = (de, sha, lat) => `${sha}\trefs/tags/turno-${de}\n` + Object.entries(lat).map(([e, m]) => `${sha}\trefs/latido/${e}-${seg(m)}\n`).join("");
    let salida = ""; const ejecuta = async (c, a) => a.includes("ls-remote") ? { ok: true, out: salida } : { ok: true, out: "" };
    const op = { ejecuta, baja: async () => {}, equipo: "casa", anotar: () => {}, marcaTurno: f };
    try {
      S.setTurno({ equipo: "casa", de: "portatil", mio: false, sabido: true, desde: 5 }); S.sinLatido();
      salida = ls("casa", SHA, { casa: 0 }); await S.leerTurno(op);
      const ganado = S.verTurno().desde;
      igual(JSON.parse(fs.readFileSync(f, "utf8")).desde, ganado, "la marca guarda desde cuándo");
      S.setTurno({ ...ini }); S.sinLatido();   // reinicio
      salida = ls("casa", SHA, { casa: 20 }); await S.leerTurno(op);
      igual(S.verTurno().desde, ganado, "tras el reinicio, el mismo desde");
    } finally { S.setTurno(antes); S.sinLatido(); fs.rmSync(dir, { recursive: true, force: true }); }
  });
  await prueba("v587: un despertar ya lanzado (RELANZO en traspasos.log) no se lanza otra vez tras el reinicio", () => {
    const { m } = C, L0 = (traspasos) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos });
    const r0 = m("10:00:00", "Claude", "*Hilo: despertar tras estreno*"), h = { ts: r0.ts, msgs: [r0, m("10:01:00", "Humano", "@Coo mira esto"), m("10:02:00", "Coo", "Lo miro.\n[lo hace: Claude — revisar]")] };
    setAhora(T("10:12:00"));
    const rs = S.analizar([h], L0([]), null, null, []).relanzar.filter((x) => x.ia === "Claude");
    igual(rs.length, 1, "antes de lanzarlo, pendiente");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oficina-v587-")), log = path.join(dir, "traspasos.log");
    try {
      igual(S.relanzaPendientes(rs, () => true, log, () => {}, false).length, 1, "se lanza con el lanzador falso");
      const tr = fs.readFileSync(log, "utf8").trim().split("\n").map((l) => { const [iso, tipo, ia, canal, clave] = l.split("\t"); return { t: Date.parse(iso), tipo, ia, canal, clave, tit: "" }; });
      setAhora(T("10:13:00"));
      igual(S.analizar([h], L0(tr), null, null, []).relanzar.filter((x) => x.ia === "Claude").length, 0, "la oficina nueva lee la marca persistente: no otra vez");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
};
