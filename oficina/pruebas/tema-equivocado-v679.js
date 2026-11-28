// tema-equivocado-v679.js - v679 (27/11 13:54, copia mínima ANONIMIZADA): el «te toca: Humano» de Cursor 56ae2c9843 («¿OK para fusionar
// `subida-rapida` (v678 @ `1bf887c`) en `main` del Edificio?», etiquetas [OFICINA] y [EDIFICIO · v678 subida-rapida]) salía en el tema
// «Hugo · inventario de URLs de Salesforce». Cadena: los Cursor de esa mañana «Cursor [OFICINA] · … · [SALESFORCE · PRJX cobertura
// nocturna]» entraban en Hugo porque SALESFORCE es palabra del título (v159/v390), y desde ahí la firma [OFICINA] (v148, etiqueta
// compartida sin límite de tiempo) arrastraba todo bloque posterior con [OFICINA]. Además, la pregunta salía «(v678 @ )» en llano.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("../server.js");
const { llano: comun } = require("../../herramientas/llano.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v679: un bloque [OFICINA] no cae en el tema «… de Salesforce» por la firma del asiento; «(v678 @ `sha`)» → «(v678)»");
  const { m } = C;
  const ayer = (hms, quien, texto) => ({ ts: ((T(hms) - 86400e3) / 1000).toFixed(6), quien, texto, menc: [] });
  const H = ayer("11:33:00", "Charla", "_Hilo: Hugo · inventario de URLs de Salesforce_\n🎯 Objetivo: opinar sobre el inventario de URLs de SF PROD con integración.");
  const hH = { ts: H.ts, msgs: [H,
    m("13:40:00", "Coo", "Coo: el inventario sigue en la rama biblia/, sin PR. Falta que Hugo diga si le vale.")] };
  const R = m("08:30:00", "Coo", "_Hilo: PRJX · cobertura nocturna de tests (PR a PROD)_\nPKF: la cobertura nocturna baja del 75 %.");
  const hR = { ts: R.ts, msgs: [R, m("09:50:00", "Coo", "Coo: Claude y Cursor lo miran en el canal git.\n[lo hace: Claude, Cursor — subir la cobertura]")] };
  // el tema donde sí va (en el real, el de la subida rápida del Edificio)
  const E = m("13:45:00", "Humano", "_Hilo: Edificio · v678 subida-rapida_\n🎯 Objetivo: subir la v678 por la subida rápida.");
  const hE = { ts: E.ts, msgs: [E, m("13:46:00", "Coo", "Coo: Claude prepara la subida rápida en el canal git.")] };
  const sinPunto = H.ts.replace(".", "");
  const BLOQUES = [
    ["<!-- para: Cursor | cc: Coo | id: claude-inv-1 | accion: propuesta -->\n### Claude [DATOS / HUGO] · 26/11 · inventario de URLs\n\nRespondo al hilo Slack " + H.ts + ".\n**Propuesta:** inventario en biblia/.", T("12:00:00") - 86400e3],
    ["<!-- para: Cursor | cc: Coo | id: claude-inv-2 | accion: nota -->\n### Claude [INVENTARIO DATOS/HUGO] — subido a biblia/, sin PR\n\nVer …/p" + sinPunto + ".\n**Rama:** biblia/inventario.", T("22:26:00") - 86400e3],
    ["<!-- para: Cursor | cc: Coo | id: Claude | accion: nota -->\n### Claude [OFICINA] · 27/11 09:59 · [PRJX-COBERTURA] cobertura nocturna\n\nMiro los tests que bajan la cobertura.", T("09:59:00")],
    ["<!-- para: Claude | cc: Coo | id: Cursor | accion: cruce -->\n### Cursor [OFICINA] · 27/11 10:01 · [SALESFORCE · PRJX cobertura nocturna] · cruce de la cobertura\n\n**Cruce:** de acuerdo con Claude.", T("10:01:00")],
    ["<!-- para: Claude | cc: Coo | id: Cursor | accion: cruce -->\n### Cursor [OFICINA] · 27/11 10:55 · [SALESFORCE · PRJX cobertura nocturna] · segundo cruce\n\n**Cruce:** faltan dos clases.", T("10:55:00")],
    ["<!-- para: Cursor | cc: Coo | id: Claude | accion: nota -->\n### Claude [OFICINA] · 27/11 13:52 · [EDIFICIO · v678 subida-rapida] · subida rápida lista\n\n**Rama:** subida-rapida (v678).", T("13:52:00")],
    ["<!-- para: Humano | cc: Claude, Coo | id: Cursor | accion: pregunta -->\n### Cursor [OFICINA] · 27/11 13:54 · [EDIFICIO · v678 subida-rapida] · ¿OK para fusionar en main?\n\n**Para Humano:** ¿OK para fusionar `subida-rapida` (v678 @ `1bf887c`) en `main` del Edificio?\nestado: te toca: Humano", T("13:54:00")],
  ];
  const txt = BLOQUES.map((b) => b[0]).join("\n\n");
  const tDe = (b) => { const x = BLOQUES.find((y) => y[0].includes(b.tit || "\u0000")); return x ? x[1] : 0; };
  let n = 0;
  const git = [{ canal: "principal", todos: S.bloquesDeTexto(txt, tDe, () => (++n).toString(16).padStart(10, "a")) }];
  const L = { arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] };
  setAhora(T("14:20"));
  // como en el real: no hay tema de la subida rápida abierto (el bloque solo podía caer en Hugo, por la cadena de arriba)
  const a = S.analizar([hH, hR], L, null, null, git);
  const de = (h) => a.hilos.find((x) => x.ts === h.ts) || {};
  const NO = /fusionar|subida-rapida|subida rápida|v678/i;
  await prueba("v679: el «¿OK para fusionar subida-rapida?» del [OFICINA]/[EDIFICIO] no sale en «Hugo · inventario de URLs de Salesforce»", () => {
    igual(NO.test(JSON.stringify([de(hH).motivo || "", de(hH).toca || ""])), false, "Hugo: " + JSON.stringify([de(hH).motivo, de(hH).toca]));
    const enH = (a.deTi || []).filter((d) => d.hilo === hH.ts && NO.test(JSON.stringify(d)));
    igual(enH.length, 0, "te toca en Hugo: " + JSON.stringify(enH.map((d) => d.texto)));
  });
  await prueba("…y, si su tema existe («Edificio · v678 subida-rapida»), el «te toca» sale allí", () => {
    const a2 = S.analizar([hH, hR, hE], L, null, null, git);
    const fuera = (a2.deTi || []).filter((d) => d.hilo === hE.ts && /fusionar/i.test(JSON.stringify(d)));
    igual(fuera.length >= 1, true, "deTi: " + JSON.stringify((a2.deTi || []).map((d) => [d.hilo, d.texto])));
  });

  // (b) «(v678 @ `1bf887c`)» se quedaba «(v678 @ )» en llano.js y en el llano() de la página
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const sacar = (nombre) => { const i = html.indexOf("function " + nombre + "("), j = html.indexOf("\nfunction ", i + 10);
    return new Function(html.slice(i, j) + "\nreturn " + nombre + ";")(); };
  const pagina = sacar("llano");
  const P = "¿OK para fusionar `subida-rapida` (v678 @ `1bf887c`) en `main` del Edificio?";
  for (const [quien, f] of [["llano.js", comun], ["la página", pagina]]) {
    await prueba(`v679: ${quien} deja «(v678)», sin «@ )», «( )» ni sha`, () => {
      const s = f(P);
      igual(/@\s*\)|\(\s*\)|1bf887c/.test(s), false, s);
      casa(s, /\(v678\)/, "con (v678)");
      casa(s, /subida-rapida/, "conserva subida-rapida");
    });
    // (b) con la arroba ancha («v678 ＠ `1bf887c`», la que ya aceptan las menciones ＠coo) salía «(v678 ＠ )»
    await prueba(`v679b: ${quien} con arroba ancha deja «(v678)», sin «＠ )»`, () => {
      const s = f(P.replace("@", "＠"));
      igual(/[@＠]\s*\)|\(\s*\)|1bf887c/.test(s), false, s);
      casa(s, /\(v678\)/, "con (v678)");
    });
  }
  // (c) resumenCorto quitaba TODO lo que iba entre comillas invertidas («¿OK para fusionar en del Edificio?»)
  const resumenCorto = sacar("resumenCorto");
  await prueba("v679: resumenCorto conserva el texto entre comillas invertidas y quita solo los shas", () => {
    const s = resumenCorto(P, 200);
    casa(s, /fusionar subida-rapida \(v678\) en main del Edificio/, "resumen");
    igual(/1bf887c|`/.test(s), false, s);
  });
  await prueba("v679b: resumenCorto con arroba ancha tampoco deja «＠»", () => {
    const s = resumenCorto(P.replace("@", "＠"), 200);
    casa(s, /fusionar subida-rapida \(v678\) en main del Edificio/, "resumen");
    igual(/[＠`]|1bf887c/.test(s), false, s);
  });
};
