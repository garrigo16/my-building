// deshacer-audita.js - v808: la suite de fondo deshizo una versión y el botón la estrenó con «toca» 9→10 sin ninguna línea en
// .evidencia/auditor-toca.log: la regla del auditor dentro del servidor era de esa versión y se fue con ella, y el temporizador del servidor no corre hasta un minuto después de arrancar. Comprueba, en
// un repo de juguete con una oficina falsa (que, como la de verdad, saca de «Te toca» lo apuntado en fuera-de-ti.json):
// A) estrenar con el botón un deshecho (marca rama=--deshacer) corre el auditor justo tras el humo y ANTES de medir «toca»: línea en
//    el log del auditor, el hilo en fuera-de-ti.json y «toca» 9→9 (no 9→10); el estreno normal de antes no lo corre (control);
// A2) un deshecho que sin el auditor subiría «toca» más del tope (6→10) ya no lo revierte la guardia: el deshecho se queda;
// B) la vuelta atrás g) del botón también pasa por el auditor tras su humo.
// Nada de ~/.canal-logs real ni de la oficina de verdad (4317): HOME/USERPROFILE, AUDITOR_LOGS y AUDITOR_LOG van a una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const SUBE = path.join(HERR, "sube.sh"), AHORA = path.join(HERR, "actualizar-ahora.sh");
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(HERR, "puerta_main.py");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("el auditor de «Te toca» corre solo tras estrenar un deshecho o una vuelta atrás (v808)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "deshacer-audita-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const CASA = path.join(base, "casa"), LOGS = path.join(base, "casa", ".canal-logs"), ALOG = path.join(base, "auditor-toca.log");
  fs.mkdirSync(LOGS, { recursive: true });
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { windowsHide: true, cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  const REIN = path.join(base, "reinicios");
  const reinicios = () => (fs.existsSync(REIN) ? fs.readFileSync(REIN, "utf8").split("\n").length - 1 : 0);
  const fuera = () => { try { return JSON.parse(fs.readFileSync(path.join(LOGS, "fuera-de-ti.json"), "utf8")) || {}; } catch (e) { return {}; } };
  // un tema con encargo abierto a Claude sin contestar (b) del auditor): en la oficina buena la regla del servidor ya lo tenía fuera
  const T0 = 1796100000000;
  const malo = (ts) => ({ ts, titulo: "Tema " + ts + " · encargo a Claude", msgs: [
    { quien: "Humano", t: T0, texto: "*Hilo: Tema " + ts + "*\n🎯 Objetivo: revisar el informe" },
    { quien: "Coo", t: T0 + 60e3, texto: "Va para Claude. [lo hace: Claude — revisar el informe de " + ts + "]" }], git: [] });
  // por reinicio: cuántos «toca» limpios hay y qué temas con encargo abierto salen en «Te toca» (si no están en fuera-de-ti.json)
  let tocaPorReinicio = [9], malosPorReinicio = [[]];
  const srv = http.createServer((q, r) => {
    if (!q.url.includes("/api/estado")) return r.end("ok");
    const n = reinicios(), k = (a) => a[Math.min(n, a.length - 1)];
    const toca = k(tocaPorReinicio), f = fuera(), hilos = [], deTi = [];
    for (let i = 0; i < 20; i++) hilos.push({ ts: "b" + i, titulo: "limpio " + i, msgs: [], caja: i < toca ? "toca" : "marcha" });
    deTi.push({ tipo: "hilo", hilo: "b0", titulo: "limpio 0" });   // control: uno limpio en «Te toca» que el auditor no toca
    for (const ts of k(malosPorReinicio)) { const h = malo(ts), sale = !f[ts]; hilos.push({ ...h, caja: sale ? "toca" : "marcha" }); if (sale) deTi.push({ tipo: "hilo", hilo: ts, titulo: h.titulo }); }
    r.end(JSON.stringify({ listo: true, hilos, deTi }));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const LOG = path.join(base, "subidas.log"), RELEVO = path.join(base, "relevo.md"), ESC = path.join(base, "escalados.log");
  // sin SUBE_AQUI/SUBE_COPIA heredados: dentro de sube.sh apuntaban al herramientas/ del repo de PROD y el botón corría su auditor
  // viejo, que escribía en el .evidencia/auditor-toca.log de verdad
  const entorno = { ...process.env }; for (const k of ["SUBE_TOCA_MAX", "SUBE_AUDITOR", "SUBE_AQUI", "SUBE_COPIA"]) delete entorno[k];
  const env = (extra) => ({ ...entorno, SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "echo x >> '" + REIN.replace(/\\/g, "/") + "'", SUBE_VIGILA: "0",
    SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO, SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_HUMO_CADA: "1",
    SUBE_SUITE_FONDO: "0", SUBE_TOCA_SEG: "10", SUBE_OK_TERCEROS: "0", OFICINA_ESCALADOS_LOG: ESC, SUITE_CERROJO: path.join(base, "suite.cerrojo"),
    GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra });
  const corre = (script, args, extra = {}) => new Promise((ok) => execFile("bash", [script, ...args], { windowsHide: true, cwd: prod, encoding: "utf8", timeout: 120000, env: env(extra) },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  // el botón, con la casa de pruebas (HOME/USERPROFILE: el ~/.canal-logs por defecto del auditor) y su log fuera de .evidencia
  const boton = () => corre(AHORA, [], { HOME: CASA, USERPROFILE: CASA, AUDITOR_LOGS: LOGS, AUDITOR_LOG: ALOG, SUBE_AUDITOR_SEG: "10" });
  const sube = async (rama) => { const s = await corre(SUBE, [rama]); igual(s.rc, 0, "sube.sh " + rama + " sale con 0 (" + s.out.slice(-300) + ")"); return s; };
  const version = (n, pasos) => { git(prod, "branch", n, "main"); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    pasos.forEach(([f, t], i) => { escribe(wt, f, t); git(wt, "add", "-A"); git(wt, "commit", "-qm", i < pasos.length - 1 ? "WIP " + n + " " + i : "COMMIT: " + n + "; test x antes: rojo, despues: verde"); });
    git(prod, "worktree", "remove", "--force", wt); };
  const corto = (r) => git(prod, "rev-parse", "--short", r);
  const ultima = () => fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
  const alog = () => (fs.existsSync(ALOG) ? fs.readFileSync(ALOG, "utf8") : "");
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" });
    git(prod, "config", "core.autocrlf", "false");   // v803: racy git + CRLF
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); escribe(prod, ".gitignore", ".evidencia/\n");
    git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await prueba("v808 A: deshecho que sin auditor daba «toca» 9→10 → el auditor corre tras el humo del deshecho, antes de medir «toca»", async () => {
      tocaPorReinicio = [9, 9, 9]; malosPorReinicio = [[], [], ["1796049000.000001"]];
      const antes = corto("main");
      version("v801", [["server.js", "regla del auditor\n"], ["app.js", "v801\n"]]); await sube("v801");
      const e = await boton();   // estreno normal de v801 (control: sin auditor)
      igual(e.rc, 0, "estreno de v801 OK (" + e.out.slice(-300) + ")");
      igual([/auditor de «Te toca»/.test(e.out), / auditor=/.test(ultima())], [false, false], "el estreno normal no corre el auditor");
      const c = corto("main"), d = await corre(SUBE, ["--deshacer", c]);
      igual(d.rc, 0, "sube.sh --deshacer sale con 0 (" + d.out.slice(-300) + ")");
      const r = await boton();
      igual(r.rc, 0, "el botón estrena el deshecho (" + r.out.slice(-400) + ")");
      casa(r.out, /auditor de «Te toca» tras el deshecho \(--deshacer\)/, "el botón corre el auditor tras el humo del deshecho");
      casa(alog(), /fuera de Te toca \| 1796049000\.000001 \| .*b\) encargo abierto a Claude/, "línea en el log del auditor con el tema y la causa");
      igual(Object.keys(fuera()), ["1796049000.000001"], "solo ese tema en fuera-de-ti.json (el limpio b0 sigue en «Te toca»)");
      casa(ultima(), /rama=--deshacer .* auditor=\d+.*toca_antes=9 toca_despues=9 .*ACTUALIZADO/, "subidas.log: paso auditor= y «toca» 9→9 (sin el auditor, 9→10)");
      igual(git(prod, "diff", "--name-only", antes, "main"), "", "main sigue deshecho");
    });

    await prueba("v808 A2: un deshecho que sin el auditor subiría «toca» 6→10 (más del tope) no lo revierte la guardia: el deshecho se queda", async () => {
      fs.rmSync(REIN, { force: true });
      const m4 = ["1796049100.000001", "1796049100.000002", "1796049100.000003", "1796049100.000004"];
      tocaPorReinicio = [6, 6, 6]; malosPorReinicio = [[], [], m4];
      const antes = corto("main");
      version("v2", [["app.js", "v2\n"]]); await sube("v2");
      igual((await boton()).rc, 0, "estreno de v2 OK");
      const c = corto("main"); igual((await corre(SUBE, ["--deshacer", c])).rc, 0, "deshecho preparado");
      const r = await boton();
      igual(r.rc, 0, "el estreno del deshecho pasa la guardia (" + r.out.slice(-400) + ")");
      igual(m4.every((ts) => fuera()[ts]), true, "los 4 temas en fuera-de-ti.json");
      casa(ultima(), /toca_antes=6 toca_despues=6 .*ACTUALIZADO/, "«toca» 6→6");
      igual(git(prod, "diff", "--name-only", antes, "main"), "", "main sigue deshecho (la versión mala no vuelve)");
    });

    await prueba("v808 B: la vuelta atrás g) del botón («toca» 6→12) también pasa por el auditor tras su humo", async () => {
      fs.rmSync(REIN, { force: true });
      tocaPorReinicio = [6, 12, 6]; malosPorReinicio = [[], [], ["1796049200.000001"]];
      const antes = corto("main");
      version("v3", [["app.js", "v3\n"]]); await sube("v3");
      const r = await boton();
      igual(r.rc, 1, "«toca» 6→12 revierte (" + r.out.slice(-400) + ")");
      casa(r.out, /auditor de «Te toca» tras la vuelta atrás/, "el auditor corre tras el humo de la vuelta atrás");
      casa(alog(), /fuera de Te toca \| 1796049200\.000001 \|/, "línea en el log del auditor");
      igual(git(prod, "diff", "--name-only", antes, "main"), "", "PROD vuelve a " + antes);
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
