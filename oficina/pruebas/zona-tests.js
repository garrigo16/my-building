// zona-tests.js - v678 (27/11, Humano: «¿25 min? reduce a menos de 5»): herramientas/zona-tests.sh, la zona de pruebas de sube.sh.
// Repo de juguete: un server.js que nombran 20 pruebas (más que ZONA_MAX = 15) y un util.js que nombran 3. Sin red ni Slack.
// Caso real que lo motiva: v677 tocaba 3 líneas de server.js e index.html y la zona era de 144 ficheros (22 min en el portátil);
// con la zona fina, 8 ficheros (unos 2 min 20 s).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const ZONA = path.join(__dirname, "..", "..", "herramientas", "zona-tests.sh");

module.exports = async ({ prueba, igual }) => {
  console.log("zona-tests.sh (v678: la zona fina de los ficheros centrales)");
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "zona-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, cwd: base, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (f, t) => { fs.mkdirSync(path.dirname(path.join(base, f)), { recursive: true }); fs.writeFileSync(path.join(base, f), t); };
  const zona = (rama) => execFileSync("bash", [ZONA, base, rama, base], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim().split(/\s+/).filter(Boolean).sort();
  const P = "oficina/pruebas";
  try {
    git("init", "-q", "-b", "main");
    escribe("oficina/server.js", "function calculaTotal(a) { return a + 1; }\nfunction pintaCabecera() { return 'hola'; }\n");
    escribe("oficina/util.js", "module.exports = { suma: (a, b) => a + b };\n");
    for (let i = 1; i <= 20; i++) escribe(`${P}/t${String(i).padStart(2, "0")}.js`, `require("../server.js");\n${i <= 2 ? "calculaTotal(1);\n" : ""}${i === 3 ? "// comentarioRaro\n" : ""}${i === 4 ? "'cadenaLarga';\n" : ""}`);
    for (let i = 1; i <= 3; i++) escribe(`${P}/u${i}.js`, `require("../util.js");\n`);
    git("add", "-A"); git("commit", "-qm", "inicio");

    await prueba("v678: server.js (20 pruebas lo nombran) con UNA función cambiada → solo las 2 pruebas que la mencionan (antes: las 20)", () => {
      git("checkout", "-q", "-b", "f1", "main");
      escribe("oficina/server.js", "function calculaTotal(a) { return a + calculaExtra(a); }\nfunction pintaCabecera() { return 'hola'; }\n");
      git("commit", "-qam", "f1"); git("checkout", "-q", "main");
      igual(zona("f1"), ["t01.js", "t02.js"], "zona");
    });

    await prueba("v678: lo que solo cambia en comentarios o entre comillas no mete pruebas (t03 y t04 fuera); cuenta la función de su @@", () => {
      git("checkout", "-q", "-b", "f2", "main");
      escribe("oficina/server.js", "function calculaTotal(a) { return a + 1; }\n// comentarioRaro\nfunction pintaCabecera() { return 'cadenaLarga'; }\n");
      git("commit", "-qam", "f2"); git("checkout", "-q", "main");
      igual(zona("f2"), ["t01.js", "t02.js"], "zona (calculaTotal es el contexto del @@)");
    });

    await prueba("v678: sin ningún nombre de código en el diff (un comentario arriba del todo), entran las de siempre: las 20", () => {
      git("checkout", "-q", "-b", "f4", "main");
      escribe("oficina/server.js", "// cabecera nueva\nfunction calculaTotal(a) { return a + 1; }\nfunction pintaCabecera() { return 'hola'; }\n");
      git("commit", "-qam", "f4"); git("checkout", "-q", "main");
      igual(zona("f4").length, 20, "todas las que nombran server.js");
    });

    await prueba("v678: un fichero que nombran pocas pruebas (util.js, 3) sigue metiéndolas todas, y la prueba que cambia entra siempre", () => {
      git("checkout", "-q", "-b", "f3", "main");
      escribe("oficina/util.js", "module.exports = { suma: (a, b) => a + b + 0 };\n"); escribe(`${P}/t05.js`, 'require("../server.js");\n// tocado\n');
      git("add", "-A"); git("commit", "-qm", "f3"); git("checkout", "-q", "main");
      igual(zona("f3"), ["t05.js", "u1.js", "u2.js", "u3.js"], "zona");
    });
  } finally { try { fs.rmSync(base, { recursive: true, force: true }); } catch (e) {} }
};
