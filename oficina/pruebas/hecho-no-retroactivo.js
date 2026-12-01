// hecho-no-retroactivo.js - v756 (v752 sin efecto retroactivo). La v752 (un
// [hecho] de una IA no cierra un tema de fuera) reabrió de golpe todos los temas cerrados así antes del despliegue: «te toca» pasó
// de 3 a 17. Ahora solo cuentan los [hecho] posteriores al corte (OFICINA_CORTE_HECHO_IA), y el tema va a
// «Esperando» («ciérralo tú si está»), no a «Te toca»; vuelve a «Te toca» si la otra persona escribe después del [hecho].
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, distinto, C, T, setAhora }) => {
  console.log("el [hecho] de una IA: sin efecto retroactivo");
  const { m } = C;
  process.env.OFICINA_CORTE_HECHO_IA = String(T("14:30:00"));   // el corte, en el día de las pruebas
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const ver = (hms, h) => { setAhora(T(hms)); return S.analizar([h], L0(), null, null, []).hilos[0]; };
  const TIT = "Pablo Ruiz Vega · picklist de PRY que quieren gestionar las usuarias";
  // horas: [raíz, ok, enviado, ha contestado, hecho de Coo, Charla]
  const caso = (origen, hs, conCharla) => {
    const r = m(hs[0], "Charla", `_Hilo: ${TIT}_\n${origen ? "📥 Origen: Chat · Pablo Ruiz Vega\n" : ""}🎯 Objetivo: darle a Pablo tu opinión sobre la alternativa a la picklist de PRY.`);
    const msgs = [r,
      m(hs[1], "Humano", "@Coo ok"),
      m(hs[2], "Coo", "Coo: Enviado a Pablo por Chat, una vez y tal cual. [espera: Pablo — confirmar API name del campo]"),
      m(hs[3], "Humano", "@Coo ha contestado echale un ojo"),
      m(hs[4], "Coo", "Coo: Pablo está de acuerdo con la B; el campo es Tipo_de_programa__c. No hace falta contestarle nada más. [hecho]")];
    if (conCharla) msgs.push(m(hs[5], "Charla", "💬 Charla: Pablo te ha contestado. El campo es Tipo_de_programa__c. Le parece bien lo de añadir un código estable."));
    return { ts: r.ts, msgs };
  };
  const ANTES = ["09:13:00", "11:33:00", "11:34:00", "11:48:00", "11:50:00", "12:06:00"];   // [hecho] antes del corte (14:30)
  const DESPUES = ["14:31:00", "14:33:00", "14:34:00", "14:48:00", "14:50:00", "15:06:00"];  // [hecho] después del corte

  await prueba("(a) [hecho] de IA anterior al corte en tema de Chat: cerrado como siempre", () => {
    const h = ver("12:00:00", caso(true, ANTES, false));
    igual(h.estado, "cerrado", h.motivo); igual(h.caja, "cerrado", h.cajaPor);
  });
  await prueba("(b) [hecho] de IA posterior al corte en tema de Chat: no cerrado y NO en «toca»: «esperando» con «ciérralo tú si está»", () => {
    const h = ver("14:55:00", caso(true, DESPUES, false));
    distinto(h.estado, "cerrado", h.motivo); distinto(h.caja, "toca", h.cajaPor);
    igual(h.caja, "esperando", h.cajaPor); igual(/ciérralo tú si está/.test(h.motivo), true, h.motivo);
  });
  await prueba("(c) [hecho] posterior al corte + mensaje nuevo de la otra persona (Charla): «toca»", () => {
    const h = ver("15:10:00", caso(true, DESPUES, true));
    igual(h.estado, "humano", h.motivo); igual(h.caja, "toca", h.cajaPor);
  });
  await prueba("(c') tema interno: [hecho] posterior al corte + la otra persona después: «toca»", () => {
    igual(ver("15:10:00", caso(false, DESPUES, true)).caja, "toca");
  });
  // (d) estado real: todo [hecho] de IA anterior al corte da el mismo estado que antes de la v752 (no suma ningún «toca»)
  await prueba("(d) [hecho] de IA anterior al corte: el mismo estado que antes de la v752 en todas las variantes (de fuera/interno, con/sin Charla)", () => {
    for (const origen of [true, false]) for (const ch of [false, true]) {
      const h = ver("14:00:00", caso(origen, ANTES, ch));
      igual(h.estado, "cerrado", `origen=${origen} charla=${ch}: ${h.motivo}`); distinto(h.caja, "toca", `origen=${origen} charla=${ch}`);
    }
  });
  await prueba("si lo cierra Humano («cerramos tema») después del corte, queda cerrado", () => {
    const c = caso(true, DESPUES, true); c.msgs.push(m("15:08:00", "Humano", "perfecto, cerramos tema"));
    igual(ver("15:10:00", c).estado, "cerrado");
  });
};
