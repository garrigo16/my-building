"use strict";
// v804 (caja única): UNA sola decisión de la caja de cada hilo; de ella salen caja, deTi, botones y la sala.
// cajaHilo(h, ctx) → { caja: "toca"|"espera_ia"|"espera_persona"|"cerrado", quien, motivo, desde } (pura).
// aplica(a, ctx) la pone en a.hilos/a.deTi (idempotente: server.js la llama al final de analizar, tras los dueños y tras el auditor).
// Reglas de Humano: a Humano solo le toca lo que está en «Te toca» con caja «toca» (solo QUITA, nunca añade); una IA parada o lo
// escalado (⏫) es del coordinador, nunca botones a Humano; «queda unido» sin registro no cierra; lo resuelto por él, cerrado.
// Lo que no es «toca» no lleva pregunta ni botones a Humano: se guardan en h.decisionFuera.
const IAS = ["Claude", "Coo", "Cursor", "Grok", "Charla", "Gus"];
const hhmm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

function cajaHilo(h, ctx = {}) {
  const ahora = ctx.ahora || Date.now(), por = String(h.cajaPor || h.motivo || "");
  const enTi = ctx.enTi ? ctx.enTi.has(h.ts) : true;
  if (h.caja === "cerrado" || h.estado === "cerrado") return { caja: "cerrado", quien: "", motivo: por || "Nada que hacer", desde: h.desde || 0 };
  if (ctx.resuelto && ctx.resuelto(h)) return { caja: "cerrado", quien: "Humano", motivo: "✔ Lo diste por resuelto tú", desde: h.desde || 0 };
  if (h.atascado) {
    const a = h.atascado, t = (ctx.escalado && ctx.escalado[h.ts]) || a.escalado || a.desde || ahora;
    return { caja: "espera_ia", quien: a.ia || "la IA", motivo: /escalado|⏫/.test(por) ? por : `⏳ Esperando a ${a.ia || "la IA"}: escalado al coordinador ${hhmm(t)}`, desde: t };
  }
  const ea = h.esperaA, ia = (h.enMarcha && h.enMarcha[0]) || (ea && IAS.includes(ea.quien) && ea.quien) || (h.ult && IAS.includes(h.ult.quien) && h.ult.quien) || "";
  const esToca = h.caja ? h.caja === "toca" : h.estado === "humano";   // (sin caja todavía: la da el estado, como server.js «la caja sigue al estado»)
  if (esToca && enTi && !/^\s*⏫/.test(por) && !h.sinDueno) return { caja: "toca", quien: "Humano", motivo: por || "depende de ti", desde: h.desde || 0 };
  if (ea && ea.quien && !IAS.includes(ea.quien) && !ea.proceso) return { caja: "espera_persona", quien: ea.quien, motivo: esToca ? `Esperando a ${ea.quien}` : por, desde: ea.t || 0 };
  return { caja: "espera_ia", quien: ia || "la IA", motivo: esToca ? (/^\s*⏫/.test(por) ? por : `Esperando a ${ia || "la IA"}`) : por, desde: (h.ult && h.ult.t) || 0 };
}

function aplica(a, ctx = {}) {
  if (!a || !Array.isArray(a.hilos)) return a;
  const deTi = Array.isArray(a.deTi) ? a.deTi : null;
  const enTi = deTi ? new Set(deTi.filter((d) => d && d.hilo && (!d.tipo || d.tipo === "hilo")).map((d) => d.hilo)) : null;
  const toca = new Set();
  for (const h of a.hilos) {
    if (h.aparcado) continue;   // (fuera de horario, horario-laboral.js: sigue siendo de Humano a las 8:30 con sus botones)
    const cu = cajaHilo(h, { ...ctx, enTi });
    h.cajaUnica = cu;
    if (cu.caja === "toca") { toca.add(h.ts); continue; }
    if (h.caja === "toca" || h.estado === "humano") {
      h.cajaReal = h.cajaReal || h.caja; h.estadoReal = h.estadoReal || h.estado;
      h.caja = cu.caja === "cerrado" ? "cerrado" : (h.enMarcha || []).length ? "trabajando" : "esperando";
      h.estado = cu.caja === "cerrado" ? "cerrado" : cu.caja === "espera_persona" ? "espera_otro" : "espera_ia";
      h.cajaPor = h.motivo = cu.motivo;
    }
    const fuera = { pideOk: h.pideOk || null, opciones: h.opciones || [], botones: h.botones || null, teToca: h.teToca || "" };
    if (fuera.pideOk || fuera.opciones.length || fuera.botones || String(fuera.teToca).trim()) {
      h.decisionFuera = fuera; h.pideOk = null; h.opciones = []; h.botones = null; delete h.teToca;
    }
  }
  if (deTi) a.deTi = deTi.filter((d) => !(d && d.hilo && (!d.tipo || d.tipo === "hilo")) || toca.has(d.hilo));
  return a;
}

module.exports = { cajaHilo, aplica };
