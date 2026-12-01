// titulo-largo.js - v734: la sala de un tema largo decía
// «Lucía Ferrer · permiso «Use Any API Auth» para el usuario de integración (desde el …» y «Nadie trabajando».
// 1) tituloHilo no corta a media frase dejando «(desde el …»: si lo que sobra es un paréntesis, el título acaba antes de él;
//    si no, corta en una palabra entera.
// 2) Fuera de horario, un tema de Humano que llega por deTi (estado «pausa», caja «toca») también queda aparcado
//    ({hasta:"08:30"}): la sala dice «Te toca a las 08:30» en vez de «Nadie trabajando». Lo carga correr.js.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const HL = require("../horario-laboral.js");
const M = (iso) => Date.parse(iso + "+01:00");
const MAR_0810 = M("2026-12-01T08:10:00");   // martes antes de abrir (8:30)
const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
function saca(nombre) { const i = HTML.indexOf("function " + nombre + "("); if (i < 0) throw new Error("no encuentro " + nombre); return HTML.slice(i, HTML.indexOf("\nfunction ", i + 10)); }
const ctx = vm.createContext({});
vm.runInContext(["var estadoOficina={coordinador:null}; var EST={};", saca("nombreVisible"), saca("estDe"), "this.estDe=estDe;"].join("\n"), ctx);
const LARGO = "Lucía Ferrer · permiso «Use Any API Auth» para el usuario de integración (desde el lunes por la tarde, lo pidió Pedro)";

module.exports = async ({ prueba, igual, casa }) => {
  const S = require("../server.js");
  await prueba("v734: un título largo con paréntesis final acaba antes del paréntesis, sin «(desde el …»", () => {
    const t = S.tituloHilo(LARGO);
    igual(t, "Lucía Ferrer · permiso «Use Any API Auth» para el usuario de integración", "título");
  });
  await prueba("v734: un título largo sin paréntesis se corta en palabra entera, con «…»", () => {
    const o = "Luis · correo del proveedor sobre MFA que caduca el día once y hay que avisar a todos los usuarios afectados hoy", t = S.tituloHilo(o);
    casa(t, /\S…$/, "acaba en …"); igual(t.length <= 90, true, "cabe en 90 (" + t.length + ")");
    const base = t.slice(0, -1); igual(o.startsWith(base) && o[base.length] === " ", true, "corta en palabra entera: " + t);
  });
  await prueba("v734: fuera de horario, un tema de Humano que viene por deTi queda aparcado y la sala dice «Te toca a las 08:30»", () => {
    const h = { ts: "12.1", titulo: "Lucía Ferrer · permiso", estado: "pausa", caja: "toca", motivo: "⚙️ Claude: pasar el metadata",
      dueno: { tipo: "humano", etiqueta: "Te toca revisarlo" }, ult: { t: MAR_0810 - 3600e3 } };
    const r = HL.aplica({ listo: true, hilos: [h], deTi: [{ hilo: "12.1", titulo: h.titulo, tipo: "hilo" }] }, MAR_0810, HL.POR_DEFECTO);
    const x = r.hilos[0];
    igual(!!x.aparcado, true, "aparcado"); igual(x.aparcado.hasta, "08:30", "hora de abrir");
    igual(ctx.estDe(x), "Te toca a las 08:30", "chip de la sala");
    igual(r.horarioLaboral.n, 1, "cuenta una vez en «esperan a hoy 8:30»");
  });
  await prueba("v734: lo que no es de Humano (espera a una IA) no se aparca aunque venga por deTi", () => {
    const h = { ts: "6.1", titulo: "Marta · BDXN-417", estado: "espera_ia", caja: "esperando", dueno: { tipo: "otro", quien: "el auditor" } };
    const r = HL.aplica({ listo: true, hilos: [h], deTi: [{ hilo: "6.1", titulo: h.titulo }] }, MAR_0810, HL.POR_DEFECTO);
    igual(!!r.hilos[0].aparcado, false, "sin aparcado");
  });
};
