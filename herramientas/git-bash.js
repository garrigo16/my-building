// git-bash.js - v356: dónde está Git Bash, para lanzar los .sh de las IAs. Antes había cuatro copias de esta búsqueda (escucha,
// oficina, salud.js y las pruebas) y solo miraban las dos rutas de siempre: con Git instalado en otro sitio (p. ej.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");

function whereGit() {
  try { return require("child_process").execFileSync("where", ["git"], { encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch (e) { return ""; }
}
function gitBash({ env = process.env, home = os.homedir(), existe = fs.existsSync, where = whereGit } = {}) {
  if (env.CANAL_BASH) return env.CANAL_BASH;
  const fija = [path.join(home, "AppData", "Local", "Programs", "Git", "bin", "bash.exe"), path.join(env.ProgramFiles || "C:\\Program Files", "Git", "bin", "bash.exe")].find((p) => existe(p));
  if (fija) return fija;
  // v785: TODOS los git del PATH (no solo el primero) y también …\Git\mingw64\bin\git.exe: en algún equipo el primero de
  // «where git» es <unidad>:\…\Git\mingw64\bin\git.exe y de ahí salía …\mingw64\bin\bash.exe, que no existe
  for (const g of String(where() || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {   // …\Git\cmd\git.exe, …\Git\bin\git.exe o …\Git\mingw64\bin\git.exe
    let raiz = path.dirname(path.dirname(g)); if (/^(mingw64|mingw32|clangarm64|usr)$/i.test(path.basename(raiz))) raiz = path.dirname(raiz);
    const b = path.join(raiz, "bin", "bash.exe");
    if (existe(b)) return b;
  }
  return "";
}
function bashParaLanzar({ plataforma = process.platform, ...o } = {}) { return gitBash(o) || (plataforma === "win32" ? "" : "bash"); }
module.exports = { gitBash, bashParaLanzar };
