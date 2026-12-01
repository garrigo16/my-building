// latidos-trabajando.js - v681/v683: cualquier Claude marca «trabajo en el tema X» con herramientas/trabajando.js; con un latido de
// menos de 60 min la sala sale en «Trabajando» con quién y qué; sin latido en 60 min, o con --fin, vuelve sola a lo que diga el hilo.
// v683: los latidos ya no van por Slack (fichero local + rama «latidos» del repo) y un latido NUNCA crea un tema visible; el hilo
// viejo «:anatomical_heart: Latidos de las IAs» tampoco sale. Datos inventados.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const S = require("../server.js");
const TR = require("../../herramientas/trabajando.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v681/v683: latidos de trabajo (herramientas/trabajando.js) → «Trabajando» en la sala del tema, sin tema propio");
  const { m } = C;
  const L0 = (latidos = []) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], delegados: {}, latidos });
  const R = m("09:00:00", "Humano", "*Hilo: Proyecto Uno · integración de ejemplo*\n🎯 Objetivo: análisis del plan B");
  const tema = { ts: R.ts, msgs: [R] };
  const lat = (hm, que, fin) => ({ hilo: R.ts, quien: "Claude (casa)", que: fin ? "" : que, fin: !!fin, t: T(hm) });
  const ver = (hilos, latidos, hora = "10:40") => { setAhora(T(hora)); return S.analizar(hilos, L0(latidos), null, null, []); };
  const de = (a) => a.hilos.find((h) => h.ts === R.ts);

  await prueba("v681: sin latido, el tema recién abierto no sale en «Trabajando» (como antes)", () => {
    igual(de(ver([tema], [])).caja === "trabajando", false, "caja");
  });

  await prueba("v683: con un latido de hace 5 min, «Trabajando» con quién y qué, sin despertar a nadie ni «Te toca»", () => {
    const a = ver([tema], [lat("10:35", "análisis del plan B, entrega 10:00")]), h = de(a);
    igual([h.caja, h.estado, h.despertar.length, h.pideOk], ["trabajando", "pausa", 0, null], "caja, estado, despertar y pregunta");
    casa(h.motivo, /^⚙️ Claude \(casa\) trabajando: análisis del plan B, entrega 10:00 \(latido 10:35\)/, "motivo");
    casa(h.cajaPor, /Claude \(casa\)/, "cajaPor dice quién");
    igual(a.deTi.filter((d) => d.hilo === R.ts).length, 0, "ni tarjeta en «Te toca»");
  });

  await prueba("v683: un latido NO crea ningún tema visible: mismos temas, nada nuevo en «Te toca», con o sin latidos", () => {
    const sin = ver([tema], []), con = ver([tema], [lat("10:35", "x"), { hilo: "1795000099.000001", quien: "Claude", que: "tema que no existe", fin: false, t: T("10:36") }]);
    igual(con.hilos.map((h) => h.ts), sin.hilos.map((h) => h.ts), "la lista de temas no cambia");
    igual(con.deTi.length, sin.deTi.length, "«Te toca» igual");
    igual(con.hilos.some((h) => h.ts === "1795000099.000001"), false, "un latido de un tema que no existe no lo crea");
  });

  await prueba("v683: el hilo viejo de Slack («:anatomical_heart: Latidos de las IAs») no es un tema", () => {
    const RL = m("08:00:00", "Claude", ":anatomical_heart: Latidos de las IAs (no contestar: los escribe herramientas/trabajando.js)");
    const viejo = { ts: RL.ts, msgs: [RL, m("09:46:00", "Claude", `:anatomical_heart: ${R.ts} | Claude | x`)] };
    const a = ver([tema, viejo], []);
    igual(a.hilos.some((h) => h.ts === RL.ts), false, "fuera de la lista");
    igual(a.deTi.some((d) => d.hilo === RL.ts), false, "ni en «Te toca»");
    igual(TR.esHiloLatidos(RL.ts, RL.texto, ""), true, "reconocido por su título con :anatomical_heart:");
  });

  await prueba("v682b: el reparto de dueños (DUENOS.fijaDuenos) no devuelve a «Esperando» una sala con latido vivo", () => {
    const a = ver([tema], [lat("10:35", "análisis del plan B")]);
    S.DUENOS.fijaDuenos(a, { ahora: T("10:40"), guardianActivo: true, despertados: {}, humanoActivo: true });
    igual(de(a).caja, "trabajando", "caja tras fijaDuenos");
  });

  await prueba("v681: el latido caduca solo: con más de 60 min, la sala vuelve a lo que diga el hilo", () => {
    igual(de(ver([tema], [lat("09:30", "análisis")])).caja === "trabajando", false, "caducado a las 10:40");
  });

  await prueba("v681: --fin deja de marcarla en el acto (el FIN más nuevo manda)", () => {
    igual(de(ver([tema], [lat("10:30", "análisis"), lat("10:38", "", true)])).caja === "trabajando", false, "tras FIN");
  });

  await prueba("v681: si después del latido una IA pregunta a la persona, gana la pregunta («Te toca»)", () => {
    const P = m("10:39:00", "Claude", "Análisis listo. [te toca: ¿lo presento así?]");
    igual(de(ver([{ ts: R.ts, msgs: [R, P] }], [lat("10:35", "análisis")])).caja, "toca", "caja");
  });

  await prueba("v683: apunta(): uno por tema y quién, el último manda y lo de más de 60 min se va", () => {
    let l = TR.apunta([], { hilo: "1795000001.000001", quien: "A", que: "uno", t: T("10:00") });
    l = TR.apunta(l, { hilo: "1795000001.000001", quien: "A", que: "dos", t: T("10:20") });
    l = TR.apunta(l, { hilo: "1795000002.000002", quien: "B", que: "otro", t: T("10:21") });
    igual(l.map((x) => [x.hilo, x.que]), [["1795000001.000001", "dos"], ["1795000002.000002", "otro"]], "lista");
    l = TR.apunta(l, { hilo: "1795000003.000003", quien: "C", que: "tarde", t: T("11:30") });
    igual(l.map((x) => x.quien), ["C"], "lo viejo fuera");
    igual(TR.vivosDe(l, T("11:31"))["1795000003.000003"].que, "tarde", "vivo");
  });

  await prueba("v683: subeRama/leeRama con un repo de pruebas: cada equipo conserva su fichero y lee el del otro", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "latidos-")), { execFileSync } = require("child_process");
    const g = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    try {
      const bare = path.join(d, "remoto.git"); execFileSync("git", ["init", "-q", "--bare", bare], { windowsHide: true });
      const casa_ = path.join(d, "casa"), otro = path.join(d, "otro");
      for (const x of [casa_, otro]) { execFileSync("git", ["init", "-q", x], { windowsHide: true }); g(x, "remote", "add", "origin", bare); g(x, "config", "user.email", "p@ejemplo.invalid"); g(x, "config", "user.name", "Prueba"); }
      igual(TR.subeRama([{ hilo: "1795000001.000001", quien: "Claude (casa)", que: "a", t: 1 }], "casa", { repo: casa_ }).ok, true, "sube casa");
      igual(TR.subeRama([{ hilo: "1795000002.000002", quien: "Claude (otro equipo)", que: "b", t: 2 }], "otro", { repo: otro }).ok, true, "sube el otro equipo");
      igual(TR.leeRama("otro", { repo: otro }).map((x) => x.que), ["a"], "el otro equipo lee lo de casa");
      igual(TR.leeRama("casa", { repo: casa_ }).map((x) => x.que), ["b"], "casa lee lo del otro equipo (y lo suyo sigue en la rama)");
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  await prueba("v681: trabajando.js elige el tema por ts o por un trozo único del título", () => {
    const hs = [{ ts: "1795000001.000001", titulo: "Pruebas del ejemplo", estado: "toca" }, { ts: "1795000002.000002", titulo: "Proyecto Dos · subidas", estado: "toca" },
      { ts: "1795000003.000003", titulo: "Proyecto Dos viejo", estado: "cerrado" }];
    igual(TR.eligeTema("1795000002.000002", hs), { ts: "1795000002.000002" }, "por ts");
    igual(TR.eligeTema("pruebas", hs), { ts: "1795000001.000001", titulo: "Pruebas del ejemplo" }, "por título");
    igual(TR.eligeTema("proyecto dos", hs).ts, "1795000002.000002", "los cerrados no cuentan");
    casa(TR.eligeTema("o", hs).error, /varios/, "ambiguo");
    casa(TR.eligeTema("nada", hs).error, /ningún/, "sin tema");
  });
};
