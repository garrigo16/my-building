// normas-comunes.js - v788: las normas comunes de todas las IAs salen de una sola fuente, herramientas/normas-comunes.js (capa
// EMPRESA). En la copia anónima la lista va vacía: sin normas, texto() da "" y encargo() deja el texto tal cual, así que los
// lanzadores no añaden nada. Con una norma (inventada aquí) sale la cabecera, la norma, y en un encargo no se repite.
"use strict";
const path = require("path"), { spawnSync } = require("child_process");
const F = path.join(__dirname, "..", "..", "herramientas", "normas-comunes.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v788: normas comunes de la capa EMPRESA, una sola fuente");
  delete require.cache[require.resolve(F)];
  const N = require(F);
  await prueba("sin normas de empresa: texto vacío y el encargo sale tal cual", () => {
    igual(N.CAPAS.EMPRESA.length, 0);
    igual(N.texto("Claude"), "");
    igual(N.encargo("haz X\n\n", { de: "Coo", para: "Cursor" }), "haz X");
    const r = spawnSync(process.execPath, [F, "Codex"], { windowsHide: true, encoding: "utf8" });
    igual(r.stdout, "");
  });
  await prueba("con una norma: cabecera, la norma y para quién", () => {
    N.CAPAS.EMPRESA.push({ id: "docs-pr", titulo: "DOCS", texto: "Al repo de documentación solo se sube por PR." });
    try {
      const t = N.texto("cursor");
      igual(t.startsWith(N.CABECERA + " (para Cursor)"), true);
      igual(t.includes("- DOCS: Al repo de documentación solo se sube por PR."), true);
      igual(N.texto("nadie").startsWith(N.CABECERA + "\n"), true);
    } finally { N.CAPAS.EMPRESA.length = 0; }
  });
  await prueba("encargo entre IAs: lleva las normas debajo y no las repite", () => {
    N.CAPAS.EMPRESA.push({ id: "docs-pr", titulo: "DOCS", texto: "Al repo de documentación solo se sube por PR." });
    try {
      const e = N.encargo("revisa la rama", { de: "Claude", para: "Cursor" });
      igual(e.startsWith("revisa la rama\n\n" + N.CABECERA), true);
      igual(e.endsWith("(encargo de Claude)"), true);
      igual(N.encargo(e, { de: "Claude", para: "Cursor" }), e);
    } finally { N.CAPAS.EMPRESA.length = 0; }
  });
};
