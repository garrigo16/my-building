// hora-madrid.js - v638 (auditoría del 25/11, punto 6: el bloque a18cedd decía «16:26» y el commit era de las 17:26 de Madrid).
// La hora de la cabecera de un bloque del canal la pone publicar-canal.sh: «· HORA ·» → la hora de Madrid. Pero una IA que escribe
// la hora a mano la sacaba a veces en UTC (Git Bash sin zoneinfo, o un `date -u`), y la cabecera quedaba una hora (o dos) atrás.
// Aquí:
//   - horaMadrid(epoch): «HH:MM» en Europe/Madrid (Intl; si este node no trae las zonas, la regla de la UE a mano: +2 h desde el
//     último domingo de marzo a la 01:00 UTC hasta el último domingo de octubre a la 01:00 UTC, +1 h el resto);
//   - corrige(texto, epoch): cambia «· HORA ·» y, en la línea de título (la primera «#» tras la cabecera «<!-- para:»), una hora
//     suelta «HH:MM» que sea la hora UTC de ahora (±5 min) por la de Madrid. Una hora con «UTC» detrás se respeta (dice lo que es).
// Uso (publicar-canal.sh): node hora-madrid.js <epoch> < bloque > bloque-corregido   ·   node hora-madrid.js --hora <epoch>
"use strict";
const dos = (n) => String(n).padStart(2, "0");
function ultDomingo(y, mes) { const d = new Date(Date.UTC(y, mes + 1, 0)); return d.getUTCDate() - d.getUTCDay(); }   // mes 0-11
function desfaseUE(ms) {
  const d = new Date(ms), y = d.getUTCFullYear();
  const ini = Date.UTC(y, 2, ultDomingo(y, 2), 1), fin = Date.UTC(y, 9, ultDomingo(y, 9), 1);
  return ms >= ini && ms < fin ? 2 : 1;
}
function horaMadrid(epoch) {
  const ms = Number(epoch) * 1000;
  try {
    const p = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Madrid" }).formatToParts(new Date(ms));
    const h = p.find((x) => x.type === "hour"), m = p.find((x) => x.type === "minute");
    if (h && m) return `${dos(+h.value % 24)}:${dos(m.value)}`;
  } catch (e) {}
  const d = new Date(ms + desfaseUE(ms) * 3600e3);
  return `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
}
const minDia = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
function corrige(texto, epoch) {
  const H = horaMadrid(epoch), d = new Date(Number(epoch) * 1000), utc = d.getUTCHours() * 60 + d.getUTCMinutes(), mad = minDia(H);
  const lineas = String(texto).split("\n");
  let enCab = false, hecho = false;
  for (let i = 0; i < lineas.length; i++) {
    lineas[i] = lineas[i].replace(/· HORA ·/g, `· ${H} ·`);
    if (/^<!--\s*para:/i.test(lineas[i])) { enCab = true; continue; }
    if (enCab && !hecho && /^#{1,4}\s/.test(lineas[i])) {
      hecho = true;
      if (utc === mad) continue;
      lineas[i] = lineas[i].replace(/(^|[^\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?!\s*(?:UTC|GMT|Z\b))/g, (todo, a, h, m) => {
        const x = Number(h) * 60 + Number(m), dif = Math.min(Math.abs(x - utc), 1440 - Math.abs(x - utc));
        return dif <= 5 ? `${a}${H}` : todo;
      });
    }
  }
  return lineas.join("\n");
}
module.exports = { horaMadrid, corrige, desfaseUE };
if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === "--hora") process.stdout.write(horaMadrid(a[1] || Date.now() / 1000));
  else process.stdout.write(corrige(require("fs").readFileSync(0, "utf8"), a[0] || Date.now() / 1000));
}
