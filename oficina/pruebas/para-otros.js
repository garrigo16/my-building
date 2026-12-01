// para-otros.js - v799: Claude escribió en el hilo de Humano «Te toca (Persona1 y Persona2, no tú): … Con eso comprobamos el candado de
// Coo/Grok. Texto para pasarles si quieres: "…"», sin etiqueta. La cabecera seguía con el OK viejo («¿OK a enviar esto a Persona1?») y
// el texto tenía jerga. Ahora: sí/no «¿OK a enviar esto a Persona1 y Persona2?» con el texto para ellos de borrador, sin jerga.
// (v810 P3: en un tema de la propia Oficina ya no es de Humano, queda «Esperando a…»: lo prueba toca-reglas-0112.js; aquí, un tema de cliente)
"use strict";
const S = require("../server.js"), J = require("../../herramientas/jerga.js");

module.exports = async ({ prueba, igual, T, setAhora }) => {
  console.log("v799 #28: «Te toca (X, no tú)» de una IA → sí/no «¿OK a enviar esto a X?» con borrador y sin jerga");
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  const CITA = "¿Me pegas lo que te sale con git log -1 --oneline y con node herramientas/salud.js en tu Oficina? Es para comprobar que tienes la última versión.";
  await prueba("tema de cliente: la pregunta es la de Persona1 y Persona2, de sí/no, con su texto de borrador y sin jerga", () => {
    const r = mt(T("08:00:00"), "Coo", "*Hilo: Marta · valor del tipo de registro en QA*\n🎯 Objetivo: Dejar el valor del tipo de registro como lo pidió Marta");
    const a1 = mt(T("09:00:00"), "Claude", "Se cerró sin avisar a Persona1. Propuesta de mensaje (sale desde tu cuenta, solo con tu OK):\n> Persona1, ya he aplicado casi todo.\n[te toca: ¿OK a enviar esto a Persona1?]");
    const a2 = mt(T("09:30:00"), "Claude", "Te toca (Persona1 y Persona2, no tú): para dar por buena su copia nueva de la Oficina falta que cada uno pegue aquí lo que sale de git log -1 --oneline y de node herramientas/salud.js en su copia. Con eso comprobamos el candado de Coo/Grok. Texto para pasarles si quieres: \"" + CITA + "\"");
    setAhora(T("10:00:00"));
    const a = S.analizar([{ ts: r.ts, msgs: [r, a1, a2] }], L0(), null, null, []), h = a.hilos[0], p = h.pideOk || (h.colaSol || {}).pideOk || {};
    igual(p.pregunta, "¿OK a enviar esto a Persona1 y Persona2?", "pregunta (" + h.estado + ": " + h.motivo + ")");
    igual(p.borrador, CITA, "borrador");
    igual(J.jerga(p.pregunta + " " + h.motivo), [], "sin jerga en lo que ve Humano");
    igual((p.opciones || []).length, 0, "sí/no, sin opciones A/B");
  });
};
