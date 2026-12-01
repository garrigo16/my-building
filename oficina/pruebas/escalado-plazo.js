// escalado-plazo.js - v805 (datos inventados: hilo «Persona1 · Portal, restablecer credenciales»). 17:17 Humano pide desinstalar
// un paquete en QA y PROD; 17:18 Claude, bloqueado por la guardia: escalado a coord-salesforce (v795). Nadie lo recogía: solo eran
// líneas en escalados.log. Ahora el escalado es una tarea del coordinador con hora límite (1 h de horario) en su lista
// y, si pasa la hora sin recogerlo, UNA línea para el jefe en escalados.log (sin repetir, ni tras reiniciar).
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "esc-plazo-")), LOG = path.join(DIR, "escalados.log");
const LOG0 = process.env.OFICINA_ESCALADOS_LOG;
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js");
const COORD = require("../coordinadores.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v805: un escalado al coordinador tiene hora límite y, sin recoger a la hora, se avisa al jefe una vez");
  process.env.OFICINA_ESCALADOS_LOG = LOG;
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "",
    traspasos: [], desdeAqui: T("08:00"), sfAuto: { no: {} } });
  const Rz = m("09:42:00", "Charla", "_Hilo: Persona1 · Portal, restablecer credenciales_\nOrigen: Chat · Persona1 · PROD · PRJB-1404\nHay que revocar los tokens del portal en PROD.");
  const ORDEN = m("17:17:00", "Humano", "@Claude fuera PaqueteX en QA y PROD", { ofi: true });
  const PARADO = m("17:18:00", "Claude", "PaqueteX sigue instalado en QA y PROD: la guardia de sf bloquea «sf package uninstall» y no puedo seguir.\n1. Opción: lo desinstalas tú desde Setup.\n2. Opción: se autoriza el comando en la guardia. [te toca: ¿Lo desinstalas tú desde Setup o se autoriza el comando en la guardia?]");
  const ver = (hms) => { setAhora(T(hms)); return S.analizar([{ ts: Rz.ts, msgs: [Rz, ORDEN, PARADO] }], L0(), null, null, []).hilos[0]; };
  const lineas = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean) : []);
  const alJefe = () => lineas().filter((l) => / \| sin recoger \| /.test(l));
  try {
    await prueba("el escalado de las 17:20 a coord-salesforce lleva hora límite (las 18:20) y va en su lista con ella", () => {
      const h = ver("17:20");
      igual(h.escalado && h.escalado.a, "coord-salesforce", "escalado: " + JSON.stringify(h.escalado));
      igual(typeof S.vigilaEscalados, "function", "vigilaEscalados");
      S.vigilaEscalados([h], T("17:30"));
      igual(h.escalado.limite - T("17:20"), 3600e3, "límite: " + (h.escalado.limite && new Date(h.escalado.limite).toString()));
      h.sf = h.sf || { por: ["«salesforce»"], modo: "escalado" };
      const l = COORD.listaParaCoord([h], "C0TEST", {}, T("17:30")).find((x) => x.thread_ts === Rz.ts) || {};
      igual([l.modo, !!l.limite, /Recógelo antes de las 18:20/.test(l.texto || "")], ["escalado", true, true], "línea: " + JSON.stringify(l));
      igual(alJefe().length, 0, "sin aviso al jefe antes de la hora");
    });
    await prueba("a la hora sin recoger (18:25): UNA línea para el jefe; en la siguiente vuelta y tras un reinicio, no se repite", () => {
      for (const hms of ["18:25", "18:40"]) { const h = ver(hms); S.vigilaEscalados([h], T(hms)); }
      igual(alJefe().length, 1, "avisos al jefe: " + alJefe().join(" / "));
      igual(/\| sin recoger \| [\d.]+ \| el jefe \| coord-salesforce no ha recogido el escalado de las 17:20 en «Persona1 · Portal, restablecer credenciales» \(plazo: las 18:20\)/.test(alJefe()[0] || ""), true, "línea: " + alJefe()[0]);
    });
    await prueba("lo recogido (apuntado en delegados o con latido) no avisa al jefe", () => {
      const h = ver("17:20"); h.ts = "1796000000.000001"; h.escalado.desde = "otro"; h.delegado = { quien: "coord-salesforce", nota: "lo llevo" };
      S.vigilaEscalados([h], T("19:30"));
      igual([alJefe().length, h.escalado.recogido], [1, true], "avisos: " + alJefe().length);
    });
    await prueba("fuera de horario el plazo cuenta desde las 8:00 del siguiente laborable (escalado a las 20:23 → 9:00)", () => {
      const t0 = T("20:23"), lim = S.limiteEscalado(t0), d = new Date(lim);
      igual([d.getHours(), d.getMinutes(), d.getDay() >= 1 && d.getDay() <= 5, lim > t0], [9, 0, true, true], "límite: " + d.toString());
    });
  } finally {
    if (LOG0 === undefined) delete process.env.OFICINA_ESCALADOS_LOG; else process.env.OFICINA_ESCALADOS_LOG = LOG0;
    fs.rmSync(DIR, { recursive: true, force: true });
  }
};
