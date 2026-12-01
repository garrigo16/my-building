// sin-ventanas-spawn.js - v796 (regla de Humano: cero ventanas delante de él). Se vieron Windows Terminal
// visibles (git ls-remote del repo; suite-fondo.sh y un «cmd /d /c» de un server.js de prueba):
// un proceso de consola lanzado sin windowsHide desde un padre sin consola abre una consola NUEVA, y con Windows Terminal como
// terminal por defecto sale como ventana. (1) Estático: todo spawn/spawnSync/exec/execSync/execFile/execFileSync/fork de
// child_process en herramientas/ y oficina/ (pruebas incluidas) lleva windowsHide. «windowsHide: false» solo con «ventana a
// propósito» en esa línea (la carpeta que Humano pide abrir). (2) sube.sh no lanza la suite de fondo con nohup (la hereda la consola de
// quien lance sube.sh, o ninguna): la lanza herramientas/oculto.js, y el server.js lanza así actualizar-ahora.sh.
// (3) oculto.js: el hijo sale sin ventana, con la salida en el log, y quien lo lanza no espera.
// Antes: rojo (llamadas sin windowsHide). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const RAIZ = path.join(__dirname, "..", "..");
const FUN = ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"];

function ficheros(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) ficheros(p, out); else if (/\.(js|cjs|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}
// deja en blanco comentarios, cadenas y expresiones regulares (misma longitud) para que su contenido no cuente
function limpia(s) {
  let o = "", i = 0; const n = s.length;
  const prevSig = () => { let k = o.length - 1; while (k >= 0 && /\s/.test(o[k])) k--; return k < 0 ? "" : o[k]; };
  const prevPal = () => (o.match(/([A-Za-z_$][\w$]*)\s*$/) || [])[1] || "";
  const blanco = (ch) => (ch === "\n" ? "\n" : " ");
  while (i < n) {
    const c = s[i], d = s[i + 1];
    if (c === "/" && d === "/") { while (i < n && s[i] !== "\n") { o += " "; i++; } continue; }
    if (c === "/" && d === "*") { o += "  "; i += 2; while (i < n && !(s[i] === "*" && s[i + 1] === "/")) { o += blanco(s[i]); i++; } o += "  "; i += 2; continue; }
    if (c === "/" && (/^[(,=:[!&|?{};+\-*%<>~^]?$/.test(prevSig()) || /^(return|typeof|case|in|of|delete|void|throw|new|yield|await)$/.test(prevPal()))) {
      o += " "; i++; let clase = false;
      while (i < n && s[i] !== "\n" && (clase || s[i] !== "/")) {
        if (s[i] === "\\") { o += "  "; i += 2; continue; }
        if (s[i] === "[") clase = true; else if (s[i] === "]") clase = false;
        o += " "; i++;
      }
      o += " "; i++; while (i < n && /[a-z]/.test(s[i])) { o += " "; i++; }
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const q = c; o += q; i++;
      while (i < n && s[i] !== q) { if (s[i] === "\\") { o += blanco(s[i + 1]) === "\n" ? " \n" : "  "; i += 2; continue; } o += blanco(s[i]); i++; }
      o += q; i++; continue;
    }
    o += c; i++;
  }
  return o;
}
function cierre(s, i) { let p = 0; for (; i < s.length; i++) { const c = s[i]; if ("([{".includes(c)) p++; else if (")]}".includes(c)) { p--; if (!p) return i; } } return -1; }
// las llamadas a child_process de un fichero: [{ fn, ini, a, b }] (a = «(», b = «)» en el texto)
function llamadasDe(orig) {
  if (!/child_process/.test(orig)) return [];
  const s = limpia(orig), r = [];
  const req = "require\\(\\s*[\"'](?:node:)?child_process[\"']\\s*\\)";
  const enCodigo = (i) => s.slice(i, i + 7) === "require";
  const nombres = new Map(), mods = new Set();
  for (const m of orig.matchAll(new RegExp("\\{([^{}]*)\\}\\s*=\\s*" + req, "g"))) if (enCodigo(m.index + m[0].lastIndexOf("require")))
    for (const p of m[1].split(",")) { const [x, y] = p.split(":").map((t) => t.trim()); if (FUN.includes(x)) nombres.set(y || x, x); }
  for (const m of orig.matchAll(new RegExp("(?:\\b(?:const|let|var)\\s+|,\\s*)([A-Za-z_$][\\w$]*)\\s*=\\s*" + req, "g"))) if (enCodigo(m.index + m[0].lastIndexOf("require"))) mods.add(m[1]);
  const pon = (fn, ini, a) => r.push({ fn, ini, a, b: cierre(s, a) });
  for (const [loc, fn] of nombres) for (const m of s.matchAll(new RegExp("(?<![\\w$.])" + loc.replace(/\$/g, "\\$") + "\\s*\\(", "g"))) pon(fn, m.index, m.index + m[0].length - 1);
  for (const md of mods) for (const m of s.matchAll(new RegExp("(?<![\\w$.])" + md.replace(/\$/g, "\\$") + "\\s*\\.\\s*(" + FUN.join("|") + ")\\s*\\(", "g"))) pon(m[1], m.index, m.index + m[0].length - 1);
  for (const m of orig.matchAll(new RegExp(req + "\\s*\\.\\s*(" + FUN.join("|") + ")\\s*\\(", "g"))) if (enCodigo(m.index)) pon(m[1], m.index, m.index + m[0].length - 1);
  return r;
}
// las que no llevan windowsHide (o lo llevan a false sin «ventana a propósito»): ["fichero:línea  texto"]
function sinOcultar(raiz = RAIZ) {
  const malos = [];
  for (const f of ficheros(path.join(raiz, "herramientas")).concat(ficheros(path.join(raiz, "oficina")))) {
    const orig = fs.readFileSync(f, "utf8");
    for (const { ini, a, b } of llamadasDe(orig)) {
      const txt = orig.slice(a, b + 1), linea = orig.slice(0, ini).split("\n").length;
      const lin = orig.split("\n").slice(linea - 1, orig.slice(0, b).split("\n").length).join("\n");
      const ok = /windowsHide\s*:\s*true\b/.test(txt) || (/windowsHide\s*:\s*false\b/.test(txt) && /ventana a propósito/.test(lin));
      if (!ok) malos.push(path.relative(raiz, f).replace(/\\/g, "/") + ":" + linea + "  " + orig.slice(ini, Math.min(b + 1, ini + 110)).replace(/\s+/g, " "));
    }
  }
  return malos;
}

module.exports = async ({ prueba, igual }) => {
  console.log("cero ventanas: nada de consolas al subir, probar o correr la suite");
  await prueba("v796: el lector encuentra las llamadas y no se deja engañar por cadenas, comentarios ni regex", async () => {
    const t = [
      'const { spawn, execFileSync: efs } = require("child_process"), cp = require("child_process");',
      'const re = /["\'(]/g; // spawn("x")',
      'spawn("bash", ["-c", "spawn(\\"y\\")"], { stdio: "ignore", windowsHide: true });',
      'efs("git", ["status"]);',
      'cp.exec("dir", (e) => {});',
      'require("child_process").spawnSync("a", [], { windowsHide: true });',
      'const s = `require("child_process").spawn("z")`;',
    ].join("\n");
    const ll = llamadasDe(t).map((x) => x.fn + ":" + (/windowsHide/.test(t.slice(x.a, x.b + 1)) ? "oculta" : "SIN")).sort();
    igual(ll, ["exec:SIN", "execFileSync:SIN", "spawn:oculta", "spawnSync:oculta"], "llamadas");
  });
  await prueba("v796: todo spawn/exec/execFile/fork de herramientas/ y oficina/ lleva windowsHide: true", async () => {
    const m = sinOcultar();
    if (m.length) throw new Error(m.length + " llamada(s) sin windowsHide:\n" + m.slice(0, 40).join("\n") + (m.length > 40 ? "\n…" : ""));
  });
  await prueba("v796: sube.sh lanza la suite de fondo con oculto.js (no con nohup) y el server.js lanza así actualizar-ahora.sh", async () => {
    const sube = fs.readFileSync(path.join(RAIZ, "herramientas", "sube.sh"), "utf8");
    const linea = sube.split("\n").filter((l) => /suite-fondo\.sh/.test(l) && !/^\s*#/.test(l));
    igual(linea.some((l) => /\bnohup\b/.test(l)), false, "sin nohup para la suite de fondo");
    igual(linea.some((l) => /oculto\.js/.test(l)), true, "con oculto.js");
    igual(fs.existsSync(path.join(RAIZ, "herramientas", "oculto.js")), true, "existe herramientas/oculto.js");
    const S = require("../server.js"); let visto = null;
    igual(typeof S.lanzaActualizarAhora, "function", "lanzaActualizarAhora");
    S.lanzaActualizarAhora("prueba v796", { spawn: (cmd, args, o) => { visto = { cmd, args, o }; return { on() {}, unref() {} }; }, bash: () => "bash" });
    igual(!!visto && /oculto\.js$/.test(String(visto.args[0]).replace(/\\/g, "/")), true, "actualizar-ahora.sh va por oculto.js: " + JSON.stringify(visto && visto.args));
    igual(!!visto && visto.o.windowsHide === true && visto.o.detached === true, true, "suelto y sin ventana");
  });
  await prueba("v796: oculto.js lanza el hijo sin esperar, con su salida (y sus errores) en el log", async () => {
    const O = require("../../herramientas/oculto.js");
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "oculto-")), log = path.join(d, "salida.log");
    const t0 = Date.now();
    const pid = O.lanzaOculto(process.execPath, ["-e", "setTimeout(() => { console.log('hola v796'); console.error('error v796'); }, 600)"], { log });
    igual(typeof pid === "number" && pid > 0, true, "da el pid del vigilante");
    igual(Date.now() - t0 < 2000, true, "no espera al hijo");
    let txt = ""; for (let i = 0; i < 100 && !/fin \d+/.test(txt); i++) { await new Promise((r) => setTimeout(r, 100)); try { txt = fs.readFileSync(log, "utf8"); } catch (e) {} }
    igual([/hola v796/.test(txt), /error v796/.test(txt), /fin 0/.test(txt)], [true, true, true], "log: " + JSON.stringify(txt));
  });
  // huérfanos (suite-fondo.sh de pruebas que quedaban vivos): el timeout de execFile solo mata al primero
  // («bash» del PATH, como suite-fondo-cola.js y sube-rapido.js: el Git Bash que corre la suite; su ps -l ve a sus hijos)
  const BASH = process.platform === "win32" && require("../../herramientas/git-bash.js").bashParaLanzar() ? "bash" : "";
  if (BASH) await prueba("v796: los tests que lanzan suite-fondo.sh / sube.sh no dejan hijos vivos: al cortarse por tiempo y al salir quien los lanzó", async () => {
    const CT = path.join(RAIZ, "herramientas", "con-tope.js");
    igual(fs.existsSync(CT), true, "existe herramientas/con-tope.js");
    const vive = (p) => { try { process.kill(+p, 0); return true; } catch (e) { return e.code === "EPERM"; } };
    const nieto = (out) => ((out.match(/NIETO (\d+)/) || [])[1]);
    const { lanzaConTope, mataArbol } = require(CT);
    const r = await lanzaConTope(BASH, ["-c", "sleep 60 & echo NIETO $(cat /proc/$!/winpid 2>/dev/null || echo $!); wait"], { topeMs: 2500 });
    const p1 = nieto(r.out); await new Promise((ok) => setTimeout(ok, 500));
    const v1 = !!p1 && vive(p1); if (v1) mataArbol(p1);   // (si queda vivo, se mata igual: el test no deja huérfanos)
    igual([r.tope, r.rc, !!p1, v1], [true, 99, true, false], "cortado por tiempo: el nieto (sleep) muere también (" + r.out.trim() + ")");
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "con-tope-")), fp = path.join(d, "nieto.txt").replace(/\\/g, "/");
    const js = `require(${JSON.stringify(CT)}).lanzaConTope(${JSON.stringify(BASH)}, ["-c", "sleep 60 & echo NIETO $(cat /proc/$!/winpid 2>/dev/null || echo $!) > ${fp}; wait"], { topeMs: 60000 });
      setTimeout(() => { throw new Error("el test falla a mitad"); }, 2000);`;
    const sal = await lanzaConTope(process.execPath, ["-e", js], { topeMs: 30000 });
    let p2; try { p2 = nieto(fs.readFileSync(fp, "utf8")); } catch (_) {}
    await new Promise((ok) => setTimeout(ok, 500));
    const v2 = !!p2 && vive(p2); if (v2) mataArbol(p2); try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) {}
    igual([sal.tope, sal.rc !== 0, !!p2, v2], [false, true, true, false], "el test que lo lanzó falla y sale: el nieto muere con él (" + sal.out.trim().slice(0, 200) + ")");
  });
};
module.exports.limpia = limpia; module.exports.llamadasDe = llamadasDe; module.exports.sinOcultar = sinOcultar;
