// sala-clara.js - v774: la sala decía «Fuera de «Te toca»» sin explicar nada. Caso con alias:
// «Persona1 · DocGen, restablecer credenciales»: el auditor lo había sacado de «Te toca» por un encargo abierto a Claude y la sala enseñaba el
// chip «Fuera de «Te toca»» en NARANJA (el hilo seguía en «🙋 te esperan» por «⚠ comprobación sin llegar: falta Cursor»). Ahora: el chip
// dice el estado real («Esperando a Claude», «En marcha: X», «Nada que hacer») en gris, y una comprobación de una IA que no llega no
// cuenta para Humano: se escala al coordinador (v772). Sin Slack ni red; la página, por su fuente.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("../server.js"), D = S.DUENOS;
const MIN = 60e3, T0 = Date.UTC(2026, 11, 1, 15, 30, 0);   // 16:30 Madrid
const at = (hhmm) => { const [h, mi] = hhmm.split(":").map(Number); return T0 + ((h - 16) * 60 + mi - 30) * MIN; };
const m = (hhmm, quien, texto, o = {}) => ({ quien, t: at(hhmm), texto, ...o });
const TS = "1796028128.994569", TIT = "Persona1 · DocGen, restablecer credenciales";

module.exports = async ({ prueba, igual }) => {
  console.log("v774: la sala dice el estado real (sin «Fuera de «Te toca»» ni naranja) y «te esperan» solo cuenta lo de Humano");
  const hilo = (ms, o = {}) => { const u = ms[ms.length - 1]; return { ts: TS, titulo: TIT, estado: "humano", espera: [], motivo: "", msgs: ms, git: [], ult: { quien: u.quien, t: u.t, texto: u.texto }, desde: u.t, sf: { por: ["«salesforce»"], modo: "decide" }, ...o }; };
  const ctx = (hhmm, o = {}) => ({ ahora: at(hhmm), guardianActivo: true, despertados: {}, humanoActivo: true, ...o });

  await prueba("el auditor lo sacó de «Te toca» por un encargo abierto a Claude: el chip dice «Esperando a Claude», no «Fuera de «Te toca»»", () => {
    const ms = [m("16:30", "Humano", "@Claude revoca los tokens de DocGen", { ofi: true }), m("16:36", "Coo", "Claude sigue con PRODORG. [lo hace: Claude — revocar tokens y parar el job]")];
    const a = { hilos: [hilo(ms)], deTi: [{ tipo: "hilo", hilo: TS, titulo: TIT, texto: "algo" }] };
    D.fijaDuenos(a, ctx("17:30", { fuera: { [TS]: { ultT: at("23:00"), causa: "b) encargo abierto a Claude" } } }));
    const d = a.hilos[0].dueno || {};
    igual(/Fuera de/.test(JSON.stringify(d)), false, "sin «Fuera de»: " + JSON.stringify(d));
    igual([d.etiqueta, d.fuera], ["Esperando a Claude", true], "etiqueta");
    igual(a.deTi.length, 0, "no cuenta en «te esperan»");
  });
  // v786: /api/estado decía «No te toca: b) encargo
  // abierto a Claude» y el chip «Nada que hacer». El auditor lo sacó cuando el encargo estaba abierto; luego Claude contestó y la regla de
  // ahora ya no ve el encargo, pero la causa sigue: con un encargo vivo la sala no dice «Nada que hacer»
  await prueba("v786: causa b) del auditor (encargo abierto a Claude) sin otra señal: «Esperando a Claude», con latido «En marcha: Claude»", () => {
    const TS2 = "1700000000.000071", TIT2 = "Persona1 · BDXN-417 puede pisar su fix de la PR #4321";
    const ms = [m("16:30", "Claude", "La #4321 ya está en QA. ¿OK a Claude para seguir?"),
      m("17:14", "Humano", "@Claude sigue con este tema: te habías quedado parado.", { ofi: true }),
      m("17:15", "Claude", "¿Doy el OK a rebasar BDXN-417 sobre QA y abrir su PR a QA con la exención de Tienda?"),
      m("17:20", "Cursor", "Cursor (vía API): Tienda Sur es 1700 (OL); con eso ya se puede adaptar BDXN-417."),
      m("17:40", "Claude", "BDXN-417 alineada con el fix de Persona1 (#4321). PR a QA actualizada, sin aprobar.")];
    const fu = { fuera: { [TS2]: { ultT: at("23:00"), causa: "b) encargo abierto a Claude" } } };
    const uno = (o = {}) => { const a = { hilos: [hilo(ms, { ts: TS2, titulo: TIT2, ult: { quien: "Claude", t: at("16:30"), texto: ms[0].texto }, ...o })], deTi: [] }; D.fijaDuenos(a, ctx("18:10", fu)); return a.hilos[0].dueno || {}; };
    const d = uno();
    igual([d.fuera, d.texto], [true, "No te toca: b) encargo abierto a Claude"], "lo sacó el auditor por la causa b)");
    igual(d.etiqueta, "Esperando a Claude", "sin latido: " + JSON.stringify(d));
    igual(uno({ latido: { quien: "Claude", que: "rebase de BDXN-417", t: at("18:00") } }).etiqueta, "En marcha: Claude", "con latido");
    const a3 = { hilos: [hilo(ms, { ts: TS2, titulo: TIT2, ult: { quien: "Claude", t: at("16:30"), texto: "x" } })], deTi: [] };
    D.fijaDuenos(a3, ctx("18:10", { fuera: { [TS2]: { ultT: at("23:00"), causa: "b) encargo abierto a Cursor; c) la última pregunta de Humano no tiene respuesta" } } }));
    igual(a3.hilos[0].dueno.etiqueta, "Esperando a Cursor", "varias causas");
  });
  await prueba("una comprobación de las IAs que no llega NO cuenta en «🙋 te esperan»: se escala al coordinador", () => {
    const ms = [m("16:30", "Humano", "@Coo @Claude @Cursor ¿revocamos los tokens de DocGen en PRODORG?", { ofi: true }),
      m("16:36", "Humano", "🤖 Oficina: Claude y Cursor están en ello, respuesta conjunta hacia las 16:56 [lo hace: Coo — juntar la respuesta]", { ofi: true }),
      m("16:38", "Coo", "Les paso a Claude y Cursor que comprueben los tokens.\n[lo hace: Claude y Cursor — comprobar]"),
      m("16:48", "Coo", "Propuesta: revocar los 45 tokens en PRODORG.\n[te toca: ¿OK a revocar los tokens de DocGen en PRODORG?]")];
    const a = { hilos: [hilo(ms)], deTi: [{ tipo: "hilo", hilo: TS, titulo: TIT, pideOk: { pregunta: "¿OK a revocar?" }, opciones: [{ l: "a", t: "OK" }] }] };
    D.fijaDuenos(a, ctx("17:30"));
    const h = a.hilos[0];
    igual(a.deTi.length, 0, "fuera de «te esperan»: " + JSON.stringify(a.deTi));
    igual([h.caja, /^⏫ La comprobación de (Claude y Cursor|Cursor y Claude) no ha llegado \(era para las 16:56\) · escalado al coordinador \(coord-salesforce\) \d\d:\d\d$/.test(h.cajaPor || "")], ["esperando", true], "caja: " + h.cajaPor);
    igual(/^Esperando a /.test((h.dueno && h.dueno.etiqueta) || ""), true, "chip: " + (h.dueno && h.dueno.etiqueta));
  });
  await prueba("en la página (refugio-vivo.js): «Esperando a…», «En marcha: …» y «Nada que hacer» no son naranja", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
    const def = src.match(/const tonoChip=\(c,toca\)=>[^\n]*?;   \/\/ v732/); if (!def) throw new Error("no encuentro tonoChip");
    const tonoChip = new Function(def[0].replace(/^const tonoChip=/, "return ").replace(/;   \/\/ v732$/, ""))();
    igual(tonoChip("Esperando a Claude", false), " espera", "esperando");
    igual([tonoChip("En marcha: Claude", false), tonoChip("Nada que hacer", false)], ["", ""], "en marcha / nada");
  });
  await prueba("ya no queda la etiqueta «Fuera de «Te toca»» en el servidor ni en la página", () => {
    for (const f of ["server.js", "public/index.html", "public/refugio-vivo.js"]) igual(/"Fuera de «Te toca»"/.test(fs.readFileSync(path.join(__dirname, "..", f), "utf8")), false, f);
  });
};
