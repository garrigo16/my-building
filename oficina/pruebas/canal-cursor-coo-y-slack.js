// canal-cursor-coo-y-slack.js - v582: en «Entre IAs hoy» salían como esperas de más de 30 min dos que ya no lo eran:
//   1. «Claude espera a Cursor · CL-043»: lo contestó «Coo -676 · Cursor/Coo» (en el segundo canal el cruce de Cursor lo firma así);
//   2. «Cursor espera a Claude · 10:55 · Respuesta a Coo «URGENTE»»: Claude contestó al de las 11:13 del MISMO hilo de Slack.
// La del otro hilo de Slack (sin respuesta) sigue pendiente. Bloques inventados.
"use strict";
const C = require("../../herramientas/canal-bloques.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v582: «Cursor/Coo» contesta por Cursor; un bloque de Slack superado por otro del mismo hilo");
  const blq = (cab, tit, cuerpo = "") => `<!-- ${cab} -->\n### ${tit}\n${cuerpo}\n`;
  await prueba("v582: lo que Claude pide a Cursor lo contesta un bloque de Coo firmado «Cursor/Coo»", () => {
    const L = C.leerLista([
      blq("para: Cursor, Coo | responde-a: DA-CU-043 | id: CL-043 | accion: informacion | estado: lo hace: Cursor — cruzar las dos propuestas", "CL-043 · Claude · 23/11 · [QA] Lectura de DA-CU-043: cruzar"),
      blq("para: Claude | responde-a: CL-043, DA-CU-043 | id: Coo -676 | accion: cruce | estado: hecho", "Coo -676 · Cursor/Coo · 23/11 · [QA] Cruce CL-043: test #1001", "Coincidimos.")]);
    igual([L[1].de, L[1].tambien, L[0].faltan], ["Coo", ["Cursor"], []], "contestado por Cursor/Coo");
    const M = C.leerLista([
      blq("para: Cursor | id: CL-050 | estado: lo hace: Cursor — cruzar", "CL-050 · Claude · 23/11 · [QA] Algo"),
      blq("para: Claude | responde-a: CL-050 | id: Coo -680 | estado: hecho", "Coo -680 · Coo · 23/11 · [QA] Acuse CL-050"),
      blq("para: Claude | id: Coo -681 | estado: hecho", "Coo -681 · Cursor/Coordinador · 23/11 · [QA] Otra cosa CL-050")]);
    igual([M[1].tambien, M[2].tambien, M[0].faltan], [[], [], ["Cursor"]], "Coo a secas (o el viejo «Cursor/Coordinador») no cuenta por Cursor");
  });
  await prueba("v582: un «[SLACK→CANAL]» queda superado por otro posterior del mismo autor y el mismo hilo de Slack; otro hilo, no", () => {
    const H1 = "https://x.slack.com/archives/CCANAL00001/p1795427460506759", H2 = "https://x.slack.com/archives/CCANAL00001/p1794936315351049";
    const cur = (id, hms, que, hilo) => blq(`para: Claude | id: ${id} | estado: lo hace: Claude — cruzar`, `Cursor · 23/11 · ${hms} · [SLACK→CANAL] ${que}`, `Hilo de Slack: ${hilo}\n\nTexto.`);
    const L = C.leerLista([cur("Cursor-slack-a", "10:55", "Respuesta a Coo · «URGENTE»", H1), cur("Cursor-slack-b", "11:02", "Detalle técnico de su respuesta a Humano · «Pasarela API · TCK-1404 (asignada a ti)»", H2),
      cur("Cursor-slack-c", "11:13", "Respuesta a Coo · «URGENTE»", H1),
      blq("para: Cursor | responde-a: Cursor-slack-c | id: CLAUDE-GATE | estado: hecho", "Claude [APEX-LIMITE] · Gate de org")]);
    igual([L[0].slackHilo, L[0].faltan, L[1].faltan, L[2].faltan], [H1, [], ["Claude"], []], "10:55 superado por 11:13 (contestado); el otro hilo sigue pendiente");
  });
};
