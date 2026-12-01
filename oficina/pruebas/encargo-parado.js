// encargo-parado.js - v696 (RFO 30/11, 5 h sin moverse): Coo encargó a Cursor a las 10:02 y Claude dijo «[lo hace: Claude — …]» a las
// 10:07; el turno era posterior, así que el despertar salía «esperaPerdida» (no relanzable) y nunca «atascado» ni «Te toca».
// Regla (v591 + v696b): si el encargo es ANTERIOR al turno queda «esperaPerdida» y lo recoge el guardián (una vez, restringido); la
// oficina no lo relanza. Si es DENTRO del turno y lleva más de 30 min sin bloque ni latido, la oficina lo relanza UNA vez (nunca
// como Humano); si a los 30 min de ese relanzo sigue parado, «<IA> parado en <tema>» en Te toca; y el [lo hace: X] más reciente
// gana al encargo anterior a otra IA. Datos inventados.
"use strict";
const S = require("../server.js");
const ENC = require("../../herramientas/encargo-abierto.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v696: encargo parado del turno >30 min → relanzo único (anterior al turno → guardián, v591); otros 30 min → «parado en» en Te toca");
  const { m } = C;
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], ...x });
  const R = m("09:50:00", "Gus", "_Hilo: Pruebas de subida inventadas_\nHay que acortar la subida de prueba.");
  const M1 = m("10:07:00", "Coo", "Coo: Claude publica el bloque y sigue con los tests. [lo hace: Claude — publicar bloque y seguir tests]");
  // (dentro del turno, el [lo hace: Claude] de Coo lo relanza v174 a los 8 min; el que nadie relanza es el que escribe la propia
  // Claude, como en el RFO: ese es el que la oficina relanza UNA vez por parado)
  const M2 = m("10:07:30", "Claude", "Voy yo: publico el bloque y sigo con los tests. [lo hace: Claude — publicar bloque y seguir tests]");
  const ver = (hms, L, M = M1) => { setAhora(T(hms)); return S.analizar([{ ts: R.ts, msgs: [R, M] }], L, null, null, []); };
  const clave = `slack:${R.ts}:${M2.ts}:despierta:Claude:1:parado`;

  await prueba("10:45, turno desde las 10:30 (el encargo es anterior): la oficina NO lo relanza; queda «esperaPerdida» para el guardián (v591)", () => {
    const a = ver("10:45", L0({ desdeAqui: T("10:30") })), h = a.hilos[0];
    const r = a.relanzar.filter((x) => x.hilo === R.ts && x.ia === "Claude" && (x.proceso || T("10:30") < Number(String(x.ts).split(".")[0]) * 1000));
    igual(r.length, 0, "relanzos a Claude que la oficina lanzaría en este turno (motivo: " + h.motivo + ")");
    igual(h.esperaPerdida, true, "esperaPerdida");
  });
  await prueba("10:45, turno desde las 09:00 (el [lo hace: Claude] de la propia Claude es del turno, 37 min parado): se relanza a Claude una vez, con la oficina, y no queda «esperaPerdida»", () => {
    const a = ver("10:45", L0({ desdeAqui: T("09:00") }), M2), h = a.hilos[0];
    const r = a.relanzar.filter((x) => x.hilo === R.ts && x.ia === "Claude");
    igual(r.length, 1, "un relanzo a Claude (motivo: " + h.motivo + ")");
    igual(!!(r[0] && r[0].parado && r[0].oficina && r[0].quien !== "Humano"), true, "parado, con la oficina y no como Humano");
    igual(h.esperaPerdida, false, "esperaPerdida");
  });
  await prueba("11:05, relanzado a las 10:45 sin respuesta: aún no te toca (30 min de margen)", () => {
    const h = ver("11:05", L0({ desdeAqui: T("09:00"), traspasos: [{ tipo: "RELANZO", t: T("10:45"), ia: "Claude", clave }] }), M2).hilos[0];
    igual(h.estado !== "humano", true, "estado (motivo: " + h.motivo + ")");
  });
  await prueba("11:20, relanzado a las 10:45 y sigue sin bloque ni latido: «Claude parado en …» en Te toca", () => {
    const h = ver("11:20", L0({ desdeAqui: T("09:00"), traspasos: [{ tipo: "RELANZO", t: T("10:45"), ia: "Claude", clave }] }), M2).hilos[0];
    igual([h.estado, h.caja, h.pideOk], ["pausa", "esperando", null], "estado (v772: escalado, no te toca)");
    igual(/^⏫ Claude parado en «.*escalado al coordinador/.test(h.motivo || ""), true, "motivo: " + h.motivo);
  });
  await prueba("el relanzo de un encargo parado sale por atender-slack.sh con la marca de la oficina, nunca por /api/enviar ni con la cuenta de Humano", () => {
    const fs = require("fs"), os = require("os"), path = require("path");
    const r = ver("10:45", L0({ desdeAqui: T("09:00") }), M2).relanzar.find((x) => x.hilo === R.ts && x.ia === "Claude");
    S.sinRelanzados(); const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "parado-")), "traspasos.log"); const lanzados = []; let json = null;
    S.relanzaPendientes([r], (args) => { lanzados.push(path.basename(args[0])); json = JSON.parse(fs.readFileSync(args[1], "utf8")); fs.unlinkSync(args[1]); return true; }, log, () => {});
    igual(lanzados, ["atender-slack.sh"], "script lanzado"); igual([json.oficina, json.quien !== "Humano"], [true, true], "marca de la oficina y no como Humano");
    igual(/api\/enviar|xoxp|chat\.postMessage/.test(String(S.relanzaPendientes)), false, "relanzaPendientes no publica en Slack"); S.sinRelanzados();
    fs.rmSync(path.dirname(log), { recursive: true, force: true });
  });
  await prueba("el [lo hace: Claude] de Claude (10:07) gana al encargo anterior a Cursor (10:02)", () => {
    const b = ENC.bloqueaTeToca({ msgs: [{ quien: "Coo", t: T("10:02"), texto: "Coo: Cursor saca la tabla. [lo hace: Cursor — tabla de clases]" },
      { quien: "Claude", t: T("10:07"), texto: "Voy yo. [lo hace: Claude — publicar bloque a Cursor y seguir tests]" }] });
    igual(b && b.ia, "Claude", "ia del encargo");
  });
};
