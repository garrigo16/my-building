// correo-respuesta.js - v787 (#325: cuando la oficina le propone contestar un correo, la vista es un correo de verdad:
// De, Para, CC, «RE: <asunto>», saludo, cuerpo, firma y el original citado debajo; lo que ve es EXACTAMENTE lo que se envía).
// UNA función arma el correo (armaCorreo) y la usan la vista y el envío. El original lo trae Gus en el primer mensaje del tema con
// un bloque fijo (leeOriginal). Sin original no se inventa nada: «Falta el correo original: no puedo citarlo».
// Se carga en el servidor (require) y en la página (<script src="correo-respuesta.js">, window.CorreoRespuesta).
(function (raiz) {
  "use strict";
  const FALTA = "Falta el correo original: no puedo citarlo";
  const ORDEN_COO = "@Coo envía este correo tal cual, sin cambiar nada (De, Para, CC, Asunto, cuerpo y cita):";
  const FIN = "— fin del correo original —";
  // El bloque de Gus: «📧 Correo original» y debajo, cada uno en su línea, «De: …», «Para: …», «CC: …», «Asunto: …», «Fecha: …»,
  // una línea en blanco, el texto entero y «— fin del correo original —» (o el final del mensaje).
  function leeOriginal(texto) {
    const s = String(texto || "").replace(/\r/g, "");
    const i = s.search(/(?:📧|:e-?mail:|✉️?)?\s*\*?Correo original\*?\s*:?\s*\n/i); if (i < 0) return null;
    const resto = s.slice(i).replace(/^[^\n]*\n/, "");
    const campo = (n) => ((resto.match(new RegExp("^\\s*\\*?" + n + "\\*?\\s*:\\s*([^\\n]*)", "mi")) || [])[1] || "").trim();
    const de = campo("De"), asunto = campo("Asunto");
    if (!de || !asunto) return null;
    const blanco = resto.search(/\n[ \t]*\n/); if (blanco < 0) return null;
    let cuerpo = resto.slice(blanco).replace(/^\s*\n/, "");
    const f = cuerpo.indexOf(FIN); if (f >= 0) cuerpo = cuerpo.slice(0, f);
    cuerpo = cuerpo.replace(/\s+$/, "");
    if (!cuerpo.trim()) return null;
    return { de, para: campo("Para"), cc: campo("CC"), asunto, fecha: campo("Fecha"), texto: cuerpo };
  }
  // «Nombre Apellido <a@b.com>» → «Nombre»; «a.b@c.com» → «A»
  function nombreDe(dir) {
    const d = String(dir || "").split(/[,;]/)[0].trim();
    const n = d.replace(/<[^>]*>/, "").replace(/["']/g, "").trim();
    if (n && !/@/.test(n)) return n.split(/\s+/)[0];
    const u = (d.match(/([\w.+-]+)@/) || [])[1] || "";
    const p = u.split(/[._-]/)[0] || "";
    return p ? p.charAt(0).toUpperCase() + p.slice(1) : "";
  }
  // el cuerpo del borrador sin su saludo ni su firma (los pone armaCorreo) y sin cabeceras si venía como correo
  function cuerpoDe(borrador) {
    let s = String(borrador || "").replace(/\r/g, "").trim();
    const a = s.search(/^\s*Asunto:/mi);
    if (a >= 0) { const r = s.slice(a); const nl = r.indexOf("\n"); s = nl < 0 ? "" : r.slice(nl).trim(); }
    s = s.replace(/\[\s*(te toca|lo hace|hecho|espera)\b[^\]]*\]/gi, "").trim();
    s = s.replace(/^(?:hola|buenos d[ií]as|buenas tardes|buenas|estimad[oa]s?)\b[^\n,:.!]{0,60}[,:.!]?[ \t]*(?:\n+|\s+)/i, "");
    s = s.replace(/\n+\s*(?:un saludo|saludos|un abrazo|gracias|muchas gracias|atentamente|best regards|regards)\b[\s\S]{0,200}$/i, "");
    s = s.trim();
    return s.charAt(0).toUpperCase() + s.slice(1);   // «Hola Ana, ya está: …» → «Ya está: …»
  }
  // El correo entero, tal cual sale. borrador: lo que propone la IA; original: leeOriginal(); firma: la de Humano.
  function armaCorreo({ original, borrador, firma, de } = {}) {
    if (!original || !original.de || !original.asunto) return { falta: FALTA };
    const asunto = /^\s*(re|rv|fw|fwd)\s*:/i.test(original.asunto) ? original.asunto.trim() : "RE: " + original.asunto.trim();
    const yo = String(de || "").toLowerCase(), dirs = (x) => String(x || "").split(/[,;]/).map((y) => y.trim()).filter(Boolean);
    const esYo = (x) => (yo && x.toLowerCase().includes((yo.match(/[\w.+-]+@[\w.-]+/) || [yo])[0])) || /humano/i.test(x);   // Humano no va en CC
    const cc = [...dirs(original.para), ...dirs(original.cc)].filter((x) => !esYo(x) && x !== original.de);
    const nom = nombreDe(original.de), f = String(firma || "Un saludo,\nHumano").replace(/\r/g, "").trim();
    const cab = [de ? "De: " + de : "", "Para: " + original.de, cc.length ? "CC: " + cc.join(", ") : "", "Asunto: " + asunto].filter(Boolean);
    const cita = ["De: " + original.de, original.fecha ? "Enviado: " + original.fecha : "", original.para ? "Para: " + original.para : "",
      original.cc ? "CC: " + original.cc : "", "Asunto: " + original.asunto].filter(Boolean);
    const citado = String(original.texto || "").replace(/\r/g, "").split("\n").map((l) => (l ? "> " + l : ">")).join("\n");
    const texto = cab.join("\n") + "\n\n" + (nom ? "Hola " + nom + "," : "Hola,") + "\n\n" + cuerpoDe(borrador) + "\n\n" + f
      + "\n\n----- Mensaje original -----\n" + cita.join("\n") + "\n\n" + citado;
    return { texto, para: original.de, cc: cc.join(", "), asunto, orden: ordenCoo(texto) };
  }
  // lo que «OK, envíalo» manda a Coo: la orden y debajo el MISMO texto de la vista (no acaba en «:», que dejaría la caja abierta)
  const ordenCoo = (texto) => ORDEN_COO + "\n\n" + String(texto || "");
  const api = { leeOriginal, armaCorreo, ordenCoo, cuerpoDe, nombreDe, FALTA, ORDEN_COO, FIN };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (raiz) raiz.CorreoRespuesta = api;
})(typeof window !== "undefined" ? window : this);
