// cuentas-ia.js - v580 (23/11, Humano: «arregla lo de que la oficina diga Cursor terminó; activa a Grok, que va aparte de la cuota
// de Cursor; usa mi Cursor personal, que ese sí tiene cuota»). Tres cosas:
//   1. con el interruptor puesto lo hace Claude: la oficina dice «Claude (por Cursor) terminó», no «Cursor terminó»;
//   2. Grok y Coo (Grok Bot, cuenta de curro) ya no dependen de cursor-apagado: tienen herramientas/grok-apagado;
//   3. un equipo con CURSOR_API_KEY_PERSONAL usa Cursor con esa cuenta aunque cursor-apagado exista (cursor-cuenta.sh).
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const S = require("../server.js");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v580: quién lo hace de verdad, Grok aparte y Cursor con la cuenta personal");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });

  await prueba("v580: lo que Claude hace por Cursor sale «Claude (por Cursor)»: trabaja como Claude y termina como Claude", () => {
    const R = m("08:53:00", "Humano", "*Hilo: Biblia semana 47*"), J = m("08:53:10", "Humano", "@Coo @Claude @Cursor Cruzadlo entre los tres");
    const h = { ts: R.ts, msgs: [R, J] }, ini = T("08:53:40");
    const ver = (hms, act, msgs = h.msgs) => { setAhora(T(hms)); return S.analizar([{ ts: R.ts, msgs }], { ...L0(), arrancando: { [R.ts]: act } }, null, null, []).hilos[0]; };
    let x = ver("08:54:00", { Cursor: { ini, fin: 0, lanzador: true, hace: "Claude" } });
    igual(x.trabajan.map((t) => [t.ia, t.arrancando]), [["Claude", true]], "arrancando: Claude, no Cursor");
    x = ver("08:59:30", { Cursor: { ini, fin: T("08:59:00"), rc: 0, lanzador: true, hace: "Claude" } }, [R, J, m("08:59:00", "Claude", "Coinciden.\n[hecho]")]);
    igual(x.terminaron, [{ ia: "Claude", por: "Cursor", fin: T("08:59:00"), rc: 0 }], "terminó: Claude por Cursor");
    x = ver("08:59:30", { Cursor: { ini, fin: T("08:59:00"), rc: 0, lanzador: true } });
    igual(x.terminaron, [{ ia: "Cursor", fin: T("08:59:00"), rc: 0 }], "sin interruptor (Cursor de verdad), como antes");
    x = ver("08:54:00", { Coo: { ini, fin: T("08:53:41"), rc: 0, lanzador: false, hace: "Claude" } });
    igual([x.avisados.length, x.terminaron.length], [0, 0], "aviso a Coo desviado a Claude: no sale «Coo avisado · contestará en el hilo»");
  });

  await prueba("v580: marcaArranque apunta quién lo hace con el interruptor de ese momento", () => {
    const T0 = fs.mkdtempSync(path.join(os.tmpdir(), "cuentas-ia-")), fc = path.join(T0, "cursor-apagado"), fg = path.join(T0, "grok-apagado");
    const e0 = process.env.OFICINA_CURSOR_APAGADO, g0 = process.env.OFICINA_GROK_APAGADO;
    process.env.OFICINA_CURSOR_APAGADO = fc; process.env.OFICINA_GROK_APAGADO = fg;
    try {
      const hilo = "1795420000.000001";
      fs.writeFileSync(fc, "x");
      S.marcaArranque(hilo, "Cursor"); S.marcaArranque(hilo, "Coo", Date.now(), false); S.marcaArranque(hilo, "Claude");
      const a = S.verArrancando()[hilo];
      igual([a.Cursor.hace, a.Coo.hace, a.Claude.hace], ["Claude", undefined, undefined], "Cursor apagado: lo hace Claude; Coo (Grok encendido) y Claude, ellos mismos");
      fs.writeFileSync(fg, "x");
      S.marcaArranque(hilo, "Coo", Date.now(), false);
      igual(S.verArrancando()[hilo].Coo.hace, "Claude", "con grok-apagado, lo de Coo también");
      S.marcaFin(hilo, "Cursor", 0);
      igual(S.verArrancando()[hilo].Cursor.hace, "Claude", "el fin conserva quién lo hizo");
      delete S.verArrancando()[hilo];
    } finally {
      if (e0 === undefined) delete process.env.OFICINA_CURSOR_APAGADO; else process.env.OFICINA_CURSOR_APAGADO = e0;
      if (g0 === undefined) delete process.env.OFICINA_GROK_APAGADO; else process.env.OFICINA_GROK_APAGADO = g0;
      fs.rmSync(T0, { recursive: true, force: true });
    }
  });

  await prueba("v580: con la clave personal en este equipo, el interruptor no cuenta y la oficina lee Cursor con esa clave", async () => {
    const T0 = fs.mkdtempSync(path.join(os.tmpdir(), "cuentas-ia-of-")), fc = path.join(T0, "cursor-apagado");
    const e0 = process.env.OFICINA_CURSOR_APAGADO, fetch0 = global.fetch, auth = [];
    process.env.OFICINA_CURSOR_APAGADO = fc;
    global.fetch = async (u, o) => { auth.push(((o || {}).headers || {}).Authorization || ""); return { status: 200, ok: true, headers: {}, json: async () => ({ items: [] }) }; };
    try {
      fs.writeFileSync(fc, "x");
      igual([S.cursorApagado({}), S.cursorApagado({ CURSOR_API_KEY_PERSONAL: "personal-de-mentira" })], [true, false], "Team apagado; personal, encendido");
      await S.leerCursor({ cfg: { CURSOR_API_KEY: "team-de-mentira" } });
      igual(auth.length, 0, "sin clave personal, con el fichero, no se llama");
      await S.leerCursor({ cfg: { CURSOR_API_KEY: "team-de-mentira", CURSOR_API_KEY_PERSONAL: "personal-de-mentira" } });
      igual(auth, ["Basic " + Buffer.from("personal-de-mentira:").toString("base64")], "con clave personal: se lee, con ESA clave");
    } finally {
      global.fetch = fetch0;
      if (e0 === undefined) delete process.env.OFICINA_CURSOR_APAGADO; else process.env.OFICINA_CURSOR_APAGADO = e0;
      fs.rmSync(T0, { recursive: true, force: true });
    }
  });

  await prueba("v580: cursor-cuenta.sh: la clave personal manda y quita el desvío; sin ella, desvío como en v573", () => {
    const T0 = fs.mkdtempSync(path.join(os.tmpdir(), "cuentas-ia-sh-")), H = path.join(T0, "h"), home = path.join(T0, "home");
    fs.mkdirSync(H); fs.mkdirSync(path.join(home, ".config"), { recursive: true });
    fs.copyFileSync(path.join(HERR, "cursor-cuenta.sh"), path.join(H, "cursor-cuenta.sh"));
    fs.writeFileSync(path.join(H, "cursor-apagado"), "x");
    const sl = (p) => p.replace(/\\/g, "/"), env = { ...process.env, HOME: home, USERPROFILE: home, CANAL_PRUEBAS: "1", CURSOR_APAGADO_PRUEBA: "1" };
    delete env.CURSOR_API_KEY; delete env.CURSOR_API_KEY_PERSONAL;
    const corre = () => cp.spawnSync(process.env.CANAL_BASH || "bash", ["-c", `. '${sl(path.join(H, "cursor-cuenta.sh"))}'; CURSOR_API_KEY=team; if cursor_desviado '${sl(H)}'; then echo DESVIO; else echo "VA $CURSOR_API_KEY"; fi`], { windowsHide: true, env, encoding: "utf8", timeout: 20000 }).stdout.trim();
    try {
      fs.writeFileSync(path.join(home, ".config", "canal-slack.env"), "CURSOR_API_KEY=team\r\n");
      igual(corre(), "DESVIO", "solo Team y el interruptor: pasa a Claude");
      fs.writeFileSync(path.join(home, ".config", "canal-slack.env"), "CURSOR_API_KEY=team\r\nCURSOR_API_KEY_PERSONAL=\"personal\"\r\n");
      igual(corre(), "VA personal", "con la personal (comillas y CRLF del Bloc de notas): va con ella");
      fs.unlinkSync(path.join(H, "cursor-apagado"));
      fs.writeFileSync(path.join(home, ".config", "canal-slack.env"), "CURSOR_API_KEY=team\n");
      igual(corre(), "VA team", "sin interruptor ni personal: la de siempre");
    } finally { fs.rmSync(T0, { recursive: true, force: true }); }
  });
};
