#!/usr/bin/env node
// trabajando.js - v681/v683: «si algún Claude está haciendo cosas de un tema, que se actualice el tema en la oficina de
// IAs»). Cualquier Claude (coordinador de casa, subagente o el Claude del portátil) dice «trabajo en el tema X» con un LATIDO. Con un
// latido de menos de 60 min, la sala de ese tema sale en «Trabajando» con quién y qué; sin latido en 60 min, o con --fin, vuelve sola
// a lo que diga su hilo. Una pregunta a la persona escrita DESPUÉS del latido gana («Te toca»).
// v683: los latidos ya NO van por Slack (eran ruido en el Slack de trabajo y salían como tema).
// Van a ~/.canal-logs/latidos.json (lo lee la oficina de este equipo en cada vuelta) y a la rama «latidos» del repo del Edificio,
// un fichero por equipo (latidos--<equipo>.json), que la oficina del otro equipo trae cada 2 min. No toca main ni el checkout.
//
// Uso:  node herramientas/trabajando.js <tema> "<qué hago>" [--quien "<quién>"]     al empezar y cada 20-30 min mientras sigas
//       node herramientas/trabajando.js <tema> --fin [--quien "<quién>"]           al terminar (y deja tu resultado en el hilo del tema)
//   <tema>: el ts del hilo (1795000000.000001) o un trozo ÚNICO del título («ejemplo», «Pruebas del ejemplo»); se busca en la oficina local.
//   --quien: por defecto TRABAJANDO_QUIEN o «Claude (<equipo>)» (equipo de ~/.config/oficina-equipo.txt).
// No escribe en Slack ni despierta a nadie. Códigos: 0 ok (aunque la rama no se pueda subir: se avisa) · 2 uso o tema no encontrado.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const RAIZ = path.join(__dirname, "..");
const LOCAL = () => path.join(process.env.CANAL_LOGS || path.join(os.homedir(), ".canal-logs"), "latidos.json");
const RAMA = "latidos";
const CADUCA_MIN = 60;
const HILO_FICH = path.join(__dirname, "latidos-hilo.txt");   // (v681: hilo de Slack de los latidos; ya no se escribe, solo se oculta)

const limpia = (s) => String(s || "").replace(/\s+/g, " ").replace(/\|/g, "/").trim().slice(0, 160);
// v681 (formato de línea de Slack): se sigue leyendo para ocultar ese hilo y para las pruebas
function linea(hilo, quien, que, fin = false) { return `🫀 ${hilo} | ${limpia(quien) || "Claude"} | ${fin ? "FIN" : limpia(que) || "trabajando"}`; }
function lee(t) {
  const x = String(t || "").trim().match(/^(?:🫀|:anatomical_heart:)\s*(\d{9,}\.\d{6})\s*\|\s*([^|\n]+?)\s*\|\s*([^\n]*?)\s*$/);
  if (!x) return null;
  return { hilo: x[1], quien: x[2], que: x[3] === "FIN" ? "" : x[3], fin: x[3] === "FIN" };
}
function leeHilo() { try { return fs.readFileSync(HILO_FICH, "utf8").trim(); } catch (e) { return ""; } }
const esHiloLatidos = (ts, textoRaiz, apuntado = leeHilo()) => (!!apuntado && ts === apuntado) || /^\s*(?:🫀|:anatomical_heart:)\s*Latidos de las IAs/i.test(String(textoRaiz || ""));

