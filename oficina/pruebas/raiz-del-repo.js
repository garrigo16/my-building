// raiz-del-repo.js - P0 (28/11): un clon fuera de la carpeta de siempre y ni oficina ni vigía corrían, sin aviso.
// La raíz sale de la carpeta del script (o de OFICINA_RAIZ), error claro si falta herramientas/, y un vigilante propio de la oficina.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const REPO = path.join(__dirname, "..", "..");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("raíz del repo fuera de la carpeta de siempre");
  await prueba("P0-2: un clon en otra carpeta deriva su raíz del script; OFICINA_RAIZ manda; sin herramientas/, error claro", () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "raiz-")), R = path.join(T, "otra carpeta", "Edificio"), O = path.join(R, "oficina");
    try {
      fs.mkdirSync(O, { recursive: true });
      fs.copyFileSync(path.join(REPO, "oficina", "raiz.js"), path.join(O, "raiz.js"));
      const X = require(path.join(O, "raiz.js"));
      igual(X.raiz({}), path.resolve(R), "raíz derivada de la carpeta del script");
      igual(X.herramienta("avisar-coo.sh", {}), path.join(R, "herramientas", "avisar-coo.sh"), "herramienta");
      let err = ""; try { X.compruebaRaiz({}); } catch (e) { err = e.message; }
      casa(err, /no encuentro .*herramientas/, "error claro sin herramientas/");
      fs.mkdirSync(path.join(R, "herramientas"));
      igual(X.compruebaRaiz({}), path.resolve(R), "con herramientas/ vale");
      igual(X.raiz({ OFICINA_RAIZ: T }), path.resolve(T), "OFICINA_RAIZ manda");
    } finally { fs.rmSync(T, { recursive: true, force: true }); }
  });
  await prueba("P0-2: server.js e instalar.ps1 no llevan ruta fija del repo; P0-1: instalar.ps1 crea «Canal IAs - vigila oficina»", () => {
    const sv = fs.readFileSync(path.join(REPO, "oficina", "server.js"), "utf8"), ps = fs.readFileSync(path.join(REPO, "instalar.ps1"), "utf8");
    igual((sv.match(/"\.claude",\s*"relevo"/g) || []).length, 0, "rutas fijas en server.js");
    igual(/\.claude\\relevo/.test(ps.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join("\n")), false, "ruta fija en instalar.ps1");
    casa(ps, /\$PSScriptRoot/, "instalar.ps1 usa su carpeta");
    casa(ps, /vigila-oficina\.js[\s\S]*Minutes 5[\s\S]*TaskName 'Canal IAs - vigila oficina'/, "tarea vigila oficina cada 5 min");
  });
};
