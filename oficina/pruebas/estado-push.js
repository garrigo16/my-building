// estado-push.js - v702 (30/11: «estado sube: push rechazado» 17 veces en el portátil). Si el otro equipo sube a la rama
// estado-oficina (sus logs, cada hora) entre el fetch y el push de sube(), el reintento tiene que rehacer el commit encima
// de lo suyo (conservando logs/) y no volver a empujar el mismo commit viejo. Choque real: un hook pre-push del portátil
// hace que «casa» suba un commit de logs justo antes del primer push. Repos git de juguete (remoto bare + dos clones).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync, execFileSync } = require("child_process");

module.exports = async ({ prueba, igual }) => {
  console.log("estado sube tras un push rechazado (v702)");
  const script = path.join(__dirname, "..", "..", "herramientas", "estado-oficina.js");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "estado-push-"));
  const ENV = { ...process.env, GIT_AUTHOR_NAME: "prueba", GIT_AUTHOR_EMAIL: "p@p", GIT_COMMITTER_NAME: "prueba", GIT_COMMITTER_EMAIL: "p@p" };
  const sh = (cwd, ...a) => execFileSync("git", a, { windowsHide: true, cwd, encoding: "utf8", env: ENV, stdio: ["pipe", "pipe", "pipe"] }).trim();
  try {
    const remoto = path.join(raiz, "remoto.git"); fs.mkdirSync(remoto); sh(remoto, "init", "-q", "--bare");
    const rg = (...a) => execFileSync("git", ["--git-dir", remoto, ...a], { windowsHide: true, encoding: "utf8", env: ENV, stdio: ["pipe", "pipe", "pipe"] }).trim();
    const enRama = (p) => { try { return rg("show", `estado-oficina:${p}`); } catch (e) { return null; } };
    const equipo = (n) => { const r = path.join(raiz, n, "repo"), d = path.join(raiz, n, "oficina"), l = path.join(raiz, n, "canal-logs"); for (const x of [d, l]) fs.mkdirSync(x, { recursive: true }); sh(raiz, "clone", "-q", remoto, r); return { r, d, l, n }; };
    const P = equipo("portatil"); equipo("casa");
    const corre = (e, ...a) => { const x = spawnSync("node", [script, ...a], { windowsHide: true, encoding: "utf8", env: { ...ENV, ESTADO_REPO: e.r, OFICINA_ESTADO_DIR: e.d, CANAL_LOGS: e.l, OFICINA_EQUIPO: e.n } }); return { st: x.status, sal: (x.stdout + x.stderr).trim() }; };

    // «casa» sube sus logs a la rama (como logs() de server.js cada hora): commit encima de la punta con logs/casa/<día>/
    const casaSube = path.join(raiz, "casa-sube.js"), marca = path.join(raiz, "casa-subio.txt");
    fs.writeFileSync(casaSube, `"use strict";
const fs = require("fs"), { execFileSync } = require("child_process");
const [remoto, marca] = process.argv.slice(2);
if (fs.existsSync(marca)) process.exit(0);          // solo la primera vez: el choque es UNO
fs.writeFileSync(marca, "1");
const env = {}; for (const k of Object.keys(process.env)) if (!/^GIT_/.test(k)) env[k] = process.env[k];
Object.assign(env, { GIT_AUTHOR_NAME: "casa", GIT_AUTHOR_EMAIL: "c@c", GIT_COMMITTER_NAME: "casa", GIT_COMMITTER_EMAIL: "c@c" });
const g = (a, input) => execFileSync("git", ["--git-dir", remoto, ...a], { encoding: "utf8", input, env, stdio: ["pipe", "pipe", "pipe"] }).trim();
const padre = g(["rev-parse", "refs/heads/estado-oficina"]);
const blob = g(["hash-object", "-w", "--stdin"], "2026-11-30 16:40:00 log de casa\\n");
const dia = g(["mktree"], "100644 blob " + blob + "\\tsesiones-slack.log\\n");
const eq = g(["mktree"], "040000 tree " + dia + "\\t2026-11-30\\n");
const logs = g(["mktree"], "040000 tree " + eq + "\\tcasa\\n");
const filas = g(["ls-tree", padre]).split("\\n").filter((l) => l && !/\\tlogs$/.test(l));
filas.push("040000 tree " + logs + "\\tlogs");
const arbol = g(["mktree"], filas.sort((a, b) => a.split("\\t")[1].localeCompare(b.split("\\t")[1])).join("\\n") + "\\n");
const c = g(["commit-tree", arbol, "-p", padre, "-m", "logs (casa)"]);
g(["update-ref", "refs/heads/estado-oficina", c, padre]);
fs.writeFileSync(marca, c);
`);
    const barra = (p) => p.replace(/\\/g, "/");

    // el portátil (con turno) sube su estado por primera vez, sin choque
    fs.writeFileSync(path.join(P.d, "apuntes.json"), JSON.stringify({ v: 1 }));
    const r0 = corre(P, "sube");
    await prueba("primera subida del portátil sin choque", () => { igual(r0.st, 0, "sale bien: " + r0.sal); igual(/^subido/.test(r0.sal), true, "dice subido: " + r0.sal); });

    // ahora casa sube entre el fetch y el push del portátil (hook pre-push, solo la primera vez)
    const hook = path.join(P.r, ".git", "hooks", "pre-push");
    fs.writeFileSync(hook, `#!/bin/sh\nnode "${barra(casaSube)}" "${barra(remoto)}" "${barra(marca)}"\nexit 0\n`);
    try { fs.chmodSync(hook, 0o755); } catch (e) {}
    fs.writeFileSync(path.join(P.d, "apuntes.json"), JSON.stringify({ v: 2 }));
    const r1 = corre(P, "sube");
    const deCasa = fs.existsSync(marca) ? fs.readFileSync(marca, "utf8").trim() : "";

    await prueba("el choque es real: casa subió sus logs entre el fetch y el push del portátil", () => igual(/^[0-9a-f]{40}$/.test(deCasa), true, "commit de casa: " + deCasa));
    await prueba("un rechazo que se arregla al reintentar sale como «subido» y sin aviso (salida 0, sin «rechazado»)", () => {
      igual(r1.st, 0, "sale bien: " + r1.sal);
      igual(/^subido \(portatil\)/.test(r1.sal), true, "dice subido: " + r1.sal);
      igual(/rechazad/.test(r1.sal), false, "sin aviso de rechazo: " + r1.sal);
    });
    await prueba("el estado nuevo del portátil queda en la punta de la rama", () => {
      igual(enRama("apuntes.json"), JSON.stringify({ v: 2 }), "apuntes.json de la punta");
      igual(JSON.parse(enRama("meta.json") || "{}").equipo, "portatil", "el turno es del portátil");
    });
    await prueba("se sube ENCIMA de lo de casa y conserva sus logs/", () => {
      igual(enRama("logs/casa/2026-11-30/sesiones-slack.log"), "2026-11-30 16:40:00 log de casa", "logs de casa en la punta");
      let anc = true; try { rg("merge-base", "--is-ancestor", deCasa, "estado-oficina"); } catch (e) { anc = false; }
      igual(anc, true, "el commit de casa es antepasado de la punta");
    });
  } finally { try { fs.rmSync(raiz, { recursive: true, force: true }); } catch (e) {} }
};
