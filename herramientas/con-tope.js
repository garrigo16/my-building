// con-tope.js - v796 (suite-fondo.sh de PRUEBAS huérfanos, de suite-fondo-cola.js y sube*.js).
// Lanza un proceso (sin ventana) con tope de tiempo y, si se pasa, mata su ÁRBOL entero (taskkill /T /F: bash, sus node, git, sleep…);
// el «timeout» de execFile solo mata al primero y sus hijos se quedan vivos. Y al salir quien lo lanza (aunque falle o corte),
// mata los que sigan vivos. Uso: const { lanzaConTope, mataTodos } = require("../../herramientas/con-tope.js");
//      await lanzaConTope(exe, args, { env, cwd, topeMs }) -> { rc, out, tope }   (rc 99 si se cortó por tiempo o no arrancó)
"use strict";
const { spawn, execFileSync } = require("child_process");
const vivos = new Map();   // pid -> programa

// Los exec de Git Bash rompen el árbol de Windows: «sleep 60 &» sale de un bash hijo que lanza sleep.exe y se cierra, y sleep.exe
// queda colgado de un pid muerto (taskkill /T no lo ve). La tabla de Git Bash (ps -l: PID PPID PGID WINPID) sí conserva el padre.
// -> los pid de Windows de todo lo que cuelga (en Git Bash) del proceso pid. (ps: el de la misma instalación que exe, o el del PATH)
function deGitBash(pid, exe) {
  const path = require("path"), fs = require("fs"), d = exe && path.isAbsolute(exe) ? path.dirname(exe) : "";
  const ps = (d && [path.join(d, "ps.exe"), path.join(d, "..", "usr", "bin", "ps.exe")].find((f) => fs.existsSync(f))) || "ps";
  let txt; try { txt = execFileSync(ps, ["-l"], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 8000 }); } catch (_) { return []; }
  const filas = txt.split("\n").slice(1).map((l) => l.replace(/^[A-Z]/, " ").trim().split(/\s+/)).filter((c) => c.length >= 4 && /^\d+$/.test(c[0]) && /^\d+$/.test(c[3]))
    .map((c) => ({ pid: +c[0], ppid: +c[1], win: +c[3] }));
  const suyos = new Set(filas.filter((f) => f.win === +pid).map((f) => f.pid));
  for (let mas = suyos.size > 0; mas;) { mas = false; for (const f of filas) if (!suyos.has(f.pid) && suyos.has(f.ppid)) { suyos.add(f.pid); mas = true; } }
  return filas.filter((f) => suyos.has(f.pid) && f.win !== +pid).map((f) => f.win);
}
function mataArbol(pid, exe) {
  if (!pid) return;
  if (process.platform === "win32") {
    const todos = [pid, ...deGitBash(pid, exe)];   // (la foto antes de matar: muerto el bash, sus hijos pasan a colgar de 1)
    try { execFileSync("taskkill", ["/T", "/F", ...todos.flatMap((p) => ["/PID", String(p)])], { windowsHide: true, stdio: "ignore" }); } catch (_) {}
  }
  else { try { process.kill(-pid, "SIGKILL"); } catch (_) { try { process.kill(pid, "SIGKILL"); } catch (_) {} } }
}
function mataTodos() { for (const [p, exe] of [...vivos]) { mataArbol(p, exe); vivos.delete(p); } }
let enganchado = false;

function lanzaConTope(exe, args = [], { env, cwd, topeMs = 180000 } = {}) {
  if (!enganchado) { enganchado = true; process.on("exit", mataTodos); }
  return new Promise((ok) => {
    let out = "", tope = false, hecho = false;
    const pr = spawn(exe, args, { cwd, env, windowsHide: true, detached: process.platform !== "win32", stdio: ["ignore", "pipe", "pipe"] });
    if (pr.pid) vivos.set(pr.pid, exe);
    pr.stdout.setEncoding("utf8"); pr.stderr.setEncoding("utf8");
    pr.stdout.on("data", (d) => { out += d; }); pr.stderr.on("data", (d) => { out += d; });
    const reloj = setTimeout(() => { tope = true; mataArbol(pr.pid, exe); }, topeMs);
    const fin = (rc) => { if (hecho) return; hecho = true; clearTimeout(reloj); vivos.delete(pr.pid); ok({ rc, out, tope }); };
    pr.on("error", (e) => { out += "no arranca " + exe + ": " + e.message; fin(99); });
    pr.on("close", (c) => fin(tope ? 99 : (typeof c === "number" ? c : 99)));
  });
}
module.exports = { lanzaConTope, mataArbol, mataTodos, vivos };
