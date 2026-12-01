// instalar-sin-tunel.js - v691 (feedback de Miquel, puntos 1 y 5): instalar.ps1 retira la tarea «Canal IAs - tunel Coo» y el
// oficina-arranque.vbs que la relanzaba (si existen) y nunca los crea; y .gitignore deja fuera .local/, Microsoft/ y el .vbs.
// Solo lee ficheros: no toca las tareas del equipo.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const REPO = path.join(__dirname, "..", "..");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("instalar.ps1 retira el túnel de Coo; .gitignore sin restos de usuario");
  await prueba("v691: instalar.ps1 borra la tarea del túnel y renombra el .vbs si existen; no crea ninguno de los dos", () => {
    const cod = fs.readFileSync(path.join(REPO, "instalar.ps1"), "utf8").split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join("\n");
    casa(cod, /\$tunel = 'Canal IAs - tunel Coo'/, "conoce la tarea del túnel");
    casa(cod, /Unregister-ScheduledTask -TaskName \$tunel -Confirm:\$false/, "la borra sin preguntar");
    casa(cod, /oficina-arranque\.vbs'\)[\s\S]*Move-Item -Force \$v "\$v\.retirado"/, "renombra el .vbs a .retirado");
    igual(/Register-ScheduledTask -TaskName \$tunel|cloudflared|tunel-coo/.test(cod), false, "no crea el túnel ni la tarea");
  });
  await prueba("v691: git ignora .local/, Microsoft/ (también dentro de oficina/) y oficina-arranque.vbs", () => {
    const ign = (p) => { try { execFileSync("git", ["-C", REPO, "check-ignore", "-q", "--no-index", p], { windowsHide: true }); return true; } catch (e) { return false; } };
    igual(["x/.local/informe.txt", ".local/a", "Microsoft/b", "oficina/Microsoft/c.log", "herramientas/oficina-arranque.vbs", "herramientas/escucha-slack.js"].map(ign),
      [true, true, true, true, true, false], "ignorados (y el código no)");
  });
};
