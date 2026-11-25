// temas-sin-dueno.js - v585 (pedido 21, 23/11 13:08: «UAT Full Copy» y «Jose Corchón · Error de flujo…» salían «Nada pendiente» con
// «Le toca a: —»). Por analizar() de verdad y el invariante de DUENOS (server.js); textos inventados. Nada se lanza: el guardián va con Claude falso.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync, execFileSync } = require("child_process");
const S = require("../server.js"), D = S.DUENOS, canal = require("../../herramientas/canal-bloques.js");
const HERR = path.join(__dirname, "..", "..", "herramientas"), MIN = 60e3;

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v585: ningún tema abierto sin dueño (pedido 21)");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const fn = (n) => { const i = html.indexOf(`function ${n}(`); let j = html.indexOf("{", i), d = 0; for (; j < html.length; j++) { if (html[j] === "{") d++; else if (html[j] === "}" && --d === 0) break; } return html.slice(i, j + 1); };
  const estDe = new Function(html.match(/const EST=\{[^\n]*\};/)[0] + "\n" + fn("estDe") + "\nreturn estDe;")();
  const caso = (titulo, hm, L = {}) => {
    const R = m("12:00:00", "Claude", `*Hilo: ${titulo}*`), J = m("12:01:00", "Humano", "@Coo mira esto"), K = m("12:05:00", "Coo", "Lo miro.\n[lo hace: Claude — revisar]");
    const b = (id, de, c) => `<!-- para: Claude, Cursor | id: ${id} -->\n### ${de} · 23/11 · ${id} · hilo Slack ${R.ts}\n\n${c}`;
    const bs = [[b("A1", "Claude", "Revisado."), "12:52"], [b("A2", "Cursor", "Conforme."), "12:54"], [b("A3", "Coo", "Acuse, sin más."), "12:55"]];
    const t = new Map(bs.map(([r, h]) => [canal.parse(r).clave, T(h)]));
    setAhora(T(hm));
    return S.analizar([{ ts: R.ts, msgs: [R, J, K] }], { ...L0(), ...L }, null, null, [{ canal: "principal", todos: S.bloquesDeTexto(bs.map((x) => x[0]).join("\n\n---\n\n"), (x) => t.get(x.clave) || 0, () => "") }]);
  };
  const ctx = (hm, o = {}) => ({ ahora: T(hm), guardianActivo: false, despertados: {}, ...o });

  for (const titulo of ["UAT Full Copy", "Jose Corchón · Error de flujo de prueba"]) {
    await prueba(`v585: «${titulo}» movido en el canal y sin nadie: nunca «Nada pendiente»; pasado el margen y sin guardián, te toca con la causa`, () => {
      const a = caso(titulo, "13:08"), h = a.hilos[0]; igual(h.estado, "pausa", "el estado no se reescribe"); const mot = h.motivo;
      D.fijaDuenos(a, ctx("13:08"));
      igual([h.estado, h.motivo, h.dueno.tipo, h.caja], ["pausa", mot, "humano", "toca"], "dueño Humano"); casa(h.dueno.causa, /guardián no está activo/, "con la causa");
      igual(estDe(h), "Te toca revisarlo", "etiqueta"); igual(a.deTi.filter((d) => d.hilo === h.ts).length, 1, "una vez en «Te toca»");
    });
  }
  await prueba("v585: dentro de los 10 min, «<IA> acaba de contestar» y sin despertar; con guardián y pasado el margen, se le apunta una vez", () => {
    const a = caso("UAT Full Copy", "13:00"), h = a.hilos[0], l = D.fijaDuenos(a, ctx("13:00", { guardianActivo: true }));
    igual([h.dueno.transitorio, estDe(h), l.length], [true, "Coo acaba de contestar", 0], "en el margen");
    const b = caso("UAT Full Copy", "13:08"), l2 = D.fijaDuenos(b, ctx("13:08", { guardianActivo: true }));
    igual([b.hilos[0].dueno.tipo, b.hilos[0].dueno.pendiente, l2.length, b.deTi.length], ["ia", true, 1, 0], "para el guardián, fuera de «Te toca»");
  });
  await prueba("v585: la entrada ya hecha no se repite: en marcha, con su paso o sin resultado pasa a Humano con la causa", () => {
    const k = (a) => D.claveDe(a.hilos[0]);
    let a = caso("UAT Full Copy", "13:08"); let l = D.fijaDuenos(a, ctx("13:08", { guardianActivo: true, despertados: { [k(a)]: { fase: "lanzado", t: T("13:07") } } }));
    igual([a.hilos[0].dueno.restringido, a.hilos[0].caja, l.length], [true, "trabajando", 0], "en marcha");
    a = caso("UAT Full Copy", "13:08"); l = D.fijaDuenos(a, ctx("13:08", { guardianActivo: true, despertados: { [k(a)]: { fase: "paso", t: T("13:07"), ruta: "x/siguiente-paso.md" } } }));
    igual([a.hilos[0].dueno.tipo, l.length], ["humano", 0], "con paso"); casa(a.hilos[0].dueno.causa, /siguiente-paso/, "la ruta");
    a = caso("UAT Full Copy", "13:08"); l = D.fijaDuenos(a, ctx("13:08", { guardianActivo: true, despertados: { [k(a)]: { fase: "sin-paso", t: T("13:07"), causa: "no arrancó" } } }));
    igual([a.hilos[0].dueno.tipo, l.length], ["humano", 0], "sin resultado"); casa(a.hilos[0].dueno.causa, /no arrancó/, "la causa");
  });
  await prueba("v585: fuera de horario no se despierta a nadie ni se presenta como urgente", () => {
    const a = caso("UAT Full Copy", "13:08"), h = a.hilos[0], noche = new Date(T("13:08")); noche.setHours(22, 0, 0, 0);
    const l = D.fijaDuenos(a, { ahora: noche.getTime(), guardianActivo: true, despertados: {} });
    igual([h.dueno.tipo, h.dueno.noUrgente, l.length, a.deTi.length, h.caja], ["otro", true, 0, 0, "esperando"], "espera a la revisión");
  });
  await prueba("v585: se respetan resuelto, quitado, pausa y delegado; el delegado no nombra al coordinador (v579c) ni entra en «Te toca»", () => {
    const base = { ts: "1.1", estado: "pausa", caja: "esperando", espera: [], enMarcha: [], ult: { t: T("12:00"), quien: "Coo" }, desde: T("12:00") };
    const v = (o) => D.duenoDe({ ...base, ...o }, ctx("13:08", { guardianActivo: true }));
    igual([v({ marcaHumano: "resuelto" }).tipo, v({ marcaHumano: "quitado" }).tipo, v({ marcaHumano: "pausa" }).quien], ["cerrado", "cerrado", "tu pausa"], "marcas de Humano");
    const a = { hilos: [{ ...base, delegado: { quien: "coord-salesforce", nota: "x" }, caja: "trabajando" }], deTi: [] }, l = D.fijaDuenos(a, ctx("13:08"));
    igual([a.hilos[0].dueno.quien, a.hilos[0].caja, a.deTi.length, l.length], ["Delegado", "trabajando", 0, 0], "delegado");
    igual(JSON.stringify(a.hilos[0].dueno).includes("coord-"), false, "sin el nombre del coordinador");
  });
  await prueba("v585: una IA sin señal que la oficina no está despertando va al guardián; si la está despertando, no se duplica", () => {
    const base = { ts: "2.2", estado: "parado", caja: "trabajando", espera: ["Coo"], enMarcha: [], ult: { t: T("12:00"), quien: "Humano" }, desde: T("12:00") };
    igual(D.duenoDe({ ...base, despertando: true }, ctx("13:08", { guardianActivo: true })).enCurso, true, "ya despertándola");
    const a = { hilos: [{ ...base, ult: { t: T("12:55"), quien: "Humano" } }], deTi: [] }, l = D.fijaDuenos(a, ctx("13:08", { guardianActivo: true }));
    igual([l.length, a.hilos[0].caja], [1, "esperando"], "sin señal: no es «trabajando»");
  });
  await prueba("v585: la página ya no tiene la etiqueta «Nada pendiente» de un tema; la lista general «Sin nada pendiente» sigue", () => {
    igual(/return "Nada pendiente"/.test(fn("estDe")), false, "estDe"); casa(html, /Sin nada pendiente/, "lista general");
  });

};
