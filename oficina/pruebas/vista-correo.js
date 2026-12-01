// vista-correo.js - v787 (#325: cuando la oficina le propone contestar un correo, quiere ver un correo de verdad:
// De/Para/CC, «RE: <asunto>», saludo, cuerpo, firma y el original citado debajo; y lo que ve es EXACTAMENTE lo que se envía).
// El original lo trae Gus en el primer mensaje del tema con un bloque fijo («📧 Correo original» / De / Para / CC / Asunto / Fecha /
// texto / «— fin del correo original —»). Sin original: «Falta el correo original: no puedo citarlo» y la tarjeta de siempre.
// Por analizar() de verdad y por botonesOK de la página (dom-falso). Correo de ejemplo inventado.
"use strict";
const S = require("../server.js");
const { cargaPagina } = require("./dom-falso.js");

const FALTA = "Falta el correo original: no puedo citarlo";
const desEsc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const ORIGINAL = [
  "📧 Correo original",
  "De: Ana López <ana.lopez@ejemplo.com>",
  "Para: Humano <humano@ejemplo.com>, Pedro Ruiz <pedro.ruiz@ejemplo.com>",
  "CC: Marta Gil <marta.gil@ejemplo.com>",
  "Asunto: Presupuesto de la integración",
  "Fecha: 01/12/2026 09:12",
  "",
  "Hola Humano,",
  "",
  "¿Nos puedes confirmar el presupuesto de la integración antes del viernes?",
  "",
  "Gracias,",
  "Ana",
  "— fin del correo original —"].join("\n");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v787: vista de correo de verdad al proponer contestar un correo");
  const { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const TIT = "Ana López · presupuesto de la integración";
  // un tema de correo (Gus) que Claude da por [hecho] sin contestar a Ana → «¿Le contesto a Ana López?» con el borrador
  const caso = ({ origen = "📥 Origen: Correo · Ana López", original = ORIGINAL } = {}) => {
    const r = m("10:00:00", "Coo", `*Hilo: ${TIT}*\n${origen}\n🎯 Objetivo: confirmar a Ana el presupuesto de la integración${original ? "\n\n" + original : ""}`);
    const msgs = [r,
      m("10:05:00", "Coo", "Propongo que Claude revise el presupuesto con Marta. [lo hace: Claude — revisar el presupuesto]"),
      m("11:00:00", "Claude", "Claude: revisado con Marta, el presupuesto queda en 12.000 € y se mantiene la fecha. [hecho: presupuesto confirmado: 12.000 € y la fecha se mantiene]")];
    setAhora(T("11:05:00"));
    return S.analizar([{ ts: r.ts, msgs }], L0(), null, null, []).hilos[0];
  };
  const pagina = async (h) => {
    const P = cargaPagina({ estado: { listo: true, t: T("11:05"), hilos: [h], envio: { directo: true, k: "x" } } }); await P.reposa(); P.suelta();
    return P.ctx.botonesOK(h.pideOk);
  };

  await prueba("v787: con el original de Gus, la propuesta es un correo de verdad (Para, CC, RE:, saludo, cuerpo, firma y cita)", () => {
    const h = caso();
    igual(h.estado, "humano", "te toca (" + h.motivo + ")");
    const co = (h.pideOk || {}).correo || {}, t = co.texto || "";
    casa(t, /^Para: Ana López <ana\.lopez@ejemplo\.com>$/m, "Para: quien escribió");
    casa(t, /^CC: Pedro Ruiz <pedro\.ruiz@ejemplo\.com>, Marta Gil <marta\.gil@ejemplo\.com>$/m, "CC: los demás del original");
    casa(t, /^Asunto: RE: Presupuesto de la integración$/m, "Asunto con RE:");
    casa(t, /\n\nHola Ana,\n\nYa está: presupuesto confirmado: 12\.000 € y la fecha se mantiene\n/, "un saludo y el cuerpo (con mayúscula)");
    igual((t.match(/Hola Ana/g) || []).length, 1, "el saludo una vez");
    casa(t, /\n\nUn saludo,\nHumano\n\n----- Mensaje original -----\nDe: Ana López <ana\.lopez@ejemplo\.com>\nEnviado: 01\/12\/2026 09:12\n/, "firma y cabecera de la cita");
    casa(t, /\n> ¿Nos puedes confirmar el presupuesto de la integración antes del viernes\?\n>\n> Gracias,\n> Ana$/, "el original citado entero");
    igual(/fin del correo original|\[hecho/i.test(t), false, "sin la marca de Gus ni etiquetas");
    igual(h.pideOk.correoFalta, undefined, "sin aviso de falta");
  });

  await prueba("v787: la página enseña ese texto tal cual y «OK, envíalo» manda a Coo EXACTAMENTE ese texto", async () => {
    const h = caso(), t = ((h.pideOk || {}).correo || {}).texto || "(sin correo)";
    const html = await pagina(h);
    const vista = (html.match(/<pre class="co-resp[^"]*"[^>]*>([\s\S]*?)<\/pre>/) || [])[1];
    igual(vista === undefined ? "(sin vista)" : desEsc(vista), t, "la vista es el texto entero, byte a byte");
    const ok = (html.match(/<button[^>]*data-o="([^"]*)"[^>]*>OK, envíalo<\/button>/) || [])[1];
    const orden = ok === undefined ? "(sin botón)" : desEsc(ok);
    casa(orden, /^@Coo envía este correo tal cual, sin cambiar nada/, "la orden a Coo");
    igual(orden.slice(orden.length - t.length), t, "lo que manda es la vista, byte a byte");
    igual(/:\s*$/.test(orden), false, "no acaba en «:» (no se queda escribiendo)");
  });

  await prueba("v787: tema de correo sin el original → «Falta el correo original: no puedo citarlo», sin inventar Para", async () => {
    const h = caso({ original: "" });
    igual(h.estado, "humano", "te toca");
    igual((h.pideOk || {}).correoFalta, FALTA, "el aviso");
    igual(h.pideOk.correo, undefined, "sin correo inventado");
    casa(await pagina(h), new RegExp(FALTA), "la página lo dice");
  });

  await prueba("v787: [te toca] con «💬 Para Ana López por correo:» → el mismo correo entero, sin doble saludo ni doble firma", () => {
    const r = m("10:00:00", "Coo", `*Hilo: ${TIT}*\n📥 Origen: Correo · Ana López\n🎯 Objetivo: confirmar a Ana el presupuesto\n\n${ORIGINAL}`);
    const msgs = [r, m("10:30:00", "Coo", "Propongo contestarle así.\n💬 Para Ana López por correo:\nHola Ana,\n\nte confirmo el presupuesto: 12.000 €.\n\nUn saludo,\nHumano\n[te toca: ¿OK a enviarle esto a Ana?]")];
    setAhora(T("10:35:00"));
    const h = S.analizar([{ ts: r.ts, msgs }], L0(), null, null, []).hilos[0];
    const t = ((h.pideOk || {}).correo || {}).texto || "";
    casa(t, /^Para: Ana López <ana\.lopez@ejemplo\.com>\nCC: Pedro Ruiz[^\n]*\nAsunto: RE: Presupuesto de la integración\n\nHola Ana,\n\nTe confirmo el presupuesto: 12\.000 €\.\n\nUn saludo,\nHumano\n\n----- Mensaje original -----\n/, "el correo entero");
    igual((t.match(/Un saludo/g) || []).length, 1, "la firma una vez");
  });

  await prueba("v787: un tema de Chat no se pinta como correo", () => {
    const h = caso({ origen: "📥 Origen: Chat · Ana López", original: "" });
    igual(h.estado, "humano", "te toca");
    igual(h.pideOk.correo === undefined && h.pideOk.correoFalta === undefined, true, "ni correo ni aviso");
  });

  await prueba("v787: Coo envía el correo tal cual (avisar-coo.sh) y Gus trae el bloque fijo del original (formato-para-humano.txt, punto 12)", () => {
    const fs = require("fs"), path = require("path"), H = path.join(__dirname, "..", "..", "herramientas");
    const lee = (f) => { try { return fs.readFileSync(path.join(H, f), "utf8").replace(/\r/g, ""); } catch (e) { return ""; } };
    const orden = "@Coo envía este correo tal cual, sin cambiar nada (De, Para, CC, Asunto, cuerpo y cita):";
    let R = {}; try { R = require("../public/correo-respuesta.js"); } catch (e) {}
    igual(R.ORDEN_COO, orden, "la orden que manda la oficina");
    casa(lee("avisar-coo.sh"), /correo_tal_cual: "Si Humano te manda «@Coo envía este correo tal cual, sin cambiar nada \(De, Para, CC, Asunto, cuerpo y cita\):» con un correo debajo, envíalo exactamente así[^"]*sin reescribir nada/, "Coo sabe qué hacer con la orden");
    const p14 = (lee("formato-para-humano.txt").match(/^12\. .*$/m) || [""])[0];
    casa(p14, /PRIMER mensaje de un tema de correo/, "Gus: en el primer mensaje");
    casa(p14, /«📧 Correo original», «De: …», «Para: …», «CC: …», «Asunto: …», «Fecha: …», una línea en blanco, el texto entero[^«]*«— fin del correo original —»/, "el bloque fijo, en orden");
    igual(p14.includes(R.FIN || "?"), true, "el mismo cierre que lee la oficina");
  });
};
