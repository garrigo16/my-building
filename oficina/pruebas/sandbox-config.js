// sandbox-config.js - v750: la sandbox de desarrollo propia va en config.local.json ("sandbox": "<ALIAS>"),
// no en el código. Sin clave, todo como antes; con ella, regla-ok.js, guardia-sf.js y atender-slack.sh la usan con las reglas de QA/UAT;
// nunca producción (PRODOCA, prod…, QA, UAT se rechazan). Con un sf FALSO y config temporal; el sf real no se ejecuta nunca.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const DEPLOY = "project deploy start --source-dir force-app";

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v750: sandbox de desarrollo en config.local.json");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "sandbox-config-"));
  const cfg = (nombre, obj) => { const f = path.join(T, nombre + ".json"); fs.writeFileSync(f, JSON.stringify(obj)); return f; };
  const SIN = cfg("sin", { slack: {} }), CON = cfg("con", { sandbox: "DEVPRUEBA" });
  const posix = (p) => p.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, l) => `/${l.toLowerCase()}`);
  const nodo = (config, codigo) => spawnSync(process.execPath, ["-e", codigo], { windowsHide: true, env: { ...process.env, EDIFICIO_CONFIG: config }, encoding: "utf8", cwd: HERR });
  const alcance = (config, t) => { const r = nodo(config, `process.stdout.write(JSON.stringify(require(${JSON.stringify(path.join(HERR, "regla-ok.js"))}).alcanceDe(${JSON.stringify(t)})))`); try { return JSON.parse(r.stdout); } catch (e) { return "ERROR " + r.stderr; } };
  // guardia: prepara con el alcance dado y corre los comandos por el shim, con un sf falso que apunta lo que le llega
  const guardia = (config, alc, cmds) => {
    const d = fs.mkdtempSync(path.join(T, "g-")), dir = path.join(d, "g"), home = path.join(d, "home"), log = path.join(d, "real.log");
    fs.mkdirSync(dir); fs.mkdirSync(home);
    const falso = path.join(d, "sf-falso.js");
    fs.writeFileSync(falso, 'require("fs").appendFileSync(process.env.LOG_FALSO, JSON.stringify({ org: process.env.SF_TARGET_ORG }) + "\\n");');
    const env = { ...process.env, HOME: home, USERPROFILE: home, LOG_FALSO: log, EDIFICIO_CONFIG: config, OFICINA_SF_REAL_PRUEBA: JSON.stringify([process.execPath, falso]) };
    const p = spawnSync(process.execPath, [path.join(HERR, "guardia-sf.js"), "--preparar", dir, "1", alc], { windowsHide: true, env });
    if (p.status !== 0) return { preparado: false };
    delete env.OFICINA_SF_REAL_PRUEBA;
    return { preparado: true, r: cmds.map((c) => {
      fs.rmSync(log, { force: true });
      const r = spawnSync("bash", ["-c", `export PATH="${posix(dir)}:$PATH"; ${c}`], { windowsHide: true, env, encoding: "utf8", timeout: 30e3 });
      const l = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map((x) => JSON.parse(x)) : [];
      return { llega: l.length, org: l[0] && l[0].org, bloqueado: /BLOQUEADO/.test(r.stderr) };
    }) };
  };
  // atender-slack.sh: las líneas que leen la sandbox, tal cual, en bash
  const sh = fs.readFileSync(path.join(HERR, "atender-slack.sh"), "utf8");
  const lineas = sh.split("\n").filter((l) => /^SANDBOX_DEV=|^\[ -n "\$SANDBOX_DEV" \] && SANDBOX_TXT=/.test(l)).join("\n");
  const atender = (config) => spawnSync("bash", ["-c", `AQUI="${posix(HERR)}"; ${lineas}\nprintf '%s|%s' "$SANDBOX_DEV" "$SANDBOX_TXT"`], { windowsHide: true, env: { ...process.env, EDIFICIO_CONFIG: config }, encoding: "utf8", timeout: 30e3 }).stdout;

  try {
    await prueba("v750: sin clave «sandbox», todo como antes", () => {
      igual(alcance(SIN, "ok en DEVPRUEBA"), [], "regla-ok: DEVPRUEBA no es un entorno");
      igual(alcance(SIN, "ok en QA"), ["QA"], "regla-ok: QA sigue");
      igual(guardia(SIN, "DEVPRUEBA", []).preparado, false, "guardia: alcance DEVPRUEBA desconocido");
      const q = guardia(SIN, "QA", [`sf ${DEPLOY} -o QA`, `sf ${DEPLOY} -o DEVPRUEBA`]);
      igual([q.preparado, q.r[0].llega, q.r[1].llega], [true, 1, 0], "guardia: QA pasa, DEVPRUEBA no");
      igual(atender(SIN), "|", "atender-slack.sh: sin sandbox ni texto");
    });

    await prueba("v750: con «sandbox»: \"DEVPRUEBA\", las tres piezas la usan con las reglas de QA/UAT", () => {
      igual(alcance(CON, "ok, despliega en DEVPRUEBA"), ["DEVPRUEBA"], "regla-ok: el OK nombra la sandbox");
      igual(alcance(CON, "ok en devprueba2"), [], "regla-ok: palabra exacta");
      const g = guardia(CON, "DEVPRUEBA", [`sf ${DEPLOY} -o DEVPRUEBA`, `sf ${DEPLOY} --target-org DEVPRUEBA`, `sf ${DEPLOY} -o PRODOCA`, `sf ${DEPLOY} -o QA`]);
      igual(g.preparado, true, "guardia: se prepara con alcance DEVPRUEBA");
      igual([g.r[0].llega, g.r[0].org, g.r[1].llega], [1, "DEVPRUEBA", 1], "guardia: -o / --target-org DEVPRUEBA pasan");
      igual([g.r[2].llega, g.r[2].bloqueado, g.r[3].llega], [0, true, 0], "guardia: PRODOCA y QA bloqueados con OK de DEVPRUEBA");
      const q = guardia(CON, "QA", [`sf ${DEPLOY} -o DEVPRUEBA`]);
      igual(q.r[0].llega, 0, "guardia: con OK de QA, DEVPRUEBA bloqueada");
      igual(guardia(CON, "DEVPRUEBA,QA", [`sf ${DEPLOY} -o DEVPRUEBA`]).r[0].llega, 0, "guardia: dos entornos, ninguna escritura");
      const a = atender(CON);
      casa(a, /^DEVPRUEBA\|.*Sandbox de desarrollo propia: DEVPRUEBA/, "atender-slack.sh: la lee y la cuenta");
      igual(/\r/.test(lineas), false, "atender-slack.sh: sin retornos de carro literales");
    });

    await prueba("v750: producción, QA o UAT como sandbox se rechazan (con aviso)", () => {
      for (const n of ["PRODOCA", "prod", "MiProdDev", "Produccion", "QA", "uat", "a b", "x;rm"]) {
        const f = cfg("mala-" + n.replace(/\W/g, "_"), { sandbox: n });
        const r = spawnSync(process.execPath, [path.join(HERR, "sandbox-dev.js"), "--nombre"], { windowsHide: true, env: { ...process.env, EDIFICIO_CONFIG: f }, encoding: "utf8" });
        igual([r.status, r.stdout], [0, ""], `${n}: no vale como sandbox`);
        casa(r.stderr, /rechazada/, `${n}: lo avisa`);
        igual(atender(f).split("|")[0], "", `${n}: atender-slack.sh no la usa`);
      }
      const P = cfg("prodoca", { sandbox: "PRODOCA" });
      igual(alcance(P, "ok en PRODOCA"), ["PROD"], "regla-ok: PRODOCA sigue siendo PROD, no una sandbox");
      igual(guardia(P, "PRODOCA", []).preparado, false, "guardia: PRODOCA no es alcance");
      const MP = cfg("miprod", { sandbox: "MiProdDev" });
      igual(guardia(MP, "MiProdDev", []).preparado, false, "guardia: un nombre con prod no es alcance");
    });
  } finally { fs.rmSync(T, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
};
