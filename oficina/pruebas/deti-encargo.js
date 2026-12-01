// deti-encargo.js - v661 (26/11, Humano en PRJB-1483, 1795688198.900003: «¿por qué me toca si no me toca realmente?»). Casos reales de hoy:
//   a) un encargo abierto a Coo o la última pregunta de Humano sin respuesta NUNCA van a «Te toca» (deTi);
//   b) un encargo a Coo de más de 15 min sin cerrar: se le despierta UNA vez y, si sigue igual, «Coo no ha contestado» para las IAs;
//   c) nada automático sale con el nombre de Humano: la línea de la respuesta conjunta lleva «🤖 Oficina:» y va con el bot;
//   auditor de «Te toca»: PRUEBA-relevo (1795715579.900010), el «Cierre del 26/11» de Coo (1795714897.900008) y PRJB-1483.
// Sin Slack, sin red, sin navegador: textos copiados de los hilos y disco en una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require(process.env.V661_SERVER || "../server.js"), D = S.DUENOS;
const HERR = path.join(__dirname, "..", "..", "herramientas");
const ENC = require(path.join(HERR, "encargo-abierto.js")), AUD = require(path.join(HERR, "auditor-toca.js")), CJ = require(path.join(HERR, "conjunta.js"));
const MIN = 60e3, T0 = Date.UTC(2026, 10, 26, 18, 19, 0);   // 19:19 Madrid
const m = (min, quien, texto, o = {}) => ({ quien, t: T0 + min * MIN, texto, ...o });

const PRJB = "1795688198.900003", PRUEBA = "1795715579.900010", CIERRE = "1795714897.900008";
const sfeiMsgs = () => [
  m(-483, "Humano", "Hilo: PRJB-1483 · [CORE] - PRJK-101: flow \"Checkbox EICI Products RG ZOBR\" bloqueado por…\n🎯 Objetivo: contestar o atender lo que pide Noemi Arroyo Valle en Jira", { ofi: true }),
  m(0, "Humano", "@Coo @Claude @Cursor sobre esto podeis mirar en que estado esta, si esta en prod, si no, donde esta y si se requiere alguna cosa mas? no recuerdo ni si tan siquiera lo hicimos nosotros o lo hizo ximena...", { ofi: true }),
  m(1, "Coo", "Lo miro ahora en git (ramas, PR, si está en QA y en PROD) y te traigo una sola respuesta cuando lo crucemos los tres.\n[lo hace: Coo — estado de PRJB-1483 en git, cruce 3/3 y respuesta en este hilo]"),
  m(1.5, "Humano", "Claude y Cursor están en ello, respuesta conjunta hacia las 19:39 [lo hace: Coo — juntar la respuesta]", { ofi: true }),
];
// el hilo tal como lo veía la oficina a las 19:25: Claude contestó «NADA» (lo suyo está hecho) y nadie más
const sfeiHilo = (o = {}) => ({ ts: PRJB, titulo: "PRJB-1483 · [CORE] - PRJK-101: flow \"Checkbox EICI Products RG ZOBR\" bloqueado por…", estado: "espera_otro", espera: [],
  motivo: "✔ Claude dice que lo suyo ya está hecho o no toca aún (19:21); no queda nada suyo pendiente", msgs: sfeiMsgs(), ult: { quien: "Humano", t: T0 + 1.5 * MIN, texto: sfeiMsgs()[3].texto }, desde: T0 + 1.5 * MIN, ...o });
