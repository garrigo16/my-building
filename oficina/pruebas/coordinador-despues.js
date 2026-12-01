// coordinador-despues.js - v753: si un coordinador habló en el hilo DESPUÉS de la última respuesta
// del Claude del tema, ese Claude no contesta (no ve su contexto) y se avisa. Sin Slack real ni IAs: todo de mentira.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const BOT = { bot_id: "BBOT0001", bot_profile: { name: "Claude Bot" } };
const HILO = [
  { user: "UHUMANO", ts: "1.0", text: "Tema de prueba en UAT" },
  { ...BOT, ts: "2.0", text: "Respuesta del Claude del tema" },
  { ...BOT, ts: "3.0", text: "Nota del coordinador: no tocar la opción de prueba" },
  { user: "UHUMANO", bot_id: "BOFI", bot_profile: { name: "Oficina Humano" }, ts: "4.0", text: "@Claude ¿y ahora qué hago?" },
];

module.exports = async ({ prueba, igual }) => {
  console.log("el Claude del tema no contesta si un coordinador habló después (v753)");
  await prueba("v753: coordinadorDespues detecta el mensaje del coordinador posterior a la respuesta propia", () => {
    const { coordinadorDespues } = require(path.join(HERR, "contexto-hilo.js"));
    const o = { humanoId: "UHUMANO", propios: new Set(["2.0"]), ts: "4.0" };
    igual((coordinadorDespues(HILO, o) || {}).ts, "3.0", "mismo bot, no publicado por él: coordinador");
    igual(coordinadorDespues(HILO.filter((m) => m.ts !== "3.0"), o), null, "sin coordinador después: contesta");
    igual(coordinadorDespues(HILO, { ...o, propios: new Set(["2.0", "3.0"]) }), null, "si lo publicó él, no cuenta");
    igual((coordinadorDespues([...HILO.slice(0, 2), { user: "UHUMANO", ts: "3.5", text: "Coo: nota de prueba" }, HILO[3]], o) || {}).ts, "3.5", "Coo con el usuario de Humano");
  });
  await prueba("v760: el coordinador que firma con el bot compartido («Claude (Proyecto)») cuenta, aunque esté en bot-publicados.log", () => {
    const { coordinadorDespues } = require(path.join(HERR, "contexto-hilo.js"));
    const H = [
      { user: "UHUMANO", ts: "1.0", text: "Tema de prueba de integración" },
      { ...BOT, ts: "2.0", text: "*Respuesta del Claude del tema.*\n1. Punto de prueba.\n[te toca: ¿qué postura llevas?]" },
      { ...BOT, ts: "3.0", text: "*Nota de prueba: conviene, con condiciones.*\n1. Punto.\nClaude (Proyecto)\n[te toca: ¿llevas esta postura?]\n" },
      { user: "UHUMANO", bot_id: "BOFI", bot_profile: { name: "Oficina Humano" }, ts: "4.0", text: "@Claude OK, adelante" },
    ];
    const o = { humanoId: "UHUMANO", propios: new Set(["2.0", "3.0"]), ts: "4.0" };
    igual((coordinadorDespues(H, o) || {}).ts, "3.0", "firmado «Claude (Proyecto)» y apuntado en el log: coordinador");
    igual((coordinadorDespues(H, { ...o, propios: new Set() }) || {}).ts, "3.0", "hilo viejo sin respuestas apuntadas: también");
    igual((coordinadorDespues([H[0], H[1], { ...BOT, ts: "3.0", text: "coord-proyecto: nota de prueba" }, H[3]], o) || {}).ts, "3.0", "prefijo coord-");
    igual((coordinadorDespues([H[0], H[1], { ...BOT, ts: "3.0", text: "Nota de prueba.\n— Coordinador de Proyecto" }, H[3]], o) || {}).ts, "3.0", "firma Coordinador");
    igual(coordinadorDespues(H.filter((m) => m.ts !== "3.0"), o), null, "el Claude del tema (sin firma) no se bloquea a sí mismo");
    igual(coordinadorDespues([H[0], { ...BOT, ts: "2.0", text: "Trabajando: Claude (Proyecto, otro equipo) con el análisis de prueba" }, H[3]], { ...o, propios: new Set(["2.0"]) }), null, "«Claude (X)» dentro de una frase no es firma");
  });
  await prueba("v753: atender-slack.sh no lanza Claude y avisa en el hilo; sin coordinador lanza como siempre", () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "coodesp-")), H = path.join(T, "herr"), HOME = path.join(T, "home");
    try {
      for (const d of [H, HOME, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(T, "repo")]) fs.mkdirSync(d, { recursive: true });
      for (const f of ["atender-slack.sh", "formato-para-humano.txt"]) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
      fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
      fs.writeFileSync(path.join(H, "responder-slack.sh"), '#!/usr/bin/env bash\n[ "$1" = --reaccion ] && exit 0\ncat "$3" >> "$HOME/avisos.txt"\n');
      const ctx = (sale) => fs.writeFileSync(path.join(H, "contexto-hilo.js"), `if (process.argv[2] === "--coordinador-despues") process.stdout.write(${JSON.stringify(sale)});\n`);
      const cli = path.join(T, "claude-falso.sh");
      fs.writeFileSync(cli, '#!/usr/bin/env bash\ncat > /dev/null\necho x >> "$HOME/lanzado.txt"\nexit 0\n');
      const lanza = (n) => {
        const j = path.join(T, `m${n}.json`);
        fs.writeFileSync(j, JSON.stringify({ text: "@Claude ¿y ahora qué hago?", channel: "C0PRUEBA", ts: `1794950000.00020${n}`, thread_ts: "1794950000.000100", quien: "Humano" }));
        spawnSync("bash", [path.join(H, "atender-slack.sh"), j], { windowsHide: true, encoding: "utf8", timeout: 60e3, env: { ...process.env, HOME, CLAUDE_CLI: cli, CANAL_REPO: path.join(T, "repo") } });
        const lee = (f) => { try { return fs.readFileSync(path.join(HOME, f), "utf8"); } catch (e) { return ""; } };
        return { lanzado: lee("lanzado.txt").length > 0, aviso: /coordinador ha hablado después/i.test(lee("avisos.txt")) };
      };
      ctx("3.0 Claude Bot (app/coordinador): Nota del coordinador");
      igual(lanza(1), { lanzado: false, aviso: true }, "coordinador después: no lanza y avisa");
      ctx("");
      igual(lanza(2).lanzado, true, "sin coordinador después: lanza");
    } finally { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} }
  });
};
