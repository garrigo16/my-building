// encargo-cruzado.js - v684/v684b/v684c: una IA (Coo) pregunta a la persona con «[te toca: …]» y un minuto después otra IA (Cursor),
// que aún no lo había visto, le encarga lo mismo con «[lo hace: Coo …]»: se cruzaron. La etiqueta cruzada ya no tapa la pregunta
// («Te toca» sigue), no despierta a Coo y no cuenta en ninguna posición (v684b). Un relanzo de Coo por la oficina cuenta 15 min
// «trabajando», no 90 (v684c: Coo corre sin proceso que ver). Datos inventados.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v684: un encargo a X que se cruza con la pregunta de X a la persona no le quita el «Te toca» ni despierta a X");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], delegados: {}, latidos: [] });
  const R = m("09:10:00", "Humano", "*Hilo: Tema Dos · consulta de ejemplo*\n🎯 Objetivo: saber si hace falta la opción nueva");
  const J = m("09:37:00", "Humano", "@Coo compáralo con Claude y Cursor, quiero confirmación de los 3");
  const CooQ = m("09:53:00", "Coo", "Coo: Cruce 3/3 cerrado y conforme. Lo que recomendamos es la opción B ya y la A en paralelo. [te toca: ¿Vamos con B y A en paralelo, o prefieres otra combinación?]");
  const CurE = m("09:54:00", "Cursor", "Cursor: 3/3 (independiente).\n[lo hace: Coo — cruce con el bloque de Claude y una sola respuesta a la persona]");
  const Copia = m("10:17:00", "Claude", "*Respuesta de Coo* (copiada por la oficina): opción B ya y A en paralelo. [te toca: ¿Vamos con B y A en paralelo?]");
  const ver = (msgs, hora) => { setAhora(T(hora)); return S.analizar([{ ts: R.ts, msgs }], L0(), null, null, []); };

  await prueba("v684: a las 10:15, «Te toca» con la pregunta de Coo, sin «Coo trabajando» ni despertar a Coo", () => {
    const a = ver([R, J, CooQ, CurE], "10:15"), h = a.hilos[0];
    igual([h.estado, h.caja], ["humano", "toca"], "estado y caja");
    casa(h.motivo, /Vamos con B y A en paralelo/, "la pregunta de Coo");
    igual((h.despertar || []).includes("Coo"), false, "no se despierta a Coo");
    igual((a.relanzar || []).some((r) => r.hilo === R.ts && r.ia === "Coo"), false, "ni se relanza a Coo");
    igual(h.encargo, undefined, "ni encargo vivo a Coo");
    igual(a.deTi.some((d) => d.hilo === R.ts), true, "sale en «Te toca»");
  });

  await prueba("v684b: con un mensaje de otra IA detrás, el encargo cruzado sigue sin contar: «Te toca», sin despertar a Coo", () => {
    const a = ver([R, J, CooQ, CurE, Copia], "10:31"), h = a.hilos[0];
    igual([h.estado, h.caja], ["humano", "toca"], "estado y caja");
    igual((h.despertar || []).includes("Coo"), false, "no se despierta a Coo");
    igual(h.encargo, undefined, "ni encargo vivo a Coo");
    igual((h.msgs || []).some((x) => /\[\s*lo hace\s*:\s*Coo/i.test(x.texto || "")), false, "la etiqueta cruzada no llega a lo que se analiza");
  });

  await prueba("v684c: un relanzo de Coo por la oficina (10:31) no la deja «trabajando» 90 min: a las 10:50 vuelve a «Te toca»", () => {
    setAhora(T("10:50"));
    const L = { ...L0(), arrancando: { [R.ts]: { Coo: { ini: T("10:31:00"), fin: 0, rc: 0, lanzador: true } } } };
    const h = S.analizar([{ ts: R.ts, msgs: [R, J, CooQ, CurE, Copia] }], L, null, null, []).hilos[0];
    igual((h.enMarcha || []).includes("Coo"), false, "Coo ya no sale en marcha");
    igual(h.caja, "toca", "caja");
    setAhora(T("10:40"));
    const h2 = S.analizar([{ ts: R.ts, msgs: [R, J, CooQ, CurE, Copia] }], L, null, null, []).hilos[0];
    igual((h2.enMarcha || []).includes("Coo"), true, "dentro de los 15 min sí sale en marcha");
  });

  await prueba("v684: si la persona escribe entre medias, el encargo de Cursor a Coo vale (no es cruzado)", () => {
    const J2 = m("09:53:30", "Humano", "@Cursor dale tú también una vuelta y pásaselo a Coo");
    igual(ver([R, J, CooQ, J2, CurE], "09:58").hilos[0].estado === "humano", false, "no te toca: el encargo a Coo sigue");
  });

  await prueba("v684: un encargo a Coo 30 min después de su pregunta no es cruzado (sigue como antes)", () => {
    const Tarde = m("10:25:00", "Cursor", "Cursor: dato nuevo, que lo mire Coo. [lo hace: Coo — revisar el dato nuevo]");
    igual(ver([R, J, CooQ, Tarde], "10:28").hilos[0].estado === "humano", false, "no te toca");
  });
};
