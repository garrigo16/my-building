// id-relleno.js - v692 (#220 de la auditoría del 30/11: «id: 0» dos veces en el commit 309b6513e8 del canal). Un id de relleno (solo
// dígitos) no distingue un bloque de otro: publicar-canal.sh no lo publica (código 16, «ID DE RELLENO») y el guardián no lo toma como
// id de tema (dos bloques «id: 0» de temas distintos ya no se juntan en uno). Canal de juguete en una carpeta de prueba.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const RAMA = "canal/humano/claude-cursor", FICH = "CANAL_CLAUDE_CURSOR.md";

function canal() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "v692-canal-")), wt = path.join(d, "wt"), origen = path.join(d, "origen.git");
  const git = (...a) => { const r = spawnSync("git", a, { windowsHide: true, cwd: wt, encoding: "utf8" }); if (r.status) throw new Error(a.join(" ") + ": " + r.stderr); return r.stdout.trim(); };
  spawnSync("git", ["init", "-q", "--bare", origen], { windowsHide: true }); spawnSync("git", ["clone", "-q", origen, wt], { windowsHide: true });
  git("config", "user.name", "Prueba"); git("config", "user.email", "prueba@example.invalid"); git("checkout", "-q", "-b", RAMA);
  fs.writeFileSync(path.join(wt, FICH), "# Canal\n\n"); git("add", "."); git("commit", "-q", "-m", "inicio");
  git("push", "-q", "origin", `HEAD:refs/heads/${RAMA}`); git("checkout", "-q", "--detach");
  const env = { ...process.env, WT: wt, HOME: d, REAPLICAR_SIN_LEER: "1", CANAL_PRUEBAS: "1", OFICINA_PORT: "", NOTA: "" };
  delete env.SLACK_BOT_TOKEN;
  const publica = (texto) => { const b = path.join(d, "b" + Math.random().toString(36).slice(2) + ".md"); fs.writeFileSync(b, texto);
    return spawnSync("bash", [path.join(HERR, "publicar-canal.sh"), "principal", b, "[skip ci] Canal: prueba v692"], { windowsHide: true, encoding: "utf8", timeout: 120e3, env }); };
  const enCanal = () => spawnSync("git", ["show", `origin/${RAMA}:${FICH}`], { windowsHide: true, cwd: wt, encoding: "utf8" }).stdout;
  return { publica, enCanal, fin: () => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
const bloque = (id, tit) => `## Claude [OFICINA] ${tit} · 10:00 ·\n<!-- para: Cursor [SALESFORCE] | id: ${id} | estado: lo hace: Cursor — ${tit} -->\nCursor: ${tit}.\n`;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v692: ids de relleno («id: 0»)");
  await prueba("v692: publicar-canal.sh no publica un bloque con «id: 0» (código 16, ID DE RELLENO); uno con id de verdad, sí", () => {
    const c = canal();
    try {
      const r = c.publica(bloque("0", "mirar la hoja"));
      igual(r.status, 16, `«id: 0» se para (rc ${r.status}: ${(r.stdout + r.stderr).trim().slice(-200)})`);
      casa(r.stderr, /ID DE RELLENO/, "y dice por qué");
      igual(c.publica(bloque("42", "otra cosa")).status, 16, "cualquier id solo de dígitos, igual");
      igual(/mirar la hoja|otra cosa/.test(c.enCanal()), false, "ninguno de los dos entra en el canal");
      const ok = c.publica(bloque("HOJA-301126", "mirar la hoja"));
      igual(ok.status, 0, `con id de verdad se publica (rc ${ok.status}: ${(ok.stdout + ok.stderr).trim().slice(-200)})`);
      casa(c.enCanal(), /\| id: HOJA-301126 \|/, "y está en el canal");
    } finally { c.fin(); }
  });
};
