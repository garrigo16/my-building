// probar-coo.js - Coo propio por usuario (parte C): herramientas/probar-coo.sh dispara el webhook de TU Coo con un mensaje de
// prueba y explica el código HTTP. Sin red: modo seco y un curl falso en PATH. Comprueba que nunca imprime la URL ni la clave
// y que la clave no va en los argumentos de curl. Valores inventados.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const SH = path.join(__dirname, "..", "..", "herramientas", "probar-coo.sh");
const URL_F = "https://webhook.ejemplo.invalid/rutina/abc123", KEY_F = "clave-secreta-de-prueba-xyz";

module.exports = async ({ prueba, igual }) => {
  console.log("probar-coo.sh: prueba de humo del webhook de Coo");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "probar-coo-")), HOME = path.join(T, "home"), BIN = path.join(T, "bin");
  const ARGS = path.join(T, "args.txt"), CONF = path.join(T, "conf.txt");
  for (const d of [path.join(HOME, ".config"), BIN]) fs.mkdirSync(d, { recursive: true });
  // curl falso: apunta sus argumentos y el fichero -K, y contesta el código de CURL_FALSO_CODIGO
  fs.writeFileSync(path.join(BIN, "curl"), '#!/usr/bin/env bash\nprintf "%s\n" "$*" >> "$ARGS_F"\nwhile [ $# -gt 0 ]; do [ "$1" = "-K" ] && cat "$2" > "$CONF_F"; shift; done\nprintf "%s" "${CURL_FALSO_CODIGO:-200}"\n[ "${CURL_FALSO_CODIGO:-200}" = 000 ] && exit 7\nexit 0\n', { mode: 0o755 });
  const corre = (lineas, { codigo = "200", seco = false, arg } = {}) => {
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), lineas.join("\n") + "\n");
    try { fs.unlinkSync(ARGS); } catch (e) {}
    const env = { ...process.env, HOME, PATH: BIN + path.delimiter + process.env.PATH, ARGS_F: ARGS, CONF_F: CONF, CURL_FALSO_CODIGO: codigo };
    for (const k of Object.keys(env)) if (/^(COO|GROK)_|^PROBAR_COO_SECO$/.test(k)) delete env[k];
    if (seco) env.PROBAR_COO_SECO = "1";
    const r = spawnSync("bash", [SH, ...(arg ? [arg] : [])], { env, encoding: "utf8", windowsHide: true });
    const out = (r.stdout || "") + (r.stderr || "");
    return { st: r.status, out, filtra: out.includes(URL_F) || out.includes(KEY_F) || out.includes("abc123"), llamo: fs.existsSync(ARGS) };
  };
  const ambas = [`GROK_WEBHOOK_URL=${URL_F}`, `GROK_WEBHOOK_KEY=${KEY_F}`];
  try {
    await prueba("probar-a: bash -n del script", () => {
      igual(spawnSync("bash", ["-n", SH], { windowsHide: true }).status, 0, "sintaxis");
    });
    await prueba("probar-b: falta URL o clave → lo dice, sale 2, no llama ni enseña lo que sí hay", () => {
      const a = corre([`GROK_WEBHOOK_KEY=${KEY_F}`]), b = corre([`GROK_WEBHOOK_URL=${URL_F}`]), c = corre([]);
      igual([a.st, /URL \(GROK_WEBHOOK_URL\)/.test(a.out), a.filtra, a.llamo], [2, true, false, false], "sin URL");
      igual([b.st, /clave \(GROK_WEBHOOK_KEY\)/.test(b.out), b.filtra, b.llamo], [2, true, false, false], "sin clave");
      igual([c.st, /URL .* y la clave/.test(c.out)], [2, true], "sin nada");
    });
    await prueba("probar-c: modo seco (PROBAR_COO_SECO=1 y --seco) no llama al webhook", () => {
      const a = corre(ambas, { seco: true }), b = corre(ambas, { arg: "--seco" });
      igual([a.st, a.llamo, a.filtra, /seco/i.test(a.out)], [0, false, false, true], "PROBAR_COO_SECO=1");
      igual([b.st, b.llamo, b.filtra], [0, false, false], "--seco");
    });
    await prueba("probar-d: código HTTP y su explicación (2xx, 401/403, 404, otro, sin respuesta) sin filtrar URL ni clave", () => {
      const casos = [["200", 0, /ok/], ["202", 0, /ok/], ["401", 1, /clave no vale/], ["403", 1, /clave no vale/], ["404", 1, /URL no existe/], ["500", 1, /inesperada/], ["000", 1, /no hay respuesta/]];
      for (const [cod, st, re] of casos) {
        const r = corre(ambas, { codigo: cod });
        igual([r.st, r.out.includes("HTTP " + cod), re.test(r.out), r.filtra, r.llamo], [st, true, true, false, true], "HTTP " + cod);
      }
    });
    await prueba("probar-e: la clave va por el fichero -K (no en argv) y COO_* vale como alias de GROK_*", () => {
      corre(ambas);
      const args = fs.readFileSync(ARGS, "utf8");
      igual([args.includes(KEY_F), fs.readFileSync(CONF, "utf8").includes("Bearer " + KEY_F), args.includes(URL_F)], [false, true, true], "GROK_*");
      const r = corre([`COO_WEBHOOK_URL=${URL_F}/coo`, "COO_WEBHOOK_KEY=clave-coo"]);
      igual([r.st, fs.readFileSync(ARGS, "utf8").includes(URL_F + "/coo"), fs.readFileSync(CONF, "utf8").includes("Bearer clave-coo")], [0, true, true], "solo COO_*");
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
