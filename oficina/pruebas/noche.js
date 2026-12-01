// noche.js (pruebas) - v653: herramientas/noche.js con un repo de juguete: su «suite» (un correr.js de mentira) falla si app.txt
// dice «malo». Tres commits de hoy (bien, MALO, otro): la noche encuentra el malo, lo deshace con sube.sh --deshacer (git revert,
// push, reinicio y humo de mentira) y avisa. Con la suite verde, solo una línea.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const NOCHE = path.join(__dirname, "..", "..", "herramientas", "noche.js"), SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh");
const FALSO = `const t = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "app.txt"), "utf8");
const malo = /malo/.test(t), f = process.argv[2] || "";
if (f && !"test app".includes(f)) { console.log("0 bien, 0 mal"); process.exit(0); }
console.log(malo ? "  ✘ test app\\n      roto" : "  ✔ test app"); console.log(malo ? "0 bien, 1 mal" : "1 bien, 0 mal"); process.exit(malo ? 1 : 0);\n`;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("noche.js (v653: la suite completa de noche, y si sale roja, el revert del culpable)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "noche-p-")), remoto = path.join(base, "r.git"), prod = path.join(base, "prod");
  const ENV = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
  const git = (fecha, ...a) => execFileSync("git", a, { windowsHide: true, cwd: prod, encoding: "utf8", env: { ...process.env, ...ENV, ...(fecha ? { GIT_AUTHOR_DATE: fecha, GIT_COMMITTER_DATE: fecha } : {}) } }).trim();
  const commit = (txt, msg, fecha) => { fs.writeFileSync(path.join(prod, "app.txt"), txt); git(fecha, "add", "-A"); git(fecha, "commit", "-qm", msg); };
  const srv = http.createServer((q, r) => r.end(q.url.includes("/api/estado") ? '{"hilos":[]}' : "ok"));
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const RELEVO = path.join(base, "relevo.md"), LOG = path.join(prod, ".evidencia", "noche.log");
  const noche = () => new Promise((ok) => execFile(process.execPath, [NOCHE], { windowsHide: true, timeout: 300000, encoding: "utf8", env: { ...process.env, ...ENV,
    NOCHE_REPO: prod, NOCHE_RELEVO: RELEVO, NOCHE_SUBE: SUBE, SUBE_REINICIO: "true", SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4",
    SUBE_LOG: path.join(base, "subidas.log"), SUBE_RELEVO: RELEVO } }, (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" }); git(null, "checkout", "-q", "-b", "main");
    fs.mkdirSync(path.join(prod, "oficina", "pruebas"), { recursive: true }); fs.writeFileSync(path.join(prod, "oficina", "pruebas", "correr.js"), FALSO);
    fs.writeFileSync(path.join(prod, ".gitignore"), "*.log\n");
    const ayer = new Date(Date.now() - 48 * 3600e3).toISOString();
    commit("bien 0\n", "inicio", ayer); git(null, "push", "-q", "origin", "main");

    await prueba("noche.js: suite verde → una línea «VERDE» y nada más", async () => {
      const r = await noche(); igual(r.rc, 0, "código (" + r.out + ")");
      casa(fs.readFileSync(LOG, "utf8"), /suite completa VERDE: 1 bien, 0 mal/, "línea");
      igual(fs.existsSync(RELEVO), false, "sin aviso");
    });
    await prueba("noche.js: suite roja → encuentra el commit culpable de hoy, lo revierte (git revert), empuja y avisa", async () => {
      commit("bien 1\n", "c1 bien"); commit("malo\n", "c2 MALO"); fs.writeFileSync(path.join(prod, "otro.txt"), "x"); git(null, "add", "-A"); git(null, "commit", "-qm", "c3 otro");
      git(null, "push", "-q", "origin", "main");
      const r = await noche(); igual(r.rc, 0, "código (" + r.out + ")");
      casa(git(null, "log", "-1", "--format=%s"), /^Revert "c2 MALO"/, "revert del culpable (" + fs.readFileSync(LOG, "utf8") + ")");
      igual(fs.readFileSync(path.join(prod, "app.txt"), "utf8").trim(), "bien 1", "vuelve lo bueno");
      igual(fs.existsSync(path.join(prod, "otro.txt")), true, "los demás commits se quedan");
      igual(git(null, "rev-parse", "origin/main"), git(null, "rev-parse", "main"), "push");
      casa(fs.readFileSync(RELEVO, "utf8"), /rojo desde \w+ c2 MALO: revertido/, "aviso en el relevo");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
