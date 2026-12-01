// normas-comunes.js - v788: las normas comunes de todas las IAs, por capas. Una sola fuente.
// Capa EMPRESA: la reciben igual Claude, Cursor, Codex y Coo, y va en todo encargo entre IAs; manda sobre las normas de cada IA.
// En esta copia la lista va vacía: cada empresa pone las suyas. Sin normas, texto() da "" y encargo() deja el texto tal cual.
// Uso: node normas-comunes.js [Claude|Cursor|Codex|Coo]         -> el bloque de normas para esa IA
//      node normas-comunes.js --encargo <de> <para> < texto     -> el texto del encargo con las normas debajo
"use strict";
const IAS = ["Claude", "Cursor", "Codex", "Coo"];
const CAPAS = {
  EMPRESA: [
    // Ejemplo: { id: "docs-pr", titulo: "DOCS", texto: "Al repo de documentación solo se sube por PR." },
  ],
};
const CABECERA = "NORMAS COMUNES · capa EMPRESA (las mismas para Claude, Cursor, Codex y Coo, y en todo encargo entre IAs; mandan sobre las de cada IA):";

function texto(ia) {
  if (!CAPAS.EMPRESA.length) return "";
  const para = IAS.find((x) => x.toLowerCase() === String(ia || "").trim().toLowerCase());
  return [CABECERA + (para ? ` (para ${para})` : ""), ...CAPAS.EMPRESA.map((n) => `- ${n.titulo}: ${n.texto}`)].join("\n");
}
// Un encargo entre IAs (de una a otra) siempre lleva las normas de EMPRESA debajo; si ya las lleva (o no hay), no se repiten.
function encargo(cuerpo, { de = "", para = "" } = {}) {
  const c = String(cuerpo || "").replace(/\s+$/, "");
  if (CAPAS.EMPRESA.every((n) => c.includes(n.texto))) return c;
  return `${c}\n\n${texto(para)}${de ? `\n(encargo de ${de})` : ""}`;
}

module.exports = { IAS, CAPAS, CABECERA, texto, encargo };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === "--encargo") {
    let b = ""; process.stdin.setEncoding("utf8");
    process.stdin.on("data", (x) => (b += x)).on("end", () => process.stdout.write(encargo(b, { de: a[1], para: a[2] }) + "\n"));
  } else { const t = texto(a[0]); if (t) process.stdout.write(t + "\n"); }
}
