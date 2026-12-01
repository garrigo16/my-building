// oauth-fail-fast.js - P0.3 (28/11): sin sesión de Claude, atender-slack.sh falla RÁPIDO y con mensaje claro
// (antes lanzaba `claude -p` sin comprobar y se quedaba colgado). La comprobación es la de lanzar-claude.sh, ahora compartida en
// herramientas/claude-auth.sh. Todo en una carpeta temporal: HOME falso, CLI `claude` falso (también en el PATH) y
// responder-slack.sh de mentira; sin red, sin Slack y sin tocar ni leer ninguna credencial real.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("P0.3: OAuth fail-fast en atender-slack.sh (claude-auth.sh compartido con lanzar-claude.sh)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "oauth-ff-"));
  const H = path.join(T, "herr"), HOME = path.join(T, "home"), BIN = path.join(T, "bin");
  const u = (p) => p.replace(/\\/g, "/");
  try {
    fs.cpSync(HERR, H, { recursive: true });
    fs.mkdirSync(path.join(HOME, ".config"), { recursive: true }); fs.mkdirSync(BIN, { recursive: true });
    const RESP = path.join(T, "respuestas.txt"), LLAMADA = path.join(T, "claude-p.txt");
    fs.writeFileSync(path.join(H, "responder-slack.sh"), `#!/usr/bin/env bash\n[ "$1" = --reaccion ] && exit 0\ncat "$3" >> '${u(RESP)}'; echo >> '${u(RESP)}'\n`);
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), "CLAUDES_A_LA_VEZ=2\n");   // sin CLAUDE_CODE_OAUTH_TOKEN
    const J = path.join(T, "msg.json");
    fs.writeFileSync(J, JSON.stringify({ text: "hola Claude, mira esto", channel: "C1", ts: "111.1", thread_ts: "111.1", quien: "Humano", autor_id: "U0" }));
    // modo: «fuera» = auth status dice loggedIn false · «cuelga» = auth status no contesta · «dentro» = loggedIn true
    const cli = (modo) => {
      const f = path.join(BIN, "claude");
      fs.writeFileSync(f, `#!/usr/bin/env bash
if [ "$1" = auth ]; then
  case '${modo}' in fuera) echo '{"loggedIn": false}';; cuelga) sleep 40;; dentro) echo '{"loggedIn": true}';; esac; exit 0
fi
echo "$*" >> '${u(LLAMADA)}'
[ '${modo}' = dentro ] && { echo NADA; exit 0; }
echo "Invalid API key · Please run /login" >&2; sleep 40
`);
      fs.chmodSync(f, 0o755); return u(f);
    };
    const corre = (modo) => {
      for (const f of [RESP, LLAMADA]) fs.rmSync(f, { force: true });
      fs.rmSync(path.join(HOME, ".canal-logs"), { recursive: true, force: true });
      const env = { ...process.env, HOME, USERPROFILE: HOME, CLAUDE_CLI: cli(modo), CLAUDE_AUTH_TOPE: "3", CLAUDE_AUTH_COMPROBAR: "1", CANAL_REPO: T,
        PATH: BIN + path.delimiter + process.env.PATH };
      for (const k of ["CLAUDE_CODE_OAUTH_TOKEN", "CANAL_PRUEBAS", "ANTHROPIC_API_KEY"]) delete env[k];
      const t0 = process.hrtime.bigint();   // correr.js fija Date.now()
      const r = spawnSync("bash", [u(path.join(H, "atender-slack.sh")), u(J)], { windowsHide: true, env, encoding: "utf8", timeout: 25000 });
      const lee = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
      return { rc: r.status, s: Number(process.hrtime.bigint() - t0) / 1e9, err: r.stderr || "", resp: lee(RESP), llamada: lee(LLAMADA) };
    };

    await prueba("P0.3 sin sesión (auth status: loggedIn false): atender-slack.sh sale con 8 en segundos, sin lanzar claude -p, y lo dice en el hilo", () => {
      const r = corre("fuera");
      igual([r.rc, r.s < 15, r.llamada === ""], [8, true, true], `rc=${r.rc} en ${r.s}s; claude -p: ${r.llamada ? "lanzado" : "no"}`);
      igual(/auth login/.test(r.resp) && /CLAUDE_CODE_OAUTH_TOKEN/.test(r.resp), true, "el hilo recibe la causa y el arreglo: " + r.resp.slice(0, 160));
      igual(/sesión/.test(r.err), true, "y también por stderr");
    });
    await prueba("P0.3 si `claude auth status` se cuelga, el tope (CLAUDE_AUTH_TOPE) corta y también sale con 8", () => {
      const r = corre("cuelga");
      igual([r.rc, r.s < 15, r.llamada === ""], [8, true, true], `rc=${r.rc} en ${r.s}s`);
    });
    await prueba("P0.3 con sesión válida se lanza claude -p como siempre (la comprobación no estorba)", () => {
      const r = corre("dentro");
      igual(/(^|\s)-p(\s|$)/.test(r.llamada), true, "claude -p lanzado");
    });
    await prueba("P0.3 lanzar-claude.sh y atender-slack.sh usan la MISMA comprobación (claude-auth.sh)", () => {
      const a = fs.readFileSync(path.join(HERR, "atender-slack.sh"), "utf8"), l = fs.readFileSync(path.join(HERR, "lanzar-claude.sh"), "utf8");
      igual([fs.existsSync(path.join(HERR, "claude-auth.sh")), /claude-auth\.sh/.test(a), /claude_sesion_ok/.test(a), /claude-auth\.sh/.test(l), /claude_sesion_ok/.test(l)],
        [true, true, true, true, true], "las dos llaman a claude_sesion_ok");
      igual(a.indexOf("claude_sesion_ok") < a.indexOf('"$CLI" -p'), true, "en atender-slack.sh, antes de claude -p");
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
