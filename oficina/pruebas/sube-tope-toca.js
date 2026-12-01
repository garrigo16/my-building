// sube-tope-toca.js - v802: una versión se preparó con «SUBE_TOCA_MAX=7 bash sube.sh <rama>» (3 de
// margen + 4 entradas buscadas en «Te toca»), pero sube.sh solo prepara y la guardia de «toca» corre en actualizar-ahora.sh, que lanza
// el botón con el entorno de la oficina: medía con el tope por defecto (3) y la habría revertido otra vez (PROD 6→10).
// Ahora sube.sh escribe el tope en la marca (version-preparada.json, toca_max) y actualizar-ahora.sh lo lee de ahí (SUBE_TOCA_MAX
// del entorno manda; sin ninguno, 3). Si la versión anterior sigue sin aplicar, la nueva marca suma lo que aquella pasaba de 3.
// Repo de juguete y humo falso como sube-guardia-toca.js (el humo da N «toca» según los reinicios).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh");
const AHORA = path.join(__dirname, "..", "..", "herramientas", "actualizar-ahora.sh");
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(__dirname, "..", "..", "herramientas", "puerta_main.py");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh + actualizar-ahora.sh: el tope de «toca» viaja en la marca (v802)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-tope-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  const REIN = path.join(base, "reinicios"), MARCA = path.join(prod, ".evidencia", "version-preparada.json");
  const reinicios = () => (fs.existsSync(REIN) ? fs.readFileSync(REIN, "utf8").split("\n").length - 1 : 0);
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
  const entorno = { ...process.env }; delete entorno.SUBE_TOCA_MAX;   // (el de quien corre la suite no cuenta)
  const corre = (script, args, extra = {}) => new Promise((ok) => execFile("bash", [script, ...args], { windowsHide: true, cwd: prod, encoding: "utf8", timeout: 120000, env: { ...entorno,
    SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "echo x >> '" + REIN.replace(/\\/g, "/") + "'", SUBE_VIGILA: "0", SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO,
    SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_HUMO_CADA: "1", SUBE_SUITE_FONDO: "0", SUBE_TOCA_SEG: "10", SUBE_OK_TERCEROS: "0",
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra } },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  const sube = async (rama, extra) => { const s = await corre(SUBE, [rama], extra); igual(s.rc, 0, "sube.sh " + rama + " sale con 0 (" + s.out.slice(-300) + ")"); return s; };
  const ahora = (extra) => corre(AHORA, [], extra);   // el botón «Actualizar ahora» (sin SUBE_TOCA_MAX: el entorno de la oficina)
  const marca = () => JSON.parse(fs.readFileSync(MARCA, "utf8"));
  const rama = (n, msg) => { git(prod, "branch", n, "main"); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    escribe(wt, "app.js", n + "\n"); git(wt, "add", "-A"); git(wt, "commit", "-qm", msg || n + ": cambio; test x antes: rojo, despues: verde"); git(prod, "worktree", "remove", "--force", wt); };
  const ultima = () => fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" });
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await prueba("v802: «SUBE_TOCA_MAX=7 sube.sh» deja toca_max 7 en la marca y el botón (sin la variable) acepta «toca» 6→10 (la v797c)", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 10, 6];
      rama("v797c", "v797c: lo que v797b añade a «Te toca» es buscado; test x antes: rojo, despues: verde");
      await sube("v797c", { SUBE_TOCA_MAX: "7" });
      igual(marca().toca_max, 7, "toca_max en la marca");
      const r = await ahora();
      igual(r.rc, 0, "código de salida (" + r.out.slice(-400) + ")");
      igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "v797c"), "main = v797c (sin vuelta atrás)");
      igual(reinicios(), 1, "un reinicio (el del botón)");
      casa(ultima(), /rama=v797c .*toca_antes=6 toca_despues=10.*\| ACTUALIZADO con el botón: OK$/, "línea de subidas.log");
      casa(r.out, /máximo \+7/, "dice el tope que usa");
    });

    await prueba("v802: sube.sh sin SUBE_TOCA_MAX deja toca_max 3 y el botón revierte «toca» 6→10 como siempre (la v797b)", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 10, 6];
      rama("v797b"); await sube("v797b");
      igual(marca().toca_max, 3, "toca_max por defecto");
      const r = await ahora();
      igual(r.rc, 1, "código de salida (" + r.out.slice(-400) + ")");
      casa(ultima(), /rama=v797b .*TOCA 6→10: revertido/, "línea de subidas.log");
    });

    await prueba("v802: dos preparadas sin aplicar (7 y luego 5) → la marca suma lo que pasaba de 3: toca_max 9", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 15, 6];
      rama("a1"); await sube("a1", { SUBE_TOCA_MAX: "7" });
      rama("a2"); await sube("a2", { SUBE_TOCA_MAX: "5" });
      igual([marca().rama, marca().toca_max], ["a2", 9], "rama y toca_max de la marca");
      const r = await ahora();
      igual(r.rc, 0, "6→15 (+9) entra (" + r.out.slice(-400) + ")");
      casa(ultima(), /rama=a2 .*toca_antes=6 toca_despues=15.*ACTUALIZADO/, "línea de subidas.log");
    });

    await prueba("v802: SUBE_TOCA_MAX del entorno del botón manda sobre la marca (marca 7, entorno 1: 6→10 revierte)", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 10, 6];
      rama("e1"); await sube("e1", { SUBE_TOCA_MAX: "7" });
      const r = await ahora({ SUBE_TOCA_MAX: "1" });
      igual(r.rc, 1, "código de salida (" + r.out.slice(-400) + ")");
      casa(ultima(), /rama=e1 .*TOCA 6→10/, "línea de subidas.log");
    });

    await prueba("v802: marca vieja sin toca_max (preparada antes de v802) → tope 3", async () => {
      fs.rmSync(REIN, { force: true }); tocaPorReinicio = [6, 10, 6];
      rama("m1"); await sube("m1");
      const m = marca(); delete m.toca_max; fs.writeFileSync(MARCA, JSON.stringify(m));
      const r = await ahora();
      igual(r.rc, 1, "código de salida (" + r.out.slice(-400) + ")");
      casa(ultima(), /rama=m1 .*TOCA 6→10/, "línea de subidas.log");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
