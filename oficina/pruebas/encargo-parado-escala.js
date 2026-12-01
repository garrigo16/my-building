// encargo-parado-escala.js - v795 (#305; caso con alias). A las 17:17
// Humano, desde la oficina: «@Claude fuera PaqueteX en QA y PROD». 17:18 Claude: la guardia le bloquea el comando de desinstalar y
// «[te toca: ¿Lo desinstalas tú desde Setup o se autoriza el comando en la guardia?]»; a Humano le llegaban los dos botones de «cómo».
// Ahora: con su sí ya dado, la elección del MÉTODO no le llega: «⏫ Claude parado … escalado al coordinador (coord-salesforce)» y una línea
// en el log de escalados. Sin su sí (desinstalar y borrar son críticos), le llega UNA pregunta de sí o no, sin botones de «cómo»; su
// «ok» a esa pregunta cuenta como el sí. Dinero o terceros: siempre sí o no. Datos inventados.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "parado-esc-")), LOG = path.join(DIR, "escalados.log");
process.env.OFICINA_ESCALADOS_LOG = LOG;
const S = require("../server.js");
const R = require("../../herramientas/regla-ok.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v795: un encargo de IA parado no le pide a Humano el cómo: se escala al coordinador; lo crítico sin su sí, solo sí o no");
  const { m } = C;
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "",
    traspasos: [], desdeAqui: T("08:00"), sfAuto: { no: {} }, ...x });
  const Rz = m("09:42:00", "Charla", "_Hilo: Pepe · App, restablecer credenciales_\nOrigen: Chat · Pepe · Salesforce PROD\nHay que revocar los tokens de la app en Salesforce PROD.");
  const ORDEN = m("17:17:00", "Humano", "@Claude fuera PaqueteX en QA y PROD", { ofi: true });
  const Q = "¿Lo desinstalas tú desde Setup o se autoriza el comando en la guardia?";
  const parado = (hms, q = Q, cuerpo = "PaqueteX sigue instalado en QA y PROD: la guardia de sf bloquea «sf package uninstall» y no puedo seguir.") =>
    m(hms, "Claude", `${cuerpo}\n1. Opción: lo desinstalas tú desde Setup.\n2. Opción: se autoriza el comando en la guardia.\n3. Opción: que Coo pida a Marta que lo autorice. [te toca: ${q}]`);
  const ver = (msgs, hms = "17:20") => { setAhora(T(hms)); return S.analizar([{ ts: Rz.ts, msgs }], L0(), null, null, []).hilos[0]; };
  const botonesTxt = (h) => JSON.stringify([h.botones, h.opciones, h.pideOk && h.pideOk.opciones]);

  await prueba("caso real: con la orden de las 17:17, el «¿Lo desinstalas tú desde Setup o se autoriza…?» NO le llega a Humano", () => {
    const h = ver([Rz, ORDEN, parado("17:18:00")]);
    igual([h.estado === "humano", h.caja === "toca", h.pideOk, (h.opciones || []).length, !!h.botones], [false, false, null, 0, false], "te toca (motivo: " + h.motivo + ")");
    igual(/Setup|autoriza/i.test(botonesTxt(h)), false, "botones de «cómo»");
  });
  await prueba("caso real: escalado al coordinador (coord-salesforce) con el porqué y UNA línea en el log de escalados", () => {
    const h = ver([Rz, ORDEN, parado("17:18:00")]);
    igual(/^⏫ Claude parado en «Pepe · App, restablecer credenciales»: la guardia le bloquea el comando · escalado al coordinador \(coord-salesforce\) 17:20$/.test(h.motivo || ""), true, "motivo: " + h.motivo);
    igual(h.escalado && [h.escalado.ia, h.escalado.a, h.escalado.porque], ["Claude", "coord-salesforce", "la guardia le bloquea el comando"], "escalado " + JSON.stringify(h.escalado));
    ver([Rz, ORDEN, parado("17:18:00")], "17:30");
    const ls = fs.readFileSync(LOG, "utf8").split("\n").filter(Boolean);
    igual(ls.length, 1, "líneas del log: " + ls.join(" / "));
    igual(/\| escalado \| [\d.]+ \| coord-salesforce \| Claude parado en «Pepe · App, restablecer credenciales»: la guardia le bloquea el comando \(desde las 17:18\); no se le pregunta a Humano$/.test(ls[0] || ""), true, "línea: " + ls[0]);
  });
  await prueba("sin el sí de Humano, desinstalar SIGUE llegándole: una pregunta de sí o no, sin botones de «cómo»", () => {
    const h = ver([Rz, parado("17:18:00")]);
    igual([h.estado, h.caja, !!h.escalado], ["humano", "toca", false], "motivo: " + h.motivo);
    igual(h.pideOk && h.pideOk.pregunta, "¿Das el sí a desinstalar en PROD y QA? El cómo lo resuelve el coordinador.", "pregunta");
    igual([(h.pideOk.opciones || []).length, h.botones && h.botones.tipo, (h.botones && h.botones.botones || []).map((b) => b.etiqueta)], [0, "si-no", ["Sí, adelante", "No, espera"]], "botones");
    igual(/Setup|autoriza|guardia/i.test(botonesTxt(h)), false, "botones de «cómo»");
  });
  await prueba("su «ok» a esa pregunta es el sí: si Claude vuelve a pararse en el cómo, se escala y no le llega", () => {
    const h = ver([Rz, parado("17:18:00"), m("17:25:00", "Humano", "@Claude ok", { ofi: true }), parado("17:27:00")], "17:30");
    igual([h.caja === "toca", h.pideOk, h.escalado && h.escalado.a], [false, null, "coord-salesforce"], "motivo: " + h.motivo);
  });
  await prueba("un «no, espera» de Humano después de la orden la anula: vuelve a ser sí o no", () => {
    const h = ver([Rz, ORDEN, m("17:17:30", "Humano", "@Claude no, espera, primero QA", { ofi: true }), parado("17:18:00")]);
    igual([h.caja, /^¿Das el sí a desinstalar/.test((h.pideOk && h.pideOk.pregunta) || "")], ["toca", true], "motivo: " + h.motivo);
  });
  await prueba("borrar sin orden y dinero (aun con orden) le llegan como sí o no; una orden que no nombra PROD tampoco cubre", () => {
    const b = ver([Rz, parado("17:18:00", "¿Borro yo los 300 registros desde Setup o se autoriza el comando en la guardia?", "Los 300 registros de prueba siguen en PROD: la guardia bloquea el borrado.")]);
    igual([b.caja, b.pideOk && b.pideOk.pregunta, (b.pideOk && b.pideOk.opciones || []).length], ["toca", "¿Das el sí a borrar en PROD? El cómo lo resuelve el coordinador.", 0], "borrar");
    const d = ver([Rz, m("17:17:00", "Humano", "@Claude paga la licencia de la app en PROD"), parado("17:18:00", "¿Pago yo la licencia desde Setup o se autoriza el comando en la guardia?", "La licencia de la app en PROD: la guardia bloquea el pago.")]);
    igual([d.caja, /^¿Das el sí a hacerlo en PROD\? Hay dinero o terceros de por medio\./.test((d.pideOk && d.pideOk.pregunta) || "")], ["toca", true], "dinero: " + (d.pideOk && d.pideOk.pregunta));
    const q = ver([Rz, m("17:17:00", "Humano", "@Claude fuera PaqueteX en QA"), parado("17:18:00")]);
    igual(q.caja, "toca", "la orden solo nombra QA");
  });
  await prueba("lo que no es una IA parada no cambia: sin bloqueo, el «te toca» de método sigue como antes (con sus opciones)", () => {
    const h = ver([Rz, parado("17:18:00", "¿Lo hago yo desde Setup o lo haces tú?", "PaqueteX: lo veo listo para quitar en QA.")]);
    igual([h.caja, !!h.escalado, h.pideOk && h.pideOk.pregunta], ["toca", false, "¿Lo hago yo desde Setup o lo haces tú?"], "motivo: " + h.motivo);
  });
  await prueba("regla-ok.js: encargoParado (escala / siNo / nada)", () => {
    const t = "PaqueteX sigue instalado en QA y PROD: la guardia de sf bloquea «sf package uninstall».";
    igual(R.encargoParado({ texto: t, pregunta: Q, ordenes: [{ texto: ORDEN.texto }] }).escala, true, "con la orden");
    igual(R.encargoParado({ texto: t, pregunta: Q, ordenes: [] }).siNo, "¿Das el sí a desinstalar en PROD y QA? El cómo lo resuelve el coordinador.", "sin la orden");
    igual(R.encargoParado({ texto: "Ya está en QA.", pregunta: Q, ordenes: [] }).escala || !!R.encargoParado({ texto: "Ya está en QA.", pregunta: Q, ordenes: [] }).siNo, false, "no está parada");
  });
  fs.rmSync(DIR, { recursive: true, force: true });
};
