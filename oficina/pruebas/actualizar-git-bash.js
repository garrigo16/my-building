// actualizar-git-bash.js - v785 (#309): «Actualizar ahora» y la actualización automática no hacían
// nada. La oficina lanzaba herramientas/actualizar-ahora.sh con «bash» a secas, y en Windows ese «bash» es
// WindowsApps\bash.exe (WSL): «interruptor encendido → actualizar-ahora.sh» y nada.
// Y la línea decía «🍳 Update en cocina: 3 IAs trabajando» con tres ramas ya juntadas en main (0 ficheros, 4 commits rebasados).
// Sin lanzar nada de verdad: el lanzamiento va inyectado; la cocina, con repos git en una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const S = require("../server.js"), U = require("../update.js"), GB = require("../../herramientas/git-bash.js");
const SRV = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const WSL = /WindowsApps|\\System32\\bash\.exe$|^bash(\.exe)?$/i;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v785: «Actualizar ahora» con Git Bash (no el de WSL) y la cocina sin las ramas ya juntadas");

  await prueba("v785 en oficina/*.js nadie lanza el «bash» del PATH (en Windows es el de WSL)", () => {
    const malos = [];
    for (const f of fs.readdirSync(path.join(__dirname, "..")).filter((x) => x.endsWith(".js"))) {
      const t = fs.readFileSync(path.join(__dirname, "..", f), "utf8").split("\n");
      t.forEach((l, i) => { if (/(spawn|spawnSync|execFile|execFileSync)\(\s*["'`]bash["'`]|gitBash\([^)]*\)\s*\|\|\s*["'`]bash["'`]/.test(l.replace(/\/\/.*$/, ""))) malos.push(`${f}:${i + 1}`); });
    }
    igual(malos, [], "lanzan «bash» a secas");
  });

  await prueba("v785 lanzaActualizarAhora usa el bash de Git (no el de WindowsApps/WSL) y, sin Git Bash, no lanza nada", () => {
    const fuente = (SRV.match(/function lanzaActualizarAhora\([\s\S]*?\n\}/) || [""])[0];
    // (en main lanzaría de verdad actualizar-ahora.sh, que reinicia PROD: antes de llamarla, que acepte el lanzador inyectado)
    if (!fuente || /spawn\(\s*["']bash["']/.test(fuente) || !/spawn\s*=/.test(fuente)) throw new Error("lanzaActualizarAhora lanza «bash» a secas (WSL)");
    if (typeof S.lanzaActualizarAhora !== "function") throw new Error("lanzaActualizarAhora no se puede probar");
    const lanzados = [], spawn = (exe, args, o) => { lanzados.push({ exe, args, o }); return { on() {}, unref() {} }; };
    const lanzadoAntes = S.upd.lanzado, errAntes = S.errores.update;
    try {
      igual(S.lanzaActualizarAhora("prueba v785", { spawn }), true, "lanza");
      // v796 (cero ventanas): va por herramientas/oculto.js (node … -- <bash> <script>): el bash y el script, tras «--»
      const l = lanzados[0] || {}, sep = (l.args || []).indexOf("--");
      casa(String((l.args || [])[0] || ""), /oculto\.js$/, "por oculto.js");
      const x = { exe: (l.args || [])[sep + 1], args: (l.args || []).slice(sep + 2), o: l.o || {} };
      if (WSL.test(String(x.exe || ""))) throw new Error("ha elegido el bash de WSL: " + x.exe);
      casa(String(x.exe), /bash\.exe$/i, "un bash.exe con ruta"); igual(fs.existsSync(x.exe), true, "que existe");
      casa(String((x.args || [])[0]), /herramientas[\\/]actualizar-ahora\.sh$/, "el script"); igual([x.o.detached, x.o.windowsHide], [true, true], "suelto y sin ventana");
      lanzados.length = 0; delete S.upd.lanzado;
      igual(S.lanzaActualizarAhora("prueba v785", { spawn, bash: () => "" }), false, "sin Git Bash: no");
      igual([lanzados.length, S.upd.lanzado], [0, undefined], "no lanza nada (ni el de WSL)"); casa(S.errores.update, /Git Bash/, "y lo dice");
    } finally { S.upd.lanzado = lanzadoAntes; if (errAntes === undefined) delete S.errores.update; else S.errores.update = errAntes; }
  });

  await prueba("v785 git-bash.js: con el «where git» de un equipo con Git en otra unidad (primero …\\mingw64\\bin\\git.exe) encuentra X:\\Apps\\Git\\bin\\bash.exe; sin Git, nunca WSL", () => {
    const H = "X:\\casa\\x", PF = "C:\\Program Files", EB = path.join("X:\\Apps\\Git", "bin", "bash.exe"), hay = (...ps) => (p) => ps.includes(p);
    const g = (existe, w) => GB.gitBash({ env: { ProgramFiles: PF }, home: H, existe, where: () => w });
    igual(g(hay(EB), "X:\\Apps\\Git\\mingw64\\bin\\git.exe\r\nX:\\Apps\\Git\\cmd\\git.exe\r\n"), EB, "con las dos líneas");
    igual(g(hay(EB), "X:\\Apps\\Git\\mingw64\\bin\\git.exe"), EB, "solo la de mingw64");
    igual(g(hay(), "X:\\Apps\\Git\\cmd\\git.exe"), "", "sin bash.exe: nada");
    if (typeof GB.bashParaLanzar !== "function") throw new Error("falta bashParaLanzar");
    igual([GB.bashParaLanzar({ env: {}, home: H, existe: hay(), where: () => "", plataforma: "win32" }), GB.bashParaLanzar({ env: {}, home: H, existe: hay(), where: () => "", plataforma: "linux" })],
      ["", "bash"], "en Windows sin Git Bash, nada (no el de WSL); en Linux, el bash de siempre");
    if (process.platform === "win32" && !process.env.CANAL_BASH) { const real = GB.bashParaLanzar(); if (WSL.test(real)) throw new Error("en este equipo sale el de WSL: " + real); }
  });

  // Fallo 2: la cocina contaba las ramas de worktrees ya juntadas en main (sube.sh rebasa: mismo asunto, otro sha)
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "v785-"));
  const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=Prueba", "-c", "user.email=t@t", ...a], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (dir, f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  try {
    const O = path.join(T, "origin.git"), EQ = path.join(T, "eq"), W = path.join(T, "wt-v900");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", O], { windowsHide: true });
    execFileSync("git", ["clone", "-q", O, EQ], { windowsHide: true, stdio: "ignore" });
    for (const f of ["oficina/server.js", "oficina/update.js", "herramientas/sube.sh"]) escribe(EQ, f, "v1\n");
    git(EQ, "add", "-A"); git(EQ, "commit", "-q", "-m", "v899: inicio"); git(EQ, "push", "-q", "origin", "HEAD:main");
    const mira = () => U.miraCocina({ ejecuta: S.run, repo: EQ, ahora: Date.now(), cfg: U.COCINA, memo: {} });
    const ASUNTO = "WIP v900 interruptor «Actualizaciones automáticas» (#309): update.js interruptor";

    await prueba("v785 cocina: rama de un worktree ya juntada en main (0 ficheros, commits rebasados con otro sha) → fuera; con ficheros a medias → dentro", async () => {
      git(EQ, "worktree", "add", "-q", "-b", "v900-interruptor", W);
      escribe(W, "oficina/update.js", "interruptor\n"); git(W, "commit", "-q", "-am", ASUNTO);
      escribe(W, "oficina/server.js", "interruptor en server\n"); git(W, "commit", "-q", "-am", "WIP v900 server.js: autoActualiza y lanzaActualizarAhora");
      let k = await mira(); igual(k.cocina.map((x) => [x.nombre, x.ficheros, x.commits]), [["v900-interruptor", 0, 2]], "antes de juntarse: en cocina (commits que main no tiene)");
      // sube.sh: otro cambio entra antes en main y luego los de la rama, rebasados (otro sha; el 2.º, retocado al resolver el rebase)
      escribe(EQ, "herramientas/sube.sh", "v2\n"); git(EQ, "commit", "-q", "-am", "COMMIT: v899b otra cosa que entró antes en main");
      escribe(EQ, "oficina/update.js", "interruptor\n"); git(EQ, "commit", "-q", "-am", ASUNTO);
      escribe(EQ, "oficina/server.js", "interruptor en server (retocado)\n"); git(EQ, "commit", "-q", "-am", "WIP v900 server.js: autoActualiza y lanzaActualizarAhora");
      escribe(EQ, "herramientas/sube.sh", "v3\n"); git(EQ, "commit", "-q", "-am", "COMMIT: v901 lo siguiente toca el mismo fichero"); git(EQ, "push", "-q", "origin", "HEAD:main");
      igual(+git(EQ, "rev-list", "--count", `main..v900-interruptor`), 2, "(la rama sigue con sus 2 commits viejos)");
      k = await mira(); igual(k.cocina, [], "ya en main: 0 ficheros y nada que main no tenga → no es «una IA trabajando»");
      escribe(W, "oficina/pruebas/nueva.js", "a medias\n"); k = await mira();
      igual(k.cocina.map((x) => [x.tipo, x.nombre, x.ficheros, x.commits]), [["ia", "v900-interruptor", 1, 0]], "con ficheros a medias: dentro");
      casa(U.lineaUpdate({ modo: "manual", ...k }, Date.now()).texto, /^🍳 Update en cocina: una IA trabajando en la oficina/, "la línea");
      fs.rmSync(path.join(W, "oficina", "pruebas", "nueva.js"));
      escribe(W, "oficina/public/index.html", "casilla\n"); git(W, "add", "-A"); git(W, "commit", "-q", "-m", "WIP v902 index.html: la casilla del interruptor nueva");
      k = await mira(); igual(k.cocina.map((x) => [x.nombre, x.ficheros, x.commits]), [["v900-interruptor", 0, 1]], "un commit nuevo que main no tiene: dentro");
    });
  } finally { try { execFileSync("git", ["-C", path.join(T, "eq"), "worktree", "remove", "--force", path.join(T, "wt-v900")], { windowsHide: true, stdio: "ignore" }); } catch (e) {} fs.rmSync(T, { recursive: true, force: true }); }
};
