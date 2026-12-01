// bloque-de-otro.js - v738: un bloque salía dos veces en el canal principal. El segundo commit era de OTRO Claude que pasó a
// publicar-canal.sh el fichero de bloque del anterior: su mensaje era de su tema y el texto, del otro.
// La guarda v638 no lo repite, pero dice «YA PUBLICADO» (código 0) y ese Claude cree publicado su bloque: se pierde en silencio.
// Ahora: publicar-canal.sh apunta qué bloque (id) mandó con qué mensaje; si alguien vuelve a mandar ese bloque con OTRO mensaje,
// para con «BLOQUE DE OTRO» (código 17) y le dice que mire el fichero. El reintento de quien lo publicó (mismo mensaje) sigue en 0.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const RAMA = "canal/humano/claude-cursor", FICH = "CANAL_CLAUDE_CURSOR.md";
function canal() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "v738-canal-")), wt = path.join(d, "wt"), origen = path.join(d, "origen.git");
  const git = (...a) => { const r = spawnSync("git", a, { windowsHide: true, cwd: wt, encoding: "utf8" }); if (r.status) throw new Error(a.join(" ") + ": " + r.stderr); return r.stdout.trim(); };
  spawnSync("git", ["init", "-q", "--bare", origen], { windowsHide: true }); spawnSync("git", ["clone", "-q", origen, wt], { windowsHide: true });
  git("config", "user.name", "Prueba"); git("config", "user.email", "prueba@example.invalid"); git("checkout", "-q", "-b", RAMA);
  fs.writeFileSync(path.join(wt, FICH), "# Canal\n\n"); git("add", "."); git("commit", "-q", "-m", "inicio");
  git("push", "-q", "origin", `HEAD:refs/heads/${RAMA}`); git("checkout", "-q", "--detach");
  const env = { ...process.env, WT: wt, HOME: d, REAPLICAR_SIN_LEER: "1", CANAL_PRUEBAS: "1", OFICINA_PORT: "", NOTA: "" };
  delete env.SLACK_BOT_TOKEN;
  const b = path.join(d, "bloque.md");
  const publica = (texto, msg) => { if (texto) fs.writeFileSync(b, texto); return spawnSync("bash", [path.join(HERR, "publicar-canal.sh"), "principal", b, msg], { windowsHide: true, encoding: "utf8", timeout: 120e3, env }); };
  const enCanal = () => spawnSync("git", ["show", `origin/${RAMA}:${FICH}`], { windowsHide: true, cwd: wt, encoding: "utf8" }).stdout;
  return { publica, enCanal, fin: () => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
const BLOQUE = "## Claude 2/3 BDXN-417 · 15:55 ·\n<!-- para: Coo, Cursor | responde-a: COO-BDXN417-PR5123-20260101 | id: CL-BDXN417-PR5123-20260101 | estado: hecho -->\n### CL-BDXN417-PR5123-20260101 · Claude · parte 2/3\n\n1. Verificado.\n";
const cuenta = (txt) => txt.split("\n").filter((l) => /^<!--.*\|\s*id:\s*CL-BDXN417-PR5123-20260101/.test(l)).length;
const sale = (r) => `(rc ${r.status}: ${(r.stdout + r.stderr).trim().slice(-300)})`;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v738: el bloque de otro Claude no sale como «YA PUBLICADO»");
  await prueba("v738: otro Claude que pasa el bloque ya publicado con SU mensaje para con «BLOQUE DE OTRO» (17) y no lo repite", () => {
    const c = canal();
    try {
      const r1 = c.publica(BLOQUE, "[skip ci] Canal: Claude 2/3 BDXN-417 vs PR5123"); igual(r1.status, 0, "el primero publica " + sale(r1));
      const r2 = c.publica(null, "[skip ci] Canal: Claude revisión de permisos de la API");
      igual(r2.status, 17, "el segundo para " + sale(r2)); casa(r2.stderr, /BLOQUE DE OTRO/, "y dice por qué");
      igual(cuenta(c.enCanal()), 1, "el bloque sigue una sola vez");
    } finally { c.fin(); }
  });
  await prueba("v738: el reintento de quien lo publicó (mismo mensaje) no es «BLOQUE DE OTRO» y no lo repite", () => {
    const c = canal();
    try {
      const m = "[skip ci] Canal: Claude 2/3 BDXN-417 vs PR5123";
      igual(c.publica(BLOQUE, m).status, 0, "publica");
      const r = c.publica(null, m); igual(r.status !== 17 && !/BLOQUE DE OTRO/.test(r.stderr), true, "reintento " + sale(r));
      igual(cuenta(c.enCanal()), 1, "una vez");
    } finally { c.fin(); }
  });
};
