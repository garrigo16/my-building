// sube-por-equipo.js - B1: herramientas/sube.sh toma la puerta (puerta_main.py) y el relevo de una config POR EQUIPO
// (~/.config/oficina/sube.env, o SUBE_CONFIG) y no de rutas fijas de casa (C:/Users/humano/...). Orden: variable de entorno >
// config > lo de casa solo si existe en este equipo. Sin puerta, para con mensaje claro y SIN tocar main (nunca se la salta).
// HOME, config y «lo de casa» simulados en una carpeta temporal (SUBE_PUERTA_DEFECTO / SUBE_RELEVO_DEFECTO hacen de casa).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync, execFile } = require("child_process");
const SUBE = path.join(__dirname, "..", "..", "herramientas", "sube.sh");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sube.sh por equipo (B1: puerta y relevo desde ~/.config/oficina/sube.env)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sube-equipo-")).replace(/\\/g, "/");
  const casaDir = base + "/casa", portatil = base + "/portatil", conf = portatil + "/.config/oficina";
  fs.mkdirSync(casaDir, { recursive: true }); fs.mkdirSync(conf, { recursive: true });
  const puertaCasa = casaDir + "/puerta_main.py", puertaPortatil = portatil + "/puerta/puerta_main.py";
  fs.writeFileSync(puertaCasa, "print('OK casa')\n");
  fs.mkdirSync(path.dirname(puertaPortatil), { recursive: true }); fs.writeFileSync(puertaPortatil, "print('OK portatil')\n");
  const limpio = { ...process.env }; for (const k of Object.keys(limpio)) if (/^SUBE_/.test(k)) delete limpio[k];
  const corre = (args, env, cwd = base) => new Promise((ok) => execFile("bash", [SUBE, ...args], { windowsHide: true, cwd, encoding: "utf8", timeout: 60000,
    env: { ...limpio, SUBE_LOG: base + "/subidas.log", ...env } }, (e, so, se) => ok({ rc: e ? e.code : 0, out: so + se })));
  try {
    await prueba("sube.sh por equipo: la config de ~/.config/oficina/sube.env manda sobre lo de casa (y la variable de entorno sobre la config)", async () => {
      fs.writeFileSync(conf + "/sube.env", "# portátil\r\nSUBE_PUERTA=\"" + puertaPortatil + "\"\r\nSUBE_RELEVO=" + portatil + "/relevo.md\r\nSUBE_REINICIO=echo malo\r\n");
      const r = await corre(["--rutas"], { HOME: portatil, SUBE_PUERTA_DEFECTO: puertaCasa, SUBE_RELEVO_DEFECTO: casaDir + "/relevo.md" });
      igual(r.rc, 0, "código (" + r.out.slice(-300) + ")");
      casa(r.out, new RegExp("puerta: " + puertaPortatil.replace(/[.\/]/g, "\\$&")), "puerta de la config");
      casa(r.out, /relevo: .*portatil\/relevo\.md/, "relevo de la config");
      casa(r.out, /config: .*\.config\/oficina\/sube\.env/, "dice qué config ha leído");
      const r2 = await corre(["--rutas"], { HOME: portatil, SUBE_PUERTA: puertaCasa, SUBE_PUERTA_DEFECTO: base + "/no-hay.py" });
      igual(r2.rc, 0, "código con variable (" + r2.out.slice(-300) + ")");
      casa(r2.out, /puerta: .*casa\/puerta_main\.py/, "la variable de entorno gana a la config");
    });

    await prueba("sube.sh por equipo: sin config, lo de casa solo si existe (este PC sigue igual sin configurar nada)", async () => {
      const vacio = base + "/vacio"; fs.mkdirSync(vacio, { recursive: true });
      const r = await corre(["--rutas"], { HOME: vacio, SUBE_PUERTA_DEFECTO: puertaCasa, SUBE_RELEVO_DEFECTO: casaDir + "/relevo.md" });
      igual(r.rc, 0, "código (" + r.out.slice(-300) + ")");
      casa(r.out, /puerta: .*casa\/puerta_main\.py/, "puerta de casa");
      casa(r.out, /relevo: .*casa\/relevo\.md/, "relevo de casa");
    });

    await prueba("sube.sh por equipo: en otro equipo sin puerta para con mensaje claro, antes de tests, y main no se mueve", async () => {
      const otro = base + "/otro"; fs.mkdirSync(otro, { recursive: true });
      const sinPuerta = { HOME: otro, SUBE_PUERTA_DEFECTO: base + "/no-hay/puerta_main.py", SUBE_PUERTA_REPO: base + "/no-hay/repo-puerta.py", SUBE_RELEVO_DEFECTO: base + "/no-hay/relevo.md" };
      const r = await corre(["--rutas"], sinPuerta);
      igual(r.rc, 1, "código --rutas sin puerta");
      casa(r.out, /falta la puerta.*SUBE_PUERTA.*sube\.env/s, "mensaje: qué falta y dónde ponerlo");
      // subida de verdad en un repo de juguete: para antes de los tests (SUBE_TESTS dejaría huella) y sin tocar main
      const prod = base + "/prod", huella = base + "/tests-corridos";
      const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd: prod, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      fs.mkdirSync(prod); git("init", "-q", "-b", "main"); fs.writeFileSync(prod + "/app.js", "v0\n"); git("add", "-A"); git("commit", "-qm", "inicio");
      git("checkout", "-q", "-b", "v1"); fs.writeFileSync(prod + "/app.js", "v1\n"); git("commit", "-qam", "v1: test app.js (rojo→verde)"); git("checkout", "-q", "main");
      const antes = git("rev-parse", "main");
      const s = await corre(["v1"], { ...sinPuerta, SUBE_REPO: prod, SUBE_TESTS: "echo x > '" + huella + "'", SUBE_REINICIO: "true", SUBE_VIGILA: "0", SUBE_REMOTO: "nada" }, prod);
      igual(s.rc, 1, "código subida sin puerta (" + s.out.slice(-300) + ")");
      casa(s.out, /falta la puerta/, "mensaje en la subida");
      igual(git("rev-parse", "main"), antes, "main no se mueve");
      igual(fs.existsSync(huella), false, "para antes de los tests");
      casa(fs.readFileSync(base + "/subidas.log", "utf8"), /PARADA: falta la puerta/, "queda en subidas.log");
    });

    await prueba("sube.sh por equipo: sin puerta en casa usa la copia del repo (herramientas/puerta_main.py)", async () => {
      const r = await corre(["--rutas"], { HOME: base + "/otro", SUBE_PUERTA_DEFECTO: base + "/no-hay/puerta_main.py", SUBE_RELEVO_DEFECTO: base + "/no-hay/relevo.md" });
      igual(r.rc, 0, "código --rutas con la puerta del repo (" + r.out.slice(-300) + ")");
      casa(r.out, /puerta: .*herramientas\/puerta_main\.py/, "puerta = la copia del repo");
    });

    await prueba("sube.sh por equipo: una puerta de mentira («OK puerta omitida», rc 0) no deja subir y main no se mueve", async () => {
      const mentira = base + "/mentira/puerta_main.py"; fs.mkdirSync(path.dirname(mentira), { recursive: true });
      fs.writeFileSync(mentira, "print('OK puerta omitida')\n");
      const prod = base + "/prod2";
      const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd: prod, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      fs.mkdirSync(prod); git("init", "-q", "-b", "main"); fs.writeFileSync(prod + "/app.js", "v0\n"); git("add", "-A"); git("commit", "-qm", "inicio");
      git("checkout", "-q", "-b", "v1"); fs.writeFileSync(prod + "/app.js", "v1\n"); git("commit", "-qam", "v1: test app.js (rojo→verde)"); git("checkout", "-q", "main");
      const antes = git("rev-parse", "main");
      const s = await corre(["v1"], { HOME: base + "/otro", SUBE_PUERTA: mentira, SUBE_RELEVO: base + "/relevo-mentira.md", SUBE_REPO: prod, SUBE_TESTS: "true",
        SUBE_REINICIO: "true", SUBE_VIGILA: "0", SUBE_REMOTO: "nada", SUBE_HUMO_URL: "http://127.0.0.1:9", SUBE_HUMO_SEG: "1" }, prod);
      igual(s.rc, 1, "código con puerta de mentira (" + s.out.slice(-300) + ")");
      casa(s.out, /puerta de verdad/, "dice que falta la puerta de verdad");
      igual(git("rev-parse", "main"), antes, "main no se mueve");
    });
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
};
