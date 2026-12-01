// guardia-cierres.js - v765: un [hecho] solo cierra el tema si
// es de una IA del tema (Coo/Claude/Cursor/Grok/Charla/Gus) o de Humano. El de un bot, un coordinador o alguien desconocido no cierra
// (el tema sigue abierto) y deja una línea en el log de cierres bloqueados (OFICINA_CIERRES_LOG), una sola vez por mensaje.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const LOG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cierres-")), "cierres-bloqueados.log");
process.env.OFICINA_CIERRES_LOG = LOG;
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v765: guardia de cierres");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const log = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8") : "");
  const ver = (quien, hh, ahora = "09:15:00") => {
    const r = m("09:00:00", "Humano", "🎯 Objetivo: contestar a Persona1 por el envío");
    const h = { ts: r.ts, msgs: [r, m("09:05:00", "Coo", "Coo: lo preparo [lo hace: Coo — mandar el envío]"), m(hh, quien, `${quien}: terminado, nada más que hacer. [hecho]`)] };
    setAhora(T(ahora)); return S.analizar([h], L0(), null, null, []).hilos[0];
  };
  const cierra = (h) => h.estado === "cerrado";

  await prueba("v765: [hecho] de un bot (la oficina), un coordinador o un desconocido NO cierra y deja log", () => {
    for (const [q, hh] of [["Oficina", "09:10:00"], ["COORDINADOR JEFE", "09:11:00"], ["Persona9", "09:12:00"]]) {
      const h = ver(q, hh);
      igual(cierra(h), false, q + " no cierra (estado " + h.estado + " " + h.motivo + ")");
      igual(h.cerradoPor, undefined, q + " sin cerradoPor");
      igual(log().includes("| cierre bloqueado | " + h.ts + " | " + q + " (msg "), true, "log de " + q);
    }
    igual(log().trim().split("\n").length, 3, "una línea por mensaje");
    ver("Persona9", "09:12:00"); igual(log().trim().split("\n").length, 3, "sin repetir el mismo mensaje");
  });

  await prueba("v765: [hecho] de una IA del tema cierra y trae cerradoPor", () => {
    for (const q of ["Coo", "Claude", "Cursor", "Grok", "Charla", "Gus"]) {
      const h = ver(q, "09:20:00", "09:25:00");
      igual(cierra(h), true, q + " cierra (estado " + h.estado + ")");
      igual(h.cerradoPor, q, "cerradoPor " + q);
    }
    igual(log().trim().split("\n").length, 3, "no deja log al cerrar bien");
  });
};
