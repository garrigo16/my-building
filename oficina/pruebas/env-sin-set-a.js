// env-sin-set-a.js - v691 (feedback de Miquel, punto 5): los scripts que leen ~/.config/canal-slack.env ya no lo ejecutan con
// «set -a; . fichero» (eso exportaba TODOS los secretos a cada proceso hijo: Jira, Bitbucket, Cursor, Claude…). Ahora lee_env lee
// solo las claves que usa cada script, sin ejecutar nada del fichero. Carpeta de prueba; nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const SCRIPTS = ["atender-cursor-slack.sh", "avisar-coo.sh", "avisar-humano.sh", "esperar-cursor.sh", "lanzar-cursor.sh", "lanzar-grok.sh", "nota-slack.sh", "responder-slack.sh", "timbre.sh"];

module.exports = async ({ prueba, igual }) => {
  console.log("los scripts no exportan el .env entero");
  await prueba("v691: ningún script hace «set -a; . <(… canal-slack.env)»; cada uno lee con lee_env solo sus claves", async () => {
    const mal = SCRIPTS.filter((s) => { const t = fs.readFileSync(path.join(HERR, s), "utf8"); return /set -a;\s*\.\s*<\(/.test(t) || !/^\s*lee_env\(\)/m.test(t) || !/lee_env "\$CFG" [A-Z]/.test(t); });
    igual(mal, [], "scripts que aún exportan el .env entero (o no usan lee_env)");
  });
  await prueba("v691: lee_env exporta solo lo pedido, quita CR y comillas, y no ejecuta nada del fichero", async () => {
    const t = fs.readFileSync(path.join(HERR, "responder-slack.sh"), "utf8");
    const def = (t.match(/^\s*(lee_env\(\) \{.*\})/m) || [])[1];
    igual(!!def, true, "responder-slack.sh define lee_env");
    if (!def) return;
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "env-sin-set-a-"));
    const env = path.join(d, "canal.env"), marca = path.join(d, "ejecutado").replace(/\\/g, "/");
    fs.writeFileSync(env, `SLACK_BOT_TOKEN="xoxb-de-prueba"\r\nJIRA_API_TOKEN=secreto-jira\r\nexport SLACK_API_URL='http://127.0.0.1:9/api'  \r\ntouch ${marca}\r\nCURSOR_API_KEY=otra\r\nSIN_FIN=ultima`);
    const sh = path.join(d, "x.sh");
    fs.writeFileSync(sh, `${def}\nlee_env "$1" SLACK_BOT_TOKEN SLACK_API_URL SIN_FIN NO_ESTA\nbash -c 'echo "B=[$SLACK_BOT_TOKEN] U=[$SLACK_API_URL] F=[$SIN_FIN] J=[\${JIRA_API_TOKEN:-}] C=[\${CURSOR_API_KEY:-}] N=[\${NO_ESTA-sin}]"'\n`);
    const gb = require(path.join(HERR, "git-bash.js")).gitBash() || "bash";
    const envHijo = { ...process.env }; delete envHijo.JIRA_API_TOKEN; delete envHijo.CURSOR_API_KEY; delete envHijo.NO_ESTA;
    const out = execFileSync(gb, [sh, env], { env: envHijo, windowsHide: true }).toString().trim();
    const ejecutado = fs.existsSync(path.join(d, "ejecutado"));
    fs.rmSync(d, { recursive: true, force: true });
    igual(out, "B=[xoxb-de-prueba] U=[http://127.0.0.1:9/api] F=[ultima] J=[] C=[] N=[sin]", "el hijo solo ve las claves pedidas, limpias");
    igual(ejecutado, false, "una línea con un comando en el .env no se ejecuta");
  });
};
