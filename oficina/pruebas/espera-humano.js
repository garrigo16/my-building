// espera-humano.js - v586, pedido 19. Coo dejó dos veces «la aprobación… caducó… [espera: Humano — enviar…]»: la
// oficina lo leía como una espera a un tercero, lo pasaba solo a coord-salesforce y no salía en «Te toca». Textos inventados.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, distinto, C, T, setAhora }) => {
  console.log("v586: lo que espera a Humano le toca a él; aprobación de Grok caducada; aviso a tiempo");
  const { m } = C;
  const SI = { no: {}, apagado: false };
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], sfAuto: SI, ...x });
  const raiz = () => m("09:10:00", "Coo", "_Hilo: sandboxdev · arreglar el retropase ABC-99_\nsandboxdev · arreglar el retropase ABC-99.");
  const ver = (hms, msgs, x) => { const r = raiz(); setAhora(T(hms)); const a = S.analizar([{ ts: r.ts, msgs: [r, ...msgs] }], L0(x), null, null, []); return { a, h: a.hilos[0], ts: r.ts }; };
  const enDeTi = ({ a, ts }) => a.deTi.filter((d) => d.hilo === ts).length;

  const BORR = m("11:50:00", "Coo", "_Te dejo el recordatorio._\n💬 Para Nora por Teams:\nHola Nora, ¿puedes mirar el retropase hoy?\n[te toca: ¿OK a mandárselo a Nora?]");
  const OK1 = m("11:59:56", "Humano", "@Coo respuesta: okey me parece bien", { menc: ["Coo"] });
  const CAD1 = m("12:31:30", "Coo", "Coo: la aprobación del envío caducó sin respuesta. No lo reintento.\n[espera: Humano — enviar a Nora el recordatorio del retropase]");
  const OK2 = m("12:36:16", "Humano", "@Coo mandaselo", { menc: ["Coo"] });
  const CAD2 = m("13:07:34", "Coo", "Coo: la aprobación del envío ha vuelto a caducar sin respuesta en la app de Grok Bot. No lo reintento.\n[espera: Humano — enviar a Nora el recordatorio del retropase]");
  const HILO = [BORR, OK1, CAD1, OK2, CAD2];
  const SIN_CAD = m("13:07:34", "Coo", "Coo: necesito que elijas la fecha del retropase.\n[espera: Humano — elegir la fecha]");

  await prueba("v585 A: «[espera: Humano — …]» es «te toca»: caja toca, en deTi y sin pasarlo a coord-salesforce", () => {
    const v = ver("13:10", [OK1, SIN_CAD]);
    igual([v.h.caja, v.h.estado, enDeTi(v), v.h.sf && v.h.sf.modo, !!v.h.delegado], ["toca", "humano", 1, "decide", false], "caja, estado, deTi, modo y delegado");
    casa(v.h.motivo, /elegir la fecha/, "motivo");
  });
  await prueba("v585 A: una espera a otra persona sigue igual (esperando y se pasa sola)", () => {
    const v = ver("13:10", [OK1, m("13:07:34", "Coo", "Coo: preguntado.\n[espera: Nora — que confirme la fecha]")]);
    igual([v.h.caja, v.h.sf && v.h.sf.modo, enDeTi(v)], ["esperando", "auto", 0], "caja, modo y deTi");
  });
  await prueba("v585 A: si Humano contesta después, vuelve a la IA y deja de ser suyo", () => {
    const v = ver("13:10", [OK1, SIN_CAD, m("13:09:00", "Humano", "@Coo el jueves", { menc: ["Coo"] })]);
    distinto(v.h.caja, "toca", "caja"); igual(enDeTi(v), 0, "deTi");
  });
  await prueba("v585 A: respeta pausa, resuelto, quitado y lo delegado a mano", () => {
    const k = ver("13:10", [OK1, SIN_CAD]).h; const clave = k.tema || k.titulo, t = T("13:09");
    const p = ver("13:10", [OK1, SIN_CAD], { apuntes: { pausas: { [clave]: { t, hasta: T("18:00") } } } });
    igual([p.h.caja, enDeTi(p), p.h.sf.modo], ["pausa", 0, "pausa"], "pausa");
    const r = ver("13:10", [OK1, SIN_CAD], { apuntes: { cerrados: { [clave]: t } } }); igual([r.h.caja, enDeTi(r)], ["cerrado", 0], "resuelto");
    const q = ver("13:10", [OK1, SIN_CAD], { apuntes: { quitados: { [clave]: t } } }); igual([q.h.sf, !!q.h.delegado], [undefined, false], "quitado: no se delega (lo tapa la página, como siempre)");
    const d = ver("13:10", [OK1, SIN_CAD], { delegados: { [k.ts]: { quien: "coord-salesforce", nota: "a mano" } } });
    igual([d.h.sf.modo, enDeTi(d)], ["manual", 0], "a mano");
  });

  await prueba("v585 B: el hilo del 23/11: la aprobación caducada sale en «Te toca» con las dos salidas y sin «Ya lo aprobé»", () => {
    const v = ver("13:10", HILO);
    igual([v.h.caja, enDeTi(v), v.h.sf.modo, v.h.permisoGrok, v.h.pideOk, v.h.opciones], ["toca", 1, "decide", false, null, []], "caja, deTi, modo, sin botones de aprobar");
    igual(v.h.grokCaducada.ia, "Coo", "quién"); casa(v.h.motivo, /caducó/i, "motivo");
    casa(v.h.ult.texto, /repet.*app de Grok Bot.*a mano/i, "las dos salidas");
  });
  await prueba("v585 B: un «enviado» o el [hecho] posterior de esa IA lo cierra; un [hecho] de otra IA no", () => {
    igual(ver("13:20", [...HILO, m("13:15:00", "Coo", "Coo: Enviado a Nora por Teams.")]).h.grokCaducada, undefined, "enviado");
    igual(ver("13:20", [...HILO, m("13:15:00", "Coo", "Coo: listo.\n[hecho]")]).h.grokCaducada, undefined, "[hecho] de Coo");
    igual(ver("13:20", [...HILO, m("13:15:00", "Claude", "Lo mío, listo.\n[hecho]")]).h.grokCaducada.ia, "Coo", "[hecho] de Claude");
  });
  await prueba("v585 B: no salta con otras caducidades ni con frases en futuro", () => {
    for (const t of ["Coo: la aprobación del presupuesto caducó en marzo.\n[hecho]", "Coo: la sesión de Grok ha caducado, vuelvo a entrar.\n[hecho]", "Coo: si no la apruebas, la aprobación del envío caducará.\n[te toca: ¿lo apruebas?]", "Coo: la aprobación del envío no ha caducado.\n[hecho]"])
      igual(ver("13:10", [OK1, m("13:07:00", "Coo", t)]).h.grokCaducada, undefined, t);
  });
  await prueba("v585 B: si la IA vuelve a pedir permiso después de caducar, manda la petición nueva", () => {
    const h = ver("13:20", [...HILO, m("13:15:00", "Coo", "Coo: 🔐 te pido permiso en Grok otra vez para enviarlo.")]).h;
    igual([h.permisoGrok, h.grokCaducada], [true, undefined], "permiso nuevo");
  });

  await prueba("v585 C: tras un OK de envío a Coo y sin respuesta: aviso con su hora límite, sin tocar caja ni despertar por ello", () => {
    const v = ver("12:40", [BORR, OK1, CAD1, OK2]);
    igual(v.h.avisoGrok, { ia: "Coo", t: T("12:36:16"), hasta: T("12:36:16") + 30 * 60e3 }, "aviso");
    const sin = ver("12:00:30", [BORR, OK1]);
    igual(sin.h.avisoGrok.ia, "Coo", "también el «okey» a un borrador para una persona");
  });
  await prueba("v585 C: desaparece al contestar Coo y pasados los 30 min", () => {
    igual(ver("13:08", [BORR, OK1, CAD1, OK2, CAD2]).h.avisoGrok, undefined, "contestó");
    igual(ver("13:07", [BORR, OK1, CAD1, OK2]).h.avisoGrok, undefined, "pasados 30 min");
  });
  await prueba("v585 C: no salta con OK que no son de envío a una persona", () => {
    const val = m("11:50:00", "Coo", "Coo: ¿lanzo el validate?\n[te toca: ¿OK a mandar el paquete a QA?]");
    igual(ver("12:00", [val, m("11:59:00", "Humano", "@Coo ok", { menc: ["Coo"] })]).h.avisoGrok, undefined, "paquete a QA");
    igual(ver("12:00", [BORR, m("11:59:00", "Humano", "@Claude ok", { menc: ["Claude"] })]).h.avisoGrok, undefined, "OK a otra IA");
    igual(ver("12:00", [BORR, m("11:59:00", "Humano", "@Coo no se lo mandes todavía", { menc: ["Coo"] })]).h.avisoGrok, undefined, "negativa");
    igual(ver("12:00", [BORR, m("11:59:00", "Humano", "@Coo ¿se lo mandaste?", { menc: ["Coo"] })]).h.avisoGrok, undefined, "pregunta");
    igual(ver("12:00", [m("11:59:00", "Humano", "@Coo mándaselo a Cursor", { menc: ["Coo"] })]).h.avisoGrok, undefined, "a otra IA");
  });
};
