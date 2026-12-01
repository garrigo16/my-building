// horario-laboral.js - v635 (25/11, Humano: «mi horario es de 8:30 a 18, debería mantenerlo… trabajo real de trabajo al final hago
// montón de horas»). Fuera de SU franja la oficina no le pide nada de trabajo: ni «Te toca» (contador, burbuja, cabecera, título de la
// pestaña), ni campanita ni notificación, ni tarjetas de OK. Se queda en cola y sale a la hora de abrir del siguiente día con franja.
// Solo se lo salta lo de PRODUCCIÓN URGENTE (URGENTE, abajo: lista corta y explícita).
//
// Esto va SOLO de lo que se le enseña o avisa a Humano (lo que sale por /api/estado hacia la página). NO cambia cuándo trabajan las
// IAs, ni el guardián, ni el vigía (su franja es otra: L-V 8-20, herramientas/humano-activo.js `enHorario`).
//
// Franja configurable, una por día (sin datos personales aquí):
//   config.local.json → "horarioLaboral": { "lunes": "08:30-18:00", …, "viernes": "08:30-15:30", "sabado": "", "domingo": "" }
//     (claves: lunes…domingo, L M X J V S D o 1…7; "" o null = ese día no se trabaja; false = sin franja, todo como antes)
//   o OFICINA_HORARIO="L-J 08:30-18:00; V 08:30-15:30" (o el mismo JSON). "zona" (por defecto Europe/Madrid).
// Sin nada: L-J 08:30-18:00 y V 08:30-15:30, hora de Madrid.
"use strict";
const fs = require("fs");
const path = require("path");

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];   // índice = getDay()
const LETRA = { D: 0, L: 1, M: 2, X: 3, J: 4, V: 5, S: 6 };
const POR_DEFECTO = { zona: "Europe/Madrid", franjas: { 1: [510, 1080], 2: [510, 1080], 3: [510, 1080], 4: [510, 1080], 5: [510, 930] } };

