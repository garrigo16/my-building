// te-toca-persona.js - v797b (#25 y #26), tras v797 parte 1 (#24).
// #25: «¿Le contesto a X?» solo si X es una persona de verdad: no a «canal git» («📥 Origen: Otro · canal git») ni a «Roadmap CRM»
//      («📥 Origen: Oficina · Humano»). Sin persona, el [hecho] cierra como antes de v778.
// #26: un escalado no tapa un OK pendiente de Humano para contestar a una persona («¿OK a enviar esto a Pablo?», «¿envío a Pedro este
//      texto tal cual por Charla?», «¿Le contesto a Ana Ruiz Gómez?»): antes salían de «Te toca» con «⏫ La comprobación de Cursor no ha
//      llegado…». Ahora se ven los dos: el OK en «Te toca» y el escalado (h.escalado y «⏫ …» en el motivo). Los OK técnicos, como v774.
//      Y el grupo de #24 («Marta: 2 temas») no se queda sin entrada si su primer hilo tiene la comprobación vencida.
"use strict";
const S = require("../server.js"), D = S.DUENOS;

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v797b: «¿Le contesto a…?» solo a personas (#25); el escalado no tapa el OK a una persona (#26)");
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const AHORA = T("08:30:00"), H = 3600e3, MIN = 60e3;
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  let n = 0;
  // tema con su primer mensaje (título y origen reales), cerrado con [hecho] de Claude hace `horas`
  const hecho = (titulo, origen, horas) => { const t = AHORA - horas * H + (n++) * 1000;
    const r = mt(t - 2 * H, "Coo", `*Hilo: ${titulo}*\n${origen ? origen + "\n" : ""}🎯 Objetivo: lo que se pidió`);
    return { ts: r.ts, msgs: [r, mt(t - H, "Coo", "Lo mira Claude."), mt(t, "Claude", "Claude: hecho y comprobado. [hecho: hecho y comprobado]")] }; };
  const corre = (lista) => { setAhora(AHORA); return S.analizar(lista, L0(), null, null, []); };

  await prueba("v797b #25: «Origen: Otro · canal git» y Roadmap («Origen: Oficina · Humano») → sin «¿Le contesto a…?»: el [hecho] cierra", () => {
    const a = corre([hecho("PRJX · subidas a PROD más cortas y con tests nocturnos", "📥 Origen: Otro · canal git", 20),
      hecho("Roadmap CRM · evaluación con Persona1", "📥 Origen: Oficina · Humano", 23),
      hecho("Roadmap CRM · evaluación con Persona1", "", 22)]);
    for (const h of a.hilos) {
      igual([h.estado, (h.pideOk || {}).pregunta || ""], ["cerrado", ""], `«${h.titulo.slice(0, 30)}» cierra (${h.motivo})`);
    }
    igual(a.deTi.length, 0, "nada en «Te toca» (" + a.deTi.map((d) => d.teToca || d.texto).join(" | ") + ")");
  });

  await prueba("v797b #25: las personas de verdad siguen con «¿Le contesto a…?» (Origen con persona, «Nombre Apellido · …», Marta)", () => {
    const a = corre([hecho("Laura Gómez Ruiz · permiso «Use Any API Auth» para el usuario de integración", "", 20),
      hecho("OTRA URGENCIA CRITICA WHATS APP", "📥 Origen: Chat · Marta", 21), hecho("Algo de Elena", "📥 Origen: Humano (chat del jefe) · Elena", 22)]);
    const pregs = a.hilos.map((h) => (h.pideOk || (h.colaSol || {}).pideOk || {}).pregunta || "(" + h.estado + ": " + h.motivo + ")").sort();
    igual(pregs, ["¿Le contesto a Elena?", "¿Le contesto a Laura Gómez Ruiz?", "¿Le contesto a Marta?"], "las tres preguntan");
  });

  // #26: el OK a una persona con la comprobación de Cursor vencida. Como en el uso real (dueño Humano, no un encargo abierto a
  // Cursor) y como ok-tras-comprobar.js: la oficina puso la línea de conjunta «Cursor está en ello, respuesta conjunta hacia las HH:MM
  // [lo hace: Coo — juntar]», Cursor no trajo su parte y Coo pidió el OK con [te toca].
  const hhmm = (t) => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Europe/Madrid", hour12: false }).slice(0, 5);
  const linea = (t) => ({ ...mt(t, "Humano", `🤖 Oficina: Cursor está en ello, respuesta conjunta hacia las ${hhmm(t + 20 * MIN)} [lo hace: Coo — juntar la respuesta]`), ofi: true });
  const okPersona = (titulo, pregunta, horas, ts) => { const t = AHORA - horas * H;
    const ms = [mt(t - 30 * MIN, "Coo", `*Hilo: ${titulo}*\n🎯 Objetivo: contestarle`), linea(t - 25 * MIN),
      mt(t, "Coo", `Borrador: «Hola, ya lo tienes.» [te toca: ${pregunta}]`)];
    const u = ms[ms.length - 1];
    return { ts: ts || ms[0].ts, titulo, estado: "humano", espera: [], motivo: "Coo pide OK", msgs: ms.map((x) => ({ ...x, t: +x.ts * 1000 })), git: [],
      ult: { quien: u.quien, t: +u.ts * 1000, texto: u.texto }, desde: +u.ts * 1000, pideOk: { pregunta, t: +u.ts * 1000 } };
  };
  const ctx = () => ({ ahora: AHORA, guardianActivo: true, despertados: {}, humanoActivo: true });
  const fija = (hs) => { setAhora(AHORA); const a = { hilos: hs, deTi: hs.map((h) => ({ tipo: "hilo", hilo: h.ts, titulo: h.titulo, pideOk: h.pideOk, opciones: [{ l: "a", t: "OK" }] })) };
    D.fijaDuenos(a, ctx()); return a; };

  await prueba("v797b #26: Pablo, Luis y Elena, Pedro y Ana con la comprobación de Cursor vencida → siguen en «Te toca» y escalados", () => {
    const hs = [okPersona("PRJB-1483 · flow «Checkbox de productos»", "¿OK a enviar esto a Pablo?", 18),
      okPersona("Luis · ofertas ganadas sin pedido en PROD (PRJX-101)", "¿OK a enviar esto a Luis y Elena?", 15),
      okPersona("Pedro Ruiz · espacio de integración", "¿envío a Pedro este texto tal cual por Charla?", 14),
      okPersona("Ana · renombrar y refrescar UAT", "¿Le contesto a Ana Ruiz Gómez?", 19)];
    const a = fija(hs);
    igual(a.deTi.length, 4, "los 4 OK en «Te toca» (fuera: " + hs.filter((h) => !a.deTi.some((x) => x.hilo === h.ts)).map((h) => h.motivo).join(" | ") + ")");
    for (const h of hs) {
      igual([h.estado, !!h.escalado, /⏫ La comprobación de Cursor no ha llegado/.test(h.motivo || "")], ["humano", true, true], `«${h.titulo.slice(0, 25)}»: OK y escalado a la vez (${h.motivo})`);
    }
    igual(a.deTi.every((x) => x.opciones.length && x.pideOk), true, "con su OK y sus botones");
  });

  await prueba("v797b #26: un OK técnico con la comprobación vencida sigue como v774 (fuera de «Te toca», escalado)", () => {
    const h = okPersona("BDXN-417 · criterio Shop y rebase", "¿OK al criterio Shop y al rebase?", 18), a = fija([h]);
    igual([a.deTi.length, h.estado, !!h.escalado], [0, "espera_ia", true], "como v774: " + h.motivo);
  });

  await prueba("v797b #26 + #24: «Marta: 2 temas» con la comprobación vencida en su primer hilo → el grupo sigue con su entrada en «Te toca»", () => {
    const t1 = AHORA - 15 * H, t2 = AHORA - 14 * H;
    const r1 = mt(t1 - H, "Coo", "*Hilo: Marta · estado de los tickets en Jira*\n🎯 Objetivo: contestar a Marta"), r2 = mt(t2 - H, "Coo", "*Hilo: Marta · accesos para Persona2*\n🎯 Objetivo: contestar a Marta");
    const lista = [{ ts: r1.ts, msgs: [r1, linea(t1 - 50 * MIN), mt(t1, "Coo", "Borrador para Marta: «Hola Marta, ya lo tienes.» [te toca: ¿OK a enviar esto a Marta?]")] },
      { ts: r2.ts, msgs: [r2, mt(t2, "Coo", "Borrador para Marta: «Hola Marta, ya está.» [te toca: ¿OK a enviar esto a Marta?]")] }];
    const a = corre(lista);
    const rep = a.deTi.find((d) => /^Marta/.test(d.titulo));
    casa((rep || {}).teToca || "", /^Marta: 2 temas/, "tras analizar(): una entrada «Marta: 2 temas»");
    D.fijaDuenos(a, ctx());
    const noe = a.deTi.filter((d) => /^Marta/.test(d.titulo));
    igual(noe.length, 1, "tras fijaDuenos: el grupo sigue con una entrada (" + a.hilos.map((h) => h.estado + ": " + h.motivo).join(" | ") + ")");
    casa((noe[0] || {}).teToca || "", /^Marta: 2 temas/, "con los 2 temas");
  });
};
