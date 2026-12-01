// publicar-rapido.js - rc-lento (medición en casa 24-26/11: publicar-canal 83 llamadas, 11,3 s/llamada, 36 % del tiempo de herramientas;
// ~12 de 83 salían con exit 6). Repo de juguete (un «origin» bare en una carpeta temporal; nada sale del equipo) y un `git` envoltorio
// que apunta cada subcomando: tras el push se verifica con `ls-remote`, no con un segundo fetch, y lo «no leído» que son solo commits
// propios no para.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("publicar-canal.sh rápido (ls-remote y commits propios)");
  const montar = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "canal-rap-")), wt = path.join(d, "wt"), RAMA = "canal/humano/claude-cursor";
    const git = (...a) => { const r = spawnSync("git", a, { windowsHide: true, cwd: wt, encoding: "utf8" }); if (r.status) throw new Error(a.join(" ") + ": " + r.stderr); return r.stdout.trim(); };
    spawnSync("git", ["init", "-q", "--bare", path.join(d, "origen.git")], { windowsHide: true });
    spawnSync("git", ["clone", "-q", path.join(d, "origen.git"), wt], { windowsHide: true });
    git("config", "user.name", "Prueba"); git("config", "user.email", "prueba@example.invalid"); git("checkout", "-q", "-b", RAMA);
    fs.writeFileSync(path.join(wt, "CANAL_CLAUDE_CURSOR.md"), "# Canal\n"); git("add", "."); git("commit", "-q", "-m", "A");
    git("push", "-q", "origin", `HEAD:refs/heads/${RAMA}`); git("checkout", "-q", "--detach");
    // envoltorio: apunta el subcomando y llama al git de verdad
    const bin = path.join(d, "bin"), log = path.join(d, "git.log"); fs.mkdirSync(bin);
    const real = spawnSync("bash", ["-c", "command -v git"], { windowsHide: true, encoding: "utf8" }).stdout.trim();
    fs.writeFileSync(path.join(bin, "git"), `#!/usr/bin/env bash\nfor a in "$@"; do case "$a" in -c) ;; *=*) ;; fetch|ls-remote|push) echo "$a" >> '${log.replace(/\\/g, "/")}'; break ;; esac; done\nexec '${real}' "$@"\n`, { mode: 0o755 });
    const publica = (id, leido) => {
      const b = path.join(d, `b${id}.md`); fs.writeFileSync(b, `<!-- para: Coo | id: R-${id} | estado: hecho -->\n## Claude · HORA · prueba ${id}\n\nTexto.\n`);
      fs.writeFileSync(log, "");
      const env = { ...process.env, WT: wt, HOME: d, NOTA: "", PATH: bin + path.delimiter + process.env.PATH }; if (leido) env.LEIDO = leido;
      const r = spawnSync("bash", [path.join(__dirname, "..", "..", "herramientas", "publicar-canal.sh"), "principal", b, "[skip ci] Canal: prueba " + id], { windowsHide: true, encoding: "utf8", env });
      return { ...r, ops: fs.readFileSync(log, "utf8").split(/\r?\n/).filter(Boolean) };
    };
    return { d, git, RAMA, publica };
  };

  await prueba("rc-lento: tras el push se verifica con ls-remote (1 fetch, no 2) y origin/<rama> queda en HEAD", () => {
    const { d, git, RAMA, publica } = montar();
    try {
      const r = publica(1);
      igual(r.status, 0, "publica (" + (r.stderr || "").trim().slice(0, 160) + ")");
      igual(r.ops, ["fetch", "push", "ls-remote"], "subcomandos de red");
      igual(git("rev-parse", "HEAD"), git("rev-parse", `refs/remotes/origin/${RAMA}`), "origin/<rama> = HEAD");
      igual(git("ls-remote", "origin", `refs/heads/${RAMA}`).split("\t")[0], git("rev-parse", "HEAD"), "el remoto tiene el commit");
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  await prueba("rc-lento: con LEIDO de antes de MI publicación, el segundo bloque no para por mi propio commit; uno ajeno sí", () => {
    const { d, git, RAMA, publica } = montar();
    try {
      const leido = git("rev-parse", `refs/remotes/origin/${RAMA}`);
      const r1 = publica(1, leido); igual(r1.status, 0, "primer bloque");
      const r2 = publica(2, leido);
      igual([r2.status, /PUBLICADO/.test(r2.stdout)], [0, true], "segundo bloque con el mismo LEIDO (" + (r2.stderr || "").trim().slice(0, 160) + ")");
      // otra IA publica: eso sí hay que leerlo
      git("checkout", "-q", "--detach", `refs/remotes/origin/${RAMA}`); git("fetch", "-q", "origin");
      git("checkout", "-q", "--detach", `origin/${RAMA}`);
      fs.appendFileSync(path.join(d, "wt", "CANAL_CLAUDE_CURSOR.md"), "\n---\n\n<!-- para: Claude | id: Coo-9 -->\n## Coo · 16:00 · ajeno\n");
      git("commit", "-q", "-am", "AJENO"); git("push", "-q", "origin", `HEAD:refs/heads/${RAMA}`); git("checkout", "-q", "--detach");
      const r3 = publica(3, leido);
      igual(r3.status, 6, "con un commit ajeno sin leer: para"); casa(r3.stderr, /no has leído[\s\S]*AJENO/, "y lista el ajeno");
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });
};
