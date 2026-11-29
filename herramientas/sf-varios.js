// sf-varios.js - rc-lento B (medición 24-26/11: sf 86 llamadas, 777 s, 30 % del tiempo de herramientas; los bucles
// `foreach($o in PRODOCA,UAT,QA)` iban en serie, 20-25 s, cuando cada org tarda lo mismo y casi todo es arranque del CLI).
// La MISMA lectura en varios orgs, a la vez. La salida es la de hacerlas en serie: un bloque por org, en el orden pedido.
//   node herramientas/sf-varios.js [--orgs QA,UAT,PRODOCA] [--serie] <comando sf sin -o>   p. ej.  data query -q "SELECT Id FROM User LIMIT 1"
// Solo lecturas (la lista de guardia-sf.js); el -o lo pone este helper. Usa el `sf` que haya en el PATH (en atender-slack.sh,
// la guardia), lanzado sin cmd para que & | > de la consulta no se reinterpreten. SF_BIN (JSON [exe, ...args]) lo sustituye en las pruebas.
"use strict";
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const { decidir, sfReal, ALIAS } = require("./guardia-sf.js");

function lanzador() {
  if (process.env.SF_BIN) return JSON.parse(process.env.SF_BIN);
  // la guardia de atender-slack.sh va delante en el PATH: si el primer sf.cmd es suyo, se llama a ella (sigue mirando cada comando)
  const dir = String(process.env.PATH || "").split(path.delimiter).find((d) => d && fs.existsSync(path.join(d, "sf.cmd")));
  if (dir && fs.existsSync(path.join(dir, "guardia-sf.js"))) return [process.execPath, path.join(dir, "guardia-sf.js")];
  const r = sfReal(process.env.PATH, process.env.LOCALAPPDATA, null);
  return r ? r.real : null;
}

function uno(bin, args, org) {
  return new Promise((ok) => {
    const t0 = Date.now(), sal = [], err = [];
    const p = spawn(bin[0], [...bin.slice(1), ...args, "--target-org", org], { shell: false, windowsHide: true });
    p.stdout.on("data", (b) => sal.push(b)); p.stderr.on("data", (b) => err.push(b));
    p.on("error", (e) => ok({ org, codigo: 1, out: "", err: `no se ha podido lanzar sf: ${e.message}\n`, ms: Date.now() - t0 }));
    p.on("close", (c) => ok({ org, codigo: c === null ? 1 : c, out: Buffer.concat(sal).toString(), err: Buffer.concat(err).toString(), ms: Date.now() - t0 }));
  });
}

async function main(argv) {
  let orgs = ["QA", "UAT", "PRODOCA"], serie = false;
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--orgs") orgs = String(argv[++i] || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => ALIAS[x.toUpperCase()] || x);
    else if (argv[i] === "--serie") serie = true;
    else args.push(argv[i]);
  }
  const corta = (m) => { process.stderr.write(`sf-varios: ${m}\n`); return 2; };
  if (!args.length) return corta("falta el comando sf (p. ej. data query -q \"SELECT ...\")");
  if (!orgs.length || orgs.some((o) => !Object.values(ALIAS).includes(o))) return corta(`orgs válidos: ${Object.values(ALIAS).join(", ")}`);
  if (args.some((a) => /^(-o|--target-org)(=|$)/i.test(a) || /^-o./.test(a))) return corta("no pongas -o/--target-org: lo pone sf-varios con --orgs");
  const d = decidir(args, []);
  if (!d.ok || d.tipo !== "lectura") return corta(`solo lecturas (${d.motivo || "eso no es una lectura"})`);
  const bin = lanzador();
  if (!bin) return corta("no encuentro sf");
  const res = [];
  if (serie) for (const o of orgs) res.push(await uno(bin, args, o));
  else res.push(...(await Promise.all(orgs.map((o) => uno(bin, args, o)))));
  for (const r of res) {
    process.stdout.write(`=== ${r.org} (exit ${r.codigo}) ===\n${r.out}${r.out && !r.out.endsWith("\n") ? "\n" : ""}`);
    if (r.err) process.stderr.write(`=== ${r.org} ===\n${r.err}${r.err.endsWith("\n") ? "" : "\n"}`);
  }
  return res.some((r) => r.codigo) ? 1 : 0;
}

module.exports = { main };
if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
