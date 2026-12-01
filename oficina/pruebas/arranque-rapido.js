// arranque-rapido.js - lentitud Slack (29/11): el cerrojo del hilo (y el de huecos) se miraban con `sleep 10`: al soltarse
// el cerrojo se perdían hasta 10 s. Ahora se mira cada 1 s. Aquí el cerrojo del hilo lo tiene un proceso vivo que muere a
// 1 s; se mide cuánto más tarda atender-slack.sh en lanzar `claude -p` que con el cerrojo libre. Todo en carpeta temporal:
// HOME falso, CLI falso, responder-slack.sh falso; sin red ni credenciales.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("Lentitud Slack: arranque tras soltarse el cerrojo del hilo");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "arranque-rapido-"));
  const H = path.join(T, "herr"), HOME = path.join(T, "home"), BIN = path.join(T, "bin");
  const u = (p) => p.split("\\").join("/");
  try {
    fs.cpSync(HERR, H, { recursive: true });
    fs.mkdirSync(path.join(HOME, ".config"), { recursive: true }); fs.mkdirSync(BIN, { recursive: true });
    const LLAMADA = path.join(T, "claude-p.txt");
    fs.writeFileSync(path.join(H, "responder-slack.sh"), `#!/usr/bin/env bash\nexit 0\n`);
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), "CLAUDES_A_LA_VEZ=2\n");
    const J = path.join(T, "msg.json");
    const MSG = JSON.stringify({ text: "hola Claude, mira esto", channel: "C1", ts: "111.1", thread_ts: "111.1", quien: "Humano", autor_id: "U0" });
    const cli = path.join(BIN, "claude");
    fs.writeFileSync(cli, `#!/usr/bin/env bash\necho "$*" >> '${u(LLAMADA)}'\necho NADA\nexit 0\n`);
    fs.chmodSync(cli, 0o755);
    const CER = path.join(HOME, ".canal-logs", "hilo-ocupado-111.1");

    const corre = (ocupado) => {
      fs.writeFileSync(J, MSG);   // atender-slack.sh borra el mensaje al acabar
      fs.rmSync(LLAMADA, { force: true });
      fs.rmSync(path.join(HOME, ".canal-logs"), { recursive: true, force: true });
      fs.mkdirSync(path.join(HOME, ".canal-logs"), { recursive: true });
      let dueno = null;
      if (ocupado) {   // un proceso bash vivo (pid de msys, visible a kill -0) tiene el cerrojo; atender-slack.sh tarda
        // ~2-3 s en llegar al cerrojo, así que el dueño espera a que el script anote «espera turno», aguanta 1 s más y lo
        // suelta (como el trap quita_cerrojo del Claude de verdad). Tope 30 s por si el script nunca llega a esperar.
        fs.mkdirSync(CER);
        const LOGS = u(path.join(HOME, ".canal-logs", "sesiones-slack.log")), C = u(CER);
        dueno = spawn("bash", ["-c", `echo $$ > '${C}/pid'; for n in $(seq 1 300); do grep -q 'espera turno' '${LOGS}' 2>/dev/null && break; sleep 0.1; done; sleep 1; rm -rf '${C}'`], { windowsHide: true, stdio: "ignore" });
        for (let i = 0; i < 50 && !fs.existsSync(path.join(CER, "pid")); i++) spawnSync("bash", ["-c", "sleep 0.1"], { windowsHide: true });
      }
      const env = { ...process.env, HOME, USERPROFILE: HOME, CLAUDE_CLI: u(cli), CANAL_REPO: T, CANAL_PRUEBAS: "1" };
      for (const k of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"]) delete env[k];
      const t0 = process.hrtime.bigint();   // correr.js fija Date.now()
      const r = spawnSync("bash", [u(path.join(H, "atender-slack.sh")), u(J)], { windowsHide: true, env, encoding: "utf8", timeout: 40000 });
      if (dueno) try { dueno.kill(); } catch (_) {}
      if (process.env.DEPURA) console.log(fs.existsSync(path.join(HOME, ".canal-logs", "sesiones-slack.log")) ? fs.readFileSync(path.join(HOME, ".canal-logs", "sesiones-slack.log"), "utf8") : "(sin log)", r.stderr);
      const llamada = fs.existsSync(LLAMADA) ? fs.readFileSync(LLAMADA, "utf8") : "";
      const LOGF = path.join(HOME, ".canal-logs", "sesiones-slack.log");
      const espero = fs.existsSync(LOGF) && fs.readFileSync(LOGF, "utf8").includes("espera turno");
      return { rc: r.status, s: Number(process.hrtime.bigint() - t0) / 1e9, llamada, espero };
    };

    await prueba("cerrojo del hilo ocupado por un proceso que muere a 1 s: claude -p se lanza < 4 s después de lo que tarda con el cerrojo libre", () => {
      const libre = corre(false);
      const ocup = corre(true);
      const extra = ocup.s - libre.s;
      console.log(`    libre ${libre.s.toFixed(1)} s, ocupado ${ocup.s.toFixed(1)} s, espera extra ${extra.toFixed(1)} s`);
      igual([libre.llamada !== "", ocup.llamada !== ""], [true, true], "claude -p lanzado en ambos casos");
      igual(ocup.espero, true, "con el cerrojo ocupado el script esperó turno (el dueño estaba vivo)");
      igual(extra < 4, true, `espera extra ${extra.toFixed(1)} s (con sleep 10 eran ~10 s; debe ser ~1-2 s)`);
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
