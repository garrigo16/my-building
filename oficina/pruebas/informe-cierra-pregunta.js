// informe-cierra-pregunta.js - v806: una IA pregunta «[te toca: ¿OK a que Claude rebase BDXN-417 sobre QA…?]» y luego Claude, SIN
// etiqueta, informa «BDXN-417 alineada con el fix de Marta (#4321). 1. Rebasada sobre QA… 2. PR a QA actualizada…». Seguía en «Te toca» de
// Humano. El informe posterior de la IA que preguntó o de la que lo iba a hacer, que da por hecho lo preguntado (mismo ticket), lo pasa a
// «Esperando» (⏳ … lo da por hecho).
// Controles: la pregunta sigue viva si el informe espera el OK, habla de otro ticket, está «listo para» (falta un paso), pregunta otra
// cosa, o lo informa una IA que ni preguntó ni lo iba a hacer. Por analizar() de verdad; textos inventados.
"use strict";
const S = require("../server.js"), J = require("../../herramientas/jerga.js");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v806: el informe de la IA que da por hecho lo preguntado saca la pregunta vieja de «Te toca»");
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  const DIA = 86400e3;
  const corre = (titulo, lineas, ahora, origen) => {
    const r = mt(lineas[0][0] - 60e3, origen ? "Charla" : "Coo", `_Hilo: ${titulo}_\n🎯 Objetivo: ${titulo}${origen ? `\n📥 Origen: ${origen}` : ""}`);
    setAhora(ahora || T("08:30:00") + DIA); S.setJira({});   // sin los comentarios de Jira de esta máquina
    const a = S.analizar([{ ts: r.ts, msgs: [r, ...lineas.map(([t, q, x]) => mt(t, q, x))] }], L0(), null, null, []);
    const h = a.hilos[0];
    return { h, enTeToca: h.estado === "humano" || !!h.pideOk || (a.deTi || []).some((d) => d.hilo === h.ts), que: `${h.estado} · ${h.motivo}` };
  };
  const TIT = "Marta · BDXN-417 puede pisar su fix de la PR #4321";
  const PREG = [
    [T("17:07:59") - DIA, "Humano", "@Claude sigue con este tema: te habías quedado parado."],
    [T("08:28:03"), "Claude", "*¿Doy el OK a rebasar BDXN-417 sobre QA (en QA) con la exención de la línea A y abrir su PR a QA?*\n1. Comprobado en git hoy: la exención de #4321 es por línea A, NO limita a España.\n2. Mi propuesta: rebase con la misma exención que ya tiene QA.\n[te toca: ¿OK a que Claude rebase BDXN-417 sobre QA con la exención de la línea A y abra la PR a QA?] [lo hace: Claude — rebase y PR a QA tras el OK]"],
    [T("08:29:33"), "Cursor", "*Cursor (vía API):*\n*No hace falta escribir a Marta por la sociedad: la sociedad de España es *0100*; con eso ya se puede adaptar BDXN-417.*\n1. En QA: la #4321 exime *toda* la línea A al ganar; Marta pide solo España → exención *LA + 0100*.\n2. BDXN-417 rebasada sobre QA: mantener sus validaciones y saltar pagador/perfil/master solo en LA+0100.\n[te toca: ¿OK a que Claude rebalance BDXN-417 sobre QA con exención LA+0100 y alinee la #4321 al mismo criterio?]"]];
  const ORIGEN = "Chat · Marta Persona1";
  const conInforme = (quien, texto) => corre(TIT, [...PREG, [T("17:35:19"), quien, texto]], null, ORIGEN);

  await prueba("BDXN-417: Claude 17:35 sin etiqueta «BDXN-417 alineada… Rebasada… PR a QA actualizada» → fuera de «Te toca», «Esperando»", () => {
    const { h, enTeToca, que } = conInforme("Claude", "*BDXN-417 alineada con el fix de Marta (#4321).*\n1. Rebasada sobre QA abc1234567 (commit def7654321). Contra QA solo cambian sus 4 ficheros: controller, helper, test y la regla EstadoOferta.\n2. PR a QA actualizada, sin aprobar: <https://git.example.com/repo/pull-requests/1234>\n3. Criterio: la misma exención por línea A que la #4321, con un test que lo cubre. LA+0100 queda descartado porque cambiaría la regla que ya está aprobada. La #4321 no se toca.");
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "pausa", "en «Esperando» (" + que + ")");
    casa(h.motivo, /^⏳ ✔ Claude lo da por hecho \(17:35\): ciérralo tú si está/, "dice que Claude lo da por hecho");
    igual(J.jerga(h.motivo), [], "sin jerga");
  });

  await prueba("Control: el informe espera el OK («Sin tocar nada hasta tu OK») → sigue en «Te toca»", () => {
    const { enTeToca, que } = conInforme("Claude", "*BDXN-417 preparada en local con la exención de la línea A.*\n1. Rebasada en mi copia, sin subir.\n2. Sin tocar nada hasta tu OK.");
    igual(enTeToca, true, "en «Te toca» (" + que + ")");
  });

  await prueba("Control: el informe es de otro ticket (PRJB-99, no BDXN-417) → sigue en «Te toca»", () => {
    const { enTeToca, que } = conInforme("Claude", "*PRJB-99 rebasada sobre QA.*\n1. PR a QA actualizada, sin aprobar.\n2. Solo cambian sus 2 ficheros.");
    igual(enTeToca, true, "en «Te toca» (" + que + ")");
  });

  await prueba("Control: «listo para…» («Listo para desinstalar… son 2 clics») → sigue en «Te toca»", () => {
    const { enTeToca, que } = corre("PaqueteViejo · desinstalar el paquete en QA", [
      [T("09:00:00"), "Coo", "PaqueteViejo sigue instalado en QA. [te toca: ¿OK a que Claude desinstale el paquete de PaqueteViejo en QA?]"],
      [T("12:00:00"), "Claude", "*Paquete de PaqueteViejo listo para desinstalar en QA.*\n1. Quitadas las dependencias del paquete.\n2. Para desinstalar el paquete son 2 clics desde Paquetes instalados."]]);
    igual(enTeToca, true, "en «Te toca» (" + que + ")");
  });

  await prueba("Control: el informe pregunta otra cosa («¿Abro también la PR a PROD?») → sigue en «Te toca»", () => {
    const { enTeToca, que } = conInforme("Claude", "*BDXN-417 rebasada sobre QA.*\n1. PR a QA actualizada, sin aprobar.\n2. ¿Abro también la PR de BDXN-417 a PROD?");
    igual(enTeToca, true, "en «Te toca» (" + que + ")");
  });

  await prueba("Control: lo informa una IA que ni preguntó ni lo iba a hacer (Grok) → sigue en «Te toca»", () => {
    const { enTeToca, que } = conInforme("Grok", "*BDXN-417 rebasada sobre QA.*\n1. PR a QA actualizada, sin aprobar.\n2. Misma exención por línea A que la #4321.");
    igual(enTeToca, true, "en «Te toca» (" + que + ")");
  });

  await prueba("Control: Humano escribe después del informe → el informe ya no da por hecho nada (le toca contestar a Claude)", () => {
    const { h, que } = corre(TIT, [...PREG,
      [T("17:35:19"), "Claude", "*BDXN-417 alineada con el fix de Marta (#4321).*\n1. Rebasada sobre QA.\n2. PR a QA actualizada, sin aprobar."],
      [T("18:00:00"), "Humano", "@Claude y lo de LA+0100 al final cómo queda?"]], null, ORIGEN);
    igual(/lo da por hecho/.test(h.motivo || ""), false, "sin «lo da por hecho» (" + que + ")");
  });
};
