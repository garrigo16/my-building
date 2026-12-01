// contexto-hilo-coordinador.js - v751: el Claude del tema tiene que ver lo que dijo
// un coordinador/bot en el hilo y el «te toca» a Humano, también al REANUDAR la sesión. Textos genéricos, sin datos de clientes.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

const HILO = [
  { user: "UHUMANO", ts: "1.0", text: "Tema de prueba: despliegue en UAT" },
  { user: "UBOT", bot_id: "B1", bot_profile: { name: "coord-proyecto" }, ts: "2.0",
    text: "Humano, te toca: en UAT abre Setup > Custom Settings > Ajustes de Prueba, pulsa Manage y marca «Activar ajustes»." },
  { user: "UHUMANO", bot_id: "BOFI", bot_profile: { name: "Oficina Humano" }, ts: "3.0", text: "@Claude ¿dónde están los settings?" },
  { user: "UHUMANO", app_id: "ACOO", ts: "4.0", text: "Coo: _nota de prueba del coordinador_" },
];

module.exports = async ({ prueba, igual, casa }) => {
  console.log("contexto del hilo para el Claude del tema (v751)");
  await prueba("v751: el contexto armado trae los pasos del coordinador, su autor y la instrucción de tomar el «te toca» como referencia", () => {
    const { arma } = require(path.join(HERR, "contexto-hilo.js"));
    const t = arma(HILO, { humanoId: "UHUMANO" });
    casa(t, /coord-proyecto \(app\/coordinador\): Humano, te toca: [^\n]*Ajustes de Prueba/, "pasos del coordinador, con su autor");
    casa(t, /ENCARGOS \/ «TE TOCA» ABIERTOS[\s\S]*Ajustes de Prueba/, "sale como encargo abierto");
    casa(t, /\n- Humano: @Claude ¿dónde están los settings\?/, "la pregunta de Humano (desde la app Oficina Humano) sale como Humano");
    casa(t, /\n- Coo \(coordinador\/IA\): Coo: _nota/, "Coo con su nombre aunque publique con el usuario de Humano");
    casa(t, /AMBIGUA[\s\S]*tómalo como referencia/, "instrucción: el «te toca» como referencia");
    igual(t.length <= 6000, true, "dentro del tope");
  });
  await prueba("v751: atender-slack.sh mete CTX_HILO en el prompt nuevo y en el reanudado", () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "ctxhilo-")), H = path.join(T, "herr"), HOME = path.join(T, "home");
    try {
      for (const d of [H, HOME, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(T, "repo")]) fs.mkdirSync(d, { recursive: true });
      for (const f of ["atender-slack.sh", "formato-para-humano.txt"]) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
      for (const s of ["responder-slack.sh", "freno.sh"]) fs.writeFileSync(path.join(H, s), "#!/usr/bin/env bash\nexit 0\n");
      // contexto-hilo.js de mentira (sin Slack): devuelve una marca con el canal y el hilo que recibe
      // (v753: con --coordinador-despues no devuelve nada = ningún coordinador habló después, se lanza como siempre)
      fs.writeFileSync(path.join(H, "contexto-hilo.js"), 'if (process.argv[2] === "--coordinador-despues") process.exit(0);\nprocess.stdout.write("CONTEXTO DEL HILO MARCA " + process.argv.slice(2).join(" ") + " pasos Ajustes de Prueba");\n');
      const cli = path.join(T, "claude-falso.sh");
      fs.writeFileSync(cli, '#!/usr/bin/env bash\nn=$(ls "$HOME"/prompt-*.txt 2>/dev/null | wc -l)\ncat > "$HOME/prompt-$n.txt"\nprintf "%s\n" "$@" > "$HOME/args-$n.txt"\nexit 0\n');
      let n = 0;
      const lanza = (texto) => {
        const j = path.join(T, `m${n}.json`), ts = `1794950000.${String(100 + n).padStart(6, "0")}`;
        fs.writeFileSync(j, JSON.stringify({ text: texto, channel: "C0PRUEBA", ts, thread_ts: "1794950000.000100", quien: "Humano" }));
        spawnSync("bash", [path.join(H, "atender-slack.sh"), j], { windowsHide: true, encoding: "utf8", timeout: 60e3,
          env: { ...process.env, HOME, CLAUDE_CLI: cli, CANAL_REPO: path.join(T, "repo") } });
        const p = fs.readFileSync(path.join(HOME, `prompt-${n}.txt`), "utf8"), a = fs.readFileSync(path.join(HOME, `args-${n}.txt`), "utf8"); n++;
        return { p, a };
      };
      const r1 = lanza("@Claude mira el despliegue");
      igual([/--session-id/.test(r1.a), /CONTEXTO DEL HILO MARCA C0PRUEBA 1794950000\.000100 pasos Ajustes de Prueba/.test(r1.p)], [true, true], "sesión nueva: con el contexto del hilo");
      const r2 = lanza("@Claude ¿dónde están los settings?");
      igual([/--resume/.test(r2.a), /CONTEXTO DEL HILO MARCA C0PRUEBA 1794950000\.000100 pasos Ajustes de Prueba/.test(r2.p)], [true, true], "reanudada: también con el contexto del hilo");
    } finally { try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} }
  });
};