const minutos = (s) => { const m = String(s || "").trim().match(/^(\d{1,2})(?::(\d{2}))?$/); if (!m) return null; const h = +m[1], mi = +(m[2] || 0); return h <= 24 && mi < 60 ? h * 60 + mi : null; };
function franja(v) {
  if (v === null || v === undefined || v === "" || v === false) return null;
  const m = String(v).trim().match(/^(\d{1,2}(?::\d{2})?)\s*[-–a]\s*(\d{1,2}(?::\d{2})?)$/); if (!m) return undefined;
  const a = minutos(m[1]), b = minutos(m[2]); return a !== null && b !== null && b > a ? [a, b] : undefined;
}
const sinTilde = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
function diaDe(k) {
  const s = sinTilde(k); if (/^[1-7]$/.test(s)) return +s % 7;
  const i = DIAS.indexOf(s); if (i >= 0) return i;
  const l = String(k).trim().toUpperCase(); return l.length === 1 && l in LETRA ? LETRA[l] : null;
}
// "L-J 08:30-18:00; V 08:30-15:30" → { 1: [...], …, 5: [...] }
function deTexto(t) {
  const f = {}; let alguna = false;
  for (const parte of String(t).split(/[;,\n]/).map((x) => x.trim()).filter(Boolean)) {
    const m = parte.match(/^([LMXJVSD])(?:\s*-\s*([LMXJVSD]))?\s+(.+)$/i); if (!m) return null;
    const a = LETRA[m[1].toUpperCase()], b = m[2] ? LETRA[m[2].toUpperCase()] : a, fr = franja(m[3]); if (fr === undefined) return null;
    for (let d = a; ; d = (d + 1) % 7) { f[d] = fr; alguna = true; if (d === b) break; }
  }
  return alguna ? f : null;
}
// lo que diga la configuración → { zona, franjas: {dia: [ini, fin] (minutos)} } | { apagado: true }
function normaliza(c) {
  if (c === false) return { apagado: true };
  if (typeof c === "string") { const s = c.trim(); if (!s) return POR_DEFECTO; if (/^(no|off|apagado|false)$/i.test(s)) return { apagado: true };
    if (s[0] === "{") { try { return normaliza(JSON.parse(s)); } catch (e) { return POR_DEFECTO; } }
    const f = deTexto(s); return f ? { zona: POR_DEFECTO.zona, franjas: f } : POR_DEFECTO; }
  if (!c || typeof c !== "object") return POR_DEFECTO;
  const zona = typeof c.zona === "string" && c.zona ? c.zona : POR_DEFECTO.zona;
  try { new Intl.DateTimeFormat("en-GB", { timeZone: zona }); } catch (e) { return POR_DEFECTO; }
  const fuente = c.franjas && typeof c.franjas === "object" ? c.franjas : c;
  if (Object.keys(fuente).every((k) => typeof fuente[k] === "object" && Array.isArray(fuente[k])) && Object.keys(fuente).length) return { zona, franjas: fuente };   // ya normalizado
  const f = {}; let alguna = false;
  for (const [k, v] of Object.entries(fuente)) { if (k === "zona") continue; const d = diaDe(k); if (d === null) continue; const fr = franja(v); if (fr === undefined) return POR_DEFECTO; f[d] = fr; alguna = true; }
  return alguna ? { zona, franjas: f } : POR_DEFECTO;
}
function leeConfig({ dir = __dirname, env = process.env, leer = (f) => fs.readFileSync(f, "utf8") } = {}) {
  if (env.OFICINA_HORARIO !== undefined && env.OFICINA_HORARIO !== "") return normaliza(env.OFICINA_HORARIO);
  const cand = env.EDIFICIO_CONFIG === "ninguno" ? [] : [env.EDIFICIO_CONFIG, path.join(dir, "..", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) { try { const x = JSON.parse(String(leer(f)).replace(/^﻿/, "")); if (x && typeof x === "object") return "horarioLaboral" in x ? normaliza(x.horarioLaboral) : POR_DEFECTO; } catch (e) {} }
  return POR_DEFECTO;
}

// fecha y hora de pared en la zona: { y, mo, d, dia (0=domingo), min }
function pared(t, zona) {
  const p = {}; for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }).formatToParts(new Date(t))) p[x.type] = x.value;
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { y: +p.year, mo: +p.month, d: +p.day, dia, min: (+p.hour % 24) * 60 + +p.minute };
}
// instante (ms) de la hora de pared y/mo/d min en la zona
function instante(y, mo, d, min, zona) {
  let t = Date.UTC(y, mo - 1, d, Math.floor(min / 60), min % 60);
  for (let i = 0; i < 3; i++) { const p = pared(t, zona), visto = Date.UTC(p.y, p.mo - 1, p.d, Math.floor(p.min / 60), p.min % 60), quiere = Date.UTC(y, mo - 1, d, Math.floor(min / 60), min % 60); if (visto === quiere) break; t += quiere - visto; }
  return t;
}
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const NOMBRE = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// { fuera, abre (ms del siguiente comienzo de franja), abreTxt («mañana 8:30», «el lunes 8:30»), hoy («8:30-18:00» | "") }
function estadoHorario(ahora = Date.now(), cfg = POR_DEFECTO) {
  const c = cfg && (cfg.franjas || cfg.apagado) ? cfg : normaliza(cfg);
  if (c.apagado) return { fuera: false, apagado: true };
  const p = pared(ahora, c.zona), hoy = c.franjas[p.dia];
  const dentro = !!hoy && p.min >= hoy[0] && p.min < hoy[1];
  if (dentro) return { fuera: false, hoy: `${hm(hoy[0])}-${hm(hoy[1])}`, cierra: instante(p.y, p.mo, p.d, hoy[1], c.zona) };
  for (let i = 0; i <= 7; i++) {
    const u = new Date(Date.UTC(p.y, p.mo - 1, p.d + i)), dia = u.getUTCDay(), f = c.franjas[dia];
    if (!f || (i === 0 && p.min >= f[0])) continue;
    const abre = instante(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(), f[0], c.zona);
    return { fuera: true, abre, abreHora: hm(f[0]).padStart(5, "0"), abreTxt: `${i === 0 ? "hoy" : i === 1 ? "mañana" : "el " + NOMBRE[dia]} ${hm(f[0])}`, hoy: hoy ? `${hm(hoy[0])}-${hm(hoy[1])}` : "" };
  }
  return { fuera: false, sinFranjas: true };   // ningún día con franja: no se encola nada (sería para siempre)
}

// ---- lo urgente de PRODUCCIÓN: lo ÚNICO que sale fuera de horario. Lista corta y explícita (LEEME «## v635») ----
//  1. seguridad-prod: acción de seguridad en PROD (v618: pideOk.seguridad / pideOk.manual.tipo «seguridad»).
//  2. prod-caido: «PROD caído / caída / down / no funciona / no responde / parado» (y «producción»), en cualquier orden cercano.
//  3. urgente-prod: «urgente» o «urgencia» junto a PROD / producción en el mismo texto.
// «urgente» sin PROD, la prioridad «alta» de coord-salesforce, la escucha o la oficina caídas (son de las IAs) NO cuentan.
let PROD = /(^|[^\p{L}\d])(prod|producci[oó]n)(?![\p{L}\d])/iu;   // + el alias del org de producción (salesforce.orgProd)
try { PROD = require(path.join(__dirname, "..", "herramientas", "config.js")).prodEntornoRe(); } catch (e) {}
const CAIDO = /(^|[^\p{L}\d])(ca[ií]d[oa]s?|se ha ca[ií]do|down|no funciona|no responde|no va|parad[oa]|fuera de servicio)(?![\p{L}\d])/iu;
const PROD_CAIDO = new RegExp(`(?:${PROD.source})[^.\\n]{0,40}?(?:${CAIDO.source})|(?:${CAIDO.source})[^.\\n]{0,25}?(?:${PROD.source})`, "iu");
const URGENTE = /(^|[^\p{L}\d])(urgente|urgentes|urgencia)(?![\p{L}\d])/iu;
function motivoUrgente(x) {
  if (!x || typeof x !== "object") return "";
  const P = x.pideOk || {};
  if (P.seguridad || (P.manual && P.manual.tipo === "seguridad") || x.seguridad) return "seguridad-prod";
  const txt = [x.titulo, x.teToca, x.motivo, x.texto, x.ult && x.ult.texto, P.pregunta].filter(Boolean).map(String).join("\n");
  if (PROD_CAIDO.test(txt)) return "prod-caido";
  if (URGENTE.test(txt) && PROD.test(txt)) return "urgente-prod";
  return "";
}

