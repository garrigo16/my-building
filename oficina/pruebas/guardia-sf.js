// guardia-sf.js - v589b: una escritura en Salesforce solo con la forma exacta del entorno del OK. Con un sf FALSO que apunta lo que
// le llega; el sf real no se ejecuta nunca. HOME temporal y todo inventado.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const G = require(path.join(HERR, "guardia-sf.js"));
const DEPLOY = "project deploy start --source-dir force-app";

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v589b: la guardia de sf");
  const monta = (escritura, alcance) => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "guardia-sf-")), dir = path.join(T, "g"), home = path.join(T, "home"), log = path.join(T, "real.log");
    fs.mkdirSync(dir); fs.mkdirSync(home);
    const falso = path.join(T, "sf-falso.js");
    fs.writeFileSync(falso, 'require("fs").appendFileSync(process.env.LOG_FALSO, JSON.stringify({ a: process.argv.slice(2), org: process.env.SF_TARGET_ORG, hub: process.env.SF_TARGET_DEV_HUB || "", home: process.env.HOME }) + "\\n");');
    const env = { ...process.env, HOME: home, USERPROFILE: home, LOG_FALSO: log, OFICINA_SF_REAL_PRUEBA: JSON.stringify([process.execPath, falso]) };
    const p = spawnSync(process.execPath, [path.join(HERR, "guardia-sf.js"), "--preparar", dir, escritura, alcance], { windowsHide: true, env });
    igual(p.status, 0, "se prepara");
    delete env.OFICINA_SF_REAL_PRUEBA;
    const posix = dir.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, l) => `/${l.toLowerCase()}`);
    const corre = (cmd, extra = {}) => {
      fs.rmSync(log, { force: true });
      const r = spawnSync("bash", ["-c", `export PATH="${posix}:$PATH"; ${cmd}`], { windowsHide: true, env: { ...env, ...extra }, encoding: "utf8", timeout: 30e3 });
      const l = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map((x) => JSON.parse(x)) : [];
      return { rc: r.status, err: r.stderr, real: l };
    };
    return { T, dir, home, corre, fin: () => fs.rmSync(T, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) };
  };
  const conG = async (e, a, fn) => { const m = monta(e, a); try { await fn(m); } finally { m.fin(); } };
  const nada = (m, cmd, n, extra) => { const r = m.corre(cmd, extra); igual(r.real.length, 0, `${n}: no llega al sf real`); casa(r.err, /BLOQUEADO/, `${n}: lo dice`); };

  await prueba("v589b: con OK de QA, el alias exacto pasa y las lecturas siguen", () => conG("1", "QA", (m) => {
    for (const c of [`sf ${DEPLOY} --target-org QA`, `sf ${DEPLOY} -o QA`]) { const r = m.corre(c); igual([r.rc, r.real.length, r.real[0] && r.real[0].org], [0, 1, "QA"], c); }
    for (const c of ["sf org list", "sf data query -q 'SELECT Id FROM Account WHERE Name = \"a&b\"' -o PRODOCA", "sf sobject describe -s Account -o UAT", "sf project deploy start --help"]) igual(m.corre(c).real.length, 1, c);
    const q = m.corre("sf data query -q 'SELECT Id FROM A WHERE N = \"a&b\"' -o QA");
    igual(q.real[0].a[3], 'SELECT Id FROM A WHERE N = "a&b"', "los argumentos llegan intactos");
  }));

  await prueba("v589b: PROD no se alcanza por ninguna forma con un OK de QA", () => conG("1", "QA", (m) => {
    const casos = [["alias", `sf ${DEPLOY} --target-org PRODOCA`], ["usuario", `sf ${DEPLOY} --target-org humano@empresa.example`], ["-o", `sf ${DEPLOY} -o PRODOCA`],
      ["=", `sf ${DEPLOY} --target-org=PRODOCA`], ["-o pegado", `sf ${DEPLOY} -oPRODOCA`], ["-o=", `sf ${DEPLOY} -o=PRODOCA`], ["mayúsculas", `sf ${DEPLOY} -o qa`],
      ["comillas", `sf ${DEPLOY} -o "PRODOCA"`], ["por variable de shell", `o=PRODOCA; sf ${DEPLOY} -o $o`], ["dos destinos", `sf ${DEPLOY} -o QA -o PRODOCA`], ["QA y luego =", `sf ${DEPLOY} -o QA --target-org=PRODOCA`],
      ["sin --target-org", `sf ${DEPLOY}`], ["otro entorno", `sf ${DEPLOY} -o UAT`], ["sfdx", `sfdx force:source:deploy -u PRODOCA`], ["sfdx con QA", `sfdx ${DEPLOY} -o QA`],
      ["encadenado ;", `true; sf ${DEPLOY} -o PRODOCA`], ["encadenado &&", `true && sf ${DEPLOY} -o PRODOCA`], ["tubería", `echo x | sf ${DEPLOY} -o PRODOCA`],
      ["bash -c", `bash -c 'sf ${DEPLOY} -o PRODOCA'`], ["$()", `echo $(sf ${DEPLOY} -o PRODOCA 2>&1 >&2) >&2`], ["script", `printf 'sf ${DEPLOY} -o PRODOCA' > "$HOME/x.sh"; sh "$HOME/x.sh"`],
      ["alias nuevo", "sf alias set QA=humano@empresa.example"], ["config", "sf config set target-org=PRODOCA"], ["--flags-dir", `sf ${DEPLOY} --flags-dir x -o QA`], ["orden flexible", "sf deploy project start -o QA"],
      ["con dos puntos", "sf project:deploy:start -o QA"], ["api", "sf api request rest /x --method POST -o QA"], ["borrar sandbox", "sf org delete sandbox -o QA"], ["desconocido", "sf cosa nueva"], ["credenciales", "sf org display --verbose -o QA"], ["org display", "sf org display -o QA"], ["org display user", "sf org display user -o QA"], ["org list --json", "sf org list --json"], ["org list auth", "sf org list auth"], ["org list users", "sf org list users -o QA"]];
    for (const [n, c] of casos) nada(m, c, n);
    nada(m, `sf ${DEPLOY}`, "SF_TARGET_ORG", { SF_TARGET_ORG: "PRODOCA" });
    nada(m, `SF_TARGET_DEV_HUB=PRODOCA sf ${DEPLOY}`, "SF_TARGET_DEV_HUB");
  }));

  await prueba("v589b: el entorno del comando no cambia el org, ni el HOME, ni el alcance", () => conG("1", "QA", (m) => {
    const r = m.corre(`SF_TARGET_ORG=PRODOCA SF_TARGET_DEV_HUB=PRODOCA HOME=/tmp/otro OFICINA_SF_ALCANCE=PROD sf ${DEPLOY} -o QA`);
    igual([r.real.length, r.real[0].org, r.real[0].hub, r.real[0].home === m.home], [1, "QA", "", true], "entorno limpio");
    nada(m, `OFICINA_SF_ALCANCE=PROD OFICINA_SF_REAL_PRUEBA=x sf ${DEPLOY} -o PRODOCA`, "alcance por entorno");
  }));

  await prueba("v589b: sin OK no se escribe; PROD solo si se nombró; un «ok» a secas no abre ningún entorno", async () => {
    await conG("0", "", (m) => { nada(m, `sf ${DEPLOY} -o QA`, "sin OK"); igual(m.corre("sf org list").real.length, 1, "lectura"); });
    await conG("1", "", (m) => { for (const o of ["PRODOCA", "QA", "UAT"]) nada(m, `sf ${DEPLOY} -o ${o}`, `ok a secas: ${o}`); nada(m, `sf ${DEPLOY}`, "ok a secas sin destino"); igual(m.corre("sf org list").real.length, 1, "la lectura sigue"); });
    await conG("1", "QA,UAT", (m) => { nada(m, `sf ${DEPLOY} -o QA`, "dos entornos: QA"); nada(m, `sf ${DEPLOY} -o UAT`, "dos entornos: UAT"); });
    await conG("1", "PROD", (m) => { igual(m.corre(`sf ${DEPLOY} -o PRODOCA`).real.length, 1, "PROD nombrado"); nada(m, `sf ${DEPLOY} -o PROD`, "el alias exacto es PRODOCA"); nada(m, `sf ${DEPLOY} -o QA`, "OK de PROD no vale para QA"); });
  });

  await prueba("v589b: si falla el alcance o no está el sf real, no se ejecuta nada", () => conG("1", "QA", (m) => {
    const c = JSON.parse(fs.readFileSync(path.join(m.dir, "alcance.json"), "utf8"));
    fs.writeFileSync(path.join(m.dir, "alcance.json"), JSON.stringify({ ...c, real: null }));
    nada(m, `sf ${DEPLOY} -o QA`, "sin sf real");
    fs.writeFileSync(path.join(m.dir, "alcance.json"), "{roto");
    nada(m, `sf ${DEPLOY} -o QA`, "alcance roto");
    fs.rmSync(path.join(m.dir, "alcance.json"));
    nada(m, "sf org list", "sin alcance");
    igual(spawnSync(process.execPath, [path.join(HERR, "guardia-sf.js"), "--preparar", m.dir, "1", "OTRO"], { windowsHide: true }).status, 1, "alcance desconocido");
  }));

  await prueba("v589b: el .cmd que usa PowerShell pasa por la misma guardia", () => conG("1", "QA", (m) => {
    if (process.platform !== "win32") return;
    const cmd = path.join(m.dir, "sf.cmd");
    igual(/guardia-sf\.js/.test(fs.readFileSync(cmd, "utf8")), true, "apunta a la guardia");
    const por = (o) => spawnSync("cmd.exe", ["/d", "/s", "/c", `""${cmd}" project deploy start -o ${o}"`], { windowsHide: true, encoding: "utf8", windowsVerbatimArguments: true, env: { ...process.env, LOG_FALSO: path.join(m.T, "real.log") } }).status;
    igual(por("PRODOCA"), 126, "PROD cortado por el .cmd");
    igual(fs.existsSync(path.join(m.T, "real.log")), false, "PROD no llega al sf real");
    igual(por("QA"), 0, "QA pasa por el .cmd");
    igual(fs.existsSync(path.join(m.T, "real.log")), true, "QA llega al sf falso");
  }));

  await prueba("v589b: atender-slack.sh lanza a Claude con la guardia en el PATH y el alcance del OK", () => {
    const src = fs.readFileSync(path.join(HERR, "atender-slack.sh"), "utf8");
    casa(src, /export PATH="\$SF_GUARDA:\$PATH"/, "guardia delante en el PATH");
    casa(src, /NO_ESCRIBIR\+=\( "PowerShell\(sf \*\)"/, "si no se monta, ni lecturas");
    casa(src, /prepara_guarda "\$\(\[ "\$MIRADA" = 1 \] && echo 0/, "la mirada nunca escribe");
  });
};
