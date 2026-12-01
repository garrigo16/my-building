// temas-sin-dueno-aceptacion.js - v585b: los 4 temas que salían «Nada pendiente»
// con «Le toca a: —». Por analizar() de verdad y el invariante de DUENOS; textos inventados. Nada se lanza.
"use strict";
const S = require("../server.js"), D = S.DUENOS, canal = require("../../herramientas/canal-bloques.js");
const MIN = 60e3;

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v585b: los 4 casos de aceptación del pedido 21");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const bq = (id, de, c, rootTs) => `<!-- para: Claude, Cursor | id: ${id} -->\n### ${de} · 23/11 · ${id} · hilo Slack ${rootTs}\n\n${c}`;
  const mira = (msgs, hm, { L = {}, bloques = [], guardian = true, despertados = {} } = {}) => {
    const raw = bloques.map(([id, de, c, h]) => [bq(id, de, c, msgs[0].ts), h]), t = new Map(raw.map(([r, h]) => [canal.parse(r).clave, T(h)]));
    setAhora(T(hm));
    const git = raw.length ? [{ canal: "principal", todos: S.bloquesDeTexto(raw.map((x) => x[0]).join("\n\n---\n\n"), (x) => t.get(x.clave) || 0, () => "") }] : [];
    const a = S.analizar([{ ts: msgs[0].ts, msgs }], { ...L0(), ...L }, null, null, git), h = a.hilos[0], antes = { estado: h.estado, motivo: h.motivo };
    const lista = D.fijaDuenos(a, { ahora: T(hm), guardianActivo: guardian, despertados });
    return { a, h, lista, antes };
  };
  const conDueno = (h) => { igual(["humano", "cerrado", "otro", "ia"].includes(h.dueno && h.dueno.tipo), true, `tiene dueño (${JSON.stringify(h.dueno)})`); };

  const conector = (persona) => [m("11:40:00", "Claude", "*Hilo: Se ha actualizado el conector*"), m("11:45:00", "Claude", "He dejado la conexión lista; falta que lo mire el equipo."), persona];
  const pers = m("12:00:00", "U0PERSONA1", "Lo he probado y el flujo sigue dando error al enviar.");
  await prueba("v585b caso 1 «conector»: respuesta humana nueva = al guardián en 1 min (menos de 3 con su pasada), restringido y una vez", () => {
    const dentro = mira(conector(pers), "12:00:30");
    igual([dentro.h.dueno.tipo, dentro.lista.length], ["ia", 0], "en el primer minuto aún no se despierta");
    const x = mira(conector(pers), "12:01:01"); conDueno(x.h);
    igual([x.h.dueno.tipo, x.h.dueno.pendiente, x.lista.length], ["ia", true, 1], "pasado el minuto va al guardián, sin esperar a los 10");
    igual(x.lista[0].clave, D.claveDe(x.h), "con su clave: una entrada por respuesta");
    const y = mira(conector(pers), "12:11"); igual([y.h.dueno.pendiente, y.lista.length], [true, 1], "a los 11 min, igual");
    const k = D.claveDe(y.h), z = mira(conector(pers), "12:11", { despertados: { [k]: { fase: "lanzado", t: T("12:04") } } });
    igual([z.h.dueno.restringido, z.lista.length], [true, 0], "ya recogido: no se despierta dos veces");
    const w = mira(conector(pers), "12:11", { guardian: false }); igual([w.h.dueno.tipo, w.lista.length], ["humano", 0], "sin guardián, a Humano con la causa");
  });
  await prueba("v585b caso 1: una persona que llega por Gus ya es de Humano y no se despierta a nadie", () => {
    const x = mira(conector(m("12:00:00", "Gus", "📧 Gus: Nora ha contestado: lo he probado y sigue dando error.")), "12:04");
    igual([x.h.estado, x.h.dueno.tipo, x.lista.length], ["humano", "humano", 0], "le toca a Humano");
  });
  await prueba("v585b caso 1: una respuesta de una IA conserva el margen de 10 min", () => {
    const x = mira([m("11:40:00", "Claude", "*Hilo: Se ha actualizado el conector*"), m("12:00:00", "Coo", "Anotado, lo reviso.")], "12:04");
    igual([x.lista.length, !!x.h.dueno.pendiente], [0, false], "sin despertar");
  });
  await prueba("v585b: lo que espera a una persona con nombre no se toca, aunque pasen los minutos", () => {
    const x = mira([m("11:40:00", "Claude", "*Hilo: Se ha actualizado el conector*"), m("11:50:00", "Coo", "Le he preguntado.\n[espera: Iker — que confirme la prueba]")], "12:04");
    igual([x.h.estado, x.h.dueno.tipo, x.h.dueno.quien, x.lista.length], ["espera_otro", "otro", "Iker", 0], "sigue esperando a Iker");
  });

  await prueba("v585b caso 2 «UAT Full Copy»: canal parado 106 min: dueño claro, a Humano con la causa", () => {
    const msgs = [m("10:30:00", "Claude", "*Hilo: UAT Full Copy*"), m("10:35:00", "Humano", "@Coo mira esto"), m("10:40:00", "Coo", "Lo miro.\n[lo hace: Claude — revisar]")];
    const x = mira(msgs, "12:46", { bloques: [["U1", "Claude", "Revisado.", "10:58"], ["U2", "Cursor", "Conforme.", "11:00"]] }); conDueno(x.h);
    igual([x.h.dueno.tipo, x.h.caja, x.a.deTi.filter((d) => d.hilo === x.h.ts).length], ["humano", "toca", 1], "te toca, una vez"); casa(x.h.dueno.causa || x.h.motivo, /\S/, "con la causa");
  });

  // v801: un encargo abierto a una IA no es «Te toca» de Humano, aunque la IA diga que no le queda nada.
  // Antes (v585b caso 3) iba a Humano «revisar y cerrar»; ahora se escala al coordinador (⏫), nunca a Humano.
  await prueba("v801 (antes v585b caso 3) «Pasarela API · TCK-1404»: Claude dice que lo suyo está hecho: escalado al coordinador, no a Humano", () => {
    const msgs = [m("09:30:00", "Claude", "*Hilo: Pasarela API · TCK-1404*"), m("09:35:00", "Humano", "@Coo mira esto"), m("09:40:00", "Coo", "Lo miro.\n[lo hace: Claude — revisar]")];
    const x = mira(msgs, "12:00", { L: { traspasos: [{ tipo: "RELANZO", t: T("09:49"), ia: "Claude", clave: `slack:${msgs[0].ts}:${msgs[2].ts}` }], nadaHilo: { [msgs[0].ts]: T("09:55") } } }); conDueno(x.h);
    igual([x.h.dueno.tipo === "humano", x.h.caja === "toca", !!x.h.escalado, x.a.deTi.filter((d) => d.hilo === x.h.ts).length], [false, false, true, 0], `no le toca a Humano (dueño ${JSON.stringify(x.h.dueno)}, caja ${x.h.caja})`);
    casa(x.h.motivo, /⏫.*escalado al coordinador/i, "dice que está escalado al coordinador");
  });

  const sap = () => [m("12:00:00", "Claude", "*Hilo: SAP y Mulesoft · credenciales*"), m("12:01:00", "Humano", "@Coo mira esto"), m("12:02:00", "Coo", "Lo miro.\n[lo hace: Claude — revisar]")];
  const bSap = [["S1", "Claude", "He comprobado las credenciales.", "12:05"]];
  await prueba("v585b caso 4 «SAP y Mulesoft»: Claude en el canal hace poco y SIN proceso: no es «trabajando», tiene dueño", () => {
    const x = mira(sap(), "12:09", { bloques: bSap }); conDueno(x.h);
    igual(x.h.caja === "trabajando", false, `sin proceso no sale trabajando (caja ${x.h.caja}, dueño ${JSON.stringify(x.h.dueno)})`);
    const y = mira(sap(), "12:20", { bloques: bSap }); conDueno(y.h);
    igual([y.h.caja === "trabajando", y.h.dueno.pendiente, y.lista.length], [false, true, 1], "pasado el margen, al guardián");
  });
  await prueba("v585b caso 4: con proceso vivo sí es «trabajando»", () => {
    const msgs = sap(), x = mira(msgs, "12:09", { bloques: bSap, L: { arrancando: { [msgs[0].ts]: { Claude: { ini: T("12:08:30"), fin: 0, rc: 0, lanzador: true } } } } });
    igual([x.h.dueno.tipo, x.h.dueno.senal, x.h.dueno.quien, x.lista.length], ["ia", true, "Claude", 0], "Claude con señal");
  });
};
