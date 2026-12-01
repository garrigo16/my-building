// ia-parada-escala.js - v772: «una IA parada nunca le pide acción a Humano». Caso real (con alias): el tema
// «Persona1 · DocGen, restablecer credenciales» (Salesforce), encargo a Claude a las 14:36, la oficina lo relanzó a las 15:21 (relanzo
// único de v696, «…:parado») y siguió parado: la oficina le enseñaba a Humano «⚠ Claude parado…» en Te toca con «(A) vuelve a lanzar
// a Claude / (B) pásaselo a Coo». Ahora: sin Te toca, sin pregunta ni botones; «⏫ … escalado al coordinador (coord-salesforce) HH:MM»,
// en la lista de coord-salesforce con modo «escalado» y una línea (una sola) en el log de escalados para el parte del jefe. Lo que no es
// de Salesforce se escala al jefe. Datos inventados.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "escalados-")), LOG = path.join(DIR, "escalados.log");
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js");
const COORD = require("../coordinadores.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v772: una IA parada que la oficina ya relanzó se escala al coordinador (coord-salesforce o el jefe), nunca a «Te toca»");
  const { m } = C;
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "",
    traspasos: [], desdeAqui: T("08:00"), sfAuto: { no: {} }, ...x });
  const R = m("09:42:00", "Charla", "_Hilo: Persona1 · DocGen, restablecer credenciales_\nOrigen: Chat · Persona1 · Salesforce PRODORG\nHay que revocar los tokens de DocGen en Salesforce PRODORG.");
  const E = m("14:36:00", "Claude", "Sigo con PRODORG: revoco los tokens y paro el job, con recuento antes y después. [lo hace: Claude — revocar tokens y parar el job]");
  const clave = `slack:${R.ts}:${E.ts}:despierta:Claude:1:parado`;
  const tr = [{ tipo: "RELANZO", t: T("15:21"), ia: "Claude", clave }];
  const ver = (hms, L, hs = [{ ts: R.ts, msgs: [R, E] }]) => { setAhora(T(hms)); return S.analizar(hs, L, null, null, []); };

  await prueba("15:40, relanzada a las 15:21: aún dentro del margen (30 min), sigue «trabajando» y no se escala", () => {
    const h = ver("15:40", L0({ traspasos: tr })).hilos[0];
    igual([h.estado !== "humano", !h.escalado], [true, true], "ni te toca ni escalado (motivo: " + h.motivo + ")");
  });
  await prueba("16:00, relanzada a las 15:21 y sigue parada: NO es «Te toca» de Humano, ni pregunta ni botones", () => {
    const h = ver("16:00", L0({ traspasos: tr })).hilos[0];
    igual(h.estado === "humano" || h.caja === "toca", false, "te toca (motivo: " + h.motivo + ")");
    igual([h.pideOk, (h.opciones || []).length, !!h.botones], [null, 0, false], "pregunta, opciones y botones");
    igual(/vuelve a lanzar|pásaselo|¿la vuelvo a lanzar/i.test(JSON.stringify(h)), false, "nada de «¿la vuelvo a lanzar…?» para Humano");
  });
  await prueba("16:00: «⏫ Claude parado … escalado al coordinador (coord-salesforce) 16:00» en «Esperando», con h.escalado", () => {
    const h = ver("16:00", L0({ traspasos: tr })).hilos[0];
    igual(/^⏫ Claude parado en «Persona1 · DocGen, restablecer credenciales»: relanzado por la oficina a las 15:21 .*escalado al coordinador \(coord-salesforce\) 16:00$/.test(h.motivo || ""), true, "motivo: " + h.motivo);
    igual([h.caja, /^escalado al coordinador \(coord-salesforce\) 16:00/.test(h.cajaPor || "")], ["esperando", true], "caja: " + h.cajaPor);
    igual(h.escalado && [h.escalado.ia, h.escalado.a], ["Claude", "coord-salesforce"], "escalado " + JSON.stringify({ sf: h.sf, t: h.titulo, o: h.objetivo }));
  });
  await prueba("la hora del escalado no cambia en las vueltas siguientes y el log del jefe lleva UNA línea", () => {
    const h = ver("16:20", L0({ traspasos: tr })).hilos[0];
    igual(/escalado al coordinador \(coord-salesforce\) 16:00$/.test(h.motivo || ""), true, "motivo a las 16:20: " + h.motivo);
    const ls = fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean);
    igual(ls.length, 1, "líneas del log: " + ls.join(" / "));
    igual(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \| escalado \| [\d.]+ \| coord-salesforce \| Claude parado en «Persona1 · DocGen/.test(ls[0] || ""), true, "línea: " + ls[0]);
  });
  await prueba("en la lista de coord-salesforce sale con modo «escalado» (no «decide-humano»)", () => {
    const a = ver("16:00", L0({ traspasos: tr })), l = COORD.listaParaCoord(a.hilos, "C0PRUEBA").find((x) => x.thread_ts === R.ts);
    igual(l && l.modo, "escalado", "modo en la lista");
  });
  await prueba("atascado sin relanzo único (despertada 2 veces y sin respuesta): también se escala, no te toca", () => {
    const tr2 = [{ tipo: "RELANZO", t: T("15:00"), ia: "Claude", clave: `slack:${R.ts}:${E.ts}:despierta:Claude:1` }, { tipo: "RELANZO", t: T("15:20"), ia: "Claude", clave: `slack:${R.ts}:${E.ts}:despierta:Claude:2` }];
    const h = ver("15:45", L0({ traspasos: tr2 })).hilos[0];
    igual([h.caja !== "toca", h.pideOk, !!h.escalado], [true, null, true], "caja " + h.caja + " · motivo: " + h.motivo);
  });
  await prueba("un tema que no es de Salesforce se escala al jefe", () => {
    const R2 = m("09:10:00", "Coo", "_Hilo: Ordenar la carpeta de recetas_\nOrdenar la carpeta de recetas de cocina."), E2 = m("14:36:00", "Claude", "Voy yo. [lo hace: Claude — ordenar la carpeta]");
    const tr3 = [{ tipo: "RELANZO", t: T("15:21"), ia: "Claude", clave: `slack:${R2.ts}:${E2.ts}:despierta:Claude:1:parado` }];
    const h = ver("16:00", L0({ traspasos: tr3 }), [{ ts: R2.ts, msgs: [R2, E2] }]).hilos[0];
    igual([h.caja !== "toca", h.escalado && h.escalado.a], [true, "el jefe"], "motivo: " + h.motivo);
  });
  await prueba("el relanzo único (antes del escalado) sigue siendo con la oficina, nunca como Humano", () => {
    const r = ver("15:10", L0()).relanzar.find((x) => x.hilo === R.ts && x.ia === "Claude");
    igual(!!(r && r.oficina && r.quien !== "Humano"), true, "relanzo: " + JSON.stringify(r && { oficina: r.oficina, quien: r.quien }));
  });
  fs.rmSync(DIR, { recursive: true, force: true });
};
