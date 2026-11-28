// horario-laboral.js - v635 (25/11, Humano: «mi horario es de 8:30 a 18, debería mantenerlo… trabajo real de trabajo al final hago
// montón de horas»; el final: L-J 8:30-18:00 y V 8:30-15:30, hora de Madrid). Fuera de su franja la oficina no le pide nada: ni
// «Te toca», ni campanita ni notificación, ni el «(N)» del título, ni tarjetas de OK; queda en cola y sale al abrir la franja
// siguiente. Solo se lo salta lo urgente de PROD. Reloj fijo: /api/estado (cuerpoEstado con «ahora») y el código de la página.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");
const S = require("../server.js");

// hora de Madrid en noviembre (UTC+1). 24/11/2026 = martes
const M = (iso) => Date.parse(iso + "+01:00");
const MAR_20 = M("2026-11-24T20:00:00"), MAR_09 = M("2026-11-24T09:00:00"), SAB_11 = M("2026-11-28T11:00:00");
const VIE_16 = M("2026-11-27T16:00:00"), VIE_10 = M("2026-11-27T10:00:00"), MIE_0829 = M("2026-11-25T08:29:00"), MIE_0830 = M("2026-11-25T08:30:00");

const hilo = (ts, titulo, texto, extra = {}) => ({ ts, titulo, estado: "humano", caja: "toca", motivo: "🙋 te toca: " + texto, teToca: texto, desde: MAR_09 - 3600e3,
  ult: { quien: "Coo", texto, t: MAR_09 - 3600e3 }, url: "https://x/" + ts, pideOk: { pregunta: texto, de: "Coo", t: MAR_09 - 3600e3 }, opciones: ["(A) OK"], ...extra });
const estadoCon = (...hs) => ({ listo: true, t: 1, hilos: hs.map((h) => JSON.parse(JSON.stringify(h))),
  deTi: hs.map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, quien: "Coo", texto: h.ult.texto, teToca: h.teToca, url: h.url, t: h.desde, opciones: h.opciones, pideOk: h.pideOk })),
  coordinacion: { equipo: true, piden: [] } });
const NORMAL = hilo("100.1", "PRJX · Jira", "¿OK a mover la PRJX-12 a QA?");
const URG = hilo("200.1", "PROD · pedidos", "Urgente: PROD caído, los pedidos no entran desde las 19:40. ¿Lanzo el rollback?");
const SEG = hilo("300.1", "Salesforce Security · usuario congelado en PROD", "¿Descongelo al usuario en PROD?", { pideOk: { pregunta: "¿Descongelo al usuario en PROD?", de: "Claude", seguridad: "Acción de seguridad en PROD", manual: { tipo: "seguridad" } } });

// lo que recibe la página a esa hora
const ver = (est, ahora) => { const c = S.cuerpoEstado(est, 7, "", zlib, ahora); return JSON.parse(c.buf.toString()); };

