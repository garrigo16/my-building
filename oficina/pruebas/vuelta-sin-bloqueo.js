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
  // (v640: también stat, existe y abrir: index.html y los interruptores cursor-apagado/grok-apagado son stat, no lecturas)
  const orig = {}, nombres = ["readFileSync", "writeFileSync", "renameSync", "statSync", "existsSync", "accessSync", "openSync", "appendFileSync"]; let sincronas = 0;
  const quien = []; // v640: qué fichero se tocó en síncrono (para el mensaje del rojo)
  const esLento = (f) => typeof f === "string" && lentos.has(path.resolve(String(f).replace(/\.\d+\.tmp$|\.tmp$/, "")));
  const ponLento = () => { for (const k of nombres) { orig[k] = fs[k]; fs[k] = function (...a) { if (esLento(a[0])) { sincronas++; quien.push(k + " " + path.basename(String(a[0]))); const t0 = performance.now(); while (performance.now() - t0 < LENTO); } return orig[k].apply(this, a); }; } };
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
      for (let i = 0; i < 100 && !fs.existsSync(SEN); i++) await espera(20);   // escritura asíncrona: con la suite cargada puede tardar más de 50 ms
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
      await espera(80);   // v640: se escribe sin bloquear (escribeSinBloquear): en el disco, un momento después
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

    // ---- v640: lo que v628 dejó síncrono («Queda síncrono» de .evidencia/v628-sin-bloqueo.md) y lo de los logs del 25/11
    // («rendimiento: disco» en oficina-envios.log: .reglas de un hilo 2,5 s, oficina-calendario.env 4,7 s, timbre-hilo.txt 2,5 s,
    // apuntes.json 2,4 s y writeFileSync consumo.json.tmp 4,8 s). Una vuelta = lo que hace refrescar() en cada vuelta (versión de la
    // página, cursor-apagado/grok-apagado, leerLogs con timbre-hilo.txt, el gasto de sesiones) + lo de cada 5-10 min (consumo,
    // agenda, huella del estado, informe) + el gesto de Humano (POST humano). Todo en carpetas temporales salvo timbre-hilo.txt e
    // index.html, que solo se miran (leerLogs lee ~/.canal-logs, sin escribir nada).
    await prueba("v640: con el disco atascado, 3 vueltas sin ninguna lectura ni escritura síncrona de index.html, cursor/grok-apagado, timbre-hilo, .reglas, calendario, apuntes, consumo ni humano-activo", async () => {
      const d = path.join(dir, "v640"), LG = path.join(d, "logs"), SD = path.join(LG, "sesiones-slack"), OF = path.join(d, "oficina"), CASA = path.join(d, "casa");
      for (const x of [SD, OF, path.join(CASA, ".config"), path.join(d, "projects")]) fs.mkdirSync(x, { recursive: true });
      const CUR = path.join(d, "cursor-apagado"), GROK = path.join(d, "grok-apagado"); fs.writeFileSync(CUR, "apagado\n");
      const HILO = path.join(SD, "C0PRUEBA-1794960000.000100"), REGLAS = HILO + ".reglas";
      fs.writeFileSync(HILO, "aaaaaaaa-1111-2222-3333-444444444444\n"); fs.writeFileSync(REGLAS, "reglas del hilo\n");
      fs.writeFileSync(path.join(LG, "sesiones-slack.log"), "");
      for (const f of ["apuntes.json", "privados.json", "jira-vistos.json"]) fs.writeFileSync(path.join(OF, f), '{"x":1}');
      const CAL = path.join(CASA, ".config", "oficina-calendario.env"), BOT = path.join(CASA, ".config", "canal-slack.env");
      fs.writeFileSync(CAL, "# sin agenda en la prueba\n"); fs.writeFileSync(BOT, "");
      const CONS = path.join(d, "consumo.json"), INF = path.join(d, "informe-trabajo.json"), JA = path.join(LG, "humano-activo.json");
      fs.writeFileSync(INF, "{}"); fs.writeFileSync(JA, JSON.stringify({ t: T("09:00") }));
      const TIMBRE = path.join(os.homedir(), ".canal-logs", "timbre-hilo.txt"), timbre = (() => { try { return fs.readFileSync(TIMBRE, "utf8").trim(); } catch (e) { return ""; } })();
      const INDEX = path.join(__dirname, "..", "public", "index.html"), version = fs.statSync(INDEX).mtimeMs;
      const huella = S.huellaEstado(OF, null), gasto = JSON.stringify(S.gastoSesiones(LG));
      const nuevos = [INDEX, CUR, GROK, TIMBRE, HILO, REGLAS, CAL, BOT, CONS, INF, JA, ...["apuntes.json", "privados.json", "jira-vistos.json"].map((f) => path.join(OF, f))];
      const env0 = { c: process.env.OFICINA_CURSOR_APAGADO, g: process.env.OFICINA_GROK_APAGADO, u: process.env.USERPROFILE, h: process.env.HOME };
      const ponEnv = (k, v) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
      process.env.OFICINA_CURSOR_APAGADO = CUR; process.env.OFICINA_GROK_APAGADO = GROK; process.env.USERPROFILE = CASA; process.env.HOME = CASA;
      const t0v = 20 * 3600e3 * 1000; let n = 0;
      const vuelta640 = async () => {
        n++; const r = {};
        r.version = S.fechaSinBloqueo ? S.fechaSinBloqueo(INDEX) : null;
        r.cursor = S.cursorApagado(undefined, true); r.grok = S.grokApagado(true);
        r.timbre = S.leerLogs().timbreHilo;
        r.gasto = JSON.stringify(S.gastoSesionesCada(t0v + n * 6 * 60e3, () => S.gastoSesiones(LG), S.gastoSesionesAsync ? () => S.gastoSesionesAsync(LG) : null));
        await S.leerConsumo({ base: path.join(d, "projects"), fichero: CONS });   // cada 5 min (quizaConsumo)
        r.agenda = await require("../calendario.js").leerReuniones();   // cada 10 min (quizaCalendario)
        r.huella = S.huellaEstadoAsync ? await S.huellaEstadoAsync(OF, null) : S.huellaEstado(OF, null);   // cada 10 min (quizaSubirEstado)
        // cada 10 min (miraInforme): la fecha del informe con fs.promises.stat y quizaInforme con ella
        const fecha = await fs.promises.stat(INF).then((s) => s.mtimeMs, () => -Infinity);
        r.informe = S.quizaInforme(new Date(T("10:00")), true, INF, () => "rehecho", false, fecha);
        r.marca = S.marcaHumano(LG, T("09:00") + n * 60e3);   // un POST humano
        return r;
      };
      try {
        await vuelta640(); await espera(80);   // la primera lee síncrono, como al arrancar
        for (const f of nuevos) lentos.add(path.resolve(f));
        ponLento(); sincronas = 0; quien.length = 0; let ultima;
        try {
          // B4: se mide lo que la vuelta PARA a la oficina (el hueco más largo sin que el bucle de eventos atienda un temporizador
          // de 5 ms), no lo que tarda de reloj: lo asíncrono (consumo, calendario) va más lento en un equipo cargado sin parar a nadie.
          // Una sola operación síncrona del disco atascado (LENTO) ya deja un hueco >= LENTO y sale rojo, en cualquier equipo.
          let hueco = 0, tic = performance.now(); const reloj = setInterval(() => { const a = performance.now(); hueco = Math.max(hueco, a - tic); tic = a; }, 5);
          const t0 = performance.now();
          try { for (let i = 0; i < 3; i++) { ultima = await vuelta640(); await espera(30); } } finally { clearInterval(reloj); hueco = Math.max(hueco, performance.now() - tic); }
          const ms = performance.now() - t0;
          igual(sincronas, 0, `lecturas o escrituras síncronas de esos ficheros en 3 vueltas (${[...new Set(quien)].join(", ")})`);
          if (hueco >= LENTO) throw new Error(`3 vueltas pararon a la oficina ${Math.round(hueco)} ms seguidos (con el disco a ${LENTO} ms por operación; ${Math.round(ms)} ms de reloj)`);
        } finally { quitaLento(); for (const f of nuevos) lentos.delete(path.resolve(f)); }
        // y se ve lo mismo que antes
        igual([ultima.version, ultima.cursor, ultima.grok, ultima.timbre, ultima.agenda], [version, true, false, timbre, null], "versión, interruptores, timbre y agenda");
        igual(ultima.gasto, gasto, "el gasto de sesiones, el mismo"); igual(ultima.huella, huella, "la huella del estado, la misma");
        igual(ultima.marca, true, "el gesto se marca"); await espera(80);
        igual(JSON.parse(fs.readFileSync(JA, "utf8")).t, T("09:00") + 4 * 60e3, "la marca, en el disco (para guardián y vigía)");
        igual(JSON.parse(fs.readFileSync(CONS, "utf8")).dias != null, true, "consumo.json escrito, entero");
        igual([...fs.readdirSync(d), ...fs.readdirSync(LG)].filter((x) => /\.tmp$/.test(x)), [], "sin .tmp sueltos");
      } finally { ponEnv("OFICINA_CURSOR_APAGADO", env0.c); ponEnv("OFICINA_GROK_APAGADO", env0.g); ponEnv("USERPROFILE", env0.u); ponEnv("HOME", env0.h); }
    });

    await prueba("v640: lo que se mira sin bloquear enseña lo mismo que en el momento (interruptor que aparece y se va, marca que no se repite)", async () => {
      const d = path.join(dir, "v640b"); fs.mkdirSync(d); const f = path.join(d, "grok-apagado"), g0 = process.env.OFICINA_GROK_APAGADO;
      process.env.OFICINA_GROK_APAGADO = f;
      try {
        igual([S.grokApagado(true), S.grokApagado()], [false, false], "sin fichero");
        fs.writeFileSync(f, "x"); igual(S.grokApagado(), true, "en el momento, ya");
        // la vuelta lo ve en cuanto pasa su edad (2 s) y llega la mirada asíncrona; aquí, con un lector de edad 0
        const L = S.lectorSinBloqueo({ edad: 0, leeSync: (x) => fs.existsSync(x), leeAsync: (x) => fs.promises.access(x).then(() => true, () => false) }), ex = (x) => L(x, (v) => v === true);
        igual(ex(f), true, "primera"); fs.unlinkSync(f); ex(f); await espera(30); igual(ex(f), false, "al quitarlo, la vuelta siguiente");
      } finally { if (g0 === undefined) delete process.env.OFICINA_GROK_APAGADO; else process.env.OFICINA_GROK_APAGADO = g0; }
      const LG = path.join(d, "logs"); fs.mkdirSync(LG);
      igual(S.marcaHumano(LG, T("10:00")), true, "sin señal: marca");
      igual(S.marcaHumano(LG, T("10:00")), false, "la misma marca otra vez, no (como A.marca)");
      igual([S.marcaHumano(LG, T("10:01")), S.marcaHumano(LG, T("10:02"))], [true, true], "dos seguidas (la segunda espera a la primera)");
      await espera(200); igual(JSON.parse(fs.readFileSync(path.join(LG, "humano-activo.json"), "utf8")).t, T("10:02"), "en el disco, la última");
      igual(S.vigilanciaAhora(LG, T("10:03"), true).causa, "humano-activo", "y la vuelta la ve");
    });
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
};
