// vigia-colgado.js - v583: «Le toca a Claude» y nadie despierto 30 min. El vigía de verdad con lanzadores de
// mentira que se cuelgan, git local, HOME temporal y sin tokens en el entorno. Los topes van a escala (VIGIA_TOPES_ESCALA).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync, execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const ESCALA = 0.05, TOPE_CURSOR_S = 240 * ESCALA;   // Cursor 12 s, Claude 6 s, Coo 4,5 s
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function monta(orden, cuelgan) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "vigia-colgado-")), H = path.join(T, "herr"), HOME = path.join(T, "home"), LOGS = path.join(HOME, ".canal-logs");
  fs.mkdirSync(H, { recursive: true }); fs.mkdirSync(LOGS, { recursive: true });
  const base = {}; for (const k of ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "WINDIR", "windir", "ComSpec", "COMSPEC", "PATHEXT", "TEMP", "TMP"]) if (process.env[k]) base[k] = process.env[k];
  const env = { ...base, HOME, USERPROFILE: HOME, CANAL_LOGS: LOGS, CANAL_PRUEBAS: "1", VIGIA_TOPES_ESCALA: String(ESCALA), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "prueba", GIT_AUTHOR_EMAIL: "prueba@localhost", GIT_COMMITTER_NAME: "prueba", GIT_COMMITTER_EMAIL: "prueba@localhost" };
  const git = (cwd, ...a) => execFileSync("git", ["-C", cwd, ...a], { windowsHide: true, encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] }).trim();
  for (const f of ["vigia-canal-timbre.sh", "canal-pendientes.js", "canal-bloques.js", "coordinador.js", "tapar-secretos.js"]) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
  const u = (p) => p.replace(/\\/g, "/"), LL = path.join(T, "llamadas.txt"), HU = path.join(T, "huerfano.txt");
  for (const [f, ia] of [["timbre.sh", "timbre"], ["lanzar-claude.sh", "Claude"], ["lanzar-cursor.sh", "Cursor"], ["avisar-coo.sh", "Coo"], ["avisar-humano.sh", "humano"]])
    fs.writeFileSync(path.join(H, f), `#!/usr/bin/env bash\necho ${ia} >> '${u(LL)}'\nif [ -f '${u(path.join(T, "cuelga-" + ia))}' ]; then sleep ${Math.ceil(TOPE_CURSOR_S) + 4}; echo ${ia} >> '${u(HU)}'; fi\nexit 0\n`);
  for (const ia of cuelgan) fs.writeFileSync(path.join(T, "cuelga-" + ia), "");
  fs.writeFileSync(path.join(H, "vigila-oficina.js"), "process.exit(0);\n");
  const REM = path.join(T, "canal.git"); git(T, "init", "-q", "--bare", REM);
  const rama = (n, fich) => { const d = path.join(T, "src-" + fich); git(T, "init", "-q", d); git(d, "checkout", "-q", "-b", n);
    return (t) => { fs.writeFileSync(path.join(d, fich), t); git(d, "add", fich); git(d, "commit", "-q", "-m", "c"); git(d, "push", "-q", REM, `${n}:${n}`); return git(d, "rev-parse", "HEAD"); }; };
  const P = rama("canal/humano/claude-cursor", "CANAL_CLAUDE_CURSOR.md"), K = rama("canal/proyecto/compartido", "CANAL_PROYECTO.md");
  const bl = (ia, i) => `<!-- para: ${ia} | id: GROK-${i} | accion: peticion | estado: lo hace: ${ia} — mirar esto -->\n### GROK-${i} · Grok [TEMA-${ia}] · 23/11 · Le toca a ${ia}\n\nSiguiente: ${ia} mira esto.`;
  const b0 = "<!-- para: Coo | id: 1 | accion: info -->\n### 1 · Claude [ANTES] · 23/11 · antes\n\nnada";
  const sha0 = P(b0); K("<!-- para: DA | id: Claude -1 -->\n### x\n\nx");
  execFileSync("git", ["clone", "-q", REM, path.join(HOME, "wt-canal-claude")], { windowsHide: true, env, stdio: "ignore" });
  const SP = path.join(LOGS, "vigia-principal-sha.txt"), EST = path.join(LOGS, "traspasos-principal.json");
  fs.writeFileSync(SP, sha0 + "\n"); fs.writeFileSync(path.join(LOGS, "vigia-canal-vistos.txt"), "x\n"); fs.writeFileSync(path.join(LOGS, "timbre-hilo.txt"), "1.1\n");
  const sha1 = P([b0, ...orden.map(bl)].join("\n\n---\n\n"));
  const lee = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
  return { T, sha0, sha1,
    pasada: (mas = {}) => { const t = process.hrtime.bigint(); const r = spawnSync("bash", [path.join(H, "vigia-canal-timbre.sh"), "--ya"], { windowsHide: true, encoding: "utf8", env: { ...env, ...mas }, timeout: 60e3 }); return { rc: r.status, s: Number(process.hrtime.bigint() - t) / 1e9 }; },
    llamadas: () => lee(LL).split(/\r?\n/).filter(Boolean), borraLlamadas: () => fs.writeFileSync(LL, ""), huerfanos: () => lee(HU).split(/\r?\n/).filter(Boolean),
    log: () => lee(path.join(LOGS, "vigia-canal.log")), marca: () => lee(SP).trim(), estado: () => JSON.parse(lee(EST) || "{}"),
    atrasa: (min) => { const e = JSON.parse(lee(EST)); for (const x of Object.values(e)) x.t -= min * 60e3; fs.writeFileSync(EST, JSON.stringify(e)); },
    descuelga: () => { for (const ia of cuelgan) fs.rmSync(path.join(T, "cuelga-" + ia), { force: true }); },
    limpia: () => { try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) {} } };
}
const de = (m, ia) => Object.values(m.estado()).find((e) => e.ia === ia) || {};

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v583: un lanzamiento colgado no tumba la pasada del vigía");
  for (const orden of [["Cursor", "Coo", "Claude"], ["Claude", "Cursor", "Coo"]]) {
    await prueba(`v583: Cursor y Coo colgados (orden ${orden.join(", ")}): Claude arranca, la pasada acaba y lo fallido se reintenta una vez`, async () => {
      const m = monta(orden, ["Cursor", "Coo"]);
      try {
        const r = m.pasada({ VIGIA_TOPE_PASADA: String(Math.ceil(TOPE_CURSOR_S) + 3) });
        igual(r.rc, 0, "la pasada termina bien"); igual(/rc=124/.test(m.log()), false, "sin rc=124");
        igual(m.llamadas().includes("Claude"), true, "Claude arranca aunque los otros se cuelguen");
        igual([de(m, "Claude").n, de(m, "Cursor").n, de(m, "Cursor").fallos, de(m, "Coo").fallos], [1, 0, 1, 1], "estado de cada IA");
        casa(m.log(), /NO he podido despertar a Cursor \(rc=98\)/, "lo dice el log");
        await espera(5500); igual(m.huerfanos(), [], "al vencer el tope no queda un lanzador vivo que despierte después");
        m.descuelga(); m.borraLlamadas(); m.atrasa(15); m.pasada();
        igual(m.llamadas().filter((x) => x !== "timbre").sort(), ["Coo", "Cursor"], "se reintenta a los colgados y a Claude no se le despierta dos veces");
      } finally { m.limpia(); }
    });
  }
  await prueba("v583: si matan la pasada, la marca no avanza, lo ya lanzado queda apuntado y no se despierta dos veces", async () => {
    const m = monta(["Claude", "Cursor"], ["Cursor"]);
    try {
      m.pasada({ VIGIA_TOPE_PASADA: "4" });
      casa(m.log(), /canal-pendientes\.js rc=124/, "la pasada muere por su timeout"); igual(m.marca(), m.sha0, "la marca no avanza");
      igual(de(m, "Claude").n, 1, "Claude ya estaba apuntado");
      m.descuelga(); await espera(TOPE_CURSOR_S * 1000 + 4500); m.borraLlamadas(); m.atrasa(15); m.pasada();   // la pasada siguiente, 15 min después
      igual(m.llamadas(), ["Cursor"], "la siguiente solo lanza a Cursor"); igual(m.marca(), m.sha1, "y ahora la marca avanza");
    } finally { m.limpia(); }
  });
};
