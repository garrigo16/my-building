// correr.js - las pruebas de la oficina y de los scripts. Sin red, sin Slack, sin git remoto y sin escribir nada fuera de
// carpetas temporales. Reloj fijo: cada caso dice a qué hora mira.
// Uso:  node oficina/pruebas/correr.js            todas (sale con código 1 si falla alguna; pásalas antes de cada commit)
//       node oficina/pruebas/correr.js <texto>    solo las que llevan <texto> en el nombre
// Carga sola cualquier fichero de esta carpeta que exporte sus casos: module.exports = async (ayudas) => { … }.
// Las ayudas: prueba, igual, casa, distinto, T, setAhora, oficina, tema y C (datos.js: m, ts, LOGS0…).
"use strict";
process.env.EDIFICIO_CONFIG = "ninguno";   // las pruebas no leen la config de este equipo: solo los valores de ejemplo (herramientas/config.js)
const fs = require("fs"), path = require("path");

if (process.platform === "win32") {
  let gb = require("../../herramientas/git-bash.js").gitBash(); if (gb && !fs.existsSync(gb)) gb = "";
  const usr = gb && path.join(path.dirname(path.dirname(gb)), "usr", "bin");
  if (usr && fs.existsSync(path.join(usr, "bash.exe"))) gb = path.join(usr, "bash.exe");
  if (gb) { process.env.PATH = path.dirname(gb) + path.delimiter + process.env.PATH; console.log("Git Bash para las pruebas: " + gb); }
  else console.log("⚠ no encuentro Git Bash: las pruebas de los scripts fallarán (instala Git for Windows)");
}

// v807: ninguna prueba habla con GitHub ni con el gestor de credenciales (regla de Humano: cero ventanas). Una vez
// una prueba con su HOME propio hizo «git … origin» desde la copia de la suite (origin = GitHub): con el helper «manager» del
// gitconfig del sistema, el gestor de credenciales abrió una consola (git.exe) delante de Humano. Entorno común para todo lo que
// lancen las pruebas (lo heredan los hijos; quien ponga sus GIT_CONFIG_* manda con los suyos): solo repos locales
// (GIT_ALLOW_PROTOCOL=file: https/ssh fallan al instante con «transport 'https' not allowed»), sin helper de credenciales
// (credential.helper vacío vacía la lista, también la del sistema) y sin preguntas (ni en consola ni con askpass).
function sinGitHub(env) {
  const pon = { GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_ASKPASS: "echo", SSH_ASKPASS: "echo" };
  for (const [k, v] of Object.entries(pon)) env[k] = v;
  const n = Number(env.GIT_CONFIG_COUNT) || 0;
  let ya = false; for (let i = 0; i < n; i++) if (env["GIT_CONFIG_KEY_" + i] === "credential.helper" && env["GIT_CONFIG_VALUE_" + i] === "") ya = true;
  if (!ya) { env["GIT_CONFIG_KEY_" + n] = "credential.helper"; env["GIT_CONFIG_VALUE_" + n] = ""; env.GIT_CONFIG_COUNT = String(n + 1); }
  return env;
}
sinGitHub(process.env);

// reloj fijo: la oficina y los módulos usan Date.now() y new Date()
const FechaReal = Date; global.FechaReal = FechaReal; let AHORA = FechaReal.now();
global.Date = class extends FechaReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } };

const C = require("./datos.js");
const S = require("../server.js");
const { T } = C;

let ok = 0, mal = 0, saltadas = 0;
const FILTRO = process.argv.slice(2).filter((a) => !a.startsWith("--")).join(" ").toLowerCase();
// v652: OFICINA_PRUEBAS_FICHEROS=a.js,b.js (sube.sh, tests de zona) corre solo esos ficheros; «correr.js» son los casos de este fichero.
const SOLO_FICH = process.env.OFICINA_PRUEBAS_FICHEROS ? new Set(process.env.OFICINA_PRUEBAS_FICHEROS.split(",").map((x) => x.trim()).filter(Boolean)) : null;
let FICH = "correr.js";
const prueba = async (n, fn) => { if ((SOLO_FICH && !SOLO_FICH.has(FICH)) || (FILTRO && !n.toLowerCase().includes(FILTRO))) { saltadas++; return; }
  try { await fn(); ok++; console.log("  ✔ " + n); } catch (e) { mal++; console.log("  ✘ " + n + "\n      " + String(e.message).split("\n").join("\n      ")); } };
const igual = (a, b, q) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${q}: esperaba ${JSON.stringify(b)} y sale ${JSON.stringify(a)}`); };
const casa = (x, re, q) => { if (!re.test(String(x))) throw new Error(`${q}: «${x}» no casa con ${re}`); };
const distinto = (a, b, q) => { if (a === b) throw new Error(`${q}: no debería ser «${b}»`); };
function oficina(hms, hilos, o = {}) {
  AHORA = T(hms); S.setPR(o.pr || {});
  return S.analizar(hilos, { ...C.LOGS0(), ...(o.L || {}) }, null, o.agentes || null, o.git || []);
}
const tema = (a, h) => a.hilos.find((x) => x.ts === h.ts) || (() => { throw new Error("no sale el hilo " + h.ts); })();

// Las pruebas de la página abren Edge/Chrome headless. Con HOME y USERPROFILE en una carpeta nueva (como en el clon limpio de la
// suite), el PRIMER arranque del navegador prepara esa carpeta y no llega a abrir el puerto de depuración; los siguientes, sí.
// Se arranca una vez antes, sin esperar nada de él, para que ninguna prueba dependa de ser la primera.
async function calientaNavegador() {
  const os = require("os"), { spawn, spawnSync } = require("child_process");
  const { navegador, sinVentana } = require("./navegadores");
  const nav = navegador(); if (!nav) return;
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "nav-calienta-"));
  const pr = spawn(nav, [...sinVentana(nav), "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore", windowsHide: true });
  pr.on("error", () => {});
  for (let i = 0; i < 100 && !fs.existsSync(path.join(perfil, "DevToolsActivePort")); i++) await new Promise((r) => setTimeout(r, 200));
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
  for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 250)); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
}

(async () => {
  await calientaNavegador().catch(() => {});
  const NO_CASOS = new Set(["correr.js", "datos.js", "en-vivo.js"]);
  const ficheros = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js") && !NO_CASOS.has(f) && (!SOLO_FICH || SOLO_FICH.has(f))).sort();
  for (const f of ficheros) {
    FICH = f; const mod = require(path.join(__dirname, f));
    if (typeof mod === "function") await mod({ prueba, igual, casa, distinto, C, T, oficina, tema, setAhora: (t) => { AHORA = t; } });
  }
  console.log(`\n${mal ? "✘" : "✔"} ${ok} bien, ${mal} mal · ${ficheros.length} ficheros${saltadas ? ` · ${saltadas} fuera del filtro` : ""}`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
