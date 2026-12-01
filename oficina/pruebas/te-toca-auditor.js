// te-toca-auditor.js - v801: el servidor no mete en «Te toca» lo que el auditor saca.
// El auditor de «Te toca» (herramientas/auditor-toca.js, cada 5 min) sacó de PROD temas que el servidor había metido:
//   (1) un plan B con «[lo hace: Claude — añadir la 5.ª condición…]» al que Claude contestó «nada» (b) encargo abierto a Claude);
//   (2) «restablecer credenciales» con «[lo hace: Claude — revocar tokens…]» y el siguiente paso de Claude en un entorno;
//   (3) «te ha escrito por Google Chat» que publicó la oficina con el nombre de Humano (d) lo publicó la oficina);
//   (4) los botones A/B de un encargo de IA parado (ya lo trató v795: aquí queda de guardia).
// Regla general, no por nombre: un encargo abierto a una IA, una pregunta de Humano sin respuesta o lo que publicó la oficina sola NO son
// «Te toca» de Humano. Si la IA del encargo ya dijo que no le queda nada, se escala al coordinador (como v772/v774), nunca a Humano.
// Comprobación: el propio auditor (audita) sobre lo que deja el servidor no saca nada. Datos inventados.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "toca-aud-"));
if (!process.env.OFICINA_ESCALADOS_LOG) process.env.OFICINA_ESCALADOS_LOG = path.join(DIR, "escalados.log");
const S = require("../server.js"), D = S.DUENOS;
const AUD = require("../../herramientas/auditor-toca.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v801: lo que el auditor saca de «Te toca» no lo mete el servidor (encargo abierto a una IA, publicado por la oficina)");
  const { m } = C;
  const AHORA = T("12:00:00"), MIN = 60e3;
  const conT = (ms) => ms.map((x) => ({ ...x, t: Math.round(+x.ts * 1000) }));
  const hilo = (titulo, msgs, o = {}) => { const ms = conT(msgs), u = ms[ms.length - 1];
    return { ts: ms[0].ts, titulo, estado: "espera_otro", espera: [], motivo: "", msgs: ms, git: [], ult: { quien: u.quien, t: u.t, texto: u.texto }, desde: u.t, ...o }; };
  const ctx = (o = {}) => ({ ahora: AHORA, guardianActivo: true, despertados: {}, humanoActivo: true, ...o });
  const fija = (h, deTi = [], o = {}) => { setAhora(AHORA); const a = { hilos: [h], deTi }; D.fijaDuenos(a, ctx(o)); return a; };
  const enToca = (a, h) => a.deTi.filter((d) => d.hilo === h.ts).map((d) => d.teToca || d.texto || "?");
  const auditor = (a) => AUD.audita(a).map((x) => `${x.titulo}: ${x.causas.join("; ")}`);

  // (1) Coo encarga a Claude; Claude, despertado, contesta que no le queda nada (la oficina lo anota en el motivo, sin mensaje en el hilo)
  const planB = () => hilo("Integración X · plan B", [
    m("11:00:00", "Coo", "*Hilo: Integración X · plan B*\n🎯 Objetivo: cerrar el plan B con el equipo de Integración X"),
    m("11:30:00", "Humano", "@Coo sí a las dos", { ofi: true }),
    m("11:31:00", "Coo", "Anotado tu sí a las dos. Claude añade la 5.ª condición a la chuleta. [lo hace: Claude — añadir la 5.ª condición al plan B]")],
    { motivo: "✔ Claude dice que lo suyo ya está hecho o no toca aún (11:40); no queda nada suyo pendiente" });
  await prueba("v801 (1) plan B: encargo abierto a Claude que ya dijo «nada» → fuera de «Te toca» y escalado al coordinador", () => {
    const h = planB(), a = fija(h);
    igual(enToca(a, h), [], "no está en «Te toca»");
    igual(auditor(a), [], "el auditor no saca nada");
    igual([h.dueno && h.dueno.tipo !== "humano", h.caja === "toca"], [true, false], "dueño " + JSON.stringify(h.dueno));
    igual(!!(h.escalado && h.escalado.ia === "Claude"), true, "escalado " + JSON.stringify(h.escalado));
    casa(h.motivo || "", /⏫ .*escalado al coordinador/, "motivo con el escalado");
  });

  // (2) Coo encarga a Claude un cambio en un entorno con el OK de Humano dado; Claude (solo lectura) dejó el siguiente paso
  const credenciales = () => hilo("Pepe · CRM, restablecer credenciales", [
    m("10:00:00", "Coo", "*Hilo: Pepe · CRM, restablecer credenciales*\n🎯 Objetivo: revocar los tokens del conector en QA y PROD"),
    m("10:20:00", "Humano", "@Coo ok, adelante en QA y PROD", { ofi: true }),
    m("10:36:00", "Coo", "@Claude sigue: el OK está dado. [lo hace: Claude — revocar los tokens y parar el job en QA y PROD]")],
    { estado: "espera_ia", espera: ["Claude"], motivo: "Claude revoca los tokens en QA y PROD" });
  await prueba("v801 (2) credenciales: encargo abierto a Claude en un entorno → fuera de «Te toca», le toca a Claude", () => {
    const h = credenciales(), a = fija(h, [], { despertados: { [D.claveDe(h)]: { fase: "paso", ruta: "pasos/credenciales.md", t: AHORA - 5 * MIN } } });
    igual(enToca(a, h), [], "no está en «Te toca»");
    igual(auditor(a), [], "el auditor no saca nada");
    igual([h.dueno && h.dueno.tipo !== "humano", h.caja === "toca"], [true, false], "dueño " + JSON.stringify(h.dueno));
  });

  // (3) la oficina abre el tema con la cuenta de Humano («Ana le ha escrito a Humano…»): nadie ha pedido nada a Humano
  const gchat = () => hilo("Ana · te ha escrito por Google Chat", [
    m("11:20:00", "Humano", "_Hilo: Ana · te ha escrito por Google Chat_\nAna le ha escrito a Humano por Google Chat: «¿me miras lo del informe?»", { ofi: true })],
    { estado: "humano", motivo: "Ana te ha escrito" });
  await prueba("v801 (3) Google Chat: lo publicó la oficina con el nombre de Humano → fuera de «Te toca»", () => {
    const h = gchat(), a = fija(h, [{ tipo: "hilo", hilo: h.ts, titulo: h.titulo, texto: "Ana te ha escrito", teToca: "Ana te ha escrito", opciones: [] }]);
    igual(enToca(a, h), [], "no está en «Te toca»");
    igual(auditor(a), [], "el auditor no saca nada");
    igual(h.caja === "toca", false, "caja " + h.caja);
  });

  // (4) guardia de v795: encargo de IA parado con botones A/B de «cómo» y el sí de Humano ya dado → escalado, nunca «Te toca»
  await prueba("v801 (4) botones A/B de un encargo parado (v795) → fuera de «Te toca», escalado; el auditor no saca nada", () => {
    const Rz = m("09:42:00", "Charla", "_Hilo: Luis · Conector, desinstalar paquete_\nOrigen: Chat · Luis · Salesforce PRODX\nHay que quitar el paquete del conector en PRODX.");
    const ORDEN = m("11:17:00", "Humano", "@Claude fuera el paquete del conector en QA y PRODX", { ofi: true });
    const par = m("11:18:00", "Claude", "El paquete sigue instalado en QA y PRODX: la guardia de sf bloquea «sf package uninstall» y no puedo seguir.\n1. Opción: lo desinstalas tú desde Setup.\n2. Opción: se autoriza el comando en la guardia. [te toca: ¿Lo desinstalas tú desde Setup o se autoriza el comando en la guardia?]");
    setAhora(AHORA);
    const L0 = { arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], desdeAqui: T("08:00"), sfAuto: { no: {} } };
    const a = S.analizar([{ ts: Rz.ts, msgs: [Rz, ORDEN, par] }], L0, null, null, []); D.fijaDuenos(a, ctx());
    const h = a.hilos[0];
    igual(enToca(a, h), [], "no está en «Te toca»");
    igual(auditor(a), [], "el auditor no saca nada");
    igual(!!h.escalado, true, "escalado " + JSON.stringify(h.escalado));
  });

  // v801b (la suite deshizo v801 por v591): lo RETENIDO esperando el OK de Humano sí es suyo, con el encargo abierto o no; y el auditor
  // de cada 5 min tampoco lo saca (si no, a los 5 min se iba igual). Con el OK de Humano ya dado antes del encargo, es de la IA.
  await prueba("v801b: lo retenido esperando tu OK (entorno sin OK dado, retención «es tuyo») no lo saca el auditor; con el OK dado, sí", () => {
    const enc = (o) => hilo("Piloto inventado en QA", [
      m("10:00:00", "Claude", "*Hilo: Piloto inventado en QA*"),
      ...(o.ok ? [m("10:20:00", "Humano", "@Coo ok, adelante en QA", { ofi: true })] : []),
      m("10:36:00", "Coo", "Va para Claude. [lo hace: Claude — piloto inventado en QA]")], { estado: "humano", ...o.h });
    const est = (h) => ({ hilos: [h], deTi: [{ tipo: "hilo", hilo: h.ts, titulo: h.titulo, texto: "x" }] });
    const entorno = { dueno: { tipo: "humano", entorno: true, causa: "toca un entorno y necesita tu OK" } };
    igual(auditor(est(enc({ h: entorno }))), [], "entorno sin OK: se queda");
    igual(auditor(est(enc({ h: { retenido: { motivo: "decide Humano: su OK", tuyo: true } } }))), [], "retención «es tuyo»: se queda");
    igual(auditor(est(enc({ ok: true, h: entorno }))), ["Piloto inventado en QA: b) encargo abierto a Claude"], "entorno con el OK ya dado: es de Claude");
    igual(auditor(est(enc({ h: { retenido: { motivo: "lo retiene el jefe", tuyo: false } } }))), ["Piloto inventado en QA: b) encargo abierto a Claude"], "retención sin «es tuyo»: no es suyo");
  });

  // lo que sí es de Humano no cambia: una IA le pide algo con [te toca] y nada abierto a una IA
  await prueba("v801: un [te toca] de verdad (sin encargo abierto) sigue en «Te toca»", () => {
    const h = hilo("Marta · informe de cierre", [
      m("10:00:00", "Coo", "*Hilo: Marta · informe de cierre*\n🎯 Objetivo: mandarle el informe"),
      m("11:00:00", "Coo", "Borrador listo. [te toca: ¿OK a enviar esto a Marta?]")], { estado: "humano", pideOk: { pregunta: "¿OK a enviar esto a Marta?" } });
    const a = fija(h, [{ tipo: "hilo", hilo: h.ts, titulo: h.titulo, texto: "¿OK a enviar esto a Marta?", teToca: "¿OK a enviar esto a Marta?", pideOk: h.pideOk, opciones: [{ l: "a", t: "OK" }] }]);
    igual(enToca(a, h).length, 1, "sigue en «Te toca»");
  });
};
