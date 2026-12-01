// toca-reglas-0112.js - v810 (auditoría de «Te toca»: de 10 solo 3 eran de Humano). Tres reglas:
// P1 un [hecho] que cerró Humano (lo dice el [hecho], «Humano ya habló con X», o su último mensaje pedía cerrar) no pregunta «¿Le contesto
//    a X?»; y un borrador que no se puede enseñar tal cual (ids, correos, IAs) lo redacta Coo, no sale en «Te toca»;
// P2 el aviso de una IA «Se cerró sin avisar a Elena… [te toca: ¿OK a enviar esto a Elena?]» no reabre lo que cerró Humano ni un cierre viejo;
// P3 «Te toca (Persona1 y Persona2, no tú)» en un tema de la propia Oficina queda «Esperando a Persona1 y Persona2», no sí/no para Humano.
// Por analizar() de verdad; casos inventados.
"use strict";
const S = require("../server.js"), J = require("../../herramientas/jerga.js");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v810: reglas de «Te toca» (P1 cierre de Humano, P2 avisos de IA, P3 temas de la Oficina)");
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  const DIA = 86400e3;
  const corre = (titulo, lineas, ahora) => {
    const r = mt(lineas[0][0] - 60e3, "Coo", `*Hilo: ${titulo}*\n🎯 Objetivo: ${titulo}`);
    setAhora(ahora || T("12:00:00"));
    const a = S.analizar([{ ts: r.ts, msgs: [r, ...lineas.map(([t, q, x]) => mt(t, q, x))] }], L0(), null, null, []);
    const h = a.hilos[0];
    return { h, enTeToca: h.estado === "humano" || !!h.pideOk || (a.deTi || []).some((d) => d.hilo === h.ts), que: `${h.estado} · ${h.motivo}` };
  };

  await prueba("P1a: el [hecho] dice «cerrado por Humano» (Pablo) → cerrado, sin «¿Le contesto a Pablo?»", () => {
    const { h, enTeToca, que } = corre("Pablo · alta de usuario en QA", [
      [T("10:00:00"), "Coo", "Propongo dar de alta el usuario. [te toca: ¿OK a darlo de alta?]"],
      [T("10:10:00"), "Humano", "esto ya lo he cerrado yo"],
      [T("11:50:00"), "Claude", "Cerrado: lo diste por cerrado en el hilo. [hecho: cerrado por Humano]"]]);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "cerrado", "cerrado");
  });

  await prueba("P1b: «Humano ya habló con Lucia en persona» → cerrado", () => {
    const { h, enTeToca, que } = corre("Lucia · revisión del informe de ventas", [
      [T("10:00:00"), "Coo", "Lucia pide revisar el informe. [lo hace: Claude — revisar el informe]"],
      [T("11:00:00"), "Claude", "Tema cerrado: Humano ya habló con Lucia en persona. [hecho]"]]);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "cerrado", "cerrado");
  });

  await prueba("P1a: Humano «elijo: cierra el tema, elena ya ha dicho que todo bien» y luego [hecho] (PRJB-1483/Elena) → cerrado", () => {
    const { h, enTeToca, que } = corre("Elena · PRJB-1483 incidencia de facturas", [
      [T("10:00:00"), "Coo", "Elena pregunta por la incidencia. [te toca: ¿la cierro o sigo?]"],
      [T("11:11:00"), "Humano", "@Coo elijo: cierra el tema, elena ya ha dicho que todo bien"],
      [T("11:12:00"), "Coo", "Cerrado. [hecho: PRJB-1483 cerrado]"]]);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "cerrado", "cerrado");
  });

  await prueba("P1c: borrador con ids y «no hace falta otro OK» (Laura) → lo redacta Coo, no «Te toca»", () => {
    const { h, enTeToca, que } = corre("Laura · permiso de API para el usuario de integración", [
      [T("10:00:00"), "Coo", "Propongo asignar el permission set. [te toca: ¿OK a asignarlo?]"],
      [T("10:10:00"), "Humano", "@Claude ok"],
      [T("11:51:00"), "Claude", "*Hecho: el usuario de integración ya tiene el permiso en QA y en PROD.*\n1. QA: asignado a <mailto:integracion@tuempresa.com.qa|integracion@tuempresa.com.qa> (005000000000AbCDEF).\n2. Queda cerrado el «te toca» de las 12:42; no hace falta otro OK.\n[hecho]"]]);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "espera_ia", "espera a una IA");
    casa(h.motivo, /Laura/, "dice a quién falta contestar");
  });

  await prueba("P2: Humano «podemos cerrarlo ya lo he hecho» → [hecho] → aviso de Claude «¿OK a enviar esto a Elena?» → no reabre", () => {
    const { h, enTeToca, que } = corre("Elena · accesos de Luis", [
      [T("08:00:00"), "Coo", "Elena pide los accesos de Luis. [te toca: ¿los doy yo o lo haces tú?]"],
      [T("08:39:00"), "Humano", "podemos cerrarlo ya lo he hecho"],
      [T("08:40:00"), "Coo", "Cerrado. [hecho: accesos dados por Humano]"],
      [T("11:20:00"), "Claude", "Se cerró sin avisar a Elena. Propuesta de mensaje (sale desde tu cuenta, solo con tu OK):\n> Elena, los accesos de Luis ya están.\n[te toca: ¿OK a enviar esto a Elena?]"]]);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado === "humano", false, "no es de Humano");
    igual(J.jerga(h.motivo), [], "sin jerga");
  });

  await prueba("P2: el [hecho] es de hace 6 días (decisión de Humano «déjala como estaba») → el aviso de Claude no reabre", () => {
    const hoy = T("11:20:00");
    const { enTeToca, que } = corre("Elena · estado de tickets Jira", [
      [hoy - 6 * DIA - 3 * 3600e3, "Humano", "@Coo elijo: mejor no tocarla, déjala como estaba antes anda"],
      [hoy - 6 * DIA - 3 * 3600e3 + 60e3, "Coo", "Jira al día con tu OK: solo ha cambiado BDXN-417. [hecho: Jira al día]"],
      [hoy, "Claude", "Se cerró sin avisar a Elena. Propuesta de mensaje (sale desde tu cuenta, solo con tu OK):\n> Elena, solo he cambiado BDXN-417.\n[te toca: ¿OK a enviar esto a Elena?]"]], hoy + 60e3);
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
  });

  await prueba("P2 (control): aviso de una IA tras un [hecho] reciente que no decidió Humano → sigue en «Te toca»", () => {
    const { h, que } = corre("Marta · valor del tipo de registro", [
      [T("08:00:00"), "Coo", "Propongo cambiar el valor. [te toca: ¿OK a cambiarlo?]"],
      [T("08:10:00"), "Humano", "@Coo ok"],
      [T("09:00:00"), "Coo", "Cambiado en QA. [hecho: valor cambiado]"],
      [T("11:20:00"), "Claude", "Se cerró sin avisar a Marta. Propuesta de mensaje (sale desde tu cuenta, solo con tu OK):\n> Marta, ya está cambiado.\n[te toca: ¿OK a enviar esto a Marta?]"]]);
    igual(h.estado, "humano", "te toca (" + que + ")");
    igual((h.pideOk || {}).pregunta, "¿OK a enviar esto a Marta?", "la pregunta de la IA");
  });

  await prueba("P3: «Te toca (Persona1 y Persona2, no tú)» en «Mejoras del Edificio» → «Esperando a Persona1 y Persona2», sin sí/no", () => {
    const { h, enTeToca, que } = corre("Mejoras del Edificio · feedback de Persona1 (9 puntos)", [
      [T("09:30:00"), "Claude", "Te toca (Persona1 y Persona2, no tú): para dar por buena su copia nueva de la Oficina falta que cada uno pegue aquí lo que sale de git log -1 --oneline. Texto para pasarles si quieres: \"¿Me pegas lo que te sale con git log -1 --oneline en tu Oficina?\""]], T("10:00:00"));
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    igual(h.estado, "espera_otro", "espera a personas");
    casa(h.motivo, /^⏸ Esperando a Persona1 y Persona2/, "«Esperando a Persona1 y Persona2»");
    igual(J.jerga(h.motivo), [], "sin jerga");
  });

  await prueba("Cita: «…el texto literal con [te toca: ¿envío tal cual?]. No dejo…» y cierra con [lo hace]/[espera] → no es «Te toca»", () => {
    const { enTeToca, que } = corre("Cierre de coordinación. Qué falló y qué cambia desde mañana", [
      [T("09:00:00"), "Coo", "Cierre de coordinación. 2. Aviso a Persona2: la tarjeta estuvo 22 min sin enviarse. Mejora: tras tu OK a un envío, en el mismo turno pongo en el hilo el texto literal con [te toca: ¿envío tal cual?]. No dejo ninguna tarjeta esperando. [lo hace: Mejora — registrar las mejoras 1 a 3 desde el 01/12] [espera: Claude con escritura en QA — revocación Conga]"]], T("10:00:00"));
    igual(enTeToca, false, "fuera de «Te toca» (" + que + ")");
    // y días después: esperar a «Claude con escritura en QA» (una IA) no es «X no contesta: ¿le insisto?»
    const tarde = corre("Cierre de coordinación. Qué falló y qué cambia desde mañana", [
      [T("09:00:00"), "Coo", "Mejora: pongo en el hilo el texto literal con [te toca: ¿envío tal cual?]. No dejo ninguna tarjeta esperando. [lo hace: Mejora — registrar las mejoras] [espera: Claude con escritura en QA/PRODOCA — revocación Conga]"]], T("10:00:00") + 3 * DIA);
    igual(tarde.enTeToca, false, "3 días después, fuera de «Te toca» (" + tarde.que + ")");
    const e = S.etiquetaDe({ texto: "Va el texto para Ale: «hola». [te toca: ¿envío tal cual?]" });
    igual(e && e.toca, "¿envío tal cual?", "el [te toca] de verdad al final sigue valiendo");
    const e2 = S.etiquetaDe({ texto: "Propuesta con [te toca: ¿envío tal cual?]" });
    igual(e2 && e2.toca, "¿envío tal cual?", "sin más frase detrás, sigue valiendo");
  });
};
