// canal-a-medias.js - v701: un worktree del canal sucio más de 10 min sin publicar-canal.sh en marcha se guarda en
// ~/.canal-logs/canal-a-medias/*.diff (con los ficheros nuevos) y se limpia; con cerrojo o recién ensuciado, nada; si git falla,
// aviso con el motivo, el diff guardado se queda y el worktree no se toca. Repos git de verdad en una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const S = require("../server.js");

module.exports = async ({ prueba, igual }) => {
  console.log("canal a medias (v701)");
  const h0 = Date.parse("2026-11-30T09:00:00Z"), M = 60e3;
  const monta = () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "canal-medias-")), wt = path.join(home, "wt-canal-claude");
    fs.mkdirSync(wt); const git = (...a) => execFileSync("git", ["-C", wt, ...a], { windowsHide: true, stdio: "pipe" }).toString();
    git("init", "-q"); git("config", "user.email", "p@p"); git("config", "user.name", "p"); git("config", "commit.gpgsign", "false");
    fs.writeFileSync(path.join(wt, "CANAL_CLAUDE_CURSOR.md"), "uno\n"); git("add", "."); git("commit", "-qm", "base");
    fs.writeFileSync(path.join(wt, "CANAL_CLAUDE_CURSOR.md"), "uno\nbloque a medias\n"); fs.writeFileSync(path.join(wt, "anexo.txt"), "anexo nuevo\n");
    return { home, wt, git, diffs: () => { const d = path.join(home, ".canal-logs", "canal-a-medias"); return fs.existsSync(d) ? fs.readdirSync(d).map((f) => path.join(d, f)) : []; } };
  };
  const sucioYa = async (r, t) => { const est = {}; await S.miraWorktrees(S.run, h0, r.home, est); return est; };

  await prueba("v701 (a): 12 min sucio sin cerrojo → diff guardado con lo cambiado y lo nuevo, worktree limpio y aviso «Canal: había un bloque a medias»", async () => {
    const r = monta();
    try {
      const est = await sucioYa(r), hechos = {};
      const rs = await S.rescataSucios(est, S.run, h0 + 12 * M, r.home, hechos);
      const ds = r.diffs(), txt = ds.length ? fs.readFileSync(ds[0], "utf8") : "";
      igual([rs.length, rs[0] && rs[0].ok, ds.length, /bloque a medias/.test(txt), /anexo nuevo/.test(txt)], [1, true, 1, true, true], "diff con contenido");
      igual([r.git("status", "--porcelain").trim(), Object.keys(est)], ["", []], "worktree limpio y fuera del aviso genérico");
      igual(/^Canal: había un bloque a medias desde las \d\d:\d\d, guardado en .*canal-a-medias/.test(S.avisoRescate(rs[0])), true, "aviso");
      igual((await S.rescataSucios(est, S.run, h0 + 30 * M, r.home, hechos)).length, 0, "no repite");
    } finally { fs.rmSync(r.home, { recursive: true, force: true }); }
  });

  await prueba("v701 (b): sucio hace 5 min → nada (puede ser una publicación en marcha)", async () => {
    const r = monta();
    try {
      const est = await sucioYa(r);
      igual([(await S.rescataSucios(est, S.run, h0 + 5 * M, r.home, {})).length, r.diffs().length, /bloque a medias/.test(fs.readFileSync(path.join(r.wt, "CANAL_CLAUDE_CURSOR.md"), "utf8"))], [0, 0, true], "sin tocar");
    } finally { fs.rmSync(r.home, { recursive: true, force: true }); }
  });

  await prueba("v701 (c): con el cerrojo de publicar-canal.sh (menos de 30 min) → nada", async () => {
    const r = monta();
    try {
      const est = await sucioYa(r); fs.mkdirSync(path.join(r.home, ".canal-logs"), { recursive: true });
      const c = path.join(r.home, ".canal-logs", "publicar-canal-principal.cerrojo"); fs.writeFileSync(c, "123\n");
      const t = new Date(h0 + 11 * M); fs.utimesSync(c, t, t);
      igual([(await S.rescataSucios(est, S.run, h0 + 12 * M, r.home, {})).length, r.diffs().length, r.git("status", "--porcelain").includes("CANAL_CLAUDE_CURSOR.md")], [0, 0, true], "sin tocar");
    } finally { fs.rmSync(r.home, { recursive: true, force: true }); }
  });

  await prueba("v701 (d): git falla al limpiar → aviso con el motivo, el diff guardado se queda, el worktree no se toca y no se reintenta", async () => {
    const r = monta();
    try {
      const est = await sucioYa(r), hechos = {}; let resets = 0;
      const ejecuta = async (cmd, args, o) => { if (args.includes("reset") || args.includes("clean")) { resets++; return { ok: false, out: "", err: "fatal: Unable to create index.lock: File exists" }; } return S.run(cmd, args, o); };
      const rs = await S.rescataSucios(est, ejecuta, h0 + 12 * M, r.home, hechos);
      const av = S.avisoRescate(rs[0] || {});
      igual([rs[0] && rs[0].ok, /index\.lock/.test(av), r.diffs().length, /bloque a medias/.test(fs.readFileSync(path.join(r.wt, "CANAL_CLAUDE_CURSOR.md"), "utf8")), fs.existsSync(path.join(r.wt, "anexo.txt"))], [false, true, 1, true, true], "motivo, diff y worktree intacto");
      await S.rescataSucios(est, ejecuta, h0 + 25 * M, r.home, hechos);
      igual(resets, 1, "un solo intento por episodio");
    } finally { fs.rmSync(r.home, { recursive: true, force: true }); }
  });
};
