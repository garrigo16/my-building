// ok-cubre-camino.js - v773 «UN OK CUBRE EL CAMINO» Humano da el OK al objetivo
// («ok, revoca los tokens de DocGen y para el job en PRODORG», luego «darle caña») y, horas después, Claude publica
// «[te toca: ¿Bloqueo yo las 6 apps de DocGen desde Setup en PRODORG, o lo haces tú?]».
// Ahora ese «te toca» no le llega: la oficina se lo devuelve a Claude («hazlo: el OK de Humano de las 12:20 cubre este paso»), con la
// oficina y nunca como Humano, con el enlace al OK; atender-slack.sh lo comprueba en Slack antes de abrir escrituras. Pasan (le llegan)
// lo que amplía el alcance o no tiene vuelta atrás. Datos inventados.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const S = require("../server.js");
const R = require("../../herramientas/regla-ok.js");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v773: un OK de Humano al objetivo cubre el camino: un «te toca» de método vuelve a la IA, no a Humano");
  const { m } = C;
  const L0 = (x = {}) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], desdeAqui: T("08:00"), ...x });
  const Rz = m("09:42:00", "Charla", "_Hilo: Persona1 · DocGen, restablecer credenciales_\nOrigen: Chat · Persona1 · CRM PRODORG\nHay que revocar los tokens de DocGen.");
  const J1 = m("12:20:00", "Humano", "@Claude ok, revoca los tokens de DocGen y para el job en PRODORG");
  const J2 = m("12:34:05", "Humano", "@Cursor @Claude @Coo darle caña ya lo hable con Persona2");
  const preg = (q) => m("17:02:53", "Claude", `DocGen PRODORG: job parado; la API no deja borrar los 45 tokens. Para revocarlos hay que bloquear las 6 apps de DocGen en Setup. [te toca: ${q}] [lo hace: Claude — bloquear las apps de DocGen con tu OK]`);
  const Q = "¿Bloqueo yo las 6 apps de DocGen desde Setup en PRODORG, o lo haces tú?";
  const ver = (msgs, hms = "17:05") => { setAhora(T(hms)); const a = S.analizar([{ ts: Rz.ts, msgs }], L0(), null, null, []); return { h: a.hilos[0], rel: a.relanzar.filter((r) => r.hilo === Rz.ts) }; };

  await prueba("17:02 «¿Bloqueo yo las 6 apps… o lo haces tú?» con el OK de las 12:20: NO es «Te toca»; vuelve a Claude", () => {
    const { h } = ver([Rz, J1, J2, preg(Q)]);
    igual([h.estado === "humano", h.caja === "toca", !!h.pideOk], [false, false, false], "te toca (motivo: " + h.motivo + ")");
    igual(h.okCamino && [h.okCamino.ia, h.okCamino.alcance], ["Claude", ["PROD"]], "okCamino");
    igual(/tu OK de las 12:20 cubre «¿Bloqueo yo las 6 apps/.test(h.motivo || ""), true, "motivo: " + h.motivo);
  });
  await prueba("se relanza a Claude UNA vez, con la oficina (nunca como Humano) y con el enlace al OK de las 12:20", () => {
    const { rel } = ver([Rz, J1, J2, preg(Q)]), r = rel.find((x) => x.ia === "Claude");
    igual(!!(r && r.oficina && r.okCamino && r.quien !== "Humano"), true, "relanzo: " + JSON.stringify(r && { oficina: r.oficina, okCamino: r.okCamino, quien: r.quien }));
    igual(/\(La oficina: hazlo\. El OK de Humano de las 12:20 \(https:\/\/[^)]*\/p\d{16}\) cubre este paso en PROD/.test((r && r.texto) || ""), true, "texto: " + (r && r.texto || "").slice(-260));
    const clave = r && r.clave; setAhora(T("17:06"));
    const otra = S.analizar([{ ts: Rz.ts, msgs: [Rz, J1, J2, preg(Q)] }], L0({ traspasos: [{ tipo: "RELANZO", t: T("17:05"), ia: "Claude", clave }] }), null, null, []).relanzar.filter((x) => x.clave === clave);
    igual(otra.length, 0, "no se relanza dos veces");
  });
  await prueba("pasan a Humano: lo que no tiene vuelta atrás o amplía el alcance, y lo que no tiene OK previo", () => {
    igual(ver([Rz, J1, J2, preg("¿Desinstalo yo el paquete DocGenPkg4 en PRODORG o lo haces tú?")]).h.caja, "toca", "desinstalar");
    igual(ver([Rz, J1, J2, preg("¿Lo hago yo en QA o lo haces tú?")]).h.caja, "toca", "otro entorno que su OK no nombra");
    igual(ver([Rz, J2, preg("¿Lo hago yo en PRODORG o lo haces tú?")]).h.caja, "toca", "sin OK con entorno (solo «darle caña»)");
    igual(ver([Rz, J1, J2, preg("¿OK a abrir la PR de los botones contra main?")]).h.caja, "toca", "no pregunta por el método");
  });
  await prueba("regla-ok.js: okCubreCamino es la regla (método sí; desinstalar, borrar, dinero, terceros, no)", () => {
    const oks = [{ t: T("12:20"), ts: J1.ts, texto: J1.texto }];
    igual(R.okCubreCamino({ pregunta: Q, oks }).cubre, true, "bloquear las apps");
    for (const q of ["¿Borro yo los registros de prueba en PRODORG o lo haces tú?", "¿Se lo envío a Marta yo o lo haces tú?", "¿Pago yo la licencia en PRODORG o tú?"])
      igual(R.okCubreCamino({ pregunta: q, oks }).cubre, false, q);
    igual(R.okCubreCamino({ pregunta: Q, oks: [...oks, { t: T("12:40"), texto: "no, espera" }] }).cubre, false, "un «no, espera» después anula el OK");
  });
  await prueba("atender-slack.sh: --camino comprueba en el hilo el OK enlazado (Humano, a mano, mismo entorno) y solo entonces abre escritura", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "okcamino-")), hilo = path.join(d, "hilo.json");
    const nota = `texto de la IA con QA y PROD\n\n(La oficina: hazlo. El OK de Humano de las 12:20 (https://x.slack.com/archives/C0PRU/p${J1.ts.replace(".", "")}) cubre este paso en PROD: no se le pregunta cómo ni quién.)`;
    const corre = (msgs) => { fs.writeFileSync(hilo, JSON.stringify(msgs)); return spawnSync("node", [path.join(HERR, "regla-ok.js"), "--camino"], { windowsHide: true, input: nota, encoding: "utf8",
      env: { ...process.env, OK_HILO_PRUEBA: hilo, OK_CANAL: "C0PRU", OK_HILO: Rz.ts, OK_TS: "9999999999.000000", OK_HUMANO: "UHUMANO" } }).stdout; };
    igual(corre([{ ts: J1.ts, user: "UHUMANO", text: J1.texto }]), `1|${J1.ts}|PROD`, "OK real de Humano");
    igual(/^0\|/.test(corre([{ ts: J1.ts, user: "UOTRO", text: J1.texto }])), true, "no lo escribió Humano");
    igual(/^0\|/.test(corre([{ ts: J1.ts, user: "UHUMANO", app_id: "A1", text: J1.texto }])), true, "con una app");
    fs.rmSync(d, { recursive: true, force: true });
    const base = { texto: nota, oficina: true, quien: "Coo", heredado: true, ref: J1.ts, alcanceHeredado: "PROD" };
    igual(R.decideEscritura({ ...base, okCamino: true }).ok, true, "comprobado: escribe en PROD");
    igual(R.decideEscritura(base).ok, false, "sin la marca del camino, como siempre: la oficina no abre escrituras");
    const sh = fs.readFileSync(path.join(HERR, "atender-slack.sh"), "utf8");
    igual([/leer ok_camino/.test(sh), /regla-ok\.js" --camino/.test(sh), /DEC=\$\(OK_CAMINO="\$OK_CAMINO"/.test(sh)], [true, true, true], "atender-slack.sh lo usa");
  });
};