const ctx = (min, o = {}) => ({ ahora: T0 + min * MIN, guardianActivo: true, despertados: {}, humanoActivo: true, ...o });
const memFs = (ini = {}) => { const d = { ...ini }; return { d, lee: (f) => (path.basename(f) in d ? JSON.parse(d[path.basename(f)]) : null), escribe: (f, t) => { d[path.basename(f)] = t; return true; } }; };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v661: «Te toca» solo con lo que es de verdad de Humano; Coo despertado si se calla; nada con su nombre");

  await prueba("v661 a) PRJB-1483: encargo abierto a Coo y pregunta sin respuesta → nunca «Te toca» (antes: «Claude ya dijo que lo suyo está hecho…»)", () => {
    const h = sfeiHilo(), d = D.duenoDe(h, ctx(6));
    igual([d.tipo, d.quien], ["ia", "Coo"], "le toca a Coo, no a Humano");
    const a = { hilos: [sfeiHilo()], deTi: [] }; D.fijaDuenos(a, ctx(6));
    igual(a.deTi.length, 0, "fuera de «Te toca»"); distintoDe(a.hilos[0].caja, "toca", "caja");
    // y aunque analizar() lo hubiera dejado en «humano» y en deTi
    const b = { hilos: [sfeiHilo({ estado: "humano" })], deTi: [{ tipo: "hilo", hilo: PRJB, titulo: "PRJB-1483" }] }; D.fijaDuenos(b, ctx(6));
    igual([b.deTi.length, b.hilos[0].estado], [0, "espera_ia"], "también lo que venía de analizar()");
  });
  await prueba("v661 a) cuando Coo da la respuesta final ([te toca: ¿OK…?]), sí puede tocarte", () => {
    const msgs = [...sfeiMsgs(), m(22, "Coo", "Está en PROD desde el 26/11 (hotfix de Eva). Falta el comentario en el Jira de Lucía.\n[te toca: ¿OK a que Claude comente en PRJB-1483?]")];
    igual([ENC.encargoAbierto(msgs), ENC.preguntaSinRespuesta(msgs)], [null, null], "cerrado");
    const d = D.duenoDe(sfeiHilo({ msgs, estado: "humano" }), ctx(25)); igual(d.tipo, "humano", "ahora sí es tuyo");
  });
  await prueba("v661 a) un acuse de Coo («lo miro… te traigo una sola respuesta») no cierra nada; a una persona («Eva, ¿…?») no bloquea", () => {
    igual([ENC.encargoAbierto(sfeiMsgs().slice(0, 3)), ENC.encargoAbierto(sfeiMsgs()).ia], [null, "Coo"], "el «[lo hace: Coo]» de Coo es su estado; el encargo lo abre la línea «[lo hace: Coo — juntar la respuesta]»");
    igual(!!ENC.preguntaSinRespuesta(sfeiMsgs().slice(0, 3)), true, "el acuse no es respuesta");
    igual(ENC.preguntaSinRespuesta([m(0, "Humano", "Eva, ¿lo subiste ayer?")]), null, "pregunta a una persona");
  });

  await prueba("v661 b) encargo a Coo de más de 15 min: un despertar, y a los 15 min siguientes «Coo no ha contestado» (para las IAs, sin Slack)", () => {
    const desp = [], fsm = memFs(), antesT = S.verTurno(); S.setTurno({ ...antesT, mio: true });   // v687: lo hace el equipo con el turno
    const vuelta = (min) => { const a = { hilos: [sfeiHilo()], deTi: [] }; D.publica(a, { logs: "/x", ahora: T0 + min * MIN, lee: fsm.lee, escribe: fsm.escribe, vigila: () => ({}), despierta: (h) => desp.push([min, h.ts]) }); return a; };
    vuelta(10); igual(desp.length, 0, "a los 8,5 min, nada");
    vuelta(17); igual(desp, [[17, PRJB]], "pasados 15 min, se le despierta una vez");
    const a2 = vuelta(25); igual([desp.length, a2.hilos[0].cooNoContesta], [1, undefined], "no se repite ni se marca antes de tiempo");
    const a3 = vuelta(33); igual(desp.length, 1, "nunca un segundo despertar");
    igual([a3.hilos[0].cooNoContesta && a3.hilos[0].cooNoContesta.texto, a3.deTi.length], ["Coo no ha contestado", 0], "marcado y sigue fuera de «Te toca»");
    const j = JSON.parse(fsm.d["temas-sin-dueno.json"]); igual(!!(j.cooNoContesta && j.cooNoContesta[PRJB]), true, "en temas-sin-dueno.json (lo leen las IAs)");
    S.setTurno(antesT);
  });
  await prueba("v687 el equipo SIN turno no despierta a Coo por un encargo sin cerrar (casa con el turno en el portátil)", () => {
    const antes = S.verTurno(), desp = [], fsm = memFs();
    const vuelta = (min) => D.publica({ hilos: [sfeiHilo()], deTi: [] }, { logs: "/x", ahora: T0 + min * MIN, lee: fsm.lee, escribe: fsm.escribe, vigila: () => ({}), despierta: (h) => desp.push([min, h.ts]) });
    try {
      S.setTurno({ equipo: "casa", de: "portatil", mio: false, sabido: true });
      vuelta(17); vuelta(33); igual(desp, [], "sin turno: nadie despierta a Coo");
      S.setTurno({ equipo: "portatil", de: "portatil", mio: true, sabido: true });
      vuelta(40); igual(desp, [[40, PRJB]], "con turno: sí, una vez");
    } finally { S.setTurno(antes); }
  });
  await prueba("v661 b) avisar-coo.sh: la oficina por un encargo sin cerrar pide la respuesta EN SLACK; el timbre recuerda la respuesta conjunta pendiente", () => {
    const sh = fs.readFileSync(path.join(HERR, "avisar-coo.sh"), "utf8");
    casa(sh, /const deIA = e\.QUIEN !== "Humano" && !encargo;/, "la oficina con encargo no es «de IA» (no canal git)");
    casa(sh, /EXCEPCIÓN \(v661\)[^`]*EN ESE HILO DE SLACK/, "despertado por el timbre con una conjunta abierta: contesta en ese hilo");
    // y el cuerpo que va al webhook se construye de verdad (19:38 del 26/11: una regex mal escapada → http 400 y aviso a Humano)
    const ini = sh.lastIndexOf(String.fromCharCode(10), sh.indexOf('OUT="$BODY"')) + 1, fin = sh.indexOf("printf 'header", ini), dir = fs.mkdtempSync(path.join(os.tmpdir(), "v661c-"));
    try {
      for (const [q, resp] of [["la oficina (encargo sin cerrar)", "slack"], ["el canal git (principal, sha 1)", "canal_git"], ["Humano", "slack"]]) {
        const bodyF = path.join(dir, "b.json").split(path.sep).join("/");
        fs.writeFileSync(path.join(dir, "b.sh"), `CH=C1 HILO=1.1 TS=1.1 VARIAS= VARIAS_IAS= HORA_CONJUNTA= FORMATO_J= BODY='${bodyF}' QUIEN='${q}'
` + sh.slice(ini, fin));
        const r = require("child_process").spawnSync(require(path.join(HERR, "git-bash.js")).gitBash() || "bash", [path.join(dir, "b.sh")], { encoding: "utf8", windowsHide: true,
          env: { ...process.env, HOME: dir } });
        igual(r.status, 0, `cuerpo para «${q}»: ${r.stderr}`);
        const j = JSON.parse(fs.readFileSync(path.join(dir, "b.json"), "utf8")); igual(j.responder_en, resp, `responder_en para «${q}»`);
        if (/^la oficina/.test(q)) casa(j.instruccion, /EN ESTE HILO DE SLACK/, "pide la respuesta en el hilo");
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    const srv = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
    casa(srv, /"la oficina \(encargo sin cerrar\)"/, "el servidor despierta con esa etiqueta");
  });

  await prueba("v661 c) la línea de la respuesta conjunta: «🤖 Oficina:», con el bot (nunca la cuenta de Humano), y la escucha no la atiende", () => {
    const t = CJ.textoLinea({ ias: ["Claude", "Cursor"], hora: "19:39" });
    casa(t, /^🤖 Oficina: Claude y Cursor están en ello, respuesta conjunta hacia las 19:39/, "prefijo"); casa(t, CJ.RE_LINEA, "la sigue reconociendo");
    const src = fs.readFileSync(path.join(HERR, "conjunta.js"), "utf8"), env = src.slice(src.indexOf("enviar: async"), src.indexOf("enviar: async") + 200);
    igual(/SLACK_USER_TOKEN/.test(env), false, "enviar no usa el token de Humano");
    const linE = fs.readFileSync(path.join(HERR, "escucha-slack.js"), "utf8").split("\n").find((l) => l.includes("mensaje de la oficina en"));
    const reE = eval(linE.match(/if \((\/.*\/i)\.test\(txt\)/)[1]);   // la regex de la escucha, de verdad
    igual([reE.test(t), reE.test(sfeiMsgs()[1].texto)], [true, false], "la escucha reconoce el prefijo y solo él");
    igual(fs.readFileSync(path.join(HERR, "escucha-slack.js"), "utf8").includes("log(`mensaje de la oficina en ${hilo}: no despierta a nadie`); return; }"), true, "la escucha la ignora");
    igual(S.quienDe({ user: "UCOO0000001", app_id: "AOTRAAPP001", text: t }), "la oficina", "con la cuenta de Humano y el prefijo: la oficina");
    igual(S.quienDe({ user: "UHUMANO0001", bot_id: "B1", text: t }), "la oficina", "con el bot: la oficina, no Claude");
    igual(ENC.esDeOficina({ quien: "Humano", texto: sfeiMsgs()[3].texto }), true, "la línea vieja (sin prefijo) tampoco cuenta como de Humano");
  });

  await prueba("v686 auditor: lo que la IA contestó en el canal git cierra el encargo (Cursor cruzó en git y el auditor lo sacaba de «Te toca»)", () => {
    const tema = { ts: "1795000000.000686", titulo: "Proyecto Tres · arreglo de tests", estado: "humano", ult: { quien: "Claude", t: T0 + 50 * MIN },
      msgs: [m(0, "Claude", "Hecho el paso 1: dejado en el canal para que Cursor cruce el enfoque.\n[lo hace: Cursor — cruzar el enfoque]"),
        m(5, "Claude", "Corrección: mi bloque aún no está publicado.\n[lo hace: Claude — publicar el bloque]")],
      git: [{ de: "Cursor", t: T0 + 10 * MIN, tit: "Cursor [P3] · cruce", cuerpo: "Cruzado: de acuerdo con el enfoque." },
        { de: "Claude", t: T0 + 50 * MIN, tit: "Claude [P3] · respuesta", cuerpo: "Queda la decisión de la persona." }] };
    igual(ENC.bloqueaTeToca(tema), null, "la oficina ya lo da por cerrado (v669)");
    const est = { hilos: [tema], deTi: [{ tipo: "hilo", hilo: tema.ts, titulo: tema.titulo }] };
    igual(AUD.audita(est, { esPrueba: S.esPrueba }), [], "el auditor tampoco lo saca");
    igual(AUD.audita({ hilos: [{ ...tema, git: [] }], deTi: est.deTi }, { esPrueba: S.esPrueba }).map((x) => x.causas.join()), ["b) encargo abierto a Claude"], "sin la respuesta en git, sí (v696: el [lo hace: Claude] más reciente gana al encargo a Cursor)");
  });

  await prueba("v661 auditor de «Te toca»: los 3 casos de hoy salen, con su causa, y no vuelven hasta que el hilo se mueva", () => {
    const prueba_ = { ts: PRUEBA, titulo: "PRUEBA-relevo automático B · parte 2", estado: "humano", ult: { quien: "Humano", t: T0 - 26 * MIN },
      msgs: [m(-26, "Humano", "Hilo: PRUEBA-relevo automático B · parte 2\n📥 Origen: Relevo automático\n\nRelevo\n1. Hecho: nada de trabajo real. Es la prueba controlada del relevo automático", { ofi: true })] };
    const cierre = { ts: CIERRE, titulo: "Cierre del 26/11: hoy hubo 4 fallos de coordinación. A partir de mañana se aplican estas…", estado: "humano", ult: { quien: "Coo", t: T0 - 31 * MIN },
      msgs: [m(-37, "Coo", "Coo: Cierre del 26/11: hoy hubo 4 fallos de coordinación. A partir de mañana se aplican estas mejoras."),
        m(-32, "Humano", "@Coo resuelto: (a) la PR de PRJX nightly #5096 la mergeó Humano esta tarde («listo mergeado»); (b) BDXN-417: Humano dio el OK («dale») y la PR #5098 a QA es correcta.", { ofi: true }),
        m(-31.8, "Coo", "Recibido: PRJX nightly #5096 mergeada y BDXN-417 con tu OK (PR #5098 a QA). Lo doy por cerrado.\n[hecho]"),
        m(-31.7, "Coo", "Perfecto, queda cerrado. Las preguntas de cada tema te las contesto en su propio hilo, no en el cierre.")] };
    const prjb = sfeiHilo({ estado: "humano" });
    const bueno = { ts: "1795700000.000001", titulo: "UAT · permisos", estado: "humano", ult: { quien: "Coo", t: T0 }, msgs: [m(-5, "Humano", "@Coo ¿le damos permisos a Eva en UAT?"), m(0, "Coo", "Sí, con el perfil de QA.\n[te toca: ¿OK a darle el permiso?]")] };
    const est = { hilos: [prueba_, cierre, prjb, bueno], deTi: [prueba_, cierre, prjb, bueno].map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, texto: "Te toca revisarlo" })) };
    const f = AUD.audita(est, { esPrueba: S.esPrueba }), por = Object.fromEntries(f.map((x) => [x.hilo, x.causas.map((c) => c[0]).join("")]));
    igual(por, { [PRUEBA]: "a", [CIERRE]: "d", [PRJB]: "bcd" }, "causas (a prueba, b encargo, c pregunta, d oficina con su nombre); el de verdad se queda");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v661-")), log = path.join(dir, "evidencia", "auditor-toca.log");
    try {
      const r = S.auditaToca({ est, logs: dir, log });
      igual([r.length, est.deTi.map((d) => d.hilo)], [3, [bueno.ts]], "fuera de deTi al momento");
      const lineas = fs.readFileSync(log, "utf8").trim().split("\n"); igual(lineas.length, 3, "una línea por tema"); casa(lineas[0], /\| fuera de Te toca \| 1795715579\.900010 \| PRUEBA-relevo/, "formato");
      S.auditaToca({ est: { hilos: est.hilos, deTi: [prueba_, cierre].map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo })) }, logs: dir, log });
      igual(fs.readFileSync(log, "utf8").trim().split("\n").length, 3, "a los 5 min no repite línea");
      // el servidor no lo vuelve a meter: fuera-de-ti.json en DUENOS.publica
      const fsm = memFs({ "fuera-de-ti.json": fs.readFileSync(path.join(dir, "fuera-de-ti.json"), "utf8") });
      const a = { hilos: [{ ...prueba_ }, { ...cierre }, { ...bueno }], deTi: [prueba_, cierre, bueno].map((h) => ({ tipo: "hilo", hilo: h.ts })) };
      D.publica(a, { logs: dir, ahora: T0, lee: fsm.lee, escribe: fsm.escribe, vigila: () => ({}), despierta: () => {} });
      igual(a.deTi.map((d) => d.hilo), [bueno.ts], "no vuelve en la vuelta siguiente");
      const b = { hilos: [{ ...prueba_, estado: "humano", ult: { quien: "Humano", t: T0 + MIN } }], deTi: [{ tipo: "hilo", hilo: PRUEBA }] };
      D.publica(b, { logs: dir, ahora: T0 + 2 * MIN, lee: fsm.lee, escribe: fsm.escribe, vigila: () => ({}), despierta: () => {} });
      igual(b.deTi.length, 1, "si el hilo se mueve, vuelve a mirarse");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
};
function distintoDe(a, b, q) { if (a === b) throw new Error(`${q}: no debía ser ${JSON.stringify(b)}`); }
