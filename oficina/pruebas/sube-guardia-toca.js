// sube-guardia-toca.js - v759: sube.sh mide
// cuántos hilos tienen caja «toca» en /api/estado antes del reinicio y, tras el humo, cuando /api/estado da listo:true; si sube
// más de SUBE_TOCA_MAX (3), es humo fallido: vuelta atrás sola (git revert, push, reinicio, humo) y aviso «toca X→Y».
// Repo de juguete como sube.js; el humo falso cuenta los reinicios y da un estado con N «toca» según la fase.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh");
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(__dirname, "..", "..", "herramientas", "puerta_main.py");   // copia del repo

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh: guardia de «toca» (v759)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-toca-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  const REIN = path.join(base, "reinicios");
  const reinicios = () => (fs.existsSync(REIN) ? fs.readFileSync(REIN, "utf8").split("\n").length - 1 : 0);
  // tocaPorReinicio[n] = nº de «toca» tras n reinicios (null = /api/estado sin listo, como el de sube.js); listoTras = peticiones
  // a /api/estado tras el reinicio antes de dar listo:true (la oficina recién arrancada tarda en calcular)
  let tocaPorReinicio = [], pedidas = 0, rAnt = -1; const listoTras = 2;
  const srv = http.createServer((q, r) => {
    if (!q.url.includes("/api/estado")) return r.end("ok");
    const n = reinicios(); if (n !== rAnt) { rAnt = n; pedidas = 0; } pedidas++;
    const toca = tocaPorReinicio[Math.min(n, tocaPorReinicio.length - 1)];
    if (toca == null) return r.end('{"hilos":[]}');
    if (n > 0 && pedidas <= listoTras) return r.end('{"listo":false,"hilos":[]}');
    const hilos = []; for (let i = 0; i < 20; i++) hilos.push({ ts: String(i), caja: i < toca ? "toca" : "marcha" });
    r.end(JSON.stringify({ listo: true, hilos }));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const LOG = path.join(base, "subidas.log"), RELEVO = path.join(base, "relevo.md");
  const sube = (rama, extra = {}) => new Promise((ok) => execFile("bash", [SUBE, rama], { cwd: prod, encoding: "utf8", timeout: 120000, env: { ...process.env,
    SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "echo x >> '" + REIN.replace(/\\/g, "/") + "'", SUBE_VIGILA: "0", SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO,
    SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_TOCA_SEG: "10", SUBE_OK_TERCEROS: "0",
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra } },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  const rama = (n, f, t, msg) => { git(prod, "branch", n, "main"); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    escribe(wt, f, t); git(wt, "add", "-A"); git(wt, "commit", "-qm", msg); git(prod, "worktree", "remove", "--force", wt); };
  const ultima = () => fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto]);
    execFileSync("git", ["clone", "-q", remoto, prod], { stdio: "ignore" });
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await prueba("sube.sh v759: «toca» 3→4 (sube 1, dentro del margen) → sube y la línea dice toca_antes=3 toca_despues=4", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [3, 4];
      rama("t1", "app.js", "t1\n", "t1: cambio; test x antes: rojo, despues: verde");
      const r = await sube("t1");
      igual(r.rc, 0, "código de salida (" + r.out.slice(-400) + ")");
      igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "t1"), "main = t1");
      casa(ultima(), /rama=t1 .*toca_antes=3 toca_despues=4.*\| OK$/, "línea de subidas.log");
      igual(fs.readFileSync(LOG, "utf8").trim().split("\n").length, 1, "una línea por subida");
    });

    await prueba("sube.sh v759: «toca» 3→17 → humo fallido: git revert de lo subido, push, reinicio y aviso «toca 3→17»", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [3, 17, 3];   // tras la vuelta atrás (2.º reinicio) vuelve a 3
      const antes = git(prod, "rev-parse", "main");
      rama("t2", "app.js", "t2\n", "t2: recalcula estados viejos; test x antes: rojo, despues: verde");
      const r = await sube("t2");
      igual(r.rc, 1, "código de salida (" + r.out.slice(-400) + ")");
      igual(fs.readFileSync(path.join(prod, "app.js"), "utf8").trim(), "t1", "producción vuelve a lo de antes");
      casa(git(prod, "log", "-1", "--format=%s"), /^Revert "t2/, "es un git revert");
      igual(git(prod, "merge-base", "--is-ancestor", antes, "main") === "", true, "sin reescribir main");
      igual(git(prod, "rev-parse", "origin/main"), git(prod, "rev-parse", "main"), "revert empujado");
      igual(reinicios(), 2, "reinicio tras el revert");
      casa(ultima(), /rama=t2 .*toca_antes=3 toca_despues=17.*TOCA 3→17.*revertido/, "línea de subidas.log");
      casa(fs.readFileSync(RELEVO, "utf8"), /t2 subida y REVERTIDA.*toca 3→17/, "aviso en el relevo");
      casa(r.out, /toca 3→17/, "lo dice por pantalla");
    });

    await prueba("sube.sh v759: sin /api/estado listo antes del reinicio → sin medida previa y no bloquea (aunque después haya 17)", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [null, 17];
      rama("t3", "app.js", "t3\n", "t3: cambio; test x antes: rojo, despues: verde");
      const r = await sube("t3");
      igual(r.rc, 0, "código de salida (" + r.out.slice(-400) + ")");
      igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "t3"), "main = t3");
      casa(ultima(), /rama=t3 .*toca_antes=- .*\| OK$/, "línea sin medida previa");
    });

    await prueba("sube.sh v759: SUBE_TOCA_MAX cambia el margen (3→5 con máximo 1 revierte)", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [3, 5, 3];
      rama("t4", "app.js", "t4\n", "t4: cambio; test x antes: rojo, despues: verde");
      const r = await sube("t4", { SUBE_TOCA_MAX: "1" });
      igual(r.rc, 1, "código de salida (" + r.out.slice(-400) + ")");
      casa(ultima(), /rama=t4 .*TOCA 3→5/, "línea");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