// /api/estado → lo que ve Humano. COPIA: el estado de la vuelta (el que leen el guardián, el vigía y las IAs) no se toca.
function aplica(est, ahora = Date.now(), cfg = POR_DEFECTO) {
  if (!est || !est.listo) return est;
  const h = estadoHorario(ahora, cfg);
  if (!h.fuera) return { ...est, horarioLaboral: { fuera: false, ...(h.hoy ? { hoy: h.hoy } : {}), ...(h.apagado ? { apagado: true } : {}) } };
  const cola = [], urg = new Set(), enCola = new Set();
  const hilos = (est.hilos || []).map((x) => {
    if (x.estado !== "humano") return x;
    const u = motivoUrgente(x); if (u) { urg.add(x.ts); return { ...x, urgenteProd: u }; }
    enCola.add(x.ts); cola.push({ tipo: "hilo", hilo: x.ts, titulo: x.titulo, texto: x.teToca || (x.ult && x.ult.texto) || x.motivo || "", t: x.desde || (x.ult && x.ult.t) || 0, url: x.url });
    // v713: el aparcado va en su campo (antes en «enCola», que es la cola real de Claude, server.js: salía «En cola: Claude»)
    return { ...x, estado: "pausa", caja: "esperando", motivo: `🌙 Fuera de tu horario: te lo enseño ${h.abreTxt}`, aparcado: { hasta: h.abreHora, abreTxt: h.abreTxt, estado: x.estado, caja: x.caja, motivo: x.motivo } };
  });
  const deTi = [];
  for (const d of est.deTi || []) {
    if (d.hilo && urg.has(d.hilo)) { deTi.push({ ...d, urgenteProd: hilos.find((x) => x.ts === d.hilo).urgenteProd }); continue; }
    if (d.hilo && enCola.has(d.hilo)) continue;
    const u = motivoUrgente(d); if (u) { deTi.push({ ...d, urgenteProd: u }); continue; }
    cola.push({ tipo: d.tipo || "timbre", hilo: d.hilo, titulo: d.titulo, texto: d.teToca || d.texto || "", t: d.t || 0, url: d.url });
  }
  // v734: lo de Humano que llega por deTi (caja «toca», sin estado
  // «humano») también queda aparcado: la sala dice «Te toca a las 08:30». Lo que espera a otro (una IA, una persona) no se toca.
  const porDeTi = new Set(cola.filter((c) => c.hilo && !enCola.has(c.hilo)).map((c) => c.hilo));
  for (let i = 0; i < hilos.length; i++) { const x = hilos[i];
    if (!porDeTi.has(x.ts) || x.aparcado || x.urgenteProd || x.esperaA || !(x.caja === "toca" || (x.dueno && x.dueno.tipo === "humano"))) continue;
    hilos[i] = { ...x, ...(x.dueno && x.dueno.tipo === "humano" ? { dueno: { ...x.dueno, etiqueta: `Te toca a las ${h.abreHora}` } } : {}), aparcado: { hasta: h.abreHora, abreTxt: h.abreTxt, estado: x.estado, caja: x.caja, motivo: x.motivo } }; }
  let coordinacion = est.coordinacion;
  if (coordinacion && Array.isArray(coordinacion.piden)) {
    const quedan = coordinacion.piden.filter((p) => { if (motivoUrgente(p)) return true; cola.push({ tipo: "pide", id: p.id, titulo: `Te pide ${p.de}`, texto: p.texto || "", t: p.t || 0 }); return false; });
    coordinacion = { ...coordinacion, piden: quedan };
  }
  return { ...est, hilos, deTi, coordinacion, horarioLaboral: { fuera: true, abre: h.abre, abreHora: h.abreHora, abreTxt: h.abreTxt, n: cola.length, cola: cola.slice(0, 50) } };
}

module.exports = { POR_DEFECTO, normaliza, leeConfig, estadoHorario, motivoUrgente, aplica, pared };
