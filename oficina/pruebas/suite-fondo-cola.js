// suite-fondo-cola.js - v790 (coordinador 01/12 19:07; meta de Humano: «subida ≤5 min y que no se pare por nada»): v786 (18:59) y v779
// (19:01) dejaron cada una su suite de fondo a la vez; la subida de v785 (19:02) se paró por tests de zona en rojo bajo esa carga
// (vigilante-barato.js cortado a los 120 s y otra vez a los 120.7 s al repetirlo) y una suite en rojo por carga desharía un commit bueno.
// Comprueba herramientas/suite-fondo.sh y correr-lotes.js con repos y tiempos de juguete (sin la suite real ni PROD):
// a) dos suites a la vez no se solapan (cerrojo); b) un cerrojo de un pid muerto o de hace más de 2 h se limpia; c) la suite corre con
// prioridad baja (BelowNormal); d) lo que falla con carga y pasa al repetirlo solo no deshace nada; e) lo que sigue en rojo, sí, y lo dice;
// f) el cortado por tiempo se repite con más tope (LOTES_TOPE_REINT_SEG); g) las LOTES_* de la suite no llegan a los tests de dentro.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFile, execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const FONDO = path.join(HERR, "suite-fondo.sh"), LOTES = path.join(HERR, "correr-lotes.js");
const barra = (p) => p.replace(/\\/g, "/");

// un correr.js de mentira: por cada fichero, lo que diga su nombre (inestable: falla la 1.ª vez; lento: tarda 3 s; entorno: falla si le
// llega alguna LOTES_* de fuera)
const FALSO = `"use strict"; const fs = require("fs"), path = require("path");
let ok = 0, mal = 0;
for (const f of process.env.OFICINA_PRUEBAS_FICHEROS.split(",")) {
  const marca = path.join(__dirname, f + ".visto"), visto = fs.existsSync(marca); fs.writeFileSync(marca, "x");
  if (f.startsWith("lento")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  const fuera = Object.keys(process.env).filter((k) => /^LOTES_/i.test(k));
  if (f.startsWith("malo") || (f.startsWith("inestable") && !visto) || (f.startsWith("entorno") && fuera.length)) { mal++; console.log("  ✘ " + f + " falla " + fuera.join(" ")); }
  else { ok++; console.log("  ✔ " + f + " bien"); }
}
console.log((mal ? "✘ " : "✔ ") + ok + " bien, " + mal + " mal · 1 ficheros"); process.exit(mal ? 1 : 0);`;

// sin las variables de una suite de fuera (si este test corre dentro de suite-fondo.sh / correr-lotes.js)
const ENV0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(LOTES_|SUITE_|OFICINA_PRUEBAS_FICHEROS$|OFICINA_ESCALADOS_LOG$)/i.test(k)));
const lanza = (exe, args, env, cwd) => new Promise((ok) => execFile(exe, args, { cwd, encoding: "utf8", timeout: 180000, env: { ...ENV0, ...env } },
  (e, so, se) => ok({ rc: e ? (typeof e.code === "number" ? e.code : 99) : 0, out: (so || "") + (se || "") })));

