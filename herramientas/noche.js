// noche.js - v653: la suite completa de noche sobre main (tarea «Canal IAs - suite de noche», 02:00, oculta con oculto-node.vbs).
// Verde: una línea en .evidencia/noche.log. Roja: repite los que fallan (si ahora pasan, es inestable: solo aviso); si siguen,
// busca el commit culpable entre los subidos a main en las últimas 24 h (búsqueda binaria por la primera línea de padres, cada
// prueba en un worktree temporal y con el filtro del primer test que falla), y lo deshace con «sube.sh --deshacer <commit>»
// (git revert, push, reinicio y humo; nunca reset ni force). Aviso en el log y en handoffs\oficina\coordinador.md.
// Si el test ya fallaba antes de esos commits, no revierte nada: solo avisa.
// Uso: node herramientas/noche.js            (NOCHE_REPO, NOCHE_HORAS, NOCHE_RELEVO, NOCHE_SUBE para las pruebas)
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const REPO = process.env.NOCHE_REPO || path.join(__dirname, "..");
const LOG = path.join(REPO, ".evidencia", "noche.log");
const RELEVO = process.env.NOCHE_RELEVO || path.join(os.homedir(), ".claude", "handoffs", "oficina", "coordinador.md");
const HORAS = Number(process.env.NOCHE_HORAS || 24);
const SUBE = process.env.NOCHE_SUBE || path.join(__dirname, "sube.sh");
const sh = { encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024 };
const git = (...a) => { const r = spawnSync("git", ["-C", REPO, ...a], { ...(sh), windowsHide: true }); return (r.stdout || "").trim(); };
const hora = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 16);
const T0 = Date.now();
function linea(t) { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, `${hora()} | main=${git("rev-parse", "--short", "main")} | ${Math.round((Date.now() - T0) / 1000)} s | ${t}\n`); }
function aviso(t) { linea("AVISO: " + t); try { fs.appendFileSync(RELEVO, `- ${hora()} ⚠ suite de noche: ${t}\n`); } catch (_) {} }
function bash() {
  let b = require("./git-bash.js").gitBash(); const usr = b && path.join(path.dirname(path.dirname(b)), "usr", "bin", "bash.exe");
  return usr && fs.existsSync(usr) ? usr : (b || "bash");
}
// corre la suite (o solo los tests cuyo nombre lleva «filtro») en «dir»; devuelve { rc, bien, mal, fallan: [nombres] }
function suite(dir, filtro) {
  const r = spawnSync(process.execPath, [path.join(dir, "oficina", "pruebas", "correr.js"), ...(filtro ? [filtro] : [])],
    { windowsHide: true, ...sh, cwd: dir, timeout: 3 * 3600 * 1000, env: { ...process.env, OFICINA_PRUEBAS_APP: "" } });
  const out = (r.stdout || "") + (r.stderr || ""), m = out.match(/(\d+) bien, (\d+) mal/g);
  const [bien, mal] = m ? m.pop().match(/\d+/g).map(Number) : [0, -1];
  const fallan = [...out.matchAll(/^\s*✘ (.+)$/gm)].map((x) => x[1].trim());
  return { rc: r.status, bien, mal, fallan, out };
}
function enCommit(c, filtro) {  // el test en un worktree temporal en el commit c: true = falla
  const wt = fs.mkdtempSync(path.join(os.tmpdir(), "noche-")) + path.sep + "wt";
  spawnSync("git", ["-C", REPO, "worktree", "add", "-q", "--detach", wt, c], { ...(sh), windowsHide: true });
  try { const r = suite(wt, filtro); return r.mal !== 0 || r.bien === 0; }
  finally { spawnSync("git", ["-C", REPO, "worktree", "remove", "--force", wt], { ...(sh), windowsHide: true }); }
}
function culpable(filtro) {  // primer commit (de las últimas HORAS, primera línea de padres) en el que el test falla; null si ya fallaba antes
  const lista = git("rev-list", "--first-parent", "--reverse", `--since=${HORAS} hours ago`, "main").split("\n").filter(Boolean);
  if (!lista.length) return { c: null, por: "no hay commits de hoy" };
  const base = git("rev-parse", "--verify", "-q", lista[0] + "^1");
  if (base && enCommit(base, filtro)) return { c: null, por: "ya fallaba antes de los commits de hoy (" + base.slice(0, 7) + ")" };
  let lo = 0, hi = lista.length - 1;   // invariante: falla en lista[hi]
  while (lo < hi) { const m = (lo + hi) >> 1; if (enCommit(lista[m], filtro)) hi = m; else lo = m + 1; }
  return { c: lista[lo] };
}
function main() {
  const r = suite(REPO);
  if (r.mal === 0 && r.rc === 0) return linea(`suite completa VERDE: ${r.bien} bien, 0 mal`);
  const prim = r.fallan[0];
  if (!prim) return aviso(`la suite no terminó bien (código ${r.rc}, sin «✘»): mirar a mano`);
  linea(`suite completa ROJA: ${r.bien} bien, ${r.mal} mal; fallan: ${r.fallan.slice(0, 5).join(" | ")}`);
  const otra = suite(REPO, prim);
  if (otra.mal === 0 && otra.bien > 0) return aviso(`«${prim}» falló en la suite y pasa sola: inestable, no revierto nada`);
  const { c, por } = culpable(prim);
  if (!c) return aviso(`«${prim}» falla y no revierto: ${por}`);
  const asunto = git("log", "-1", "--format=%h %s", c).slice(0, 140);
  const d = spawnSync(bash(), [SUBE, "--deshacer", c], { windowsHide: true, ...sh, cwd: REPO, timeout: 15 * 60 * 1000, env: { ...process.env, SUBE_REPO: REPO } });
  if (d.status === 0) aviso(`«${prim}» rojo desde ${asunto}: revertido (git revert, push, reinicio y humo bien). main ahora ${git("rev-parse", "--short", "main")}`);
  else aviso(`«${prim}» rojo desde ${asunto}: el revert/humo falla (código ${d.status}): mirar a mano. ${(d.stdout || "").trim().split("\n").pop()}`);
}
if (require.main === module) { try { main(); } catch (e) { aviso("noche.js se cayó: " + (e && e.message)); } }
module.exports = { culpable, suite };
