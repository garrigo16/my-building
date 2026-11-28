// cursor-canal-tema.js - v672 (26/11 22:23-22:29, tema «… · inventario de URLs de SF»; copia mínima ANONIMIZADA): Coo dijo «Cursor
// cruza la subida y te doy el resultado aquí en 3 líneas»; Claude subió y su nota del canal lanzó a Cursor (lanzar-cursor.sh →
// esperar-cursor.sh, log esperar-bc-<id>.log). Cursor trabajó de 22:27 a 22:29 y el Edificio no lo enseñaba en ningún tema: solo
// pintaba el Cursor lanzado desde Slack (cursor-slack-*.log, que lleva el hilo). Coo SÍ dio las 3 líneas en el hilo a las 22:29.
// Ahora la espera del canal dice de qué bloque es (sha) y Cursor sale trabajando en el tema de ese bloque mientras no acabe.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const S = require("../server.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v672: Cursor lanzado desde el canal git sale trabajando en su tema");
  const { m } = C;
  const R = m("09:33:00", "Charla", "_Hilo: Tomas · inventario de URLs de SF_\n🎯 Objetivo: opinar sobre crear y compartir un inventario de URLs de SF PROD con integración.");
  const hI = { ts: R.ts, msgs: [R,
    m("22:22:58", "Humano", "@Coo ok"),
    m("22:23:41", "Coo", "Recibido: Claude sube el inventario a su rama biblia/, sin PR.\n1. Encargo pasado por el canal git; Cursor cruza la subida y te doy el resultado aquí en 3 líneas.\n[lo hace: Claude — subir el inventario a su rama biblia/, sin PR]")] };
  // un tema cerrado con el mismo nombre de persona (en el real, la presentación de la integración de esa persona)
  const O = m("12:40:07", "Charla", "_Hilo: Tomas · presentación integración ERP_\n🎯 Objetivo: valorar si hace falta actualizar la presentación.");
  const hO = { ts: O.ts, msgs: [O, m("16:34:54", "Coo", "Coo: texto de las 7 diapositivas. [hecho]")] };
  const SUBIDO = "<!-- para: Cursor | cc: Coo | id: claude-inventario-subido | accion: cruce -->\n### Claude [INVENTARIO DATOS/TOMAS] — subido a biblia/, sin PR\n\n**Rama:** biblia/inventario-integracion (00aa11bb22).\n@cursor cruza la subida (2/3).";
  const git = [{ canal: "principal", todos: S.bloquesDeTexto(SUBIDO, () => T("22:26:46"), () => "bf05c3cd9e00112233") }];
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const tema = (a, h) => a.hilos.find((x) => x.ts === h.ts);
  const trabaja = (a, h) => (tema(a, h).enMarcha || []).includes("Cursor");

  // el log de la espera tal como lo escribe esperar-cursor.sh (v672), leído por leerLogs (copia en una carpeta aparte)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v672-"));
  const ag = "bc-0a1b2c3d-0000-4000-8000-000000000001";
  const leeEsperas = async (txt) => {
    fs.writeFileSync(path.join(dir, `esperar-${ag}.log`), txt);
    await S.precargaLogs(dir);
    try { return S.leerLogs().esperas.filter((e) => e.agente === ag); } finally { S.sueltaPrecarga(); }
  };
  let viva = null;
  await prueba("v672: leerLogs saca de esperar-bc-*.log el bloque que lanzó a Cursor (sha) y si ya acabó", async () => {
    const es = await leeEsperas(`canal principal agente ${ag} sha bf05c3cd9e\n`);
    igual(es.length, 1, "esperas"); igual([es[0].canal, es[0].sha, es[0].fin], ["principal", "bf05c3cd9e", ""], "canal, sha, fin");
    viva = es[0];
    const fin = await leeEsperas(`canal principal agente ${ag} sha bf05c3cd9e\nCLAUDE lanzado (principal 9a335b6cc6)\nestado final: FINISHED\n`);
    igual(fin[0].fin, "FINISHED", "fin");
  });
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}

  const conEspera = (e) => { const L = L0(); L.esperas = [{ agente: ag, mod: T("22:28:00"), ini: T("22:27:36"), canal: "principal", sha: "bf05c3cd9e", hilo: "", fin: "", ...e }]; return L; };
  await prueba("v672: a las 22:28 (Cursor cruzando, lanzado por la nota de Claude) sale «Cursor» trabajando en el tema del inventario", () => {
    setAhora(T("22:28:30"));
    const a = S.analizar([hI, hO], conEspera({}), null, null, git);
    igual(trabaja(a, hI), true, "enMarcha de «inventario»: " + JSON.stringify(tema(a, hI).enMarcha) + " · " + tema(a, hI).motivo);
  });
  await prueba("v672: …y no en el otro tema de la misma persona", () => {
    setAhora(T("22:28:30"));
    const a = S.analizar([hI, hO], conEspera({}), null, null, git);
    igual(trabaja(a, hO), false, "enMarcha de «presentación»");
  });
  await prueba("v672: con «estado final» en su log (22:29:40) ya no sale trabajando", () => {
    setAhora(T("22:30:00"));
    const a = S.analizar([hI, hO], conEspera({ fin: "FINISHED", mod: T("22:29:40") }), null, null, git);
    igual(trabaja(a, hI), false, "enMarcha tras acabar");
  });
  await prueba("v672: si el log trae el hilo (lo lanzó el Claude que atiende ese hilo), manda el hilo", () => {
    setAhora(T("22:28:30"));
    const a = S.analizar([hI, hO], conEspera({ sha: "ffffffffff", hilo: hI.ts }), null, null, git);
    igual(trabaja(a, hI), true, "enMarcha por hilo");
  });
  void viva;
};
