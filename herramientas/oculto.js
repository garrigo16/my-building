// oculto.js - v796 (cero ventanas). Lanza un proceso en segundo plano SIN consola visible y sin esperar.
// Un node suelto (detached, sin consola) lanza el hijo con windowsHide y la salida por tuberías (no heredada): así Windows le da
// una consola SIN ventana (CREATE_NO_WINDOW) que heredan sus nietos (git, node, curl), y nunca sale Windows Terminal. La salida
// del hijo va al log; al acabar escribe «fin <código>». El vigilante espera al hijo (si muere, el hijo sigue: no queda colgado de nadie).
// Uso: node oculto.js --log <fichero> -- <programa> [args…]      (desde .sh: sustituye a «nohup … > log 2>&1 &»)
//      require("./oculto.js").lanzaOculto(programa, args, { log, cwd, env }) -> pid del vigilante
// v798: --vigila <log> [--env <fichero.json>] [--solo-err] -- <programa> [args…]  (lo que crea WMI: server.js lanzaNueva/relanzaOficina)
//   --env: variables (JSON {"K": "V"}) que se añaden al entorno del hijo; el fichero se borra al leerlo (WMI da el entorno limpio del usuario)
//   --solo-err: al log solo los errores del hijo (su salida normal se descarta), como «2> log»
"use strict";
const fs = require("fs"), { spawn } = require("child_process");

function lanzaOculto(prog, args = [], { log, cwd, env, spawnFn = spawn } = {}) {
  const pr = spawnFn(process.execPath, [__filename, "--vigila", log || "", "--", prog, ...args], { cwd, env: env || process.env, detached: true, stdio: "ignore", windowsHide: true });
  if (pr.on) pr.on("error", () => {});
  if (pr.unref) pr.unref();
  return pr.pid;
}

function vigila(log, prog, args, { env, soloErr } = {}) {
  const out = log ? fs.createWriteStream(log, { flags: "a" }) : null;
  const h = spawn(prog, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: env ? { ...process.env, ...env } : process.env });
  if (out) { if (soloErr) h.stdout.resume(); else h.stdout.pipe(out, { end: false }); h.stderr.pipe(out, { end: false }); } else { h.stdout.resume(); h.stderr.resume(); }
  h.on("error", (e) => { if (out) out.write("oculto.js: no se pudo lanzar " + prog + ": " + e.message + "\n"); });
  h.on("close", (c, sig) => { if (out) out.end("fin " + (c == null ? sig : c) + "\n"); });
}

if (require.main === module) {
  const a = process.argv.slice(2), i = a.indexOf("--");
  const opc = (xs, o = {}) => { for (let k = 0; k < xs.length; k++) {
    if (xs[k] === "--solo-err") o.soloErr = true;
    else if (xs[k] === "--env") { const f = xs[++k]; try { o.env = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) {} try { fs.unlinkSync(f); } catch (e) {} } } return o; };
  if (a[0] === "--vigila" && i > 0) vigila(a[1], a[i + 1], a.slice(i + 2), opc(a.slice(2, i)));
  else if (i >= 0 && a[i + 1]) { const k = a.indexOf("--log"); console.log(lanzaOculto(a[i + 1], a.slice(i + 2), { log: k >= 0 && k < i ? a[k + 1] : "" })); }
  else { console.error("uso: node oculto.js --log <fichero> -- <programa> [args…]"); process.exit(2); }
}
module.exports = { lanzaOculto };
