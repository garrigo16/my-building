// guardia-sf.js - v589b: el `sf` que ve un `claude -p` de atender-slack.sh. Las reglas --disallowedTools solo comparan el TEXTO del
// comando (se colaban -oPROD, el usuario en vez del alias, `$o=…`, `sf api request`…); aquí se mira el comando ya resuelto, proceso
// a proceso, así que da igual cómo se encadene. Lista de permitidos y fallando cerrado: lo que no está aquí, no se ejecuta.
// El alcance se lee de alcance.json junto a este fichero (nunca del entorno, que el propio comando puede cambiar).
// NO es una frontera contra código hostil: quien llame a node con la ruta real de sf se la salta (ver oficina/LEEME.md, v589b).
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");

const LECTURAS = new Set(["org list", "org list metadata", "org list metadata-types",
  "data query", "data search", "data get record", "data export tree", "data export bulk", "sobject describe", "sobject list",
  "project retrieve start", "project retrieve preview", "project deploy report", "project list ignored",
  "apex list log", "apex get log", "apex get test", "apex list test", "limits api display", "alias list", "config list", "config get", "version"]);
const ESCRITURAS = new Set(["project deploy start", "project deploy validate", "project deploy quick", "project deploy resume", "project deploy cancel",
  "data create record", "data update record", "data delete record", "data upsert bulk", "data delete bulk", "data update bulk",
  "data import tree", "data import bulk", "apex run", "apex run test", "org assign permset", "org assign permsetlicense", "package install"]);
const ALIAS = { PROD: (() => { try { return require("./config.js").orgProd(); } catch (e) { return process.env.SF_ORG_PROD || "PRODORG"; } })(), QA: "QA", UAT: "UAT" };   // PROD: salesforce.orgProd de config.local.json

function decidir(args, permitidos) {
  const no = (motivo) => ({ ok: false, motivo });
  if (args.some((a) => /^--flags-dir/i.test(a))) return no("--flags-dir no se admite");
  if (args.length && args.every((a) => /^[a-z][a-z-]*$/.test(a) || a === "--help" || a === "-h") && args.some((a) => a === "--help" || a === "-h")) return { ok: true, tipo: "ayuda" };
  if (args.length === 1 && args[0] === "--version") return { ok: true, tipo: "ayuda" };
  let n = 0; while (n < args.length && /^[a-z][a-z-]*$/.test(args[n])) n++;
  const cmd = args.slice(0, n).join(" "), resto = args.slice(n);
  if (LECTURAS.has(cmd)) {
    // v589c: fuera org display, org list auth/users; y org list sin salida ampliada, por si lleva el token de acceso
    if (cmd === "org list" && resto.some((a) => /^--(j|v)/i.test(a))) return no("org list con --json o --verbose puede sacar credenciales");
    return { ok: true, tipo: "lectura" };
  }
  if (!ESCRITURAS.has(cmd)) return no(`«sf ${cmd || args[0] || ""}» no está en la lista de comandos permitidos`);
  // v624: desde aquí es una ESCRITURA cortada: es lo único que hace que atender-slack.sh pida el OK en el hilo
  const noEsc = (motivo) => ({ ok: false, motivo, escritura: true });
  if (!permitidos.length) return noEsc("este turno no tiene un OK de escritura de Humano");
  const destinos = [];
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i];
    if (a === "--target-org" || a === "-o") { destinos.push(resto[++i]); continue; }
    if (a === "--" || /^--target/i.test(a) || /^-[ouv]/i.test(a)) return noEsc(`forma no admitida: ${a}. Usa --target-org <alias>`);
  }
  if (destinos.length !== 1 || !destinos[0]) return noEsc("una escritura lleva exactamente un --target-org <alias>");
  if (!permitidos.includes(destinos[0])) return noEsc(`el OK vale para ${permitidos.join(", ")}, no para ${destinos[0]}`);
  return { ok: true, tipo: "escritura", org: destinos[0] };
}

