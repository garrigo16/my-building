// v829: atender-slack.sh borraba el JSON del mensaje (rm -f "$J") al principio y luego `leer` (node readFileSync) lo volvía a leer
// (ok_camino, etc.): «Error: ENOENT … open '…\Temp\tmp.XXXX'» en la salida. Ahora lee el JSON una vez y no lo relee.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
module.exports = async ({ prueba, igual }) => {
  console.log("v829: atender-slack.sh no relee el JSON borrado");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "json-borrado-"));
  const H = path.join(T, "herr"), HOME = path.join(T, "home"), BIN = path.join(T, "bin"), u = (p) => p.split("\\").join("/");
  try {
    fs.cpSync(HERR, H, { recursive: true });
    fs.mkdirSync(path.join(HOME, ".config"), { recursive: true }); fs.mkdirSync(BIN, { recursive: true });
    fs.writeFileSync(path.join(H, "responder-slack.sh"), "#!/usr/bin/env bash\nexit 0\n");
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), "CLAUDES_A_LA_VEZ=2\n");
    const cli = path.join(BIN, "claude"); fs.writeFileSync(cli, "#!/usr/bin/env bash\necho NADA\nexit 0\n"); fs.chmodSync(cli, 0o755);
    const env = { ...process.env, HOME, USERPROFILE: HOME, CLAUDE_CLI: u(cli), CANAL_REPO: T, CANAL_PRUEBAS: "1" };
    for (const k of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"]) delete env[k];
    const corre = (extra) => {
      const J = path.join(T, "msg.json");
      fs.writeFileSync(J, JSON.stringify({ text: "hola Claude, mira esto", channel: "C1", ts: "111.1", thread_ts: "111.1", quien: "Humano", autor_id: "U0", ...extra }));
      const r = spawnSync("bash", [u(path.join(H, "atender-slack.sh")), u(J)], { windowsHide: true, env, encoding: "utf8", timeout: 60000 });
      return { rc: r.status, fuera: (r.stdout || "") + (r.stderr || ""), borrado: !fs.existsSync(J) };
    };
    await prueba("v829: sin ENOENT en la salida y el JSON se borra", () => {
      const r = corre({});
      igual(/ENOENT/.test(r.fuera), false, "salida: " + r.fuera.slice(-300));
      igual(r.borrado, true, "el JSON se borra");
    });
    await prueba("v829: con ok_camino desde la oficina tampoco relee el JSON", () => {
      const r = corre({ ok_camino: true, oficina: true });
      igual(/ENOENT/.test(r.fuera), false, "salida: " + r.fuera.slice(-300));
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
