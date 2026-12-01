// jerga.js - v782 (copia de un compañero): la oficina le dijo a un compañero «la PR a PROD aún no está abierta porque al Claude de la
// oficina le denegaron el permiso para lanzar el script. Se lo paso a un Claude que lo tenga…». Respuesta: «no entiendo qué me dice la
// oficina». A una persona se le dice qué pasa, qué tiene que hacer (si algo) y cuándo; nunca la jerga interna de la oficina.
//   jerga(texto)        -> lista de expresiones de jerga encontradas ([] si está limpio)
//   anota(texto, donde) -> si hay jerga, una línea «jerga: …» en .evidencia/escalados.log (OFICINA_ESCALADOS_LOG). No bloquea nada.
// CLI: node jerga.js --anota <fichero> [dónde]   (siempre sale con 0: la publicación no se para por esto)
// No mira el código (```…``` y `…`) ni las etiquetas para las IAs ([lo hace: …], [para: …]): eso no lo lee una persona como aviso.
"use strict";
const fs = require("fs"), path = require("path");
const REGLAS = [
  [/\bclaude de la oficina\b/i, "Claude de la oficina"],
  [/\bpermis[oa]s? (?:denegad|rechazad)|\b(?:denegad[oa]s?|denegaron|deniegan?) (?:el |los )?permis/i, "permiso denegado"],
  [/\bse lo (?:paso|pasar[ée]|pasamos) a (?:un|otro) (?:claude|coo|cursor|agente|ia)\b/i, "se lo paso a un Claude"],
  [/\bsub-?agentes?\b/i, "subagente"],
  [/\bguardia\b/i, "guardia"],
  [/\b(?:este|otro|el|mi|su|nuevo|siguiente|próximo|proximo|del|al) turno\b|\bturno (?:de|del) (?:claude|coo|cursor|la oficina)\b/i, "turno"],
  [/\bwebhooks?\b/i, "webhook"],
  [/\bcanal git\b/i, "canal git"],
  [/\bcandados?\b/i, "candado"],   // v799: «comprobamos el candado de Coo/Grok»
];
const limpia = (t) => String(t || "").replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ")
  .replace(/\[(?:lo hace|para)\s*:[^\]]*\]/gi, " ");
function jerga(texto) {
  const t = limpia(texto), hay = [];
  for (const [re, nombre] of REGLAS) if (re.test(t) && !hay.includes(nombre)) hay.push(nombre);
  return hay;
}
const logEscalados = () => process.env.OFICINA_ESCALADOS_LOG || path.join(__dirname, "..", ".evidencia", "escalados.log");
function anota(texto, donde) {
  const hay = jerga(texto); if (!hay.length) return hay;
  const corto = String(texto).replace(/\s+/g, " ").trim().slice(0, 160);
  const linea = `${new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" })} | jerga: ${hay.join(", ")} | ${donde || "?"} | «${corto}»\n`;
  try { const LE = logEscalados(); fs.mkdirSync(path.dirname(LE), { recursive: true }); fs.appendFileSync(LE, linea); } catch (e) {}
  return hay;
}
module.exports = { jerga, anota, REGLAS };
if (require.main === module) {
  const [op, fich, donde] = process.argv.slice(2);
  try {
    const t = fs.readFileSync(fich, "utf8");
    if (op === "--anota") { const h = anota(t, donde); if (h.length) console.error("⚠ jerga para una persona: " + h.join(", ")); }
    else console.log(JSON.stringify(jerga(t)));
  } catch (e) {}
  process.exit(0);
}
