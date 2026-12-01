// caja-unica.js - v804 (caja única): una sola decisión de la caja de cada hilo; de ella salen caja, «Te toca», botones
// y la sala. Prueba de cierre: herramientas/auditor-cajas.js a 0. Una foto de PROD (inventada) daba 8 contradicciones:
//   4 «📨 Va junto con…» (Lu/Lucía) con botones sí/no y la caja «esperando»; Marta (lo lleva un coordinador, «trabajando») con botones;
//   2 cerrados «✔ Lo diste por resuelto tú» con botones; BDXN-417 «No te toca: b) encargo abierto a Claude» con «¿OK a Claude para
//   seguir?», opciones y botones. Credenciales (Claude parado, escalado) ya salía bien y Certificados (aparcado de noche) es de Humano.
// Casos: (1) por analizar() de verdad; (2) la foto; (3) el auditor de «Te toca» saca un tema y la caja le sigue; (4) lo de Humano se queda.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const S = require("../server.js");
const AUDC = require("../../herramientas/auditor-cajas.js");
const CAJA = () => require("../caja-hilo.js");   // (sin v804 no existe: el rojo)

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v804: caja única (auditor de cajas a 0)");
  const mal = (a) => AUDC.audita(a).map((x) => `${x.regla}) ${x.titulo}: ${x.causa}`);
  const SN = (de, si) => ({ tipo: "si-no", botones: [{ primario: true, etiqueta: si, texto: `@${de} ok` }, { primario: false, etiqueta: "Espera", texto: `@${de} no, espera`, no: true }], libre: { etiqueta: "Contestar con mis palabras", texto: `@${de} ` } });

  // (1) analizar(): Lu/Lucía en 4 hilos → una entrada «Lucía: 4 temas»; los otros 3 «📨 Va junto con…» sin botones
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const AHORA = T("08:30:00"), H = 3600e3;
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  let n = 0;
  const sol = (titulo, persona, horas) => { const t = AHORA - horas * H + (n++) * 1000;
    const r = mt(t - 2 * H, "Coo", `*Hilo: ${titulo}*\n📥 Origen: Chat · ${persona}\n🎯 Objetivo: lo que pidió`);
    return { ts: r.ts, msgs: [r, mt(t - H, "Coo", "Lo mira Claude."), mt(t, "Claude", "Claude: hecho y comprobado. [hecho: hecho y comprobado]")] }; };
  const okA = (titulo, persona, horas) => { const t = AHORA - horas * H + (n++) * 1000;
    const r = mt(t - H, "Coo", `*Hilo: ${titulo}*\n🎯 Objetivo: contestar a ${persona}`);
    return { ts: r.ts, msgs: [r, mt(t, "Coo", `Borrador para ${persona}: «Hola ${persona}, ya lo tienes.» [te toca: ¿OK a enviar esto a ${persona}?]`)] }; };
  await prueba("v804 (1) Lu/Lucía por analizar(): los 3 «Va junto con…» sin botones ni pregunta; auditor de cajas a 0", () => {
    setAhora(AHORA);
    const a = S.analizar([okA("Lu · estado de los tickets en Jira", "Lu", 15), okA("Lu · accesos para Persona1 (QA, DEV y Bitbucket)", "Lu", 15),
      okA("Lucía · Accesos de Persona1 (Bitbucket)", "Lucía", 15), sol("Lucía · Accesos de Persona1 (Bitbucket)", "Lucía", 21)], L0(), null, null, []);
    igual(a.deTi.filter((d) => /^Lu/.test(d.titulo)).length, 1, "una entrada en «Te toca»");
    const junto = a.hilos.filter((h) => /Va junto con/.test(h.motivo || ""));
    igual(junto.length, 3, "3 van junto con el primero");
    igual(junto.map((h) => [!!h.botones, !!h.pideOk, (h.opciones || []).length]), [[false, false, 0], [false, false, 0], [false, false, 0]], "sin botones ni pregunta");
    igual(mal(a), [], "el auditor de cajas no ve contradicciones");
  });

  // (2) la foto de PROD (fuera de horario: «Te toca» 0, Certificados aparcado hasta las 8:30)
  const foto = () => {
    const junto = "📨 Va junto con «PRJB-1001 · [CORE] - flujo de prueba bloqueado po» en «Te toca» (Lucia: 5 temas (¿OK a contestarle?))";
    const va = (ts, titulo, quien) => ({ ts, titulo, caja: "esperando", cajaPor: junto, estado: "pausa", motivo: junto, pideOk: null, opciones: [], botones: SN(quien, "Sí, envíalo"), enMarcha: [], ult: { quien, t: 1796145604495 } });
    const resuelto = (ts, titulo) => ({ ts, titulo, caja: "cerrado", cajaPor: "✔ Lo diste por resuelto tú", estado: "cerrado", motivo: "✔ Lo diste por resuelto tú", pideOk: null, opciones: [], botones: SN("Coo", "Sí"), enMarcha: [], ult: { quien: "Coo", t: 1796052409473 } });
    const cert = { ts: "1796116264.085219", titulo: "Persona1 · Certificados caducan en enero", caja: "esperando", cajaPor: "depende de ti", estado: "pausa",
      motivo: "🌙 Fuera de tu horario: te lo enseño mañana 8:30", pideOk: { pregunta: "¿envío tal cual?", de: "Coo" }, opciones: ["Sí", "No"], botones: SN("Coo", "Sí, envíalo"), teToca: "¿envío tal cual?",
      enMarcha: [], ult: { quien: "Coo", t: 1796142766954 }, aparcado: { hasta: "08:30", abreTxt: "mañana 8:30", estado: "humano", caja: "toca", motivo: "🙋 ¿envío tal cual?" } };
    const esc = "⏫ Claude parado en «Persona2 · Herramienta X, restablecer credenciales»: la guardia le bloquea el comando · escalado al coordinador (coord-salesforce) 22:29";
    return { deTi: [], horarioLaboral: { fuera: true, cola: [{ tipo: "hilo", hilo: cert.ts, titulo: cert.titulo }] }, hilos: [
      va("1795689187.757999", "Lu · estado de los tickets en Jira", "Claude"), va("1796040317.999189", "Lu · accesos para Persona1 (QA, DEV y Bitbucket)", "Claude"),
      va("1796057165.817959", "Lucía · Accesos de Persona1 (Bitbucket)", "Claude"), va("1796057144.300819", "Lucía · Accesos de Persona1 (Bitbucket)", "Coo"),
      { ts: "1795089925.430209", titulo: "Marta · Presupuestos (Quote) que no se pueden ganar", caja: "trabajando", cajaPor: "lo lleva coord-salesforce", estado: "pausa", delegado: { quien: "coord-salesforce" },
        motivo: "⚙️ Lo lleva coord-salesforce: no te toca a ti desde aquí", pideOk: null, opciones: [], botones: SN("Claude", "Sí"), enMarcha: [], ult: { quien: "Claude", t: 1796111504732 } },
      resuelto("1796060719.515949", "Cierre de coordinación del día. Qué falló y qué cambia desde mañana"), resuelto("1796025761.737389", "Persona2 · correo sobre MFA (caducan el 11)"),
      { ts: "1796049473.310469", titulo: "Persona2 · BDXN-417 puede pisar su fix de la PR #5123", caja: "esperando", cajaPor: "No te toca: b) encargo abierto a Claude", estado: "espera_ia",
        motivo: "No te toca: b) encargo abierto a Claude", pideOk: { pregunta: "La #5123 ya está en QA. ¿OK a Claude para seguir?", de: "Claude" }, opciones: ["OK, adelante", "No, espera"],
        botones: SN("Claude", "Sí, que Claude siga"), teToca: "La #5123 ya está en QA. ¿OK a Claude para seguir?", enMarcha: [], ult: { quien: "Claude", t: 1796042467632 } },
      { ts: "1796028128.994569", titulo: "Persona2 · Herramienta X, restablecer credenciales", caja: "esperando", cajaPor: esc, estado: "pausa", motivo: esc, pideOk: null, opciones: [], botones: null, enMarcha: [],
        atascado: { ia: "Claude", desde: 1796141916959, n: 1, parado: true, porque: "la guardia le bloquea el comando", escalado: 1796160572939 }, ult: { quien: "Claude", t: 1796141916959 } },
      cert] };
  };
  await prueba("v804 (2) foto de PROD: 8 contradicciones → 0; BDXN-417 guarda su pregunta aparte; Certificados (de noche) conserva sus botones", () => {
    const a = foto();
    igual(mal(a).length, 8, "antes: las 8 de PROD");
    CAJA().aplica(a);
    igual(mal(a), [], "después: 0");
    const de = (re) => a.hilos.find((h) => re.test(h.titulo));
    igual([de(/BDXN-417/).caja, de(/BDXN-417/).estado, !!de(/BDXN-417/).botones], ["esperando", "espera_ia", false], "BDXN-417 espera a Claude, sin botones");
    casa(String((de(/BDXN-417/).decisionFuera || {}).pideOk && de(/BDXN-417/).decisionFuera.pideOk.pregunta), /OK a Claude para seguir/, "la pregunta se guarda aparte");
    igual([de(/Marta/).caja, de(/Cierre de coordinación/).caja, de(/Herramienta X/).caja], ["trabajando", "cerrado", "esperando"], "las cajas que ya estaban bien no cambian");
    casa(de(/Herramienta X/).cajaPor, /^⏫ .*escalado al coordinador/, "Herramienta X sigue escalado al coordinador");
    igual([!!de(/Certificados/).botones, de(/Certificados/).teToca], [true, "¿envío tal cual?"], "lo aparcado fuera de horario sigue siendo de Humano a las 8:30");
    const copia = JSON.stringify(a); CAJA().aplica(a); igual(JSON.stringify(a) === copia, true, "aplicarla otra vez no cambia nada");
  });

  // (3) el auditor de «Te toca» (cada 5 min) saca un tema de «Te toca»: la caja le sigue (antes se quedaba «toca» fuera de «Te toca»)
  await prueba("v804 (3) el auditor de «Te toca» saca una prueba: deja de ser «toca», sin botones; auditor de cajas a 0", () => {
    const pr = { ts: "1796100000.000001", titulo: "PRUEBA-relevo automático B · parte 3", estado: "humano", caja: "toca", cajaPor: "depende de ti", motivo: "🙋 ¿OK?",
      pideOk: { pregunta: "¿OK?", de: "Coo" }, opciones: ["Sí", "No"], botones: SN("Coo", "Sí"), teToca: "¿OK?", ult: { quien: "Coo", t: 1796100000000 },
      msgs: [{ ts: "1796100000.000001", t: 1796100000000, quien: "Coo", texto: "Hilo: PRUEBA-relevo automático B · parte 3\n[te toca: ¿OK?]" }] };
    const est = { hilos: [pr], deTi: [{ tipo: "hilo", hilo: pr.ts, titulo: pr.titulo, texto: "¿OK?" }] };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v804-"));
    S.auditaToca({ est, logs: dir, log: path.join(dir, "auditor-toca.log") });
    igual(est.deTi.length, 0, "fuera de «Te toca»");
    igual([pr.caja === "toca", pr.estado === "humano", !!pr.botones], [false, false, false], `caja «${pr.caja}», estado «${pr.estado}»`);
    igual(mal(est), [], "el auditor de cajas no ve contradicciones");
  });

  // (4) lo que sí es de Humano se queda con sus botones; una IA parada en «Te toca» sale (nunca botones a Humano)
  await prueba("v804 (4) lo de Humano sigue en «Te toca» con botones; la IA parada sale de «Te toca» sin botones", () => {
    const tuyo = { ts: "1796200000.000001", titulo: "Persona1 · Certificados caducan en enero", estado: "humano", caja: "toca", cajaPor: "🙋 ¿envío tal cual?",
      pideOk: { pregunta: "¿envío tal cual?", de: "Coo" }, opciones: ["Sí", "No"], botones: SN("Coo", "Sí, envíalo"), teToca: "¿envío tal cual?", ult: { quien: "Coo", t: 1796200000000 } };
    const parado = { ts: "1796200000.000002", titulo: "Persona2 · Herramienta X, restablecer credenciales", estado: "humano", caja: "toca", cajaPor: "depende de ti", opciones: ["A", "B"],
      botones: SN("Claude", "Sigue"), teToca: "Elegir: (A) @Claude sigue con este tema", atascado: { ia: "Claude", desde: 1796200000000, escalado: 1796200060000 }, ult: { quien: "Claude", t: 1796200000000 } };
    const a = { hilos: [tuyo, parado], deTi: [tuyo, parado].map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo })) };
    CAJA().aplica(a);
    igual(a.deTi.map((d) => d.hilo), [tuyo.ts], "solo lo de Humano en «Te toca»");
    igual([tuyo.caja, !!tuyo.botones, tuyo.teToca], ["toca", true, "¿envío tal cual?"], "con sus botones");
    igual([parado.caja, parado.estado, !!parado.botones, (parado.opciones || []).length], ["esperando", "espera_ia", false, 0], "la IA parada espera, sin botones");
    casa(parado.cajaPor, /escalado al coordinador \d\d:\d\d/, "escalado al coordinador");
    igual(mal(a), [], "auditor de cajas a 0");
  });
};
