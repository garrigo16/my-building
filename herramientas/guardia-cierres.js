// v765 guardia de cierres de sube.sh: un tema abierto antes del reinicio que tras la subida sale
// «cerrado» tiene que tener un motivo reconocido. Fallan solo: (a) el cierre por [hecho] de alguien que no es IA ni Humano (la regla
// de server.js cierraValido), o sin saber quién lo puso; (b) el cierre con un motivo que no es ninguno de los conocidos. El cierre por
// tiempo («sin nada pendiente a la vista») y el resto de cierres conocidos NO hacen fallar la subida.
//   node herramientas/guardia-cierres.js abiertos < estado.json          → JSON {ts: titulo} de los hilos no cerrados (vacío si no listo)
//   node herramientas/guardia-cierres.js revisa abiertos.json < estado.json → una línea por cierre malo («titulo (motivo)»), nada si bien
const fs = require("fs");
const CIERRAN = new Set(["Coo", "Claude", "Cursor", "Grok", "Charla", "Gus", "Humano"]);
const HECHO = /^✔ cerrado en el hilo \(hecho/;
const CONOCIDOS = [
  /^sin nada pendiente a la vista$/, /^✔ lo cerraste tú en el hilo/, /^↩ contestaste a .* por privado/, /^↪ Lo seguiste en «/,
  /^🧵 hilo del relevo sin novedades/, /^✔ cerrado en el hilo: sigue en «/, /^➡️ sigue en la parte/, /se retiró en el canal git/,
  /^↪ Sigue en «/, /^💬 lo que te escribió .* por privado va en «/, /ya se resolvió en «/, /^🗑 Lo quitaste tú/, /^✔ Lo diste por resuelto tú/,
];
const listo = (j) => j && j.listo === true && !j.heredado && Array.isArray(j.hilos);
function abiertos(j) {
  const r = {}; if (!listo(j)) return r;
  for (const h of j.hilos) if (h && h.ts && h.estado !== "cerrado") r[h.ts] = h.titulo || h.ts;
  return r;
}
function revisa(antes, j) {
  const malos = []; if (!listo(j)) return malos;
  for (const h of j.hilos) {
    if (!h || h.estado !== "cerrado" || !(h.ts in antes)) continue;
    const m = String(h.motivo || ""), t = antes[h.ts] || h.titulo || h.ts;
    if (HECHO.test(m)) { if (!CIERRAN.has(String(h.cerradoPor || ""))) malos.push(`${t} ([hecho] de ${h.cerradoPor || "?"})`); }
    else if (!CONOCIDOS.some((re) => re.test(m))) malos.push(`${t} (${m || "sin motivo"})`);
  }
  return malos;
}
module.exports = { abiertos, revisa, CIERRAN, CONOCIDOS };
if (require.main === module) {
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    let j = null; try { j = JSON.parse(s); } catch (e) {}
    if (process.argv[2] === "abiertos") console.log(JSON.stringify(abiertos(j)));
    else if (process.argv[2] === "revisa") {
      let a = {}; try { a = JSON.parse(fs.readFileSync(process.argv[3], "utf8")); } catch (e) {}
      for (const l of revisa(a, j)) console.log(l);
    }
  });
}
