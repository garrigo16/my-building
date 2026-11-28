// relevo-auto.js - v639 (26/11, Humano): relevo AUTOMÁTICO de los hilos enormes.
// Hasta ahora (v64, public/index.html `HILO_LARGO`), un hilo de más de 60 mensajes sacaba en el panel «🧵 Este hilo ya tiene N mensajes:
// las IAs releen todo en cada turno (más lento y más caro). Toca relevo.» y todo lo demás era a mano: «🔁 Relevo» escribía la petición
// para Coo, Humano la enviaba, y luego «🧵 Abrir «Tema · parte N» y cerrar este» publicaba el hilo nuevo con SU cuenta.
// Ahora, al pasar el umbral, sin preguntarle a Humano:
//   1. la IA que lleva el hilo (herramientas/lleva-hilo.js, la regla de P1) escribe su relevo en el hilo: la oficina la despierta como
//      despierta siempre (atender-slack.sh / atender-cursor-slack.sh, sin publicar nada como Humano). Si lo lleva Coo, Charla, Gus o
//      nadie, lo escribe Claude (a Coo no se le puede pasar un encargo propio, solo un mensaje de Slack, y Charla y Gus van por Grok);
//   2. cuando llega el relevo (un mensaje de una IA de más de 150 letras que empieza por «Relevo», después del encargo):
//        - con `publicarComoHumano` ENCENDIDO: se abre el hilo nuevo «Tema · parte N» en #canal-humano con «Viene de: <hilo viejo>» y el
//          relevo, y en el viejo una respuesta «Sigue en: <hilo nuevo>» (las dos, con la cuenta de Humano: su token de oficina-slack.env);
//          a Humano le llega UNA línea: «🧵 «Tema» relevado → <enlace al hilo nuevo>», y el viejo queda por hecho;
//        - APAGADO (por defecto): NO se publica nada con su cuenta. Queda preparado: «🧵 «Tema»: relevo escrito → abrir» lleva al hilo
//          viejo, donde el botón de v111 «🧵 Abrir «Tema · parte N» y cerrar este» lo hace con un clic suyo.
//      Publicar en Slack con la cuenta de Humano sin que él pulse nada es «enviar un mensaje en su nombre»: por eso va detrás de un ajuste
//      que solo enciende él.
//   3. Una sola vez por hilo (registro en ~/.oficina/relevos-auto.json); como mucho un encargo nuevo por vuelta y 4 por hora; si la IA no
//      escribe el relevo en 45 min, se deja estar («sin relevo») y no se insiste. Solo el equipo con el turno lo hace.
// Ajustes (config.local.json, sin datos personales aquí):
//   "relevoAuto": { "activo": true, "umbral": 60, "publicarComoHumano": false }   (o OFICINA_RELEVO_AUTO=0 lo apaga entero)
"use strict";
const fs = require("fs"), path = require("path");
const { llevaHilo } = require("../herramientas/lleva-hilo.js");

const POR_DEFECTO = { activo: true, umbral: 60, publicarComoHumano: false };
const MIN = 60e3, ESPERA_RELEVO = 45 * MIN, POR_HORA = 4;
const DESPIERTA = ["Claude", "Cursor"];