module.exports = async ({ prueba, igual, casa }) => {
  console.log("suite-fondo-cola.js (v790: una suite de fondo a la vez, prioridad baja, repetir solos antes de deshacer)");
  const D = fs.mkdtempSync(path.join(os.tmpdir(), "suite-cola-"));
  let n = 0;
  const repo = (ficheros) => {  // repo de juguete con oficina/pruebas/<ficheros> y un commit
    const dir = barra(path.join(D, "repo" + ++n)), git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" }).trim();
    fs.mkdirSync(path.join(dir, "oficina", "pruebas"), { recursive: true }); fs.writeFileSync(path.join(dir, "a.txt"), "a");
    for (const f of ficheros) fs.writeFileSync(path.join(dir, "oficina", "pruebas", f), "// de juguete\n");
    git("init", "-q", "-b", "main"); git("-c", "core.autocrlf=false", "add", "."); git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "uno");
    return { dir, c: git("rev-parse", "--short", "HEAD"), git };
  };
  const caja = () => {  // escalados, cerrojo, marca de vuelta atrás y correr.js de mentira, de cada caso
    const d = path.join(D, "caja" + ++n); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "correr.js"), FALSO);
    return { d, esc: path.join(d, "escalados.log"), cerrojo: barra(path.join(d, "suite.cerrojo")), marca: barra(path.join(d, "deshecho")),
      falso: path.join(d, "correr.js"), log: barra(path.join(d, "orden.log")) };
  };
  const fondo = (r, k, env = {}) => lanza("bash", [FONDO, r.dir, r.c], { OFICINA_ESCALADOS_LOG: k.esc, SUITE_CERROJO: k.cerrojo,
    SUITE_DESHACER: `echo deshago >> ${k.marca}; echo`, SUITE_ESPERA_SEG: "1", LOTES_TIEMPOS: path.join(k.d, "tiempos.json"), ...env });
  const lee = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (_) { return ""; } };
  try {
    await prueba("a) dos suites de fondo lanzadas a la vez van una detrás de otra (no se solapan) y la segunda dice que espera su turno", async () => {
      const r = repo(["bien.js"]), k = caja();
      const cmd = `echo ini >> ${k.log}; sleep 3; echo fin >> ${k.log}`;
      const [x, y] = await Promise.all([fondo(r, k, { SUITE_CMD: cmd }), fondo(r, k, { SUITE_CMD: cmd })]);
      igual([x.rc, y.rc], [0, 0], "las dos acaban bien (" + x.out + " | " + y.out + ")");
      igual(lee(k.log).split(/\s+/).filter(Boolean).join(","), "ini,fin,ini,fin", "orden de inicio y fin");
      casa(x.out + y.out, /espera su turno \(suite de \w+ en marcha, pid \d+\)/, "aviso de espera");
      igual(fs.existsSync(k.cerrojo), false, "el cerrojo se suelta al acabar");
      igual(r.git("worktree", "list").split("\n").length, 1, "sin worktrees colgados");
    });

    await prueba("b) un cerrojo de un pid que ya no vive, o de hace más de 2 h, se limpia y la suite corre", async () => {
      const r = repo(["bien.js"]), k = caja();
      fs.writeFileSync(k.cerrojo, `999999 abc1234 ${Math.floor(Date.now() / 1000)}\n`);  // en Windows los pid son múltiplos de 4: 999999 no existe
      const x = await fondo(r, k, { SUITE_CMD: "exit 0" });
      igual(x.rc, 0, "pid muerto: corre (" + x.out + ")"); casa(x.out, /cerrojo viejo \(pid 999999 de abc1234/, "lo dice");
      igual(fs.existsSync(k.cerrojo), false, "pid muerto: sin cerrojo al acabar");
      fs.writeFileSync(k.cerrojo, `${process.pid} viejo12 1000\n`);  // vivo (este node) pero de 1970
      const y = await fondo(r, k, { SUITE_CMD: "exit 0" });
      igual(y.rc, 0, "cerrojo de hace más de 2 h: corre (" + y.out + ")"); casa(y.out, /cerrojo viejo \(pid \d+ de viejo12/, "lo dice");
      igual(fs.existsSync(k.cerrojo), false, "de hace más de 2 h: sin cerrojo al acabar");
    });

    if (process.platform === "win32") await prueba("c) la suite de fondo corre con prioridad baja (BelowNormal en Windows)", async () => {
      const r = repo(["bien.js"]), k = caja(), sal = barra(path.join(k.d, "prioridad.txt"));
      const x = await fondo(r, k, { SUITE_CMD: `powershell.exe -NoProfile -NonInteractive -Command "(Get-Process -Id $(cat /proc/$$/winpid)).PriorityClass" > ${sal}` });
      igual(x.rc, 0, "sale bien (" + x.out + ")"); igual(lee(sal).trim(), "BelowNormal", "prioridad de la suite");
    });

    await prueba("d) 4 ficheros en rojo con carga que pasan al repetirlos solos: sin vuelta atrás y una línea sin «!!» en escalados.log", async () => {
      const r = repo(["inestable1.js", "inestable2.js", "inestable3.js", "inestable4.js"]), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 0, "sale bien (" + x.out.slice(-600) + ")"); igual(fs.existsSync(k.marca), false, "sin vuelta atrás");
      casa(x.out, /4 en rojo \(inestable1\.js inestable2\.js inestable3\.js inestable4\.js\): se repiten solos/, "repite los 4");
      const e = lee(k.esc); casa(e, /suite de fondo de \w+: 4 en rojo con carga \(.*\) pasan al repetirlos solos; sin vuelta atrás/, "escalados.log");
      igual(/!!/.test(e), false, "sin «!!» (" + e + ")");
    });

    await prueba("e) un fichero que sigue en rojo al repetirlo solo: vuelta atrás y «!! suite en rojo» con su nombre", async () => {
      const r = repo(["bien.js", "malo.js"]), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 1, "sale 1 (" + x.out.slice(-600) + ")"); igual(lee(k.marca).trim(), "deshago", "vuelta atrás una vez");
      casa(lee(k.esc), new RegExp(`!! suite en rojo tras subir ${r.c} \\(repetidos solos, siguen en rojo: malo\\.js\\) -> vuelta atrás`), "escalados.log");
    });

    await prueba("f) un fichero cortado por tiempo se repite con LOTES_TOPE_REINT_SEG y, si pasa, verde con «reintento pasado»", async () => {
      const k = caja();
      const x = await lanza(process.execPath, [LOTES], { LOTES_CORRER: k.falso, OFICINA_PRUEBAS_FICHEROS: "bien.js,lento.js", LOTES_TOPE_SEG: "2",
        LOTES_TOPE_REINT_SEG: "6", LOTES_TIEMPOS: path.join(k.d, "tiempos.json") }, k.d);
      igual(x.rc, 0, "sale bien (" + x.out + ")"); casa(x.out, /lento\.js: pasa de 2 s, cortado/, "cortado la 1.ª vez");
      casa(x.out.trim().split("\n").pop(), /^✔ 2 bien, 0 mal .* reintento pasado: lento\.js$/, "última línea");
    });

    await prueba("g) las LOTES_* de la suite (LOTES_REINTENTOS=0, LOTES_FALLAN…) no llegan a los tests de dentro", async () => {
      const r = repo(["entorno.js"]), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 0, "sale bien (" + x.out.slice(-600) + ")"); igual(fs.existsSync(k.marca), false, "sin vuelta atrás");
    });
  } finally { try { fs.rmSync(D, { recursive: true, force: true }); } catch (_) {} }
};
