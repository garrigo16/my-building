#!/usr/bin/env node
// trabajando.js - v681: «si algún Claude está haciendo cosas de un tema, que se actualice el tema en la oficina de IAs».
// Cualquier Claude (coordinador de casa, subagente o el Claude del portátil) dice «trabajo en el tema X» con un LATIDO: una línea en el
// hilo fijo «🫀 Latidos de las IAs» de el canal de Slack de la persona. Lo leen las dos oficinas (Slack es lo único que ven a la vez, tenga quien tenga
// el turno). Con un latido de menos de 60 min, la sala sale en «Trabajando» con quién y qué; sin latido en 60 min, o con --fin,
// vuelve sola a lo que diga su hilo. Una pregunta a la persona escrita DESPUÉS del latido gana («Te toca»).
//
// Uso:  node herramientas/trabajando.js <tema> "<qué hago>" [--quien "<quién>"]     al empezar y cada 20-30 min mientras sigas
//       node herramientas/trabajando.js <tema> --fin [--quien "<quién>"]           al terminar (y deja tu resultado en el hilo del tema)
//   <tema>: el ts del hilo (1795000000.000001) o un trozo ÚNICO del título («ejemplo», «Pruebas del ejemplo»); se busca en la oficina local.
//   --quien: por defecto TRABAJANDO_QUIEN o «Claude (<equipo>)» (equipo de ~/.config/oficina-equipo.txt).
// Secreto: SLACK_BOT_TOKEN de ~/.config/canal-slack.env (nunca se imprime). No despierta a nadie ni escribe en el hilo del tema.
// Códigos: 0 ok · 2 uso o tema no encontrado · 8 sin token · 9 Slack rechazó.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const HILO_FICH = path.join(__dirname, "latidos-hilo.txt");   // ts del hilo fijo de latidos (en el repo: igual en los dos equipos)
const CANAL = (() => { try { return require("./config.js").config().slack.canalId; } catch (e) { return "CCANAL00001"; } })();
const TITULO_LATIDOS = "🫀 Latidos de las IAs (no contestar: los escribe herramientas/trabajando.js)";
const CADUCA_MIN = 60;

const limpia = (s) => String(s || "").replace(/\s+/g, " ").replace(/\|/g, "/").trim().slice(0, 160);
function linea(hilo, quien, que, fin = false) { return `🫀 ${hilo} | ${limpia(quien) || "Claude"} | ${fin ? "FIN" : limpia(que) || "trabajando"}`; }
function lee(t) {
  const x = String(t || "").trim().match(/^(?:🫀|:anatomical_heart:)\s*(\d{9,}\.\d{6})\s*\|\s*([^|\n]+?)\s*\|\s*([^\n]*?)\s*$/);
  if (!x) return null;
  return { hilo: x[1], quien: x[2], que: x[3] === "FIN" ? "" : x[3], fin: x[3] === "FIN" };
}
// ¿es el hilo de latidos? (por ts apuntado o por su título)
const esHiloLatidos = (ts, textoRaiz, apuntado = leeHilo()) => (!!apuntado && ts === apuntado) || /^\s*(?:🫀|:anatomical_heart:)\s*Latidos de las IAs/i.test(String(textoRaiz || ""));
function leeHilo() { try { return fs.readFileSync(HILO_FICH, "utf8").trim(); } catch (e) { return ""; } }
// Latidos vivos por tema: { <ts del tema>: { quien, que, t } } (el último de cada tema; FIN lo quita; más de CADUCA_MIN, fuera)
function vivos(msgs, ahora, tsMs) {
  const o = {};
  for (const m of msgs || []) { const l = lee(m.texto); if (!l) continue; const t = tsMs(m.ts);
    if (o[l.hilo] && o[l.hilo].t > t) continue;
    o[l.hilo] = l.fin ? { fin: true, t } : { quien: l.quien, que: l.que, t }; }
  for (const k of Object.keys(o)) if (o[k].fin || ahora - o[k].t > CADUCA_MIN * 60e3 || o[k].t > ahora + 5 * 60e3) delete o[k];
  return o;
}
// Elige el tema: por ts exacto o por un trozo único del título entre los abiertos
function eligeTema(q, hilos) {
  q = String(q || "").trim();
  if (/^\d{9,}\.\d{6}$/.test(q)) return { ts: q };
  const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const c = (hilos || []).filter((h) => h.estado !== "cerrado" && n(h.titulo).includes(n(q)));
  if (!c.length) return { error: `ningún tema abierto con «${q}» en el título` };
  if (c.length > 1) return { error: `varios temas con «${q}»: ${c.slice(0, 5).map((h) => `${h.titulo} (${h.ts})`).join("; ")}. Usa el ts.` };
  return { ts: c[0].ts, titulo: c[0].titulo };
}

module.exports = { linea, lee, vivos, eligeTema, esHiloLatidos, leeHilo, TITULO_LATIDOS, CADUCA_MIN, HILO_FICH };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), fin = a.includes("--fin");
  const iq = a.indexOf("--quien"); let quien = iq >= 0 ? a[iq + 1] : "";
  const resto = a.filter((x, i) => x !== "--fin" && i !== iq && i !== iq + 1);
  const [temaQ, que] = resto;
  if (!temaQ || (!fin && !que)) { console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(7, 12).join("\n")); process.exit(2); }
  const cfg = {}; try { for (const l of fs.readFileSync(path.join(os.homedir(), ".config", "canal-slack.env"), "utf8").split("\n")) {
    const x = l.replace("\r", "").trim(), i = x.indexOf("="); if (i > 0 && !x.startsWith("#")) cfg[x.slice(0, i)] = x.slice(i + 1).trim().replace(/^["']|["']$/g, ""); } } catch (e) {}
  if (!cfg.SLACK_BOT_TOKEN) { console.error("sin SLACK_BOT_TOKEN en ~/.config/canal-slack.env"); process.exit(8); }
  if (!quien) { let eq = ""; try { eq = fs.readFileSync(path.join(os.homedir(), ".config", "oficina-equipo.txt"), "utf8").trim(); } catch (e) {}
    quien = process.env.TRABAJANDO_QUIEN || `Claude${eq ? ` (${eq})` : ""}`; }
  let hilos = [];
  if (!/^\d{9,}\.\d{6}$/.test(temaQ)) {
    try { const r = await fetch(`http://127.0.0.1:${process.env.OFICINA_PORT || 4317}/api/estado`, { signal: AbortSignal.timeout(30e3) }); hilos = (await r.json()).hilos || []; }
    catch (e) { console.error("no contesta la oficina local para buscar el tema por título: usa el ts del hilo"); process.exit(2); }
  }
  const t = eligeTema(temaQ, hilos); if (t.error) { console.error(t.error); process.exit(2); }
  const hiloLat = leeHilo(); if (!hiloLat) { console.error(`falta ${HILO_FICH} (ts del hilo de latidos)`); process.exit(2); }
  const r = await (await fetch("https://slack.com/api/chat.postMessage", { method: "POST",
    headers: { Authorization: "Bearer " + cfg.SLACK_BOT_TOKEN, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ channel: CANAL, thread_ts: hiloLat, text: linea(t.ts, quien, que, fin), unfurl_links: false }) })).json().catch(() => ({ ok: false, error: "red" }));
  if (!r.ok) { console.error("Slack: " + r.error); process.exit(9); }
  console.log(`${fin ? "FIN" : "latido"} ${t.titulo ? `«${t.titulo}» ` : ""}${t.ts} · ${quien}${fin ? "" : ` · ${limpia(que)}`} (caduca en ${CADUCA_MIN} min sin otro latido)`);
})();
