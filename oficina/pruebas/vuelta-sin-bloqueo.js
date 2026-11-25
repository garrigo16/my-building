// vuelta-sin-bloqueo.js - v627 (repaso 25/11 de los fallos abiertos, dia-a-dia punto 3 «oficina bloqueada»). En ~/.canal-logs/oficina-envios.log:
// 24/11 07:51 «bloqueada 10.2 s (… readFileSync guardian-marca.json)», 07:55 «7.4 s (… apuntes.json)», 17:26 «3.5 s (… temas-despertados.json)».
// Los tres los leía la vuelta SÍNCRONOS cada pocos segundos. Aquí el disco se hace lento a propósito (200 ms por lectura o escritura
// síncrona de esos ficheros) y se mide lo que la vuelta para a la oficina. Solo carpetas temporales; nada de red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js"), D = S.DUENOS;

module.exports = async ({ prueba, igual, casa, T }) => {
  console.log("v627: la vuelta no para a la oficina leyendo del disco");
  const LENTO = 200, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vuelta-sb-"));
  const LOGS = path.join(dir, "logs"), AP = path.join(dir, "apuntes.json"); fs.mkdirSync(LOGS);
  const MARCA = path.join(LOGS, "guardian-marca.json"), DESP = path.join(LOGS, "temas-despertados.json"), SEN = path.join(LOGS, "temas-sin-dueno.json");
  fs.writeFileSync(MARCA, JSON.stringify({ t: T("10:00") })); fs.writeFileSync(DESP, "{}");
  // v628: la señal de Humano, desde el principio (publica ya la lee por LECTOR_VUELTA en los casos de v627)
  const JA = path.join(LOGS, "humano-activo.json"); fs.writeFileSync(JA, JSON.stringify({ t: T("10:00") }));
  fs.writeFileSync(AP, JSON.stringify({ ajustes: { pausas: { "Tema A": { hasta: 0 } } } }));
  const lentos = new Set([MARCA, DESP, AP, SEN].map((f) => path.resolve(f)));
  // disco lento: cada llamada síncrona sobre esos ficheros (o su .tmp) espera LENTO ms sin soltar el hilo, como un disco atascado
  const orig = {}, nombres = ["readFileSync", "writeFileSync", "renameSync"]; let sincronas = 0;
  const esLento = (f) => typeof f === "string" && lentos.has(path.resolve(String(f).replace(/\.\d+\.tmp$|\.tmp$/, "")));
  const ponLento = () => { for (const k of nombres) { orig[k] = fs[k]; fs[k] = function (...a) { if (esLento(a[0])) { sincronas++; const t0 = performance.now(); while (performance.now() - t0 < LENTO); } return orig[k].apply(this, a); }; } };
  const quitaLento = () => { for (const k of nombres) fs[k] = orig[k]; };
  const vuelta = () => { const a = { hilos: [], deTi: [] }; D.publica(a, { logs: LOGS, ahora: T("10:01"), ...S.vueltaSinBloqueo }); return S.apuntesVuelta(AP); };

  try {
    await prueba("v627: con el disco atascado, la vuelta ya no espera a guardian-marca, temas-despertados, apuntes ni temas-sin-dueno (antes: 4 × 200 ms en cada vuelta)", async () => {
      ponLento();
      try {
        vuelta();   // la primera lee síncrono, como al arrancar
        await espera(30); sincronas = 0;
        const t0 = performance.now(); for (let i = 0; i < 3; i++) vuelta(); const ms = performance.now() - t0;
        igual(sincronas, 0, "lecturas o escrituras síncronas de esos ficheros en 3 vueltas");
        if (ms > LENTO) throw new Error(`3 vueltas pararon a la oficina ${Math.round(ms)} ms (con el disco a ${LENTO} ms por lectura)`);
      } finally { quitaLento(); }
      await espera(50);
      casa(fs.readFileSync(SEN, "utf8"), /"temas":\[\]/, "la señal para el guardián se escribe igual (en asíncrono)");
    });

    await prueba("v627: lo que cambia en el disco llega a la vuelta siguiente (guardián activo, apuntes nuevos)", async () => {
      const L = S.lectorSinBloqueo({ edad: 0 }), json = (t) => (t == null ? null : JSON.parse(t));
      igual(L(MARCA, json).t, T("10:00"), "primera lectura");
      fs.writeFileSync(MARCA, JSON.stringify({ t: T("10:05") }));
      igual(L(MARCA, json).t, T("10:00"), "esta vuelta, lo último leído");
      await espera(50);
      igual(L(MARCA, json).t, T("10:05"), "la siguiente, lo nuevo");
      fs.unlinkSync(MARCA); L(MARCA, json); await espera(50);
      igual(L(MARCA, json), null, "si el fichero desaparece, null (como leeJson)");
      fs.writeFileSync(MARCA, JSON.stringify({ t: T("10:00") }));
    });

    await prueba("v627: lo que guarda la oficina en apuntes se ve ya y no lo pisa una lectura vieja que aún no había llegado", async () => {
      let suelta; const lenta = new Promise((r) => { suelta = r; });
      const L = S.lectorSinBloqueo({ edad: 0, leeAsync: () => lenta, leeSync: () => '{"v":1}' }), json = (t) => JSON.parse(t);
      igual(L("x", json).v, 1, "primera");
      L("x", json);   // pide la lectura (se queda colgada)
      L.pon("x", '{"v":2}'); igual(L("x", json).v, 2, "lo recién guardado");
      suelta('{"v":1}'); await espera(20);
      igual(L("x", json).v, 2, "la lectura vieja no lo pisa");
    });

    await prueba("v627: escribeSinBloquear no pide otra escritura con una en curso y deja el fichero entero", async () => {
      const f = path.join(dir, "senal.json");
      igual(S.escribeSinBloquear(f, '{"a":1}'), true, "primera"); igual(S.escribeSinBloquear(f, '{"a":2}'), false, "con una en curso");
      await espera(80); igual(fs.readFileSync(f, "utf8"), '{"a":1}', "entero");
      igual(fs.readdirSync(dir).filter((x) => /\.tmp$/.test(x)).length, 0, "sin .tmp sueltos");
      igual(S.escribeSinBloquear(f, '{"a":3}'), true, "después, otra"); await espera(80); igual(fs.readFileSync(f, "utf8"), '{"a":3}', "la nueva");
    });

    // ---- v628: lo que quedaba síncrono en la vuelta: humano-activo.json (3 lecturas por vuelta: publica, analizar y el estado) y
    // jira-vistos.json (vigía de Jira, cada 5 min con la vuelta en marcha)
    await prueba("v628: con el disco atascado, la señal de «Humano activo» ya no se lee síncrona en la vuelta (antes: 3 × 200 ms por vuelta)", async () => {
      lentos.add(path.resolve(JA));
      // la vuelta de la oficina: publica (dueños) + L.humanoActivo (analizar) + estado.vigilancia
      const vueltaJA = () => { D.publica({ hilos: [], deTi: [] }, { logs: LOGS, ahora: T("10:01"), ...S.vueltaSinBloqueo });
        return [S.vigilanciaAhora(LOGS, T("10:01"), true), S.vigilanciaAhora(LOGS, T("10:01"), true)]; };
      ponLento();
      try {
        vueltaJA();   // la primera lee síncrono, como al arrancar
        await espera(30); sincronas = 0;
        const t0 = performance.now(); let v; for (let i = 0; i < 3; i++) v = vueltaJA(); const ms = performance.now() - t0;
        igual(sincronas, 0, "lecturas síncronas de humano-activo.json (y los de v627) en 3 vueltas");
        if (ms > LENTO) throw new Error(`3 vueltas pararon a la oficina ${Math.round(ms)} ms (con el disco a ${LENTO} ms por lectura)`);
        igual(v.map((x) => x.causa), ["humano-activo", "humano-activo"], "y se ve lo mismo: Humano activo");
      } finally { quitaLento(); lentos.delete(path.resolve(JA)); }
    });

    await prueba("v628: la señal leída sin bloquear enseña lo mismo que la síncrona (sin fichero, ilegible, futura, buena)", async () => {
      const casos = { nada: null, basura: "{no es json", futura: JSON.stringify({ t: T("12:00") }), buena: JSON.stringify({ t: T("09:30") }) };
      for (const [k, txt] of Object.entries(casos)) {
        const d = path.join(dir, "ja-" + k); fs.mkdirSync(d); if (txt != null) fs.writeFileSync(path.join(d, "humano-activo.json"), txt);
        igual(S.vigilanciaAhora(d, T("10:00"), true), S.vigilanciaAhora(d, T("10:00")), `caso «${k}»`);
      }
    });

    await prueba("v628: un gesto de Humano en la página se ve en la vuelta al momento (no a la vuelta siguiente)", async () => {
      const d = path.join(dir, "ja-gesto"); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "humano-activo.json"), JSON.stringify({ t: T("07:00") }));
      igual(S.vigilanciaAhora(d, T("21:00"), true).causa, "fuera-de-horario", "antes del gesto (21:00, sin actividad desde las 7)");
      igual(S.marcaHumano(d, T("21:00")), true, "marca");
      igual(S.vigilanciaAhora(d, T("21:01"), true).causa, "humano-activo", "justo después, en la misma vuelta");
      igual(JSON.parse(fs.readFileSync(path.join(d, "humano-activo.json"), "utf8")).t, T("21:00"), "y en el disco, para guardián y vigía");
    });

    await prueba("v628: guardián y vigía (otros procesos) siguen leyendo humano-activo.json del disco en el momento", async () => {
      const A = require("../../herramientas/humano-activo.js"), d = path.join(dir, "ja-otros"); fs.mkdirSync(d);
      igual(A.vigilancia({ logs: d, ahora: T("21:00") }).causa, "fuera-de-horario", "sin señal");
      fs.writeFileSync(path.join(d, "humano-activo.json"), JSON.stringify({ t: T("20:59") }));
      igual(A.vigilancia({ logs: d, ahora: T("21:00") }).causa, "humano-activo", "con la señal recién escrita, ya");
    });

    await prueba("v628: con el disco atascado, el vigía de Jira lee y escribe jira-vistos.json sin parar a la oficina", async () => {
      const F = path.join(dir, "jira-vistos.json");
      fs.writeFileSync(F, JSON.stringify({ desde: T("08:00"), vistos: {}, asignadas: {}, yo: "YO", base: true }));
      const fetch0 = globalThis.fetch, prueba0 = process.env.JIRA_PRUEBA, otras = [];
      process.env.JIRA_PRUEBA = "1";
      globalThis.fetch = async (url) => { if (!/\/rest\/api\/3\//.test(url)) { otras.push(url); throw new Error("fetch no permitido en la prueba"); }
        return { ok: true, status: 200, json: async () => ({ issues: [], accountId: "YO" }) }; };
      lentos.add(path.resolve(F)); ponLento();
      try {
        sincronas = 0; await S.jiraVigia({ JIRA_F: F, auth: "Basic falso" });
        igual(sincronas, 0, "lecturas o escrituras síncronas de jira-vistos.json");
      } finally { quitaLento(); lentos.delete(path.resolve(F)); globalThis.fetch = fetch0; if (prueba0 === undefined) delete process.env.JIRA_PRUEBA; else process.env.JIRA_PRUEBA = prueba0; }
      igual(otras, [], "nada fuera de la API de Jira");
      const v = JSON.parse(fs.readFileSync(F, "utf8"));
      igual([v.yo, v.base, typeof v.desde], ["YO", true, "number"], "y el fichero queda escrito, entero");
      igual(fs.readdirSync(dir).filter((x) => /jira.*\.tmp$/.test(x)).length, 0, "sin .tmp sueltos");
    });
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
};
