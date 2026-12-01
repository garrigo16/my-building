// ficha-proyecto.js - v761: el Claude del tema lee la ficha del proyecto (carpeta «fichas» de config); a Coo solo le va
// el nombre de la ficha. Mapa y fichas de JUGUETE en una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = process.env.FICHA_PROYECTO_HERR || path.join(__dirname, "..", "..", "herramientas");
const SECRETO = "CONTENIDO DE JUGUETE 7731";
const TITULO = "Portal · integración con el ERP (plan B para Marta)";

function montaje() {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "fichaproy-")), H = path.join(T, "herr"), HOME = path.join(T, "home"), FIC = path.join(T, "fichas"), BIN = path.join(T, "bin");
  for (const d of [H, HOME, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(T, "repo"), FIC, BIN]) fs.mkdirSync(d, { recursive: true });
  for (const f of ["atender-slack.sh", "formato-para-humano.txt", "avisar-coo.sh", "ficha-proyecto.js"]) { try { fs.copyFileSync(path.join(HERR, f), path.join(H, f)); } catch (e) {} }
  for (const s of ["responder-slack.sh", "freno.sh"]) fs.writeFileSync(path.join(H, s), "#!/usr/bin/env bash\nexit 0\n");
  fs.writeFileSync(path.join(H, "contexto-hilo.js"), 'if (process.argv[2] === "--coordinador-despues") process.exit(0);\nprocess.stdout.write("CONTEXTO DEL HILO\\nTítulo: " + (process.env.TITULO_PRUEBA || "charla") + "\\n");\n');
  fs.writeFileSync(path.join(T, "mapa.json"), JSON.stringify({ temas: { portal: { palabras: ["portal", "marta"] }, uat: { palabras: ["uat", "despliegue"] }, nada: { palabras: ["fantasma"] } } }));
  fs.writeFileSync(path.join(FIC, "portal.md"), "# portal\n" + SECRETO + "\n");
  fs.writeFileSync(path.join(FIC, "uat.md"), "# uat\nficha uat de juguete\n");
  fs.writeFileSync(path.join(BIN, "curl"), '#!/usr/bin/env bash\nwhile [ $# -gt 0 ]; do case "$1" in --data-binary) cp "${2#@}" "$HOME/body.json"; shift;; esac; shift; done\nprintf 200\n');
  fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), "GROK_WEBHOOK_URL=http://falso.invalid/x\nGROK_WEBHOOK_KEY=k\nCOO_WEBHOOK_URL=http://falso.invalid/x\nCOO_WEBHOOK_KEY=k\nSLACK_HUMANO_ID=UHUMANO0001\n");
  const env = { ...process.env, HOME, USERPROFILE: HOME, EDIFICIO_CONFIG: "ninguno", OFICINA_FICHAS: FIC, OFICINA_FICHAS_MAPA: path.join(T, "mapa.json"), CANAL_REPO: path.join(T, "repo"), PATH: BIN + path.delimiter + process.env.PATH };
  return { T, H, HOME, FIC, env };
}
const limpia = (T) => { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("ficha del proyecto (v761)");
  await prueba("v761: elige la ficha por palabras clave del mapa (la de más coincidencias); sin config o sin carpeta no rompe", () => {
    const m = montaje();
    try {
      const el = (t, extra = {}) => spawnSync("node", [path.join(m.H, "ficha-proyecto.js"), "--elige", t], { windowsHide: true, encoding: "utf8", env: { ...m.env, ...extra } });
      igual([el(TITULO).stdout.trim(), el("despliegue en UAT").stdout.trim(), el("charla sin tema").stdout.trim(), el("algo fantasma").stdout.trim()],
        ["portal", "uat", "", ""], "portal / uat / nada / ficha inexistente");
      const sin = el("portal", { OFICINA_FICHAS: path.join(m.T, "no-existe"), OFICINA_FICHAS_MAPA: path.join(m.T, "no-existe.json") });
      igual([sin.status, sin.stdout], [0, ""], "sin carpeta ni mapa: vacío y sin error");
      const nada = el("portal", { OFICINA_FICHAS: "", OFICINA_FICHAS_MAPA: "" });
      igual([nada.status, nada.stdout], [0, ""], "sin config: vacío (no hay rutas por defecto)");
    } finally { limpia(m.T); }
  });
  await prueba("v761: atender-slack.sh mete el bloque de la ficha en el prompt solo cuando hay ficha", () => {
    const m = montaje();
    try {
      const cli = path.join(m.T, "claude-falso.sh");
      fs.writeFileSync(cli, '#!/usr/bin/env bash\nn=$(ls "$HOME"/prompt-*.txt 2>/dev/null | wc -l)\ncat > "$HOME/prompt-$n.txt"\nexit 0\n');
      let n = 0;
      const lanza = (texto, titulo, hilo) => {
        const j = path.join(m.T, `m${n}.json`), ts = `1794950000.${String(100 + n).padStart(6, "0")}`;
        fs.writeFileSync(j, JSON.stringify({ text: texto, channel: "CCANAL00001", ts, thread_ts: hilo, quien: "Humano" }));
        spawnSync("bash", [path.join(m.H, "atender-slack.sh"), j], { windowsHide: true, encoding: "utf8", timeout: 60e3, env: { ...m.env, CLAUDE_CLI: cli, TITULO_PRUEBA: titulo } });
        let p = ""; try { p = fs.readFileSync(path.join(m.HOME, `prompt-${n}.txt`), "utf8"); } catch (e) {} n++; return p;
      };
      const con = lanza("@Claude ¿cómo va?", TITULO, "1794950000.000100");
      const sin = lanza("@Claude ¿cómo va?", "charla", "1794950001.000100");
      igual([/FICHA DEL PROYECTO \(portal\.md\)/.test(con), con.includes(SECRETO), /FICHA DEL PROYECTO/.test(sin)], [true, true, false], "con ficha: bloque; sin ficha: nada");
    } finally { limpia(m.T); }
  });
  await prueba("v761: avisar-coo.sh solo nombra la ficha en la instrucción, nunca su contenido", () => {
    const m = montaje();
    try {
      const r = spawnSync("bash", [path.join(m.H, "avisar-coo.sh"), "CCANAL00001", "1794950000.000100", "Humano"], { windowsHide: true, encoding: "utf8", timeout: 60e3, env: { ...m.env, TITULO_PRUEBA: TITULO } });
      let b = ""; try { b = fs.readFileSync(path.join(m.HOME, "body.json"), "utf8"); } catch (e) {}
      const ins = (() => { try { return JSON.parse(b).instruccion || ""; } catch (e) { return ""; } })();
      casa(ins, /\nFicha del proyecto: portal\.md/, "la línea con el nombre de la ficha" + (r.stderr ? " / " + r.stderr.slice(0, 200) : ""));
      igual(b.includes(SECRETO), false, "sin el contenido de la ficha");
    } finally { limpia(m.T); }
  });
};
