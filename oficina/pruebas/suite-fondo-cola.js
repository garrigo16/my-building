// suite-fondo-cola.js - v790 (meta de Humano: «subida ≤5 min y que no se pare por nada»): dos subidas seguidas
// dejaron cada una su suite de fondo a la vez; la siguiente subida se paró por tests de zona en rojo bajo esa carga
// (vigilante-barato.js cortado a los 120 s y otra vez a los 120.7 s al repetirlo) y una suite en rojo por carga desharía un commit bueno.
// Comprueba herramientas/suite-fondo.sh y correr-lotes.js con repos y tiempos de juguete (sin la suite real ni PROD):
// a) dos suites a la vez no se solapan (cerrojo); b) un cerrojo de un pid muerto o de hace más de 2 h se limpia; c) la suite corre con
// prioridad baja (BelowNormal); d) lo que falla con carga y pasa al repetirlo solo no deshace nada; e) lo que sigue en rojo, sí, y lo dice;
// f) el cortado por tiempo se repite con más tope (LOTES_TOPE_REINT_SEG); g) las LOTES_* de la suite no llegan a los tests de dentro.
// v793: la suite de fondo deshizo dos subidas por ficheros que ya fallaban en el commit de antes. Lo que sigue
// en rojo se corre en la base: h) si ya fallaba allí, sin vuelta atrás y una línea «suite: N ficheros ya en rojo antes de …»; i) si pasa
// allí (o es un test nuevo), se deshace, y la base es la que dice sube.sh (3.er argumento) aunque haya un WIP en medio; j) mezcla: se deshace.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const FONDO = path.join(HERR, "suite-fondo.sh"), LOTES = path.join(HERR, "correr-lotes.js");
const barra = (p) => p.replace(/\\/g, "/");

// un correr.js de mentira: por cada fichero, lo que diga su nombre (inestable: falla la 1.ª vez; lento: tarda 3 s; entorno: falla si le
// llega alguna LOTES_* de fuera) o su contenido en ese commit (v793: con «ROJO», falla)
const FALSO = `"use strict"; const fs = require("fs"), path = require("path");
let ok = 0, mal = 0;
for (const f of process.env.OFICINA_PRUEBAS_FICHEROS.split(",")) {
  const marca = path.join(__dirname, f + ".visto"), visto = fs.existsSync(marca); fs.writeFileSync(marca, "x");
  if (f.startsWith("lento")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  const fuera = Object.keys(process.env).filter((k) => /^LOTES_/i.test(k));
  let txt = ""; try { txt = fs.readFileSync(path.join(process.cwd(), "oficina", "pruebas", f), "utf8"); } catch (_) {}
  if (f.startsWith("malo") || /ROJO/.test(txt) ||(f.startsWith("inestable") && !visto) || (f.startsWith("entorno") && fuera.length)) { mal++; console.log("  ✘ " + f + " falla " + fuera.join(" ")); }
  else { ok++; console.log("  ✔ " + f + " bien"); }
}
console.log((mal ? "✘ " : "✔ ") + ok + " bien, " + mal + " mal · 1 ficheros"); process.exit(mal ? 1 : 0);`;

// sin las variables de una suite de fuera (si este test corre dentro de suite-fondo.sh / correr-lotes.js)
const ENV0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(LOTES_|SUITE_|OFICINA_PRUEBAS_FICHEROS$|OFICINA_ESCALADOS_LOG$)/i.test(k)));
// v796: con tope y matando el árbol entero (el timeout de execFile solo mataba a bash y dejaba suite-fondo.sh huérfanos)
const { lanzaConTope, mataTodos } = require("../../herramientas/con-tope.js");
const lanza = (exe, args, env, cwd) => lanzaConTope(exe, args, { cwd, topeMs: 180000, env: { ...ENV0, ...env } });

