// sube-deshacer-entero.js - v803: la suite de fondo de una versión dio rojo y «sube.sh --deshacer» revirtió SOLO el último
// commit; los WIP de la misma versión (test, arreglo en server.js) se quedaron en main y main quedó roto a medias.
// Comprueba, en un repo de juguete:
// A) deshacer una versión revierte TODOS sus commits (de su «antes» a su «commit»), en un solo commit: desde suite-fondo.sh (que pasa
//    la base) y desde «sube.sh --deshacer <commit>» solo (busca el «antes=» de su línea PREPARADA en subidas.log);
// A2) si no se puede (ya revertida y main siguió), aborta limpio: main y el árbol como estaban;
// B) dos versiones preparadas seguidas sin aplicar: la marca guarda como «antes» lo que hay en PROD (el «antes» de la primera), y la
//    vuelta atrás del botón «Actualizar ahora» se lleva las dos.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const SUBE = path.join(HERR, "sube.sh"), AHORA = path.join(HERR, "actualizar-ahora.sh"), FONDO = path.join(HERR, "suite-fondo.sh");
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(HERR, "puerta_main.py");   // copia del repo

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh --deshacer: la versión entera, en un commit, y la marca con el «antes» de PROD (v803)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-deshacer-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { windowsHide: true, cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  const REIN = path.join(base, "reinicios"), MARCA = path.join(prod, ".evidencia", "version-preparada.json");
  const reinicios = () => (fs.existsSync(REIN) ? fs.readFileSync(REIN, "utf8").split("\n").length - 1 : 0);
  let tocaPorReinicio = [], pedidas = 0, rAnt = -1;
  const srv = http.createServer((q, r) => {   // humo falso: /api/estado con N hilos «toca» según los reinicios
    if (!q.url.includes("/api/estado")) return r.end("ok");
    const n = reinicios(); if (n !== rAnt) { rAnt = n; pedidas = 0; } pedidas++;
    const toca = tocaPorReinicio[Math.min(n, tocaPorReinicio.length - 1)];
    if (toca == null) return r.end('{"hilos":[]}');
    const hilos = []; for (let i = 0; i < 20; i++) hilos.push({ ts: String(i), caja: i < toca ? "toca" : "marcha" });
    r.end(JSON.stringify({ listo: true, hilos }));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const LOG = path.join(base, "subidas.log"), RELEVO = path.join(base, "relevo.md"), ESC = path.join(base, "escalados.log");
  const entorno = { ...process.env }; delete entorno.SUBE_TOCA_MAX;
  const env = (extra) => ({ ...entorno, SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "echo x >> '" + REIN.replace(/\\/g, "/") + "'", SUBE_VIGILA: "0",
    SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO, SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_HUMO_CADA: "1",
    SUBE_SUITE_FONDO: "0", SUBE_TOCA_SEG: "10", SUBE_OK_TERCEROS: "0", OFICINA_ESCALADOS_LOG: ESC, SUITE_CERROJO: path.join(base, "suite.cerrojo"),
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra });
  const corre = (script, args, extra = {}) => new Promise((ok) => execFile("bash", [script, ...args], { windowsHide: true, cwd: prod, encoding: "utf8", timeout: 120000, env: env(extra) },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  const sube = async (rama) => { const s = await corre(SUBE, [rama]); igual(s.rc, 0, "sube.sh " + rama + " sale con 0 (" + s.out.slice(-300) + ")"); return s; };
  // una versión con varios commits (como v801: WIP test, WIP arreglo, COMMIT final); cada paso = [fichero, contenido]
  const version = (n, pasos) => { git(prod, "branch", n, "main"); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    pasos.forEach(([f, t], i) => { escribe(wt, f, t); git(wt, "add", "-A"); git(wt, "commit", "-qm", i < pasos.length - 1 ? "WIP " + n + " " + i : "COMMIT: " + n + "; test x antes: rojo, despues: verde"); });
    git(prod, "worktree", "remove", "--force", wt); };
  const corto = (r) => git(prod, "rev-parse", "--short", r);
  const limpio = () => git(prod, "status", "--porcelain").split("\n").filter((l) => l && !/\.evidencia\//.test(l)).join(" | ");
  const ultima = () => fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" });
    // core.autocrlf en el repo (no solo en «git -c» de aquí): sube.sh y suite-fondo.sh usan el gitconfig del sistema (autocrlf=true en
    // Git para Windows) y dejaban app.js con CRLF; el «git status» de la prueba (autocrlf=false) lo veía «M app.js» solo cuando el
    // fichero y el índice caían en el mismo segundo (racy git): «v803 A» fallaba a ratos, sola o en la zona («árbol limpio»).
    git(prod, "config", "core.autocrlf", "false");
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); escribe(prod, ".gitignore", ".evidencia/\n");
    git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await prueba("v803 A: la suite de fondo de una versión de 3 commits en rojo deshace los 3 (como una v801 con WIP test, WIP arreglo y COMMIT), en un commit", async () => {
      const antes = corto("main");
      version("v801", [["pruebas/te-toca-auditor.js", "test\n"], ["server.js", "arreglo\n"], ["app.js", "v801\n"]]);
      await sube("v801"); const c = corto("main");
      igual(git(prod, "rev-list", "--count", antes + "..main"), "3", "la versión sube con sus 3 commits");
      const r = await new Promise((ok) => execFile("bash", [FONDO, prod.replace(/\\/g, "/"), c, antes], { windowsHide: true, encoding: "utf8", timeout: 240000,
        env: env({ SUITE_CMD: "exit 1", SUITE_ESPERA_SEG: "1" }) }, (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
      igual(r.rc, 1, "suite-fondo.sh sale con 1 (" + r.out.slice(-300) + ")");
      igual(git(prod, "diff", "--name-only", antes, "main"), "", "main vuelve entero a " + antes + " (sin WIP de la versión a medias)");
      igual(fs.existsSync(path.join(prod, "server.js")) || fs.existsSync(path.join(prod, "pruebas", "te-toca-auditor.js")), false, "sin el server.js ni el test de los WIP");
      igual(git(prod, "rev-list", "--count", c + "..main"), "1", "un solo commit de revert");
      igual(git(prod, "merge-base", "--is-ancestor", c, "main"), "", "sin reescribir main");
      casa(ultima(), new RegExp("rama=--deshacer .*DESHECHO " + c), "línea DESHECHO en subidas.log");
      igual(limpio(), "", "árbol limpio");
    });

    await prueba("v803 A: «sube.sh --deshacer <commit>» sin base busca el «antes» en su línea PREPARADA de subidas.log y deshace la versión entera", async () => {
      const antes = corto("main");
      version("v2", [["otro.js", "wip\n"], ["app.js", "v2\n"]]);
      await sube("v2"); const c = corto("main");
      const r = await corre(SUBE, ["--deshacer", c]);
      igual(r.rc, 0, "sale con 0 (" + r.out.slice(-300) + ")");
      igual(git(prod, "diff", "--name-only", antes, "main"), "", "main vuelve entero a " + antes);
      igual(git(prod, "rev-list", "--count", c + "..main"), "1", "un solo commit de revert");
    });

    await prueba("v803 A2: ya revertida y main siguió (ya revertida antes) → conflicto: aborta limpio, main y el árbol como estaban", async () => {
      const antes = corto("main");
      version("v3", [["app.js", "v3\n"], ["nuevo.js", "v3\n"]]);
      await sube("v3"); const c = corto("main");
      escribe(prod, "app.js", "despues\n"); git(prod, "commit", "-qam", "main sigue tocando app.js");
      const cabeza = git(prod, "rev-parse", "main");
      const r = await corre(SUBE, ["--deshacer", c, antes]);
      igual(r.rc, 1, "sale con 1 (" + r.out.slice(-300) + ")");
      igual(git(prod, "rev-parse", "main"), cabeza, "main no se mueve");
      igual(limpio(), "", "árbol limpio (sin conflictos ni revert a medias)");
      igual(fs.readFileSync(path.join(prod, "nuevo.js"), "utf8").trim(), "v3", "lo que se había revertido antes del conflicto vuelve");
      igual(fs.existsSync(path.join(prod, ".git", "sequencer")) || fs.existsSync(path.join(prod, ".git", "REVERT_HEAD")), false, "sin revert en curso");
      casa(ultima(), new RegExp("rama=--deshacer .*PARADA: revert de " + c + " con conflicto"), "línea PARADA");
      escribe(prod, "app.js", "v0\n"); fs.rmSync(path.join(prod, "nuevo.js")); git(prod, "add", "-A"); git(prod, "commit", "-qm", "vuelve a v0");
    });

    await prueba("v803 B: dos versiones preparadas seguidas sin aplicar → la marca guarda el «antes» de PROD y la vuelta atrás del botón se lleva las dos", async () => {
      fs.rmSync(MARCA, { force: true }); fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 10, 6];
      const prodAntes = corto("main");
      version("v797c", [["app.js", "v797c\n"]]); await sube("v797c");
      version("v798", [["b.js", "v798\n"]]); await sube("v798");
      const m = JSON.parse(fs.readFileSync(MARCA, "utf8"));
      igual([m.rama, m.antes], ["v798", prodAntes], "marca: rama v798 y antes = lo que hay en PROD");
      const r = await corre(AHORA, []);
      igual(r.rc, 1, "«toca» 6→10 revierte (" + r.out.slice(-300) + ")");
      igual(git(prod, "diff", "--name-only", prodAntes, "main"), "", "PROD vuelve entero a " + prodAntes + " (sin la v797c)");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
