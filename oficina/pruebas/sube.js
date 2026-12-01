// sube.js - v652: herramientas/sube.sh con un repo de juguete temporal (remoto desnudo + «producción» en main). Sin red ni Slack:
// tests, reinicio y humo de mentira (SUBE_TESTS, SUBE_REINICIO y un servidor http local). La puerta es la de verdad.
// v780 (#309): sube.sh ya no reinicia: deja .evidencia/version-preparada.json y «PREPARADA» en subidas.log; el reinicio, el humo y
// la vuelta atrás («HUMO FALLA») son de herramientas/actualizar-ahora.sh (el botón «Actualizar ahora»), con el mismo arnés.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");
const SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh"), AHORA = path.join(__dirname, "..", "..", "herramientas", "actualizar-ahora.sh");
// v678: SUBE_PUERTA_PRUEBAS para un equipo sin la puerta de casa (el portátil); sin ella, la de verdad
const PUERTA = process.env.SUBE_PUERTA_PRUEBAS || path.join(__dirname, "..", "..", "herramientas", "puerta_main.py");   // copia del repo

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh (v652: de rama lista a producción en un comando)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-")), remoto = path.join(base, "remoto.git"), prod = path.join(base, "prod");
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (cwd, f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); };
  let estadoHumo = 200; const REIN = path.join(base, "reinicios");
  const nRein = (f) => fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").length - 1 : 0;
  // v791: la oficina lista da listo:true con hilos; «modo» = {f: fichero de reinicios, ms}: tras el 1.er reinicio responde 200 pero
  // /api/estado da {"listo":false} (aún arrancando) durante ms desde la hora del reinicio (mtime del fichero); sin ms, hasta el 2.º reinicio
  const LISTA = '{"listo":true,"hilos":[{"ts":"1","caja":"marcha"}]}'; let modo = null;
  const relojReal = () => performance.timeOrigin + performance.now();   // correr.js fija Date.now()
  const srv = http.createServer((q, r) => { const n = nRein(REIN); r.statusCode = estadoHumo === 500 && n >= 2 ? 200 : estadoHumo;
    const arrancando = modo && nRein(modo.f) === 1 && (modo.ms == null || relojReal() - fs.statSync(modo.f).mtimeMs < modo.ms);
    r.end(q.url.includes("/api/estado") ? (arrancando ? '{"listo":false}' : LISTA) : "ok"); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const LOG = path.join(base, "subidas.log"), RELEVO = path.join(base, "relevo.md");
  const corre = (guion, args, extra = {}) => new Promise((ok) => execFile("bash", [guion, ...args], { windowsHide: true, cwd: prod, encoding: "utf8", timeout: 120000, env: { ...process.env,
    SUBE_REPO: prod, SUBE_TESTS: "true", SUBE_REINICIO: "true", SUBE_VIGILA: "0", SUBE_PUERTA: PUERTA, SUBE_LOG: LOG, SUBE_RELEVO: RELEVO,
    SUBE_HUMO_URL: "http://127.0.0.1:" + srv.address().port, SUBE_HUMO_SEG: "4", SUBE_HUMO_CADA: "1", SUBE_SUITE_FONDO: "0", SUBE_OK_TERCEROS: "0", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...extra } },
    (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  const sube = (rama, extra) => corre(SUBE, [rama], extra), ahora = (extra) => corre(AHORA, [], extra);
  const MARCA = () => path.join(prod, ".evidencia", "version-preparada.json"), rein = (f) => ({ SUBE_REINICIO: "echo x >> '" + f.replace(/\\/g, "/") + "'" });
  const rama = (n, f, t, msg, desde = "main") => { git(prod, "branch", n, desde); const wt = path.join(base, "wt-" + n); git(prod, "worktree", "add", "-q", wt, n);
    escribe(wt, f, t); git(wt, "add", "-A"); git(wt, "commit", "-qm", msg); git(prod, "worktree", "remove", "--force", wt); };
  try {
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", remoto], { windowsHide: true });
    execFileSync("git", ["clone", "-q", remoto, prod], { windowsHide: true, stdio: "ignore" });
    git(prod, "checkout", "-q", "-b", "main"); escribe(prod, "app.js", "v0\n"); escribe(prod, ".gitignore", ".evidencia/\n"); git(prod, "add", "-A"); git(prod, "commit", "-qm", "inicio"); git(prod, "push", "-q", "origin", "main");

    await prueba("sube.sh: rama que hace ff → main y el remoto en la rama, marca PREPARADA sin reiniciar y UNA línea con segundos por paso; actualizar-ahora.sh con humo bien la estrena", async () => {
      rama("v1", "app.js", "v1\n", "v1: cambio; test app.js (rojo→verde)");
      const R1 = path.join(base, "reinicios-v1"), r = await sube("v1", rein(R1));
      igual(r.rc, 0, "código de salida (" + r.out.slice(-400) + ")");
      igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "v1"), "main = v1");
      igual(git(prod, "rev-parse", "origin/main"), git(prod, "rev-parse", "v1"), "push hecho");
      const l = fs.readFileSync(LOG, "utf8").trim().split("\n");
      igual(l.length, 1, "una línea por subida");
      casa(l[0], /rama=v1 \| commit=\w+ antes=\w+ \| t: rebase=\d+ tests=\d+ puerta=\d+ ff_push=\d+ preparada=\d+ total=\d+ .*\| PREPARADA: espera «Actualizar ahora»$/, "línea de subidas.log");
      igual(fs.existsSync(path.join(prod, ".evidencia", "v1.md")), false, "sin .md de evidencia por versión");
      igual(nRein(R1), 0, "sube.sh no reinicia");
      const m = JSON.parse(fs.readFileSync(MARCA(), "utf8"));
      igual(m.rama + " " + m.nuevo, "v1 " + git(prod, "rev-parse", "--short", "main"), "marca version-preparada.json");
      const a = await ahora(rein(R1));
      igual(a.rc, 0, "actualizar-ahora.sh (" + a.out.slice(-400) + ")"); igual(nRein(R1), 1, "un reinicio");
      igual(fs.existsSync(MARCA()), false, "la marca se gasta");
      casa(fs.readFileSync(LOG, "utf8").trim().split("\n").pop(), /rama=v1 .*t: reinicio=\d+ humo=\d+ .*\| ACTUALIZADO con el botón: OK$/, "línea del botón");
    });

    await prueba("sube.sh: rama atrasada (rebase solo) queda PREPARADA; actualizar-ahora.sh con humo que falla → git revert de lo subido, push, aviso y línea «HUMO FALLA»", async () => {
      rama("v2", "app.js", "v2\n", "v2: rompe el arranque; test x antes: rojo, despues: verde");
      escribe(prod, "otro.txt", "x\n"); git(prod, "add", "-A"); git(prod, "commit", "-qm", "main avanza"); git(prod, "push", "-q", "origin", "main");
      const antes = git(prod, "rev-parse", "main"); estadoHumo = 500;
      // el humo falla con lo nuevo; tras el segundo reinicio (el de la vuelta atrás) vuelve a dar 200
      const r = await sube("v2", rein(REIN));
      igual(r.rc, 0, "sube.sh (" + r.out.slice(-400) + ")"); igual(nRein(REIN), 0, "sube.sh no reinicia");
      igual(fs.readFileSync(path.join(prod, "app.js"), "utf8").trim(), "v2", "main con v2");
      casa(fs.readFileSync(LOG, "utf8").trim().split("\n").pop(), /rama=v2 .*\| PREPARADA: espera «Actualizar ahora»$/, "línea PREPARADA");
      const a = await ahora(rein(REIN)); estadoHumo = 200;
      igual(a.rc, 1, "código de salida de actualizar-ahora.sh");
      igual(fs.readFileSync(path.join(prod, "app.js"), "utf8").trim(), "v1", "producción vuelve a lo de antes");
      casa(git(prod, "log", "-1", "--format=%s"), /^Revert "v2/, "es un git revert");
      igual(git(prod, "merge-base", "--is-ancestor", antes, "main") === "", true, "sin reescribir main");
      igual(git(prod, "rev-parse", "origin/main"), git(prod, "rev-parse", "main"), "revert empujado");
      casa(fs.readFileSync(LOG, "utf8").trim().split("\n").pop(), /rama=v2 .*vuelta=\d+.*HUMO FALLA: revertido/, "línea de la subida");
      casa(fs.readFileSync(RELEVO, "utf8"), /v2 subida y REVERTIDA/, "aviso en el relevo");
    });

    await prueba("sube.sh: sin test rojo→verde declarado, o tocando envíos a terceros, para sin tocar main", async () => {
      const m0 = git(prod, "rev-parse", "main");
      rama("v3", "app.js", "v3\n", "v3: sin evidencia");
      const r = await sube("v3");
      igual(r.rc, 1, "código"); casa(r.out, /no declara ningún test rojo→verde/, "motivo");
      rama("v4", "oficina/privados.js", "x\n", "v4: privados (rojo→verde)");
      const r4 = await sube("v4");
      igual(r4.rc, 1, "código"); casa(r4.out, /envíos a terceros/, "motivo");
      igual(git(prod, "rev-parse", "main"), m0, "main sin tocar");
      rama("v5", "LEEME.md", "doc\n", "v5: solo documentación");
      igual((await sube("v5")).rc, 0, "solo documentación sube sin test");
    });

    await prueba("sube.sh (p1): tests de zona en lotes: un fallo en un lote para la subida; uno que pasa al repetir sube y lo dice en subidas.log", async () => {
      const dir = path.join(base, "lotes"); fs.mkdirSync(dir, { recursive: true }); const falso = path.join(dir, "correr.js");
      fs.writeFileSync(falso, require("./correr-lotes.js").FALSO);
      const LOTES = path.join(__dirname, "..", "..", "herramientas", "correr-lotes.js").replace(/\\/g, "/");
      const conLotes = (fichs) => ({ SUBE_TESTS: "node '" + LOTES + "'", LOTES_CORRER: falso, LOTES_N: "3", OFICINA_PRUEBAS_FICHEROS: fichs, LOTES_TIEMPOS: path.join(dir, "t.json") });
      const m0 = git(prod, "rev-parse", "main");
      rama("v6", "app.js", "v6\n", "v6: algo; test x antes: rojo, despues: verde");
      const r = await sube("v6", conLotes("bien1.js,malo.js,bien2.js"));
      igual(r.rc, 1, "código"); casa(r.out, /malo\.js falla/, "dice qué falla");
      igual(git(prod, "rev-parse", "main"), m0, "main sin tocar");
      casa(fs.readFileSync(LOG, "utf8").trim().split("\n").pop(), /rama=v6 .*tests=1 ficheros 2_bien_1_mal en_3_a_la_vez .*PARADA: tests de zona en rojo/, "línea de la parada");
      const r2 = await sube("v6", conLotes("bien1.js,inestable.js,bien2.js"));
      igual(r2.rc, 0, "código (" + r2.out.slice(-300) + ")"); igual(git(prod, "rev-parse", "main"), git(prod, "rev-parse", "v6"), "main = v6");
      casa(fs.readFileSync(LOG, "utf8").trim().split("\n").pop(), /rama=v6 .*3_bien_0_mal en_3_a_la_vez reintento_pasado=inestable\.js .*\| PREPARADA: espera «Actualizar ahora»$/, "la línea dice el reintento");
    });

    // v791 (un arreglo revertido con humo de 61 s: la oficina respondía 200 pero /api/estado {listo:false} sin hilos al minuto de arrancar)
    const lento = { SUBE_HUMO_SEG: "2", SUBE_HUMO_MAX_SEG: "8", SUBE_HUMO_CADA: "1" };
    const prepara = async (n) => { rama(n, "app.js", n + "\n", n + ": cambio; test x antes: rojo, despues: verde"); const s = await sube(n);
      igual(s.rc, 0, "sube.sh " + n + " (" + s.out.slice(-300) + ")"); return git(prod, "rev-parse", "main"); };
    const humoDe = (l) => +((l.match(/humo=(\d+)/) || [])[1] || -1);

    await prueba("actualizar-ahora.sh v791: la oficina tarda 4 s en tener hilos (200 y listo:false) → espera, OK y sin vuelta atrás aunque SUBE_HUMO_SEG sea 2", async () => {
      const m = await prepara("v7"), R = path.join(base, "reinicios-v7"); modo = { f: R, ms: 4000 };
      const a = await ahora({ ...rein(R), ...lento }); modo = null;
      igual(a.rc, 0, "código de salida (" + a.out.slice(-400) + ")"); igual(nRein(R), 1, "un solo reinicio (sin vuelta atrás)");
      igual(git(prod, "rev-parse", "main"), m, "main sigue en v7");
      const l = fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
      casa(l, /rama=v7 .*t: reinicio=\d+ humo=\d+ .*\| ACTUALIZADO con el botón: OK$/, "línea ACTUALIZADO");
      igual(humoDe(l) >= 3, true, "humo = lo que tardó en estar lista (" + humoDe(l) + " s)");
      casa(a.out, /aún arrancando/, "dice que espera");
    });

    await prueba("actualizar-ahora.sh v791: la oficina responde pero nunca tiene hilos → FALLA al llegar a SUBE_HUMO_MAX_SEG, git revert y línea «HUMO FALLA»", async () => {
      await prepara("v8"); const R = path.join(base, "reinicios-v8"); modo = { f: R };
      const a = await ahora({ ...rein(R), ...lento, SUBE_HUMO_MAX_SEG: "6" }); modo = null;
      igual(a.rc, 1, "código de salida (" + a.out.slice(-400) + ")"); igual(nRein(R), 2, "el reinicio y el de la vuelta atrás");
      igual(fs.readFileSync(path.join(prod, "app.js"), "utf8").trim(), "v7", "producción vuelve a v7");
      casa(git(prod, "log", "-1", "--format=%s"), /^Revert "v8/, "es un git revert");
      const l = fs.readFileSync(LOG, "utf8").trim().split("\n").pop();
      casa(l, /rama=v8 .*humo=\d+ vuelta=\d+.*HUMO FALLA: revertido/, "línea HUMO FALLA");
      igual(humoDe(l) >= 6, true, "esperó hasta el máximo (" + humoDe(l) + " s)");
      casa(a.out, /FALLA \(\/api\/estado sin hilos/, "dice por qué");
    });

    await prueba("actualizar-ahora.sh v791: dos «Actualizar ahora» seguidos → el segundo no hace nada (ni reinicia ni gasta la marca) y el primero estrena", async () => {
      await prepara("v9"); const R = path.join(base, "reinicios-v9"); modo = { f: R, ms: 4000 };
      const p1 = ahora({ ...rein(R), ...lento });
      for (let i = 0; i < 100 && nRein(R) < 1; i++) await new Promise((ok) => setTimeout(ok, 100));   // el primero ya reinició: está en el humo
      const b = await ahora({ ...rein(R), ...lento }), a = await p1; modo = null;
      igual(b.rc, 0, "el segundo sale con 0 (" + b.out.slice(-300) + ")");
      casa(b.out, /ya hay otra actualización en marcha \(pid \d+\): esta no hace nada/, "el segundo lo dice");
      igual(a.rc, 0, "el primero (" + a.out.slice(-400) + ")"); igual(nRein(R), 1, "un solo reinicio");
      igual(fs.existsSync(MARCA()), false, "la marca la gastó el primero");
      const ls = fs.readFileSync(LOG, "utf8").trim().split("\n");
      casa(ls.pop(), /rama=v9 .*\| ACTUALIZADO con el botón: OK$/, "línea del primero"); casa(ls.pop(), /rama=v9 .*\| PREPARADA/, "y ninguna del segundo");
      igual(fs.existsSync(path.join(prod, ".evidencia", "actualizar-ahora.pid")), false, "el cerrojo se suelta al acabar");
    });
  } finally { srv.close(); try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) {} }
};
