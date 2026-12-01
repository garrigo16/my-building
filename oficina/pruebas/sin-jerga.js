// sin-jerga.js - v782 (copia de un compañero): la oficina le dijo a un compañero «la PR a PROD aún no está abierta porque al Claude de
// la oficina le denegaron el permiso para lanzar el script. Se lo paso a un Claude que lo tenga y te dejo aquí el enlace.» y la respuesta:
// «WTF? … no entiendo qué me dice la oficina». Comprueba: herramientas/jerga.js detecta ese texto y no un aviso claro; anota la jerga
// en escalados.log sin bloquear; responder-slack.sh lo pasa antes de publicar; la regla está en atender-slack.sh y en la pauta.
// Uso: OFICINA_PRUEBAS_FICHEROS=sin-jerga.js node oficina/pruebas/correr.js
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const REAL = "la PR a PROD aún no está abierta porque al Claude de la oficina le denegaron el permiso para lanzar el script. Se lo paso a un Claude que lo tenga y te dejo aquí el enlace.";
const CLARO = "Abro la PR a PROD en 5 min y te dejo aquí el enlace.";
module.exports = async ({ prueba, igual }) => {
  const J = () => require(path.join(HERR, "jerga.js"));
  await prueba("v782 sin-jerga: el texto real que recibió el compañero se detecta como jerga", () => {
    const h = J().jerga(REAL);
    for (const x of ["Claude de la oficina", "permiso denegado", "se lo paso a un Claude"]) if (!h.includes(x)) throw new Error(`falta «${x}» en ${JSON.stringify(h)}`);
  });
  await prueba("v782 sin-jerga: «Abro la PR a PROD en 5 min y te dejo aquí el enlace.» está limpio", () => igual(J().jerga(CLARO), [], "jerga"));
  await prueba("v782 sin-jerga: la lista cubre subagente, guardia, turno, webhook y canal git; no mira código ni [lo hace: …]", () => {
    igual(J().jerga("Lo miro con un subagente; la guardia lo cortó en este turno; el webhook falla; lo dejo en el canal git"),
      ["subagente", "guardia", "turno", "webhook", "canal git"], "lista");
    igual(J().jerga("Listo, ya está en QA. [lo hace: Claude — lanzar el script en el siguiente turno] `webhook.js`"), [], "etiqueta y código");
  });
  await prueba("v782 sin-jerga: anota «jerga: …» en escalados.log y no bloquea (CLI sale con 0)", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "jerga-")), log = path.join(d, "escalados.log"), f = path.join(d, "r.txt");
    const antes = process.env.OFICINA_ESCALADOS_LOG; process.env.OFICINA_ESCALADOS_LOG = log;
    try {
      fs.writeFileSync(f, REAL);
      const r = require("child_process").spawnSync(process.execPath, [path.join(HERR, "jerga.js"), "--anota", f, "slack C1 1.2"], { windowsHide: true, env: process.env, encoding: "utf8" });
      igual(r.status, 0, "código de salida");
      const l = fs.readFileSync(log, "utf8");
      if (!/\| jerga: Claude de la oficina, permiso denegado, se lo paso a un Claude \| slack C1 1\.2 \|/.test(l)) throw new Error("línea: " + l);
      fs.writeFileSync(f, CLARO); J().anota(CLARO, "x");
      igual(fs.readFileSync(log, "utf8").split("\n").filter(Boolean).length, 1, "el texto claro no se anota");
    } finally { if (antes === undefined) delete process.env.OFICINA_ESCALADOS_LOG; else process.env.OFICINA_ESCALADOS_LOG = antes; fs.rmSync(d, { recursive: true, force: true }); }
  });
  await prueba("v782 sin-jerga: responder-slack.sh pasa el texto por jerga.js --anota antes de publicar, sin cortar", () => {
    const t = fs.readFileSync(path.join(HERR, "responder-slack.sh"), "utf8");
    const i = t.indexOf("jerga.js\" --anota \"$TXT\""), j = t.indexOf("METODO=chat.postMessage");
    if (i < 0 || j < 0 || i > j) throw new Error("no está enganchado antes de chat.postMessage");
    if (!/jerga\.js" --anota[^\n]*\|\| true/.test(t)) throw new Error("debe acabar en «|| true» (no bloquea)");
  });
  await prueba("v782 sin-jerga: la regla está en atender-slack.sh (7g) y en la pauta (punto 13)", () => {
    const a = fs.readFileSync(path.join(HERR, "atender-slack.sh"), "utf8"), p = fs.readFileSync(path.join(HERR, "formato-para-humano.txt"), "utf8");
    if (!/^7g\. SIN JERGA PARA LAS PERSONAS/m.test(a)) throw new Error("falta 7g en atender-slack.sh");
    if (!/^11\. SIN JERGA PARA LAS PERSONAS/m.test(p)) throw new Error("falta el punto 11 en formato-para-humano.txt");
    for (const x of ["Claude de la oficina", "permiso denegado", "subagente", "canal git", "no se le pregunta"]) if (!p.includes(x)) throw new Error("pauta sin " + x);
  });
};
