// sube-rapido.js - v781 (subidas en 5 min o menos): una subida tardó 279 s, 262 en tests por UN
// fichero lento (253 s). Comprueba: 1) sube.sh calcula la zona (zona-tests.sh), saca los lentos por tiempo medido y corre el
// resto en paralelo (correr-lotes.js) con tope por fichero; 2) tras el ff lanza la suite completa en segundo plano (nohup suite-fondo.sh);
// 3) suite-fondo.sh, con la suite en rojo, hace la vuelta atrás que ya existe (--deshacer <commit>) y deja línea en escalados.log, y en
// verde no toca nada. Repo de juguete, sin PROD. Uso: node oficina/pruebas/sube-rapido.js
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
let ok = 0, mal = 0;
const caso = (n, c) => { if (c) { ok++; console.log("  ✔ " + n); } else { mal++; console.log("  ✘ " + n); } };
const sube = fs.readFileSync(path.join(HERR, "sube.sh"), "utf8");
caso("sube.sh calcula la zona con zona-tests.sh", /zona-tests\.sh/.test(sube));
caso("sube.sh saca los lentos por tiempo medido (SUBE_LENTO_SEG)", /SUBE_LENTO_SEG/.test(sube) && /tiempos-tests\.json/.test(sube));
caso("sube.sh corre la zona en paralelo con correr-lotes.js y tope por fichero", /LOTES_TOPE_SEG="\$\{SUBE_TOPE_SEG/.test(sube));
caso("sube.sh lanza la suite completa en segundo plano tras el ff", /paso ff_push[\s\S]{0,300}nohup bash "\$AQUI\/suite-fondo\.sh"/.test(sube));
const fondo = path.join(HERR, "suite-fondo.sh");
caso("existe suite-fondo.sh", fs.existsSync(fondo));
if (fs.existsSync(fondo)) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sube-rapido-")), repo = path.join(d, "repo").replace(/\\/g, "/");
  const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" }).trim();
  fs.mkdirSync(repo); git("init", "-q", "-b", "main"); fs.writeFileSync(path.join(repo, "a.txt"), "a");
  git("add", "."); git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "uno"); const c = git("rev-parse", "--short", "HEAD");
  const esc = path.join(d, "escalados.log"), marca = path.join(d, "deshecho").replace(/\\/g, "/");
  const corre = (cmd) => { try { execFileSync("bash", [fondo, repo, c], { encoding: "utf8", env: { ...process.env, SUITE_CMD: cmd,
    SUITE_DESHACER: `echo deshago > ${marca}; echo`, OFICINA_ESCALADOS_LOG: esc } }); return 0; } catch (e) { return e.status; } };
  caso("suite verde: sale 0, sin vuelta atrás ni escalado", corre("exit 0") === 0 && !fs.existsSync(marca) && !fs.existsSync(esc));
  caso("suite roja: sale 1 y hace la vuelta atrás (--deshacer)", corre("exit 1") === 1 && fs.existsSync(marca));
  caso("suite roja: una línea «suite en rojo» en escalados.log", fs.existsSync(esc) && /!! suite en rojo tras subir/.test(fs.readFileSync(esc, "utf8")));
  caso("no deja worktrees colgados", !/suite/.test(git("worktree", "list")));
}
console.log(`\n${mal ? "✘" : "✔"} ${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
