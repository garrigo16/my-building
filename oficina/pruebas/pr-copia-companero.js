// pr-copia-companero.js - v777: en la copia de la oficina de un compañero, su dueño pidió «abre la PR a PROD» y la oficina le
// contestó que «al Claude de la oficina le denegaron el permiso para lanzar el script». Raíz: OK_PR solo salía de un «ok/adelante»
// al principio y, con él, regla-ok.js lo leía como OK de escritura en PROD y lo bajaba (atender-slack.sh, l. «v589c»), así que
// abrir-pr.sh quedaba en --disallowedTools. El dueño de la copia es el persona.slackId de config.local.json.
// atender-slack.sh de verdad, en una carpeta temporal, con Claude y Slack falsos. Nada sale a Slack.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const HILO = "1796150000.000100", CH = "C0PRUEBA", DUENO = "UDUENOFALSO", HUMANO_ENV = "UHUMANOFALSO";

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v777: el dueño de la copia que pide abrir la PR la abre; un tercero no");
  const montar = () => {
    const D = fs.mkdtempSync(path.join(os.tmpdir(), "pr-copia-")), H = path.join(D, "herr"), HOME = path.join(D, "home");
    for (const d of [H, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(D, "repo")]) fs.mkdirSync(d, { recursive: true });
    for (const f of ["atender-slack.sh", "formato-para-humano.txt", "regla-ok.js", "guardia-sf.js", "solo-lectura.js", "ids-slack.js"])
      if (fs.existsSync(path.join(HERR, f))) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
    // la copia del compañero: su config.local.json dice que el dueño es él (el .env viejo aún tiene otro id)
    fs.writeFileSync(path.join(D, "config.local.json"), JSON.stringify({ persona: { slackId: DUENO } }));
    fs.writeFileSync(path.join(H, "cursor-apagado"), "apagado\n");
    fs.writeFileSync(path.join(H, "responder-slack.sh"), '#!/usr/bin/env bash\n[ "$1" = "--reaccion" ] && exit 0\ncat "$3" >> "$HOME/slack.txt"\nprintf "\\n" >> "$HOME/slack.txt"\n');
    fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), `SLACK_HUMANO_ID=${HUMANO_ENV}\n`);
    const cli = path.join(D, "claude-falso.sh");
    fs.writeFileSync(cli, '#!/usr/bin/env bash\ncat > "$HOME/prompt.txt"\nprintf "%s\\n" "$@" > "$HOME/args.txt"\n'
      + 'printf "%s" "NADA" > "$HOME/.canal-logs/slack-respuesta-$FALSO_TS.txt"\n');
    return { D, H, HOME, cli };
  };
  const lanza = (k, datos) => {
    const ts = datos.ts, j = path.join(k.D, "m.json");
    for (const f of ["slack.txt", "args.txt", "prompt.txt"]) fs.rmSync(path.join(k.HOME, f), { force: true });
    fs.rmSync(path.join(k.HOME, ".canal-logs", "sesiones-slack"), { recursive: true, force: true });
    fs.writeFileSync(j, JSON.stringify(datos));
    spawnSync("bash", [path.join(k.H, "atender-slack.sh"), j], { encoding: "utf8", timeout: 60e3, windowsHide: true,
      env: { ...process.env, HOME: k.HOME, USERPROFILE: k.HOME, CLAUDE_CLI: k.cli, CANAL_REPO: path.join(k.D, "repo"), FALSO_TS: ts,
        CLAUDES_A_LA_VEZ: "4", CANAL_PRUEBAS: "1", EDIFICIO_CONFIG: path.join(k.D, "config.local.json") } });
    const lee = (f) => { try { return fs.readFileSync(path.join(k.HOME, f), "utf8"); } catch (e) { return ""; } };
    const args = lee("args.txt");
    return { args, lanzado: args !== "", bloqueada: /abrir-pr\.sh/.test(args), prompt: lee("prompt.txt") };
  };
  const conMontaje = async (fn) => { const k = montar(); try { await fn(k); } finally { try { fs.rmSync(k.D, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) {} } };
  let n = 0; const msg = (text, quien, autor_id) => ({ text, quien, autor_id, channel: CH, ts: "1796150000.0002" + String(++n).padStart(2, "0"), thread_ts: HILO });

  await prueba("v777: el dueño de su copia pide «abre la PR a PROD» → abrir-pr.sh desbloqueado (OK_PR=1)", () => conMontaje(async (k) => {
    for (const t of ["@Claude abre la PR a PROD", "ok, abre la PR a PROD", "Claude, crea la pull request de la release a PROD"]) {
      const r = lanza(k, msg(t, "Humano", DUENO));
      igual([r.lanzado, r.bloqueada], [true, false], t + ": arranca y abrir-pr.sh no está en --disallowedTools");
      casa(r.prompt, /da su OK para ABRIR la PR/, t + ": y se le dice que solo la abra");
    }
  }));

  await prueba("v777: la guardia sigue: un tercero, un ID sin comprobar, una pregunta o una negación → OK_PR=0", () => conMontaje(async (k) => {
    for (const [n, d] of [
      ["tercero que lo pide", msg("@Claude abre la PR a PROD", "Persona1", "UTERCEROFALSO")],
      ["tercero que no lo pide", msg("@Claude ¿cómo va la PR de PROD?", "Persona1", "UTERCEROFALSO")],
      ["dice ser el dueño con otro id", msg("@Claude abre la PR a PROD", "Humano", "UOTROFALSO")],
      ["el dueño solo pregunta", msg("@Claude ¿cómo va la PR de PROD?", "Humano", DUENO)],
      ["el dueño dice que no", msg("@Claude no abras la PR a PROD todavía", "Humano", DUENO)],
    ]) { const r = lanza(k, d); igual([r.lanzado, r.bloqueada], [true, true], n + ": abrir-pr.sh sigue bloqueado"); }
  }));
};
