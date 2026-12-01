// sube-guardia-cierres.js - v765: sube.sh (f3) guarda los hilos abiertos antes del
// reinicio y, tras el humo, falla con exit 3 (sin revertir) si alguno pasó a cerrado por un [hecho] de quien no es IA, o con un motivo
// no reconocido. El cierre por tiempo («sin nada pendiente a la vista») y el [hecho] de una IA no fallan. Repo de juguete como sube-guardia-toca.js.
// v780: sube.sh ya no reinicia (deja .evidencia/version-preparada.json); f3 corre en herramientas/actualizar-ahora.sh (botón
// «Actualizar ahora»). Cada caso: sube.sh <rama> (exit 0, marca) y luego actualizar-ahora.sh con la marca preparada.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh");
const AHORA = path.join(__dirname, "..", "..", "herramientas", "actualizar-ahora.sh");
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(__dirname, "..", "..", "herramientas", "puerta_main.py");   // copia del repo

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh + actualizar-ahora.sh: guardia de cierres (v765, v780)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-cierres-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  const REIN = path.join(base, "reinicios"), MARCA = path.join(prod, ".evidencia", "version-preparada.json");
  const reinicios = () => (fs.existsSync(REIN) ? fs.readFileSync(REIN, "utf8").split("\n").length - 1 : 0);
  // despues = cómo sale el hilo "T1" tras el reinicio (el resto, abierto antes y después); antes: 3 abiertos
  let despues = {}, pedidas = 0, rAnt = -1, estados = 0; const listoTras = 2;
  const srv = http.createServer((q, r) => {
    if (!q.url.includes("/api/estado")) return r.end("ok");
    estados++;
    const n = reinicios(); if (n !== rAnt) { rAnt = n; pedidas = 0; } pedidas++;
    if (n > 0 && pedidas <= listoTras) return r.end('{"listo":false,"hilos":[]}');
    const hilos = [{ ts: "T1", titulo: "Tema uno", estado: "marcha", caja: "marcha" }, { ts: "T2", titulo: "Tema dos", estado: "marcha", caja: "marcha" }, { ts: "T3", titulo: "Tema tres", estado: "marcha", caja: "marcha" }];
    if (n > 0) Object.assign(hilos[0], despues);
    r.end(JSON.stringify({ listo: true, hilos }));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const LOG = path.join(base, "subidas.log"), RELEVO = path.join(base, "relevo.md");
  const corre = (script, args, extra = {}) => new Promise((ok) => execFile("bash", [script, ...args], { windowsHide: true, cwd: prod, encoding: "utf8", timeout: 120000, env: { ...process.env,
    SUBE_AQUI: path.dirname(SUBE), SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "echo x >> '" + REIN.split(String.fromCharCode(92)).join("/") + "'", SUBE_VIGILA: "0", SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO,
    SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_HUMO_CADA: "1", SUBE_SUITE_FONDO: "0", SUBE_TOCA_SEG: "10", SUBE_OK_TERCEROS: "0",
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra } },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  const sube = (rama, extra) => corre(SUBE, [rama], extra);
  const ahora = (extra) => corre(AHORA, [], extra);   // el botón «Actualizar ahora»
  const rama = (n, f, t, msg) => { git(prod, "branch", n, "main"); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    escribe(wt, f, t); git(wt, "add", "-A"); git(wt, "commit", "-qm", msg); git(prod, "worktree", "remove", "--force", wt); };
  const ultima = () => fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
  const caso = async (nombre, n, cierre, rc, esperado) => prueba("actualizar-ahora.sh v765/v780: " + nombre, async () => {
    fs.rmSync(REIN, { force: true }); despues = cierre;
    rama(n, "app.js", n + "\n", n + ": cambio; test x antes: rojo, despues: verde");
    const s = await sube(n);
    igual(s.rc, 0, "sube.sh sale con 0 (" + s.out.slice(-400) + ")");
    igual(fs.existsSync(MARCA), true, "sube.sh deja la marca preparada");
    igual(reinicios(), 0, "sube.sh no reinicia");
    const r = await ahora();
    igual(fs.existsSync(MARCA), false, "actualizar-ahora.sh consume la marca");
    igual(reinicios(), 1, "un reinicio (el del botón)");
    igual(r.rc, rc, "código de salida (" + r.out.slice(-400) + ")");
    if (rc === 0) { igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", n), "main = " + n); casa(ultima(), /| ACTUALIZADO con el botón: OK$/, "línea de subidas.log"); }
    else { igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", n), "sin vuelta atrás: main sigue en " + n); casa(r.out, esperado, "lo dice por pantalla"); casa(ultima(), /CIERRES sin \[hecho\] válido/, "línea de subidas.log"); }
  });
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" });
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await caso("cierre por tiempo («sin nada pendiente a la vista») → sube (exit 0)", "c1", { estado: "cerrado", motivo: "sin nada pendiente a la vista" }, 0);
    await caso("[hecho] de una IA (Coo) → sube (exit 0)", "c2", { estado: "cerrado", motivo: "✔ cerrado en el hilo (hecho)", cerradoPor: "Coo" }, 0);
    await caso("[hecho] de «la oficina» → exit 3 sin revertir", "c3", { estado: "cerrado", motivo: "✔ cerrado en el hilo (hecho)", cerradoPor: "Oficina" }, 3, /Tema uno \(\[hecho\] de Oficina\)/);
    await caso("[hecho] sin saber quién → exit 3", "c4", { estado: "cerrado", motivo: "✔ cerrado en el hilo (hecho)" }, 3, /\[hecho\] de \?/);
    await caso("motivo de cierre no reconocido → exit 3", "c5", { estado: "cerrado", motivo: "cerrado porque sí" }, 3, /cerrado porque sí/);
    await prueba("sube.sh v780: ya no corre f3 (ni reinicia ni mira cierres aunque hubiera uno falso): sale con 0 y deja la marca", async () => {
      fs.rmSync(REIN, { force: true }); despues = { estado: "cerrado", motivo: "✔ cerrado en el hilo (hecho)", cerradoPor: "Oficina" }; estados = 0;
      rama("c6", "app.js", "c6\n", "c6: cambio; test x antes: rojo, despues: verde");
      const r = await sube("c6");
      igual(r.rc, 0, "código de salida (" + r.out.slice(-400) + ")");
      igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "c6"), "main = c6");
      igual(reinicios(), 0, "sin reinicio");
      igual(estados, 0, "no pregunta a /api/estado");
      igual(/cierres|f3\)/.test(r.out), false, "no habla de cierres");
      igual(JSON.parse(fs.readFileSync(MARCA, "utf8")).rama, "c6", "marca con la rama");
      casa(ultima(), /rama=c6 .*| PREPARADA: espera «Actualizar ahora»$/, "línea PREPARADA");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