module.exports = async ({ prueba, igual, casa }) => {
  console.log("suite-fondo-cola.js (v790: una suite de fondo a la vez, prioridad baja, repetir solos antes de deshacer)");
  const D = fs.mkdtempSync(path.join(os.tmpdir(), "suite-cola-"));
  let n = 0;
  const repo = (ficheros) => {  // repo de juguete con oficina/pruebas/<ficheros> y un commit
    const dir = barra(path.join(D, "repo" + ++n)), git = (...a) => execFileSync("git", ["-C", dir, ...a], { windowsHide: true, encoding: "utf8" }).trim();
    fs.mkdirSync(path.join(dir, "oficina", "pruebas"), { recursive: true }); fs.writeFileSync(path.join(dir, "a.txt"), "a");
    for (const f of ficheros) fs.writeFileSync(path.join(dir, "oficina", "pruebas", f), "// de juguete\n");
    git("init", "-q", "-b", "main"); git("-c", "core.autocrlf=false", "add", "."); git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "uno");
    return { dir, c: git("rev-parse", "--short", "HEAD"), git };
  };
  const historia = (...commits) => {  // v793: repo de juguete con varios commits; cada uno {fichero de oficina/pruebas: contenido}
    const r = repo([]), cs = [];
    for (const [i, fs2] of commits.entries()) {
      for (const [f, t] of Object.entries(fs2)) fs.writeFileSync(path.join(r.dir, "oficina", "pruebas", f), t);
      fs.writeFileSync(path.join(r.dir, "a.txt"), "a" + i);
      r.git("-c", "core.autocrlf=false", "add", "."); r.git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "c" + i);
      cs.push(r.git("rev-parse", "--short", "HEAD"));
    }
    return { ...r, c: cs[cs.length - 1], cs };
  };
  const caja = () => {  // escalados, cerrojo, marca de vuelta atrás y correr.js de mentira, de cada caso
    const d = path.join(D, "caja" + ++n); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "correr.js"), FALSO);
    return { d, esc: path.join(d, "escalados.log"), cerrojo: barra(path.join(d, "suite.cerrojo")), marca: barra(path.join(d, "deshecho")),
      falso: path.join(d, "correr.js"), log: barra(path.join(d, "orden.log")) };
  };
  const fondo = (r, k, env = {}) => lanza("bash", [FONDO, r.dir, r.c, ...(r.base ? [r.base] : [])], { OFICINA_ESCALADOS_LOG: k.esc, SUITE_CERROJO: k.cerrojo,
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
      // v794: la prioridad se mide RELATIVA a la de quien lanza la suite. Dentro de otra suite de fondo (nice -n 10) este test ya va en
      // BelowNormal y la suite de dentro baja un escalón más (Idle): antes esperaba BelowNormal a secas y salía rojo solo en la suite completa.
      const r = repo(["bien.js"]), k = caja(), sal = barra(path.join(k.d, "prioridad.txt")), sal0 = barra(path.join(k.d, "prioridad0.txt"));
      const mira = (f) => `powershell.exe -NoProfile -NonInteractive -Command "(Get-Process -Id $(cat /proc/$$/winpid)).PriorityClass" > ${f}`;
      const ORDEN = ["Idle", "BelowNormal", "Normal", "AboveNormal", "High", "RealTime"];
      const b = await lanza("bash", ["-c", mira(sal0)], {}), base = lee(sal0).trim();  // la misma sonda, lanzada igual pero sin la suite
      igual([b.rc, ORDEN.includes(base)], [0, true], "prioridad de quien lanza la suite (" + base + b.out + ")");
      const x = await fondo(r, k, { SUITE_CMD: mira(sal) });
      igual(x.rc, 0, "sale bien (" + x.out + ")");
      if (base === "Idle") { console.log("    ⚠ omitido: quien lanza la suite ya va en Idle, no hay prioridad más baja que comprobar"); return; }
      const esperada = base === "Normal" ? "BelowNormal" : base === "BelowNormal" ? "Idle" : null;
      if (esperada) igual(lee(sal).trim(), esperada, "prioridad de la suite (quien la lanza: " + base + ")");
      else igual(ORDEN.indexOf(lee(sal).trim()) < ORDEN.indexOf(base), true, "prioridad de la suite (" + lee(sal).trim() + ") más baja que " + base);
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

    const B = "// bien\n", R = "// ROJO\n";
    await prueba("h) v793: 2 ficheros en rojo que ya fallaban en el commit de antes: sin vuelta atrás y «suite: 2 ficheros ya en rojo antes de …»", async () => {
      const r = historia({ "bien.js": B, "malo1.js": B, "malo2.js": B }, { "bien.js": "// bien 2\n" }), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 0, "sale bien (" + x.out.slice(-800) + ")"); igual(fs.existsSync(k.marca), false, "sin vuelta atrás");
      casa(x.out, new RegExp(`se corren en la base ${r.cs[0]} \\(el commit de antes\\), uno a uno: malo1\\.js malo2\\.js`), "los corre en la base");
      const e = lee(k.esc);
      casa(e, new RegExp(`^\\d\\d/\\d\\d \\d\\d:\\d\\d suite: 2 ficheros ya en rojo antes de ${r.c} \\(no es de esta subida\\): malo1\\.js, malo2\\.js\\n$`), "una línea en escalados.log");
      igual(/!!/.test(e), false, "sin «!!» (" + e + ")");
      igual(r.git("worktree", "list").split("\n").length, 1, "sin worktrees colgados");
    });

    await prueba("i) v793: un fichero en rojo nuevo (pasa en la base): vuelta atrás; con un WIP en medio, la base es la que pasa sube.sh", async () => {
      const r = historia({ "bien.js": B, "roto.js": B }, { "roto.js": R }), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 1, "sale 1 (" + x.out.slice(-800) + ")"); igual(lee(k.marca).trim(), "deshago", "vuelta atrás una vez");
      casa(lee(k.esc), new RegExp(`!! suite en rojo tras subir ${r.c} \\(repetidos solos, siguen en rojo: roto\\.js; de esta subida, pasan en ${r.cs[0]} o son nuevos: roto\\.js\\) -> vuelta atrás`), "escalados.log");
      igual(r.git("worktree", "list").split("\n").length, 1, "sin worktrees colgados");
      // WIP que rompe roto.js y COMMIT encima: el padre del subido ya lo tiene en rojo; la base buena es el main de antes (3.er argumento)
      const w = historia({ "bien.js": B, "roto.js": B }, { "roto.js": R }, { "bien.js": "// bien 2\n" }), k2 = caja();
      const y = await fondo({ ...w, base: w.cs[0] }, k2, { LOTES_CORRER: k2.falso });
      igual(y.rc, 1, "con base del main de antes: sale 1 (" + y.out.slice(-800) + ")"); igual(lee(k2.marca).trim(), "deshago", "vuelta atrás");
      casa(lee(k2.esc), new RegExp(`!! suite en rojo tras subir ${w.c} .*pasan en ${w.cs[0]} o son nuevos: roto\\.js`), "compara con el main de antes");
    });

    await prueba("j) v793: mezcla (uno ya en rojo en la base, uno que pasaba allí y un test nuevo en rojo): vuelta atrás y lo dice", async () => {
      const r = historia({ "malo.js": B, "roto.js": B }, { "roto.js": R, "nuevo.js": R }), k = caja();
      const x = await fondo(r, k, { LOTES_CORRER: k.falso });
      igual(x.rc, 1, "sale 1 (" + x.out.slice(-800) + ")"); igual(lee(k.marca).trim(), "deshago", "vuelta atrás una vez");
      const e = lee(k.esc);
      casa(e, new RegExp(`!! suite en rojo tras subir ${r.c} \\(repetidos solos, siguen en rojo: malo\\.js nuevo\\.js roto\\.js; de esta subida, pasan en ${r.cs[0]} o son nuevos: nuevo\\.js roto\\.js; ya en rojo en ${r.cs[0]}: malo\\.js\\) -> vuelta atrás`), "escalados.log");
      igual(/ya en rojo antes de/.test(e), false, "sin la línea de «no es de esta subida»");
    });
  } finally { mataTodos(); try { fs.rmSync(D, { recursive: true, force: true }); } catch (_) {} }   // v796: sin hijos vivos al acabar
};
