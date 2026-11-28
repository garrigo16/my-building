// version-pagina.js - v660 (26/11, Humano: «me temo que no se ha corregido», vídeo de las 19:22 tras v654). La versión de la página que
// devuelve /api/estado (si cambia, la pestaña abierta se recarga sola: quizaRecarga en index.html) era solo la fecha de index.html. v654
// solo cambió refugio-*.js: la oficina se reinició con el código nuevo, pero una pestaña abierta seguía con el Refugio viejo hasta F5.
// Aquí, en una carpeta temporal como public/: tocar un .js tiene que cambiar la versión; y /api/estado tiene que usar esa versión.
// Antes: rojo (no existe versionPagina y el servidor usa la fecha de index.html). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v660: la pestaña abierta se recarga sola también cuando solo cambia un .js de la página");
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  await prueba("v660: cambiar solo refugio-arte.js cambia la versión de la página", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "version-pag-"));
    try {
      const t0 = Date.now() / 1000 - 3600;
      for (const f of ["index.html", "refugio-arte.js", "sw.js"]) { fs.writeFileSync(path.join(dir, f), "x"); fs.utimesSync(path.join(dir, f), t0, t0); }
      if (typeof S.versionPagina !== "function") throw new Error("no hay versionPagina: la versión sigue siendo solo la fecha de index.html");
      const v1 = S.versionPagina(dir); await espera(2200); S.versionPagina(dir); await espera(100);
      fs.utimesSync(path.join(dir, "refugio-arte.js"), t0 + 60, t0 + 60);
      S.versionPagina(dir); await espera(2300); S.versionPagina(dir); await espera(200); const v2 = S.versionPagina(dir);
      igual(v2 > v1, true, `la versión cambia al tocar solo un .js (antes ${v1}, después ${v2})`);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  await prueba("v660: /api/estado y el estado usan la versión de todo public/, no solo la de index.html", async () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
    igual((src.match(/fechaSinBloqueo\(INDEX_HTML\)/g) || []).length, 0, "usos de la fecha de index.html como versión");
    igual((src.match(/versionPagina\(\)/g) || []).length >= 2, true, "usos de versionPagina()");
  });
};
