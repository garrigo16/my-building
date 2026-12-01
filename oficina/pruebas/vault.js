// vault.js - vault de Obsidian opcional por persona (config.local.json -> "vault"), SOLO para Claude (--add-dir). AISLADO como lanzar.js:
// lanzar-claude.sh y config.js copiados a una carpeta temporal, freno.sh y Claude de mentira, HOME falso.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("vault por persona");
  await prueba("vault(): ruta válida sí; inexistente, osiris, jefe*, handoffs, la casa entera o ~/.claude no", async () => {
    const { vault } = require(path.join(HERR, "config.js"));
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "vaultu-")), H = path.join(T, "casa");
    try {
      for (const d of ["notas", ".claude/osiris", ".claude/jefe-x", ".claude/handoffs/a", ".claude/otra"]) fs.mkdirSync(path.join(H, d), { recursive: true });
      const v = (x) => vault({ vault: x }, { aviso: () => {}, casas: [H] });
      igual(v(path.join(H, "notas")) === path.resolve(path.join(H, "notas")), true, "carpeta válida");
      igual([v(""), v(undefined), v(path.join(H, "no-existe"))], [null, null, null], "vacío o inexistente: nada");
      igual([v(path.join(H, ".claude", "osiris")), v(path.join(H, ".claude", "jefe-x")), v(path.join(H, ".claude", "handoffs", "a"))], [null, null, null], "rutas prohibidas");
      igual([v(H), v(path.join(H, ".claude"))], [null, null], "la casa entera y ~/.claude contienen prohibidas");
      igual(v(path.join(H, ".claude", "otra")) !== null, true, "otra carpeta de ~/.claude que no es prohibida vale");
    } finally { fs.rmSync(T, { recursive: true, force: true }); }
  });

  await prueba("lanzar-claude.sh: con vault lleva --add-dir y una línea en el prompt; sin vault o con ruta prohibida, nada", async () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "vaultl-")), H = path.join(T, "herr"), HOME = path.join(T, "home");
    try {
      for (const d of [H, path.join(HOME, ".canal-logs"), path.join(T, "repo"), path.join(HOME, "notas"), path.join(HOME, ".claude", "osiris")]) fs.mkdirSync(d, { recursive: true });
      for (const f of ["lanzar-claude.sh", "config.js"]) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
      fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
      const cli = path.join(T, "claude-falso.sh");
      fs.writeFileSync(cli, '#!/usr/bin/env bash\ncat > "$HOME/prompt.txt"\nprintf "%s\n" "$@" > "$HOME/args.txt"\n');
      const lanza = async (vault) => {
        for (const f of ["prompt.txt", "args.txt"]) fs.rmSync(path.join(HOME, f), { force: true });
        const cfg = path.join(T, "config.local.json"); fs.writeFileSync(cfg, JSON.stringify(vault === undefined ? {} : { vault }));
        const n = path.join(T, "nota.txt"); fs.writeFileSync(n, "para: Claude\nDetalle: prueba de vault\nDesde: prueba\n");
        const r = spawnSync("bash", [path.join(H, "lanzar-claude.sh"), "principal", n, "a".repeat(40), "b".repeat(40)], { windowsHide: true, encoding: "utf8", timeout: 60e3,
          env: { ...process.env, HOME, USERPROFILE: HOME, EDIFICIO_CONFIG: cfg, CLAUDE_CLI: cli, CANAL_REPO: path.join(T, "repo"), CANAL_PRUEBAS: "1", CLAUDE_CODE_OAUTH_TOKEN: "" } });
        for (let i = 0; i < 60 && !fs.existsSync(path.join(HOME, "args.txt")); i++) await new Promise((x) => setTimeout(x, 250));
        await new Promise((x) => setTimeout(x, 200));
        return { r, p: fs.existsSync(path.join(HOME, "prompt.txt")) ? fs.readFileSync(path.join(HOME, "prompt.txt"), "utf8") : "", a: fs.existsSync(path.join(HOME, "args.txt")) ? fs.readFileSync(path.join(HOME, "args.txt"), "utf8") : "" };
      };
      const notas = path.join(HOME, "notas");
      const s = await lanza(undefined);
      casa(s.r.stdout, /CLAUDE lanzado/, "sin vault lanza igual (" + (s.r.stderr || "").trim().slice(0, 100) + ")");
      igual([/--add-dir/.test(s.a), /notas de .* en /.test(s.p)], [false, false], "sin vault: ni --add-dir ni línea");
      const c = await lanza(notas);
      igual([/^--add-dir$/m.test(c.a), c.a.split("\n").includes(path.resolve(notas)), /Tienes las notas de .* en .*notas/.test(c.p)], [true, true, true], "con vault: --add-dir <ruta> y línea en el prompt");
      const o = await lanza(path.join(HOME, ".claude", "osiris"));
      igual([/--add-dir/.test(o.a), /Tienes las notas/.test(o.p), /bloque|prueba de vault/.test(o.p)], [false, false, true], "vault prohibido (osiris): rechazado y Claude lanzado sin él");
    } finally { await new Promise((x) => setTimeout(x, 300)); fs.rmSync(T, { recursive: true, force: true }); }
  });
};
