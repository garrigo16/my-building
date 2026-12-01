"use strict";
// v716: un solo sitio que decide los botones de un chat que pregunta a Humano. Orden: seguridad PROD > opciones A/B del bloque >
// «[opciones: X | Y]» > «¿X o Y?» > pide un dato (solo el campo) > sí/no con el verbo de la pregunta > «Sí, adelante / No, espera».
// Devuelve { tipo, botones:[{ etiqueta, texto, primario, escritura?, campo? }], libre } (libre: el campo «Contestar con mis palabras»).
const ultPregunta = (q) => { const ps = String(q || "").match(/¿[^?¿]*\?/g); return ps ? ps[ps.length - 1] : ""; };
function pideDato(q) {
  return /^¿\s*(?:y\s+|pero\s+|entonces,?\s+)?(?:(?:a|con|de|en|para|por|desde|hasta|sobre)\s+)?(?:cu[aá]l(?:es)?|qu[eé]|qui[eé]n(?:es)?|c[oó]mo|cu[aá]ndo|d[oó]nde|cu[aá]nt[oa]s?)(?=[\s,:?])/i.test(ultPregunta(q));
}
const VERBOS = [
  [/\b(env[ií]o|mando|lo env[ií]o|enviarlo|enviar)\b/i, "Sí, envíalo", "No lo envíes"],
  [/\b(mergeo|mergear|merge[oa]?)\b/i, "Sí, mergea", "No, espera"],
  [/\b(subo|subirlo|subir|despliego|desplegar|deploy)\b/i, "Sí, súbelo", "No, espera"],
  [/\b(lanzo|lanzar|lanzarlo)\b/i, "Sí, lánzalo", "No, espera"],
  [/\b(cierro|cerrar|cerrarlo)\b/i, "Sí, ciérralo", "No, déjalo abierto"],
  [/\b(borro|borrar|elimino|eliminar)\b/i, "Sí, bórralo", "No, espera"],
];
const corta = (s, n = 60) => { s = String(s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
// pregunta: el texto que pregunta; ops: [{l,t,texto,recomendada,escritura}] (botonesDe) o [{l,t}] (decisión del canal git);
// de: la IA a la que se contesta; seguridad: true si es una acción de seguridad en PROD
function botonesPara({ pregunta = "", ops = [], de = "Coo", seguridad = false } = {}) {
  const a = `@${de} `, q = String(pregunta || ""), libre = { etiqueta: "Contestar con mis palabras", texto: a };
  const B = (tipo, botones) => ({ tipo, botones: botones.map((b, i) => ({ primario: i === 0 && !b.no, ...b })), libre });
  if (seguridad) return B("seguridad", [{ etiqueta: "No", texto: a + "no, espera", no: true }]);
  if (ops && ops.length >= 2) {
    const ord = [...ops].sort((x, y) => !!y.recomendada - !!x.recomendada);
    return B("elegir", ord.map((o) => ({ etiqueta: `${o.l}: ${corta(o.t)}`, texto: o.texto || `${a}opción ${o.l}: ${o.t}`, escritura: !!o.escritura, recomendada: !!o.recomendada })));
  }
  const et = q.match(/\[\s*opciones\s*:\s*([^\]]+)\]/i);
  if (et) { const xs = et[1].split("|").map((s) => s.trim()).filter(Boolean).slice(0, 4);
    if (xs.length) return B("etiqueta", xs.map((x) => ({ etiqueta: corta(x, 40), texto: a + x, ...(/[:…]$/.test(x) ? { campo: true } : {}) }))); }
  const p = ultPregunta(q), sinSiNo = p.replace(/[,;:]?\s*\bs[ií]\s+(?:o|ó)\s+no\b/gi, "");
  const xo = sinSiNo.match(/^¿\s*(.+?)\s+(?:o|ó)\s+(.+?)\s*\?$/i);
  if (xo && !pideDato(p)) {
    // «¿subo a QA o a UAT?»: lo común delante se queda en la primera («subo a QA» / «a UAT»)
    return B("elegir", [xo[1], xo[2]].map((s) => ({ etiqueta: corta(s.charAt(0).toUpperCase() + s.slice(1), 40), texto: `${a}${s}` })));
  }
  if (pideDato(q)) return { tipo: "dato", botones: [], libre: { ...libre, etiqueta: "Escribe el dato", principal: true } };
  if (!p) return B("tarea", [{ etiqueta: "Ya lo he hecho", texto: a + "ya lo he hecho" }, { etiqueta: "Recuérdamelo luego", texto: a + "recuérdamelo luego" }]);
  if (/\bsi s[ií],?\s+(dime|cu[eé]ntame|pega|p[aá]same)\b/i.test(q))
    return B("si-dato", [{ etiqueta: "Sí (escribe qué sale)", texto: a + "sí: ", campo: true }, { etiqueta: "Aún no", texto: a + "aún no", no: true }]);
  const sigue = p.match(/\bok\s+a\s+(Claude|Cursor|Coo|Grok)\s+(?:para\s+)?(seguir|continuar)\b/i);
  if (sigue) return B("si-no", [{ etiqueta: `Sí, que ${sigue[1]} siga`, texto: a + "ok, sigue" }, { etiqueta: "Espera", texto: a + "no, espera", no: true }]);
  for (const [re, si, no] of VERBOS) if (re.test(p)) return B("si-no", [{ etiqueta: si, texto: a + "ok" }, { etiqueta: no, texto: a + "no, espera", no: true }]);
  return B("si-no", [{ etiqueta: "Sí, adelante", texto: a + "ok" }, { etiqueta: "No, espera", texto: a + "no, espera", no: true }]);
}
module.exports = { botonesPara, pideDato };
