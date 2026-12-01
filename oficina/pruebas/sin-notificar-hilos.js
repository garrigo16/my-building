// sin-notificar-hilos.js - v776: a Humano le llegaban a «Actividad» las respuestas de Claude y Coo en hilos de
// #canal-humano sin «Te toca». Causa: los padres «_Hilo: …_» los publicaba con SU cuenta
// (UHUMANO0001, sin bot_id) la app ACONECTOR01 (conector Slack de Coo) y Slack le suscribe al hilo. Comprueba con ts de ejemplo:
//   1) el auditor detecta esos padres (y no lo que Humano escribe a mano, ni lo de su página AOFICINA001, ni los temas del bot);
//   2) la pauta común y el brief de Coo dicen que los temas solo los abre crear-tema.js y que nadie publica con la cuenta de Humano.
// Sin Slack, sin red. Uso: node oficina/pruebas/sin-notificar-hilos.js
"use strict";
const fs = require("fs"), path = require("path");
const HERR = path.join(__dirname, "..", "..", "herramientas");
let ok = 0, mal = 0;
const caso = (n, f) => { try { f(); ok++; console.log("ok  " + n); } catch (e) { mal++; console.log("MAL " + n + ": " + e.message); } };
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(JSON.stringify(a) + " != " + JSON.stringify(b)); };
const J = "UHUMANO0001", APP = "ACONECTOR01";
const padre = (ts, t) => ({ ts, user: J, app_id: APP, text: `_Hilo: ${t}_\n🎯 Objetivo: …` });
const REALES = [padre("1700000000.000011", "Persona1 · DocGen, restablecer credenciales"), padre("1700000000.000012", "BDXN-417"),
  padre("1700000000.000013", "Persona2 · texto final"), padre("1700000000.000014", "Certificados"), padre("1700000000.000015", "Persona3"),
  padre("1700000000.000016", "Persona4"), padre("1700000000.000017", "Marta")];
const OTROS = [
  { ts: "1700000000.000018", thread_ts: "1700000000.000011", user: "UCLAUDE0001", bot_id: "BCLAUDE0001", app_id: "ACLAUDE0001", text: "Listo para desinstalar DocGen" },
  { ts: "1700000000.000019", thread_ts: "1700000000.000013", user: "UCOO0000001", bot_id: "BCOO0000001", app_id: "ACOO0000001", text: "Texto final para Persona2" },
  { ts: "1700000100.000001", user: J, text: "_Hilo: lo escribo yo a mano_" },                       // Humano a mano: sin app_id
  { ts: "1700000100.000002", user: J, app_id: "AOFICINA001", text: "*Hilo: desde mi oficina*" },   // botón «Abrir tema» de su página
  { ts: "1700000100.000003", user: "UCLAUDE0001", bot_id: "BCLAUDE0001", text: "*Hilo: tema de IA*\n🤖 Tema abierto por Claude" },
  { ts: "1700000100.000004", thread_ts: "1700000000.000011", user: J, app_id: APP, text: "Coo: _Anotado…_" }];   // respuesta, no padre
caso("el auditor detecta los 7 padres reales con la cuenta de Humano y nada más", () => {
  const AUD = require(path.join(HERR, "auditor-toca.js"));
  if (typeof AUD.padresComoHumano !== "function") throw new Error("auditor-toca.js no exporta padresComoHumano");
  const r = AUD.padresComoHumano([...REALES, ...OTROS]);
  igual(r.map((x) => x.ts), REALES.map((x) => x.ts));
  igual(r[0].titulo, "Persona1 · DocGen, restablecer credenciales");
  if (!/crear-tema/.test(r[0].causa)) throw new Error("la causa no dice cómo abrirlo");
});
caso("la pauta común: temas solo con crear-tema.js, nunca con la cuenta de Humano, mención solo en «Te toca»", () => {
  const t = fs.readFileSync(path.join(HERR, "formato-para-humano.txt"), "utf8");
  for (const re of [/TEMAS Y CUENTA DE HUMANO/, /SOLO la oficina o Claude con herramientas\/crear-tema\.js/, /NUNCA publiques en Slack con la cuenta de Humano/, /salvo en «\[te toca/])
    if (!re.test(t)) throw new Error("falta " + re);
});
caso("el brief de Coo (avisar-coo.sh) lleva la regla de temas", () => {
  const t = fs.readFileSync(path.join(HERR, "avisar-coo.sh"), "utf8");
  if (!/temas: "Nunca publiques en Slack con la cuenta de Humano/.test(t) || !/crear-tema\.js/.test(t)) throw new Error("falta el campo temas");
});
console.log(`\n${ok} ok, ${mal} mal`);
process.exit(mal ? 1 : 0);