// Apunta un latido en la lista (uno por tema y quién; fuera lo de más de CADUCA_MIN)
function apunta(lista, { hilo, quien, que, fin, t }) {
  const o = (Array.isArray(lista) ? lista : []).filter((x) => x && !(x.hilo === hilo && x.quien === quien) && t - x.t < CADUCA_MIN * 60e3);
  o.push({ hilo, quien, que: fin ? "" : limpia(que), fin: !!fin, t });
  return o;
}
// Latidos vivos por tema: { <ts del tema>: { quien, que, t } } (el último de cada tema; un FIN más nuevo lo quita; más de 60 min, fuera)
function vivosDe(lista, ahora) {
  const o = {};
  for (const x of (Array.isArray(lista) ? lista : [])) { if (!x || !x.hilo || !x.t) continue;
    if (o[x.hilo] && o[x.hilo].t > x.t) continue;
    o[x.hilo] = x.fin ? { fin: true, t: x.t } : { quien: x.quien, que: x.que, t: x.t }; }
  for (const k of Object.keys(o)) if (o[k].fin || ahora - o[k].t > CADUCA_MIN * 60e3 || o[k].t > ahora + 5 * 60e3) delete o[k];
  return o;
}
// (v681) lo mismo a partir de mensajes de Slack con el formato de linea()
function vivos(msgs, ahora, tsMs) {
  return vivosDe((msgs || []).map((m) => { const l = lee(m.texto); return l && { ...l, t: tsMs(m.ts) }; }).filter(Boolean), ahora);
}
function eligeTema(q, hilos) {
  q = String(q || "").trim();
  if (/^\d{9,}\.\d{6}$/.test(q)) return { ts: q };
  const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const c = (hilos || []).filter((h) => h.estado !== "cerrado" && n(h.titulo).includes(n(q)));
  if (!c.length) return { error: `ningún tema abierto con «${q}» en el título` };
  if (c.length > 1) return { error: `varios temas con «${q}»: ${c.slice(0, 5).map((h) => `${h.titulo} (${h.ts})`).join("; ")}. Usa el ts.` };
  return { ts: c[0].ts, titulo: c[0].titulo };
}
const leeJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return []; } };
const leeLocal = (f = LOCAL()) => leeJSON(f);
// Sube el fichero de ESTE equipo a la rama «latidos» (objetos de git, sin tocar el checkout); los de otros equipos se conservan
function subeRama(lista, equipo, { repo = RAIZ, intentos = 3 } = {}) {
  const g = (args, input) => execFileSync("git", ["-C", repo, ...args], { windowsHide: true, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 30e3 }).trim();
  const nombre = `latidos--${(equipo || "equipo").replace(/[^a-z0-9-]/gi, "")}.json`;
  for (let i = 0; i < intentos; i++) {
    let padre = ""; try { g(["fetch", "-q", "origin", `+refs/heads/${RAMA}:refs/remotes/origin/${RAMA}`]); padre = g(["rev-parse", `origin/${RAMA}`]); } catch (e) {}
    const filas = padre ? g(["ls-tree", padre]).split("\n").filter((l) => l && !l.endsWith("\t" + nombre)) : [];
    const blob = g(["hash-object", "-w", "--stdin"], JSON.stringify(lista, null, 1) + "\n");
    const tree = g(["mktree"], filas.concat(`100644 blob ${blob}\t${nombre}`).join("\n") + "\n");
    const c = g(["commit-tree", tree, ...(padre ? ["-p", padre] : []), "-m", `latidos (${equipo || "equipo"}) ${new Date().toISOString()}`]);
    try { g(["push", "-q", "origin", `${c}:refs/heads/${RAMA}`]); return { ok: true, c }; } catch (e) { if (i === intentos - 1) return { ok: false, error: String(e.stderr || e.message).slice(0, 200) }; }
  }
}
// Lee de la rama los ficheros de los OTROS equipos (lo propio ya está en local)
function leeRama(equipo, { repo = RAIZ } = {}) {
  const g = (args) => execFileSync("git", ["-C", repo, ...args], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30e3 }).trim();
  try { g(["fetch", "-q", "origin", `+refs/heads/${RAMA}:refs/remotes/origin/${RAMA}`]); } catch (e) {}
  let fich = []; try { fich = g(["ls-tree", "--name-only", `origin/${RAMA}`]).split("\n").filter((f) => /^latidos--.+\.json$/.test(f) && f !== `latidos--${equipo}.json`); } catch (e) { return []; }
  return fich.flatMap((f) => { try { const x = JSON.parse(g(["show", `origin/${RAMA}:${f}`])); return Array.isArray(x) ? x : []; } catch (e) { return []; } });
}

module.exports = { linea, lee, vivos, vivosDe, apunta, eligeTema, esHiloLatidos, leeHilo, leeLocal, subeRama, leeRama, LOCAL, CADUCA_MIN, RAMA };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), fin = a.includes("--fin");
  const iq = a.indexOf("--quien"); let quien = iq >= 0 ? a[iq + 1] : "";
  const resto = a.filter((x, i) => x !== "--fin" && i !== iq && i !== iq + 1);
  const [temaQ, que] = resto;
  if (!temaQ || (!fin && !que)) { console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(9, 14).join("\n")); process.exit(2); }
  let eq = ""; try { eq = fs.readFileSync(path.join(os.homedir(), ".config", "oficina-equipo.txt"), "utf8").trim().toLowerCase(); } catch (e) {}
  if (!quien) quien = process.env.TRABAJANDO_QUIEN || `Claude${eq ? ` (${eq})` : ""}`;
  let hilos = [];
  if (!/^\d{9,}\.\d{6}$/.test(temaQ)) {
    try { const r = await fetch(`http://127.0.0.1:${process.env.OFICINA_PORT || 4317}/api/estado`, { signal: AbortSignal.timeout(30e3) }); hilos = (await r.json()).hilos || []; }
    catch (e) { console.error("no contesta la oficina local para buscar el tema por título: usa el ts del hilo"); process.exit(2); }
  }
  const t = eligeTema(temaQ, hilos); if (t.error) { console.error(t.error); process.exit(2); }
  const lista = apunta(leeLocal(), { hilo: t.ts, quien: limpia(quien), que, fin, t: Date.now() });
  fs.mkdirSync(path.dirname(LOCAL()), { recursive: true }); fs.writeFileSync(LOCAL() + ".tmp", JSON.stringify(lista, null, 1)); fs.renameSync(LOCAL() + ".tmp", LOCAL());
  const r = subeRama(lista, eq);
  console.log(`${fin ? "FIN" : "latido"} ${t.titulo ? `«${t.titulo}» ` : ""}${t.ts} · ${limpia(quien)}${fin ? "" : ` · ${limpia(que)}`} (caduca en ${CADUCA_MIN} min sin otro latido)`
    + (r.ok ? "" : `\n  aviso: no se pudo subir a la rama «${RAMA}» (${r.error}); la oficina de este equipo sí lo ve, la del otro no`));
})();