// Dónde está el sf de verdad: su node y su run, para lanzarlo sin pasar por cmd (que reinterpretaría & | > de los argumentos).
function sfReal(ruta, local, propia) {   // propia: la carpeta de la guardia, que en la segunda fase ya va en el PATH
  const igual = (d) => propia && path.resolve(d).toLowerCase() === path.resolve(propia).toLowerCase();
  const dirs = String(ruta || "").split(path.delimiter).filter((d) => d && !igual(d));
  const bin = dirs.find((d) => fs.existsSync(path.join(d, "sf.cmd")));
  if (!bin) return null;
  let raiz = path.join(bin, "..", "client");
  const red = local && path.join(local, "sf", "client", "bin", "sf.cmd");
  if (red && fs.existsSync(red)) {
    const v = fs.readFileSync(red, "utf8").match(/%~dp0\.\.\\([^\\"]+)\\bin\\sf\.cmd/);
    if (!v) return null;
    raiz = path.join(local, "sf", "client", v[1]);
  }
  const node = path.join(raiz, "bin", "node.exe"), run = ["run.js", "run"].map((f) => path.join(raiz, "bin", f)).find((f) => fs.existsSync(f));
  return fs.existsSync(node) && run ? { real: [node, "--no-deprecation", run], binpath: path.join(bin, "sf.cmd") } : null;
}

// v750: la sandbox de desarrollo propia (config.local.json "sandbox", sandbox-dev.js) es un alias más, con las mismas reglas; nunca producción.
function aliasCon() {
  let sb = ""; try { sb = require(path.join(__dirname, "sandbox-dev.js")).sandbox(); } catch (e) {}
  return sb && !Object.values(ALIAS).includes(sb) ? { ...ALIAS, [sb]: sb } : ALIAS;
}

function preparar(dir, escritura, alcance) {
  const ALIAS = aliasCon();
  const nombrados = String(alcance || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (nombrados.some((x) => !ALIAS[x])) throw new Error("alcance desconocido");
  // v589c: exactamente un entorno; sin él (o con varios), ninguna escritura
  const permitidos = escritura === "1" && nombrados.length === 1 ? [ALIAS[nombrados[0]]] : [];
  const prueba = process.env.OFICINA_SF_REAL_PRUEBA;
  const r = prueba ? { real: JSON.parse(prueba), binpath: "" } : sfReal(process.env.PATH, process.env.LOCALAPPDATA, dir);
  fs.copyFileSync(__filename, path.join(dir, "guardia-sf.js"));
  fs.writeFileSync(path.join(dir, "alcance.json"), JSON.stringify({ permitidos, real: r && r.real, binpath: r && r.binpath,
    orgDefecto: nombrados.length === 1 ? ALIAS[nombrados[0]] : "SIN-ORG-INDICA-TARGET-ORG", home: process.env.HOME || "", userprofile: process.env.USERPROFILE || "" }));
  const nodo = process.execPath.replace(/\\/g, "/");
  for (const [n, extra] of [["sf", ""], ["sfdx", " --sfdx"]]) {
    fs.writeFileSync(path.join(dir, n), `#!/bin/sh\nexec "${nodo}" "$(dirname "$0")/guardia-sf.js"${extra} "$@"\n`);
    fs.writeFileSync(path.join(dir, `${n}.cmd`), `@"${nodo}" "%~dp0guardia-sf.js"${extra} %*\r\n`);
  }
}

function guardia(args) {
  const corta = (m) => { process.stderr.write(`BLOQUEADO por la guardia de sf: ${m}. No lo intentes de otra forma: dilo en el hilo.\n`); return 126; };
  let c; try { c = JSON.parse(fs.readFileSync(path.join(__dirname, "alcance.json"), "utf8")); } catch (e) { return corta("no se puede leer el alcance"); }
  if (!Array.isArray(c.permitidos)) return corta("alcance inválido");
  if (args[0] === "--sfdx") return corta("sfdx no se admite; usa sf");
  const d = decidir(args, c.permitidos);
  if (!d.ok) {
    // v624: atender-slack.sh pega «No he hecho el cambio… ¿Das el OK?» SOLO si aquí se cortó de verdad una escritura
    if (d.escritura) try { fs.appendFileSync(path.join(__dirname, "escrituras-cortadas.txt"), String(d.motivo).replace(/[\r\n|]/g, " ") + "\n"); } catch (e) {}
    return corta(d.motivo);
  }
  if (!Array.isArray(c.real) || !c.real.length) return corta("no encuentro el sf real");
  // El entorno no decide nada: fuera lo que pueda cambiar el org, las credenciales o el código que se carga.
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(SF|SFDX)_|^NODE_(OPTIONS|PATH)$/i.test(k)) env[k] = v;
  env.SF_TARGET_ORG = d.org || c.orgDefecto; env.SF_REDIRECTED = "1"; env.SF_AUTOUPDATE_DISABLE = "true"; env.SF_DISABLE_TELEMETRY = "true";
  if (c.binpath) env.SF_BINPATH = c.binpath;
  if (c.home) env.HOME = c.home;
  if (c.userprofile) env.USERPROFILE = c.userprofile;
  const r = spawnSync(c.real[0], [...c.real.slice(1), ...args], { stdio: "inherit", env, shell: false, windowsHide: true });
  return r.error ? corta("no se ha podido lanzar el sf real") : (r.status === null ? 1 : r.status);
}

module.exports = { decidir, preparar, sfReal, ALIAS, aliasCon };
if (require.main === module) {
  if (process.argv[2] === "--preparar") {
    try { preparar(process.argv[3], process.argv[4], process.argv[5]); } catch (e) { process.exit(1); }
  } else process.exit(guardia(process.argv.slice(2)));
}
