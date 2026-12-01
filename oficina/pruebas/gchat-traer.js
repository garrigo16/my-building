// gchat-traer.js - v770: «Traer ya» lee Google Chat la propia oficina (perfil propio, headless, solo lectura) y
// lo nuevo va al hilo con el bot; el botón enseña leyendo → traído N | falló y por qué (y Coo de respaldo). Caso: alguien le escribe a Humano por
// Google Chat y Charla no lo trae. Todo falso: ni Google, ni Slack, ni
// webhook; el navegador de la página va headless con perfil temporal (sin ventanas ni foco).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { conNavegador, espera } = require("./refugio-cdp.js");
const S = require("../server.js");
const G = require("../../herramientas/gchat-leer.js");
const Real = global.FechaReal || Date;
const CONF = { GROK_WEBHOOK_URL: "http://127.0.0.1:9/falso", GROK_WEBHOOK_KEY: "clave-falsa" };
function hilo(ts, titulo) {
  return { ts, titulo, tema: titulo, proyecto: "Oficina", url: "", estado: "humano", caja: "toca", cajaPor: "", teToca: "", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], msgs: [], ultimo: Real.now(), desde: Real.now() - 3600e3, origen: "Chat" };
}
const estado = () => ({ listo: true, t: Real.now(), hilos: [hilo("700.1", "Persona1 · te ha escrito por Google Chat (Charla aún no lo ha traído)")], monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: { k: "clave-prueba" }, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 770, update: {}, rendimiento: {}, horarioLaboral: { fuera: false, hoy: "08:30-18:00" } });
// la lista de conversaciones tal como la pinta Google Chat (roles y aria-label; las clases no cuentan)
const FIXTURE = `<!doctype html><html><head><title>Chat</title></head><body><div role="navigation"><div role="list">
<div role="listitem" aria-label="Persona1, no leído"><span style="font-weight:700">Persona1</span><div>10:15</div><div>¿Me pasas los accesos de Persona3 para QA? [hecho] <@U123></div></div>
<div role="listitem" aria-label="Persona2"><span style="font-weight:400">Persona2</span><div>11:46</div><div>Gracias, ya lo tengo</div></div>
<div role="listitem"><span style="font-weight:700">Equipo QA</span><div>ayer</div><div>Mañana subimos a PROD</div></div>
</div></div></body></html>`;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v770: «Traer ya» lee Google Chat con un perfil propio (camino A)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "gchat-"));
  try {
    await prueba("v770: sin sesión en el perfil no se arranca ningún navegador y dice qué doble clic hace falta", async () => {
      const p0 = process.env.GCHAT_PERFIL; process.env.GCHAT_PERFIL = path.join(T, "perfil-vacio");
      try { igual(G.haySesion(), false); const r = await G.leer(); igual([r.ok, r.motivo], [false, "sin-sesion"]); casa(r.error, /gchat-login\.cmd/); }
      finally { if (p0 === undefined) delete process.env.GCHAT_PERFIL; else process.env.GCHAT_PERFIL = p0; }
    });
    await prueba("v770: nuevos() solo devuelve lo que no se trajo antes", () => {
      const f = path.join(T, "vistos.json"), a = { nombre: "Persona1", hora: "10:15", texto: "¿Me pasas los accesos?" }, b = { nombre: "Equipo QA", hora: "ayer", texto: "PROD" };
      igual(G.nuevos([a, b], { f }).length, 2, "la primera vez, todo");
      igual(G.nuevos([a, b], { f }).length, 0, "la segunda, nada");
      igual(G.nuevos([a, { ...a, hora: "10:40", texto: "¿Lo has visto?" }], { f }).map((x) => x.hora), ["10:40"], "un mensaje nuevo de Persona1");
    });
    await prueba("v770: Traer ya con Google Chat leído: «leyendo» al momento, luego lo nuevo al hilo con el bot (sin corchetes ni menciones) y «traído 1», sin molestar a Coo", async () => {
      const pub = [], av = [], est = { t: 0 };
      const o = { conf: () => CONF, apagado: () => false, hiloFijo: (p) => ({ canal: "C0TRAER", hilo: p || "700.1" }), est, pedido: "700.1",
        publicar: async (x) => { pub.push(x); return "1.2"; }, lanzarAviso: async (x) => { av.push(x); return { code: 200 }; },
        leerChat: async () => ({ ok: true, items: [{ nombre: "Persona1", hora: "10:15", texto: "¿Me pasas los accesos de Persona3 para QA? [hecho] <@U123>" }] }), nuevosChat: (xs) => xs };
      const a = await S.traerYa({ ...o, ahora: 1e12 });
      igual([a.code, a.body.fase, a.body.hilo, est.fase], [200, "leyendo", "700.1", "leyendo"], "al momento");
      await est.trabajo;
      igual([est.fase, est.n, pub.length, av.length], ["traido", 1, 1, 0], "traído");
      casa(pub[0].texto, /^🤖 Oficina: Google Chat/); casa(pub[0].texto, /Persona1 \(10:15\): «¿Me pasas los accesos de Persona3 para QA\?/);
      igual(/[\[\]<>]/.test(pub[0].texto), false, "sin corchetes ni menciones: " + pub[0].texto);
      const b = await S.traerYa({ ...o, ahora: 1e12 + 10e3 }); igual(b.body.yaPedido, true, "antirrebote");
    });
    await prueba("v770: si Google Chat falla (sesión caducada), lo dice y pide a Coo como siempre", async () => {
      const pub = [], av = [], est = { t: 0 };
      await S.traerYa({ conf: () => CONF, apagado: () => false, hiloFijo: () => ({ canal: "C0TRAER", hilo: "700.1" }), est, ahora: 1e12,
        publicar: async (x) => { pub.push(x); return "1.3"; }, lanzarAviso: async (x) => { av.push(x); return { code: 200 }; },
        leerChat: async () => ({ ok: false, motivo: "sin-sesion", error: "la sesión de Google caducó: doble clic en herramientas\\gchat-login.cmd" }), nuevosChat: (xs) => xs });
      await est.trabajo;
      igual([est.fase, est.code, av.length, pub.length], ["fallo", 200, 1, 1], "fallo + Coo");
      casa(est.motivo, /sesión de Google caducó/); igual(av[0].quien, "Humano");
    });
    const hay = await conNavegador("gchat-traer", estado, async ({ ev, abre, errores }) => {
      await abre(1400, 900, 1, false); await espera(900);
      // (se lee en la misma tarea que pinta(), que es síncrono: el refresco de la página no puede pisar J.traerYa en medio; se repite hasta 10 veces por si acaso)
      const texto = async (tr) => ev(`(async()=>{ let x=''; for (let i=0;i<10;i++) { J.traerYa=${JSON.stringify(tr)}; window.tocanPC.pinta(); x=document.getElementById('pc-traer-ya').textContent; if (!/^⚡ Traer ya$/.test(x.trim())) break; await new Promise(r=>setTimeout(r,150)); } return x; })()`);
      await prueba("v770: el botón enseña leyendo → traído N | nada nuevo | falló y por qué (con Coo de respaldo)", async () => {
        // hora REAL (la de la página): con el reloj falso de la suite en otro día, la página daba el pedido por caducado («⚡ Traer ya»)
        const t = Real.now(), hh = new Real(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
        igual(await texto({ t, hilo: "700.1", fase: "leyendo" }), "leyendo Google Chat… (" + hh + ")");
        igual(await texto({ t, hilo: "700.1", fase: "traido", n: 1, tf: t }), "traído 1 de Google Chat " + hh);
        igual(await texto({ t, hilo: "700.1", fase: "traido", n: 0, tf: t }), "nada nuevo en Google Chat " + hh);
        igual(await texto({ t, hilo: "700.1", fase: "fallo", motivo: "la sesión de Google caducó", code: 200, tf: t }), "Google Chat falló: la sesión de Google caducó · pedido a Coo " + hh);
        igual(await texto({ t, hilo: "700.1", fase: "fallo", motivo: "no hay Chrome ni Chromium", code: 0, tf: t }), "Google Chat falló: no hay Chrome ni Chromium");
      });
      // la prueba del lector reescribe el documento (document.write): los temporizadores de la página que salten después fallan
      // sin que sea un error de la página; «sin errores» cuenta solo lo de antes
      const nErr = errores.length;
      await prueba("v770: el lector de Google Chat saca los no leídos (por aria-label o negrita) y reconoce la página de login", async () => {
        const r = await ev(`(()=>{ document.open(); document.write(${JSON.stringify(FIXTURE)}); document.close(); return ${G.EXTRACTOR}; })()`);
        igual([r.sesion, r.candidatos], [true, 3]);
        igual(r.items.map((i) => i.nombre), ["Persona1", "Equipo QA"], "Persona2 está leído");
        igual([r.items[0].hora, /accesos de Persona3/.test(r.items[0].texto)], ["10:15", true]);
        const l = await ev(`(()=>{ document.open(); document.write('<html><body><input type="email" aria-label="Correo"></body></html>'); document.close(); return ${G.EXTRACTOR}; })()`);
        igual([l.sesion, l.items.length], [false, 0], "login de Google");
      });
      await prueba("v770: sin errores en la página", async () => { const e = errores.slice(0, nErr).filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
    });
    if (!hay) console.log("  ⚠ sin Chrome: no se comprueban el botón ni el lector");
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