// el código de la página: revisaAvisos (título y campanita/notificación) y la línea discreta, sacados tal cual de index.html
const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
function funcion(nombre) {
  const i = HTML.indexOf(`function ${nombre}(`); if (i < 0) return "";
  let p = 0, k = HTML.indexOf("{", i); for (let j = k; j < HTML.length; j++) { if (HTML[j] === "{") p++; else if (HTML[j] === "}" && --p === 0) return HTML.slice(i, j + 1); }
  return "";
}
function pagina() {
  const avisados = [], doc = { title: "" };
  const ctx = { avisos: { on: true, previo: null }, avisar: (t) => avisados.push(t), document: doc, window: {}, navigator: {}, esc: (s) => String(s), console };
  vm.createContext(ctx);
  vm.runInContext(["const tituloV646={pend:0,nov:0,globo:null};", funcion("pintaTitulo"), funcion("revisaAvisos"), funcion("lineaHorario")].join("\n"), ctx);   // v646: el título lo pinta pintaTitulo (sin oficinaPWA = pestaña normal)
  return { ctx, avisados, doc };
}

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v635: fuera del horario de Humano (L-J 8:30-18:00, V 8:30-15:30, Madrid) no se le pide nada salvo lo urgente de PROD");
  const tocaYAvisa = (ahora, ...hs) => { const P = pagina(); P.ctx.revisaAvisos(ver(estadoCon(), ahora)); const j = ver(estadoCon(...hs), ahora); P.ctx.revisaAvisos(j); return { j, P }; };

  await prueba("v635 martes 20:00 con un te toca: no sale en «Te toca» ni suena ni está en el título; sí la línea discreta", () => {
    const { j, P } = tocaYAvisa(MAR_20, NORMAL);
    igual(j.deTi.length, 0, "deTi (Te toca)"); igual(j.hilos[0].estado !== "humano", true, "el tema no está en «te toca» (estado " + j.hilos[0].estado + ")");
    igual(j.hilos[0].caja !== "toca", true, "caja"); igual(P.avisados, [], "campanita/notificación"); igual(P.doc.title, "Oficina de las IAs", "título de la pestaña");
    igual([j.horarioLaboral && j.horarioLaboral.fuera, j.horarioLaboral && j.horarioLaboral.n], [true, 1], "en cola");
    const linea = P.ctx.lineaHorario ? P.ctx.lineaHorario(j.horarioLaboral, false) : "";
    casa(linea, /Fuera de tu horario: 1 cosa espera a mañana 8:30/, "línea discreta"); casa(linea, /data-hl-ver[^>]*>ver</, "«ver»");
    const abierta = P.ctx.lineaHorario(j.horarioLaboral, true); casa(abierta, /PRJX · Jira/, "«ver» enseña lo que espera");
  });
  await prueba("v635 martes 09:00: sí sale, suena y va en el título", () => {
    const { j, P } = tocaYAvisa(MAR_09, NORMAL);
    igual([j.deTi.length, j.hilos[0].estado, j.hilos[0].caja], [1, "humano", "toca"], "te toca"); igual(P.avisados.length, 1, "campanita");
    igual(P.doc.title, "(1) Oficina de las IAs", "título"); igual(j.horarioLaboral && j.horarioLaboral.fuera, false, "dentro");
    igual(P.ctx.lineaHorario ? P.ctx.lineaHorario(j.horarioLaboral, false) : "x", "", "sin línea en horario");
  });
  await prueba("v635 sábado 11:00: no sale (espera al lunes 8:30)", () => {
    const { j, P } = tocaYAvisa(SAB_11, NORMAL);
    igual([j.deTi.length, P.avisados.length, P.doc.title], [0, 0, "Oficina de las IAs"], "nada"); igual(j.horarioLaboral && j.horarioLaboral.abreTxt, "el lunes 8:30", "cuándo");
  });
  await prueba("v635 viernes 16:00 con un te toca: no sale (el viernes acaba a las 15:30)", () => {
    const { j, P } = tocaYAvisa(VIE_16, NORMAL);
    igual([j.deTi.length, P.avisados.length], [0, 0], "nada"); igual(j.horarioLaboral && j.horarioLaboral.abreTxt, "el lunes 8:30", "cuándo");
  });
  await prueba("v635 viernes 10:00: sí sale", () => { const { j, P } = tocaYAvisa(VIE_10, NORMAL); igual([j.deTi.length, P.avisados.length], [1, 1], "te toca"); });
  await prueba("v635 urgente de PROD a las 20:00 (y la seguridad en PROD de v618): sí sale y suena; lo normal sigue en cola", () => {
    const { j, P } = tocaYAvisa(MAR_20, NORMAL, URG, SEG);
    igual(j.deTi.map((d) => d.hilo).sort(), ["200.1", "300.1"], "Te toca"); igual(P.avisados.length, 2, "campanita");
    igual(j.hilos.map((h) => [h.ts, h.estado, h.urgenteProd || ""]), [["100.1", "pausa", ""], ["200.1", "humano", "prod-caido"], ["300.1", "humano", "seguridad-prod"]], "urgencia");
    igual(j.horarioLaboral && j.horarioLaboral.n, 1, "en cola");
  });
  await prueba("v635 a las 8:30 del laborable siguiente aparece lo encolado (y suena entonces); a las 8:29 aún no", () => {
    const P = pagina(); P.ctx.revisaAvisos(ver(estadoCon(NORMAL), MAR_20));
    const a = ver(estadoCon(NORMAL), MIE_0829); P.ctx.revisaAvisos(a); igual([a.deTi.length, P.avisados.length], [0, 0], "8:29");
    const b = ver(estadoCon(NORMAL), MIE_0830); P.ctx.revisaAvisos(b); igual([b.deTi.length, b.hilos[0].estado, P.avisados.length], [1, "humano", 1], "8:30");
  });
  await prueba("v635 «urgente» sin PROD, prioridad alta o la escucha caída no se saltan el horario; «Lo que te piden» también espera", () => {
    const e = estadoCon(hilo("400.1", "UAT", "Es urgente: revisar el flujo en UAT"), hilo("500.1", "Oficina", "⚠️ escucha caída desde las 19:00"));
    e.coordinacion.piden = [{ id: "a1", de: "coord-salesforce", t: 1, prioridad: "alta", texto: "Revisa el PR" }, { id: "a2", de: "coord-salesforce", t: 2, prioridad: "normal", texto: "URGENTE: producción caída en pedidos" }];
    const j = ver(e, MAR_20);
    igual([j.deTi.length, j.coordinacion.piden.map((p) => p.id), j.horarioLaboral && j.horarioLaboral.n], [0, ["a2"], 3], "cola");
  });
  await prueba("v635 el estado de la vuelta (guardián, vigía, IAs) no cambia: solo la copia que va a la página", () => {
    const e = estadoCon(NORMAL); ver(e, MAR_20); igual([e.hilos[0].estado, e.deTi.length, e.horarioLaboral], ["humano", 1, undefined], "estado original");
  });
  await prueba("v635 franja configurable por día: texto, JSON, config.local.json y apagada", () => {
    let HL; try { HL = require("../horario-laboral.js"); } catch (e) { throw new Error("falta oficina/horario-laboral.js"); }
    const c = HL.normaliza("L-J 09:00-17:00; V 08:00-14:00");
    igual([HL.estadoHorario(M("2026-11-24T08:45:00"), c).fuera, HL.estadoHorario(M("2026-11-27T14:30:00"), c).fuera, HL.estadoHorario(M("2026-11-27T08:15:00"), c).fuera], [true, true, false], "texto");
    const d = HL.leeConfig({ env: {}, dir: "/nada", leer: (f) => /config\.local/.test(f) ? JSON.stringify({ horarioLaboral: { lunes: "10:00-12:00", sabado: "10:00-11:00" } }) : "" });
    igual([HL.estadoHorario(SAB_11 - 30 * 60e3, d).fuera, HL.estadoHorario(MAR_09, d).fuera, HL.estadoHorario(MAR_09, d).abreTxt], [false, true, "el sábado 10:00"], "config.local.json");
    igual(HL.estadoHorario(MAR_20, HL.leeConfig({ env: { OFICINA_HORARIO: "no" } })).fuera, false, "apagada");
    igual(HL.estadoHorario(MAR_20, HL.leeConfig({ env: { EDIFICIO_CONFIG: "ninguno" } })).abreTxt, "mañana 8:30", "por defecto");
  });
};
