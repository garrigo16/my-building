// sin-rutas-fijas.js - feedback de Miquel, punto 8: el edificio tiene que funcionar en otro equipo y con otro usuario. Ni el código
// ni los docs llevan rutas de un usuario o de una unidad concreta (C:\Users\<nombre>, /c/Users/<nombre>, E:\…): se usan ~, $HOME,
// os.homedir() o <repo>, y lo que sea configuración real del equipo sale de una variable de entorno. Solo lee ficheros del repo.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const RAIZ = path.join(__dirname, "..", "..");

// Rutas de usuario o de unidad fija, con barras \ o /.
const RUTA_FIJA = /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s`'"<>$%{}]+|\/[a-z]\/Users\/[^\\/\s`'"<>$%{}]+|\bE:[\\/]/;

// Excepciones: [fichero, línea o null para todo el fichero, motivo]
const EXCEPCIONES = [
  ["CONTRIBUIR.md", 31, "el propio grep de comprobación de rutas personales (patrón, no ruta)"],
  ["README.md", 67, "tabla de anonimizado: describe el patrón C:\Users\<usuario>"],
];

function ficheros() {
  const out = execFileSync("git", ["ls-files", "-z", "--", "*.js", "*.sh", "*.ps1", "*.md"], { cwd: RAIZ, encoding: "utf8", windowsHide: true });
  return out.split("\0").filter(Boolean).filter((f) => !/(^|\/)(node_modules|\.git|\.evidencia)\//.test(f) && !f.startsWith("oficina/pruebas/"));
}
function exento(f, n) { return EXCEPCIONES.some(([ef, el]) => ef === f && (el === null || el === n)); }

module.exports = async ({ prueba, igual }) => {
  console.log("sin rutas fijas de usuario ni de unidad");
  await prueba("miquel8: ningún .js/.sh/.ps1/.md del repo lleva C:\\Users\\<nombre>, /c/Users/<nombre> ni E:\\ (salvo excepciones con motivo)", async () => {
    const malas = [];
    for (const f of ficheros()) {
      const p = path.join(RAIZ, f);
      if (!fs.existsSync(p)) continue;
      fs.readFileSync(p, "utf8").split(/\r?\n/).forEach((l, i) => { if (RUTA_FIJA.test(l) && !exento(f, i + 1)) malas.push(`${f}:${i + 1}`); });
    }
    igual(malas, [], "líneas con rutas fijas");
  });
  await prueba("miquel8: las excepciones siguen haciendo falta (si ya no hay ruta, se quitan de la lista)", async () => {
    const sobran = EXCEPCIONES.filter(([f, n]) => {
      const p = path.join(RAIZ, f);
      if (!fs.existsSync(p)) return true;
      const ls = fs.readFileSync(p, "utf8").split(/\r?\n/);
      return n === null ? !ls.some((l) => RUTA_FIJA.test(l)) : !RUTA_FIJA.test(ls[n - 1] || "");
    }).map(([f, n]) => `${f}${n ? ":" + n : ""}`);
    igual(sobran, [], "excepciones sin ruta fija");
  });
  await prueba("miquel8: escucha-slack.js no tiene código muerto «if (false»", async () => {
    const t = fs.readFileSync(path.join(RAIZ, "herramientas", "escucha-slack.js"), "utf8");
    igual(/if\s*\(\s*false\b/.test(t), false, "escucha-slack.js con if (false");
  });
};
