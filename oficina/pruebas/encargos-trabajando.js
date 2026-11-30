// encargos-trabajando.js - v682: con dos etiquetas «lo hace» en un mensaje cuentan las dos IAs, y un encargo recién publicado a una IA
// pone la sala en «Trabajando: X (encargado HH:MM)» hasta que X conteste en el hilo o pasen 60 min. Datos inventados.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v682: los encargos a una IA ponen la sala en «Trabajando» (y cuentan todas las etiquetas «lo hace»)");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], delegados: {} });
  const R = m("09:10:00", "Humano", "*Hilo: Ana · correo del proveedor sobre MFA*\n🎯 Objetivo: saber si los entornos de prueba necesitan llave FIDO");
  const J = m("09:37:47", "Humano", "@Coo compáralo con Claude y Cursor, que también busquen; necesito confirmación de los 3");
  const E = m("09:39:06", "Coo", "*Lo cruzamos los tres y te contesto aquí cuando esté 3/3.* 1. Mi lectura (1/3, sin cruzar): el SSO solo vale si el propio IdP autentica con FIDO. 2. Encargo publicado en el canal git. [lo hace: Claude — búsqueda y lectura SSO de prueba] [lo hace: Cursor — búsqueda independiente]");
  const ver = (msgs, hora) => { setAhora(T(hora)); return S.analizar([{ ts: R.ts, msgs }], L0(), null, null, []).hilos[0]; };

  await prueba("v682: dos etiquetas «lo hace» en un mensaje: cuentan las dos IAs, cada una con lo suyo", () => {
    const e = S.etiquetaDe(E);
    igual(e.hace.ias, ["Claude", "Cursor"], "ias");
    igual(e.hace.encargos, [{ ia: "Claude", que: "búsqueda y lectura SSO de prueba" }, { ia: "Cursor", que: "búsqueda independiente" }], "encargos");
  });

  await prueba("v682: una etiqueta con dos IAs («Claude, Cursor — …») sigue igual que antes", () => {
    const e = S.etiquetaDe({ texto: "x [lo hace: Claude, Cursor — análisis, fix y PR]" });
    igual([e.hace.ia, e.hace.ias, e.hace.que], ["Claude", ["Claude", "Cursor"], "análisis, fix y PR"], "hace");
  });

  await prueba("v682: el caso real a las 09:50: «Trabajando» con Claude y Cursor encargados a las 09:39", () => {
    const h = ver([R, J, E], "09:50");
    igual(h.caja, "trabajando", "caja");
    casa(h.cajaPor, /Claude \(búsqueda y lectura SSO de prueba\).*Cursor \(búsqueda independiente\).*encargado 09:39/, "cajaPor");
    igual(h.encargo && h.encargo.ias, ["Claude", "Cursor"], "h.encargo");
  });

  await prueba("v682: cuando Claude contesta en el hilo, queda solo Cursor", () => {
    const Cl = m("09:55:00", "Claude", "Claude: mi parte (2/3). El SSO del entorno de prueba; sin señal AMR resistente no cumple.");
    const h = ver([R, J, E, Cl], "09:58");
    igual(h.caja, "trabajando", "caja");
    casa(h.cajaPor, /Cursor \(búsqueda independiente\)/, "Cursor sigue");
    igual(/Claude \(/.test(h.cajaPor), false, "Claude ya contestó");
  });

  await prueba("v682: a los 60 min sin respuesta, el encargo caduca y la sala vuelve a lo de siempre", () => {
    igual(ver([R, J, E], "10:45").encargo, undefined, "sin encargo vivo");
  });

  await prueba("v684d: si la sala ya estaba en «Trabajando» por el aviso de despertar, ese aviso va delante y el encargo detrás", () => {
    const h = ver([R, J, E], "09:42");
    igual(h.caja, "trabajando", "caja");
    casa(h.cajaPor, /^Coo escribió a las 09:39; si en 10 min no se mueve nadie, despierto a Claude · /, "aviso de despertar delante");
    casa(h.cajaPor, /Claude \(búsqueda y lectura SSO de prueba\).*Cursor \(búsqueda independiente\).*encargado 09:39 por Coo$/, "encargo detrás");
  });

  await prueba("v682: un «te toca» a la persona no se convierte en «Trabajando»", () => {
    const P = m("09:40:00", "Coo", "Coo: ¿lo mando así? [te toca: ¿OK a enviar a Ana?]");
    igual(ver([R, J, P], "09:45").caja, "toca", "caja");
  });
};
