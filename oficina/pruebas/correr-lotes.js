// correr-lotes.js - p1: herramientas/correr-lotes.js (los tests de zona de sube.sh en varios procesos a la vez). Lo carga correr.js.
// 1) el reparto en paralelo da lo mismo que en serie (con ficheros de verdad); 2) con un correr.js de mentira (LOTES_CORRER): un fallo
// en un lote es rojo aunque el resto pase, y el reintento único solo salva lo que pasa al repetir (y lo dice en la última línea).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFile } = require("child_process");
const LOTES = path.join(__dirname, "..", "..", "herramientas", "correr-lotes.js");
const RAIZ = path.join(__dirname, "..", "..");

// un correr.js de mentira: por cada fichero de OFICINA_PRUEBAS_FICHEROS, lo que diga su nombre
const FALSO = `"use strict"; const fs = require("fs"), path = require("path");
let ok = 0, mal = 0;
for (const f of process.env.OFICINA_PRUEBAS_FICHEROS.split(",")) {
  const marca = path.join(__dirname, f + ".visto"), visto = fs.existsSync(marca); fs.writeFileSync(marca, "x");
  if (f.startsWith("malo") || (f.startsWith("inestable") && !visto)) { mal++; console.log("  ✘ " + f + " falla"); }
  else { ok++; console.log("  ✔ " + f + " bien"); }
}
console.log((mal ? "✘ " : "✔ ") + ok + " bien, " + mal + " mal · 1 ficheros"); process.exit(mal ? 1 : 0);`;

const corre = (fichs, env = {}) => new Promise((ok) => execFile(process.execPath, [LOTES], { windowsHide: true, cwd: RAIZ, encoding: "utf8", timeout: 240000,
  env: { ...process.env, OFICINA_PRUEBAS_FICHEROS: fichs.join(","), LOTES_TIEMPOS: path.join(os.tmpdir(), "lotes-prueba-" + process.pid + ".json"), ...env } },
  (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se, ult: (so.trim().split("\n").pop() || "") })));

module.exports = async ({ prueba, igual, casa }) => {
  console.log("correr-lotes.js (p1: tests de zona en paralelo, reintento único)");
  await prueba("en paralelo (3 a la vez) da los mismos casos y el mismo bien/mal que en serie (1 a la vez)", async () => {
    const fichs = ["horario-laboral.js", "estoy-en-ello-juntar.js", "espera-humano.js", "cuentas-ia.js"];
    const casos = (o) => o.split("\n").filter((l) => /^\s+[✔✘] /.test(l)).map((l) => l.trim()).sort();
    const [s, p] = await Promise.all([corre(fichs, { LOTES_N: "1" }), corre(fichs, { LOTES_N: "3" })]);
    igual(s.rc, 0, "serie en verde (" + s.ult + ")"); igual(p.rc, 0, "paralelo en verde (" + p.ult + ")");
    casa(s.ult, /· 1 a la vez/, "serie"); casa(p.ult, /· 3 a la vez/, "paralelo");
    igual(p.ult.match(/\d+ bien, \d+ mal/)[0], s.ult.match(/\d+ bien, \d+ mal/)[0], "mismo bien/mal");
    igual(casos(p.out), casos(s.out), "mismos casos");
    if (casos(s.out).length < 20) throw new Error("demasiado pocos casos: " + casos(s.out).length);
  });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lotes-")), falso = path.join(dir, "correr.js");
  fs.writeFileSync(falso, FALSO);
  const limpia = () => { for (const f of fs.readdirSync(dir)) if (f.endsWith(".visto")) fs.unlinkSync(path.join(dir, f)); };
  try {
    await prueba("un fichero en rojo en un lote → rojo entero (código 1) aunque los demás pasen; se repite una vez y sigue rojo", async () => {
      limpia(); const r = await corre(["bien1.js", "malo.js", "bien2.js", "bien3.js"], { LOTES_CORRER: falso, LOTES_N: "3" });
      igual(r.rc, 1, "código"); casa(r.ult, /^✘ 3 bien, 1 mal · 4 ficheros/, "última línea");
      casa(r.out, /✘ malo\.js falla/, "dice qué falla"); casa(r.out, /malo\.js: repetido solo, vuelve a fallar/, "reintento único");
      if (/reintento pasado/.test(r.ult)) throw new Error("no pasó al repetir: " + r.ult);
    });
    await prueba("un fallo que pasa al repetirlo solo → verde, y la última línea dice «reintento pasado: inestable.js»", async () => {
      limpia(); const r = await corre(["bien1.js", "inestable.js", "bien2.js"], { LOTES_CORRER: falso, LOTES_N: "2" });
      igual(r.rc, 0, "código (" + r.ult + ")"); casa(r.ult, /^✔ 3 bien, 0 mal · 3 ficheros · 2 a la vez · \d+ s · reintento pasado: inestable\.js$/, "última línea");
      igual(/^\s+✘/m.test(r.out), false, "sin ✘ que sube.sh tome por fallo");
    });
    await prueba("sin reintentos (LOTES_REINTENTOS=0) el mismo fallo es rojo; y con más fallos que LOTES_REINTENTOS no se repite nada", async () => {
      limpia(); igual((await corre(["inestable.js", "bien1.js"], { LOTES_CORRER: falso, LOTES_REINTENTOS: "0" })).rc, 1, "sin reintento");
      limpia(); const r = await corre(["inestable.js", "inestable2.js", "bien1.js"], { LOTES_CORRER: falso, LOTES_REINTENTOS: "1" });
      igual(r.rc, 1, "dos fallos con tope 1"); casa(r.ult, /1 bien, 2 mal/, "sin repetir");
    });
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {} }
};

module.exports.FALSO = FALSO;
