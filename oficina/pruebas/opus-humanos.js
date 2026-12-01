// opus-humanos.js - v784: cuando escribe una persona (Humano, también en la copia de un compañero, donde el dueño llega como
// QUIEN=Humano, o un nombre de PERSONAS_SLACK) la IA que
// contesta es Opus sin tener que pedirlo, con los topes de Opus que ya había (6 $; 12 $ con un OK de escritura). Lo que no es una
// persona (Coo, Cursor, la oficina) sigue como antes: Sonnet y 3 $. La mirada del vigilante sigue en Haiku (vigilante-barato.js).
// atender-slack.sh de verdad, en una carpeta temporal, con Claude y Slack falsos. Nada sale a Slack.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const HILO = "1796160000.000100", CH = "C0PRUEBA", OTRO = "UOTROFALSO";

module.exports = async ({ prueba, igual }) => {
  console.log("v784: a las personas les contesta Opus; a las IAs, como antes");
  const montar = () => {
    const D = fs.mkdtempSync(path.join(os.tmpdir(), "opus-hum-")), H = path.join(D, "herr"), HOME = path.join(D, "home");
    for (const d of [H, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(D, "repo")]) fs.mkdirSync(d, { recursive: true });
    for (const f of ["atender-slack.sh", "formato-para-humano.txt", "regla-ok.js", "guardia-sf.js", "solo-lectura.js", "ids-slack.js"])
      if (fs.existsSync(path.join(HERR, f))) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
    // la copia de un compañero: el dueño (humanoId de config.local.json) es él
    fs.writeFileSync(path.join(D, "config.local.json"), JSON.stringify({ slack: { humanoId: OTRO } }));
    fs.writeFileSync(path.join(H, "cursor-apagado"), "apagado\n");
    fs.writeFileSync(path.join(H, "responder-slack.sh"), '#!/usr/bin/env bash\nexit 0\n');
    fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), `SLACK_HUMANO_ID=${OTRO}\n`);
    const cli = path.join(D, "claude-falso.sh");
    fs.writeFileSync(cli, '#!/usr/bin/env bash\ncat > "$HOME/prompt.txt"\nprintf "%s\\n" "$@" > "$HOME/args.txt"\n'
      + 'printf "%s" "NADA" > "$HOME/.canal-logs/slack-respuesta-$FALSO_TS.txt"\n');
    return { D, H, HOME, cli };
  };
  const lanza = (k, datos) => {
    const j = path.join(k.D, "m.json");
    for (const f of ["args.txt", "prompt.txt"]) fs.rmSync(path.join(k.HOME, f), { force: true });
    fs.rmSync(path.join(k.HOME, ".canal-logs", "sesiones-slack"), { recursive: true, force: true });
    fs.writeFileSync(j, JSON.stringify(datos));
    spawnSync("bash", [path.join(k.H, "atender-slack.sh"), j], { windowsHide: true, encoding: "utf8", timeout: 60e3,
      env: { ...process.env, HOME: k.HOME, USERPROFILE: k.HOME, CLAUDE_CLI: k.cli, CANAL_REPO: path.join(k.D, "repo"), FALSO_TS: datos.ts,
        CLAUDES_A_LA_VEZ: "4", CANAL_PRUEBAS: "1", EDIFICIO_CONFIG: path.join(k.D, "config.local.json"),
        PERSONAS_SLACK: "Persona1 Persona2", TOPE_USD: "", TOPE_USD_OPUS: "", TOPE_USD_FIJO: "", MODELO_MIRADA: "", TOPE_USD_MIRADA: "" } });
    let a = []; try { a = fs.readFileSync(path.join(k.HOME, "args.txt"), "utf8").split(/\r?\n/); } catch (e) {}
    const tras = (f) => (a.indexOf(f) >= 0 ? a[a.indexOf(f) + 1] : "(no se lanzó)");
    let log = ""; try { log = fs.readFileSync(path.join(k.HOME, ".canal-logs", "sesiones-slack.log"), "utf8"); } catch (e) {}
    const esc = (log.match(new RegExp(`hilo ${HILO} quien=[^\\n]* escritura=(\\d)`, "g")) || []).pop() || "";
    return { modelo: tras("--model"), tope: tras("--max-budget-usd"), escritura: esc.slice(-1) };
  };
  const conMontaje = async (fn) => { const k = montar(); try { await fn(k); } finally { try { fs.rmSync(k.D, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) {} } };
  let n = 0; const msg = (text, quien, autor_id, mas) => ({ text, quien, autor_id, channel: CH, ts: "1796160000.0002" + String(++n).padStart(2, "0"), thread_ts: HILO, ...(mas || {}) });

  await prueba("v784: personas por su nombre y Humano, sin decir «opus» → Opus con su tope (6 $)", () => conMontaje(async (k) => {
    for (const [que, d] of [
      ["un compañero en su copia (llega como el dueño)", msg("@Claude ¿cómo va la PR de PROD?", "Humano", OTRO)],
      ["Persona1 por su nombre", msg("@Claude ¿y esto qué quiere decir?", "Persona1", "")],
      ["Persona2", msg("@Claude ¿me lo explicas otra vez?", "Persona2", "")],
      ["Humano", msg("@Claude mira el hilo y dime qué falta", "Humano", OTRO)],
      ["Humano con «opus» (como antes)", msg("@Claude opus, mira el hilo", "Humano", OTRO)],
      ["Humano desde la oficina", msg("Claude: tu mensaje (la escucha no lo recogió)", "Humano", "", { oficina: true })],
    ]) { const r = lanza(k, d); igual([r.modelo, r.tope], ["claude-opus-5-5", "6"], que + ": Opus, 6 $"); }
  }));

  await prueba("v784: con un OK de escritura de la persona, el tope de Opus (12 $, no el de Sonnet 8 $)", () => conMontaje(async (k) => {
    const r = lanza(k, msg("ok, hazlo en QA", "Humano", OTRO, { oficina: true, escritura: true }));
    igual([r.escritura, r.modelo, r.tope], ["1", "claude-opus-5-5", "12"], "OK de escritura: Opus, 12 $");
  }));

  await prueba("v784: lo que no es una persona (Coo, Cursor, la oficina) → como antes: Sonnet y 3 $, aunque diga «opus»", () => conMontaje(async (k) => {
    for (const [que, d] of [
      ["Coo", msg("@Claude revisa el despliegue", "Coo", "UCOOFALSO")],
      ["Coo con «opus»", msg("@Claude opus, revisa el despliegue", "Coo", "UCOOFALSO")],
      ["Cursor", msg("@Claude te paso esto", "Cursor", "UCURSORFALSO")],
      ["la oficina", msg("(Vigilante de la oficina) mira el proceso", "la oficina", "", { oficina: true })],
    ]) { const r = lanza(k, d); igual([r.modelo, r.tope], ["claude-sonnet-5-5", "3"], que + ": Sonnet, 3 $"); }
  }));
};