function leeConfig({ dir = __dirname, env = process.env, leer = (f) => fs.readFileSync(f, "utf8") } = {}) {
  let c = {};
  const cand = env.EDIFICIO_CONFIG === "ninguno" ? [] : [env.EDIFICIO_CONFIG, path.join(dir, "..", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) { try { const x = JSON.parse(String(leer(f)).replace(/^﻿/, "")); if (x && typeof x === "object") { c = x.relevoAuto && typeof x.relevoAuto === "object" ? x.relevoAuto : {}; break; } } catch (e) {} }
  const o = { ...POR_DEFECTO };
  if (typeof c.activo === "boolean") o.activo = c.activo;
  if (Number.isFinite(+c.umbral) && +c.umbral >= 20) o.umbral = Math.round(+c.umbral);
  o.publicarComoHumano = c.publicarComoHumano === true;   // solo un true explícito: nunca por defecto ni por un texto
  if (/^(0|no|off|false)$/i.test(String(env.OFICINA_RELEVO_AUTO || ""))) o.activo = false;
  return o;
}

const temaDe = (h) => String(h.tema || h.titulo || "Tema").replace(/\s*·\s*parte\s+\d+\s*$/i, "").trim() || "Tema";
const parteDe = (h) => { const m = String(h.titulo || "").match(/·\s*parte\s+(\d+)\s*$/i); return m ? +m[1] : 1; };
const esIA = (q) => ["Claude", "Cursor", "Coo", "Charla", "Gus"].includes(q);
// ¿se hace enorme? (lo mismo que el panel: más de `umbral` mensajes) y sigue vivo
function enorme(h, umbral) {
  if (!h || !h.ts || (h.n || 0) <= umbral) return false;
  if (["cerrado", "olvidado"].includes(h.estado) || h.caja === "cerrado" || h.juntado || h.delegado || h.sigueEn) return false;
  return true;
}
// quién escribe el relevo
function quienRelevo(h) { const ia = llevaHilo(h.msgs || []); return DESPIERTA.includes(ia) ? ia : "Claude"; }
function encargo(h) {
  const t = temaDe(h), n = parteDe(h) + 1;
  return `Relevo de este hilo, por favor (lo pide la oficina: el hilo ya tiene ${h.n} mensajes). Empieza tu mensaje por «Relevo» y, en 10 líneas como mucho: ` +
    `1) qué se ha hecho, 2) decisiones tomadas, 3) qué queda pendiente y quién lo lleva, 4) enlaces importantes (PRs, Jira). ` +
    `Se seguirá en un hilo nuevo «${t} · parte ${n}». Aquí no sigáis después del resumen.`;
}
// el relevo ya escrito: un mensaje de IA de más de 150 letras que empieza por «Relevo», posterior al encargo
function relevoEscrito(h, desde) {
  const ms = (h.msgs || []).filter((m) => m && esIA(m.quien) && (m.t || 0) >= desde - 1000 && String(m.texto || "").length > 150 && /^\s*[*_]*Relevo\b/i.test(String(m.texto || "")));
  const m = ms[ms.length - 1]; return m ? { quien: m.quien, texto: String(m.texto), t: m.t || 0 } : null;
}

// Una vuelta. deps: { despierta(ia, texto, h) → bool, publica({titulo, detalle, viejo}) → Promise<{ok, ts, url, error}>, anota(txt) }
// reg: { [ts]: { fase: "pedido"|"preparado"|"relevado"|"sin relevo"|"error", ia, t, titulo, tema, url, parte, nuevo?, relevo? } }
async function vuelta({ hilos, reg, cfg = POR_DEFECTO, ahora = Date.now(), deps }) {
  const hechos = [];
  if (!cfg.activo) return hechos;
  const enHora = Object.values(reg).filter((r) => r.t && ahora - r.t < 60 * MIN).length;
  let nuevos = 0;
  for (const h of hilos || []) {
    const r = reg[h.ts];
    if (!r) {
      if (!enorme(h, cfg.umbral) || nuevos >= 1 || enHora + nuevos >= POR_HORA) continue;
      const ia = quienRelevo(h), ok = !!deps.despierta(ia, encargo(h), h);
      reg[h.ts] = { fase: ok ? "pedido" : "error", ia, t: ahora, titulo: h.titulo || temaDe(h), tema: temaDe(h), url: h.url || "", parte: parteDe(h) + 1, n: h.n };
      nuevos++; deps.anota(`relevo automático: hilo ${h.ts} («${temaDe(h)}», ${h.n} mensajes) ${ok ? `encargado a ${ia}` : `no he podido despertar a ${ia}`}`);
      hechos.push({ ts: h.ts, que: ok ? "pedido" : "error", ia });
      continue;
    }
    if (r.fase !== "pedido") continue;
    const rel = relevoEscrito(h, r.t);
    if (!rel) { if (ahora - r.t > ESPERA_RELEVO) { r.fase = "sin relevo"; deps.anota(`relevo automático: hilo ${h.ts} sin relevo de ${r.ia} en 45 min; no insisto`); hechos.push({ ts: h.ts, que: "sin relevo" }); } continue; }
    r.relevo = { quien: rel.quien, t: rel.t, texto: rel.texto.slice(0, 2500) };
    if (!cfg.publicarComoHumano || !deps.publica) {
      r.fase = "preparado"; r.tListo = ahora;
      deps.anota(`relevo automático: hilo ${h.ts} relevo de ${rel.quien} escrito; hilo nuevo preparado (publicarComoHumano apagado: no publico con la cuenta de Humano)`);
      hechos.push({ ts: h.ts, que: "preparado" }); continue;
    }
    const titulo = `${r.tema} · parte ${r.parte}`;
    let x = null; try { x = await deps.publica({ titulo, detalle: `Viene de: ${r.url}\n\n${r.relevo.texto}`.slice(0, 2500), viejo: h.ts }); } catch (e) { x = { ok: false, error: String(e && e.message || e) }; }
    if (x && x.ok) { r.fase = "relevado"; r.tListo = ahora; r.nuevo = { ts: x.ts, url: x.url, titulo }; deps.anota(`relevo automático: hilo ${h.ts} relevado → ${x.url}`); hechos.push({ ts: h.ts, que: "relevado", url: x.url }); }
    else { r.fase = "preparado"; r.tListo = ahora; r.error = (x && x.error) || "no se ha publicado"; deps.anota(`relevo automático: hilo ${h.ts} no se ha podido abrir el hilo nuevo (${r.error}): queda preparado`); hechos.push({ ts: h.ts, que: "preparado", error: r.error }); }
  }
  return hechos;
}

// lo que ve la página (estado.relevosAuto): lo listo de las últimas 24 h, para la línea «relevado → enlace»
function paraPagina(reg, ahora = Date.now()) {
  return Object.entries(reg || {}).filter(([, r]) => ["preparado", "relevado"].includes(r.fase) && ahora - (r.tListo || r.t || 0) < 24 * 3600e3)
    .map(([ts, r]) => ({ viejo: ts, titulo: r.titulo, tema: r.tema, fase: r.fase, url: r.url, nuevo: r.nuevo || null, quien: r.relevo ? r.relevo.quien : r.ia, t: r.tListo || r.t }))
    .sort((a, b) => b.t - a.t).slice(0, 10);
}
// el texto de la única línea que le llega a Humano
function linea(x) { return x.fase === "relevado" ? `🧵 «${x.tema}» relevado → ${x.nuevo && x.nuevo.url}` : `🧵 «${x.tema}»: relevo escrito → abrir`; }

const leeReg = (f) => { try { const x = JSON.parse(fs.readFileSync(f, "utf8")); return x && typeof x === "object" ? x : {}; } catch (e) { return {}; } };
function guardaReg(f, reg, ahora = Date.now()) {
  for (const [k, r] of Object.entries(reg)) if (ahora - (r.t || 0) > 30 * 24 * 3600e3) delete reg[k];   // 30 días
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", JSON.stringify(reg, null, 1)); fs.renameSync(f + ".tmp", f); return true; } catch (e) { return false; }
}

module.exports = { POR_DEFECTO, leeConfig, enorme, quienRelevo, encargo, relevoEscrito, vuelta, paraPagina, linea, leeReg, guardaReg, temaDe, parteDe };
