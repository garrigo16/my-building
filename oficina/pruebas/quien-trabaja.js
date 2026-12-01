// quien-trabaja.js - v723 (Humano, A: «cuando las IAs hablan entre ellas no sale quién trabaja»): una IA encargada por otra IA en
// el hilo trabaja hasta que contesta o caduca (10 min); el estado lleva trabajandoAhora (menú «Trabajando») de la misma fuente.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v723: quién trabaja de verdad, también en charlas IA↔IA");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const R = m("09:00:00", "Humano", "🎯 Objetivo: preparar la respuesta a Marta");
  const ver = (msgs, hhmm) => { setAhora(T(hhmm)); return S.analizar([{ ts: R.ts, msgs: [R, ...msgs] }], L0(), null, null, []); };
  const encargoCoo = m("10:00:00", "Coo", "@Charla pregúntale a Marta por su DM si ya puede [lo hace: Charla]");

  await prueba("v723: Coo encarga a Charla → Charla trabaja en ese hilo y sale en trabajandoAhora", () => {
    const r = ver([encargoCoo], "10:05"), h = r.hilos[0];
    igual(h.trabajan.map((x) => x.ia).includes("Charla"), true, "Charla trabaja");
    igual((r.trabajandoAhora || []).includes("Charla"), true, "trabajandoAhora la lleva");
  });

  await prueba("v723: Charla contesta con [hecho] o pasan 10 min → ya no trabaja", () => {
    let r = ver([encargoCoo, m("10:06:00", "Charla", "💬 Charla: enviado a Marta [hecho]")], "10:07");
    igual(r.hilos[0].trabajan.map((x) => x.ia).filter((x) => x === "Charla" || x === "Coo"), [], "tras su [hecho], nadie");
    r = ver([encargoCoo], "10:11");
    igual(r.hilos[0].trabajan.map((x) => x.ia).includes("Charla"), false, "a los 11 min, caducado");
    igual((r.trabajandoAhora || []).includes("Charla"), false, "y fuera de trabajandoAhora");
  });

  await prueba("v723: Claude encarga a Gus → Gus trabaja; quienTrabaja directo", () => {
    const enc = m("10:00:00", "Claude", "Gus, mándale el correo a Lourdes con el resumen [lo hace: Gus]");
    const r = ver([enc], "10:04");
    igual(r.hilos[0].trabajan.map((x) => x.ia).includes("Gus"), true, "Gus trabaja");
    igual(S.quienTrabaja({ ts: R.ts, msgs: [R, enc] }, { ahora: T("10:20") }), [], "a los 20 min, nadie");
  });

  await prueba("v723: Coo nombra a Claude pero Claude está en cola (sin proceso) → no trabaja (Claude/Cursor solo por proceso)", () => {
    const enc = m("10:00:00", "Coo", "@Claude revisa el flujo de Marta cuando puedas [lo hace: Claude — revisar flujo]");
    const r = ver([enc], "10:05");
    igual(r.hilos[0].trabajan.map((x) => x.ia).includes("Claude"), false, "Claude no trabaja por texto");
    igual((r.trabajandoAhora || []).includes("Claude"), false, "ni sale en trabajandoAhora");
    igual(S.quienTrabaja({ ts: R.ts, msgs: [R, enc] }, { ahora: T("10:02") }).map((x) => x.ia), [], "quienTrabaja no lo inventa");
  });

  // Vista (refugio-vivo.js lectura()), cargada como tests/refugio-final.js: Humano, «sala sin nadie trabajando = apagada»
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
  const ini = src.indexOf("const nombre="), fin = src.indexOf("/* ---------- geometría");
  const win = { __temas: [] };
  const mod = new Function("window", "estDe", "EQUIPO", src.slice(ini, fin) + "\nreturn {lectura};")(win, () => "", ["Claude", "Cursor", "Charla", "Gus"]);
  const salas = [{ id: "comedor", kind: "comedor" }, { id: "t:v1", kind: "tema", abrir: "v1" }];
  const vista = (trabajan, extra) => {
    win.__temas = [{ ts: "v1", titulo: "Marta · BDXN-417", proyecto: "Salesforce", estado: "espera_ia", vivos: 1, hilos: ["v1"] }];
    const J = Object.assign({ t: Date.now(), deTi: [], monis: [], hilos: [{ ts: "v1", titulo: "Marta · BDXN-417", estado: "espera_ia", trabajan }] }, extra || {});
    return mod.lectura(J, salas);
  };

  await prueba("v723 vista: sala con hilos vivos y nadie en trabajan → apagada", () => {
    igual(vista([])["t:v1"].vis, "apagada", "sin trabajan, apagada");
  });

  await prueba("v723 vista: sala con trabajan [Claude] → encendida (no apagada ni cerrada)", () => {
    const v = vista([{ ia: "Claude" }])["t:v1"].vis;
    igual(v !== "apagada" && v !== "cerrado", true, "encendida (vis=" + v + ")");
  });

  await prueba("v723 vista: el Comedor no lista como libre a quien está en trabajandoAhora", () => {
    const L = vista([], { trabajandoAhora: ["Charla"], monis: [{ ia: "Charla", estado: "libre" }] });
    igual(L.comedor.gente.map((p) => p.ia).includes("Charla"), false, "Charla no está libre");
    igual(/Charla/.test(L.comedor.chip || ""), false, "ni sale en el chip");
  });
};
