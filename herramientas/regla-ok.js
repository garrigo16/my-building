// regla-ok.js - v192: ¿es un OK de Humano? UNA sola regla para la oficina (server.js) y la escucha (escucha-slack.js); antes
// cada uno tenía su copia. atender-slack.sh la tiene en bash (mismo criterio); oficina/pruebas/casuisticas.js comprueba que
// los tres dicen lo mismo.
"use strict";
function esOk(t) {
  const s = String(t || "").replace(/<@[A-Z0-9]+>/g, " ").trim();
  if (/^\s*(@[\w.-]+[\s,:]*)*(ok|okey|okay)\b/i.test(s)) return true;
  const sin = s.replace(/(^|\s)@[\w.-]+[,:]?/g, " ").replace(/\s+/g, " ").trim();
  return !/\n/.test(s) && sin.length <= 80 && !/\?/.test(sin)
    && /(^|[^\p{L}])(ok|okey|okay|vale|adelante|dale|hazlo|s[ií]|env[ií]alo|m[aá]ndalo|s[uú]belo|[aá]brel[ao])(?!\p{L})/iu.test(sin)
    && !/(^|[^\p{L}])(no|espera|cancela|todav[ií]a|a[uú]n)(?!\p{L})/iu.test(sin);
}
// v589 (informe 23/11, punto 1): quién, dónde y para qué vale un OK de ESCRITURA. Ante cualquier duda, no vale.
const ENTORNOS = [["PROD", (() => { try { return require("./config.js").prodEntornoRe(); } catch (e) { return new RegExp(`(^|[^\\p{L}\\d])(prod|${String(process.env.SF_ORG_PROD || "PRODORG").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|producci[oó]n)(?![\\p{L}\\d])`, "iu"); } })()], ["QA", /(^|[^\p{L}\d])qa(?![\p{L}\d])/iu], ["UAT", /(^|[^\p{L}\d])uat(?![\p{L}\d])/iu]];
// v750: más la sandbox de desarrollo propia de config.local.json ("sandbox", sandbox-dev.js); nunca producción. Sin clave, como antes.
// (sandbox-dev.js solo admite letras, números, _ y -: nada que escapar en la expresión)
let entornosCache = null;
function entornos() {
  if (entornosCache) return entornosCache;
  let sb = ""; try { sb = require("./sandbox-dev.js").sandbox(); } catch (e) {}
  entornosCache = sb ? [...ENTORNOS, [sb, new RegExp("(^|[^\\p{L}\\d])" + sb + "(?![\\p{L}\\d])", "iu")]] : ENTORNOS;
  return entornosCache;
}
const alcanceDe = (t) => entornos().filter(([, re]) => re.test(String(t || ""))).map(([n]) => n);
const DUDA = /[?¿]|(^|[^\p{L}])(no|ni|nunca|tampoco|espera|cancela|todav[ií]a|a[uú]n|pero)(?!\p{L})|(^|[^\p{L}])(si|cuando)\s+(te\s+|os\s+|le\s+)?(doy|das)(?!\p{L})|^\s*[>«]/iu;
const DOY_OK = /(^|[^\p{L}])(doy|damos|tienes|ten[eé]is)\s+(el\s+|mi\s+|nuestro\s+)?(ok|okey|okay|visto bueno)(?!\p{L})/iu;
const primeraLinea = (t) => (String(t || "").replace(/<@[A-Z0-9]+>/g, " ").split(/\r?\n/).find((l) => l.trim()) || "").trim();
// «doy okey a cambiarlo en QA»: largo o no, vale si nombra el entorno. Sin entorno no se deduce.
const okConAlcance = (l) => DOY_OK.test(l) && !DUDA.test(l) && alcanceDe(l).length > 0;

// v589c: el botón de la oficina manda un texto generado («@Claude ok, opción A: …»): lo que diga de PROD no lo ha escrito Humano.
const BOTON = /^\s*(@[\w.-]+[\s,:]*)*ok,\s*opci[oó]n\s+[A-E](\+[A-E])?\s*:/i;

// v589c: la última pregunta de una IA antes de este mensaje. Un mensaje de Humano o de otra persona por medio, o una IA que nombra
// un entorno sin preguntar, es duda: sin alcance. Solo vale si nombra exactamente UN entorno no productivo.
// v758: un OK sin entorno vale para (1) los entornos NO productivos que nombra la pregunta / «te toca» de la IA a la que responde
// (uno o varios) y (2) los que el propio Humano escribió antes en el hilo (su último mensaje que nombra entornos, sin duda ni negación, y sin un «no/espera»
// suyo después). PROD solo sale de (2): escrito por Humano; se marca «PROD(humano)». Un OK válido no se vuelve a pedir.
const ES_COORD = /^\s*[_*]*(Coo|Cursor|Grok)\b[^:\n]{0,20}:/;
const deHumano = (m, humanoId) => !!humanoId && m.user === humanoId && !m.subtype && !ES_COORD.test(String(m.text || ""))
  && ((!m.app_id && !m.bot_id) || /humano/i.test((m.bot_profile && m.bot_profile.name) || m.username || ""));
function alcanceDePregunta({ mensajes, ts, humanoId, idsIA }) {
  const antes = (mensajes || []).filter((m) => parseFloat(m.ts) < parseFloat(ts)).sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts));
  let deIA = [];
  for (let i = antes.length - 1; i >= 0; i--) {
    const m = antes[i];
    if (deHumano(m, humanoId)) break;
    const esIA = !!(m.bot_id || m.app_id) || (idsIA || []).includes(m.user);
    if (!esIA) break;
    const a = alcanceDe(m.text);
    if (/[?¿]/.test(String(m.text || ""))) { deIA = a.filter((x) => x !== "PROD"); break; }
    if (a.length) break;
  }
  let deJ = [];
  for (let i = antes.length - 1; i >= 0; i--) {
    const m = antes[i];
    if (!deHumano(m, humanoId)) continue;
    const l = String(m.text || "").replace(/<@[A-Z0-9]+>/g, " "), a = alcanceDe(l);
    if (DUDA.test(l)) break;
    if (a.length) { deJ = a; break; }
  }
  const t = [...new Set([...deIA, ...deJ])];
  return t.map((x) => (x === "PROD" ? "PROD(humano)" : x));
}

function decideEscritura(d) {
  const linea = primeraLinea(d.texto), alcance = alcanceDe(linea), avisa = !/gracias/i.test(linea);
  // v624 (24/11, «más datos … nada en PROD ni mensajes a Eva sin OK de Humano»): «pide» (el aviso «¿Das el OK aquí?» si acaba sin
  // escribir) es que ESTE mensaje sea un OK que no se ha podido validar: la marca de la oficina, el OK de Humano en su primera línea o
  // el reenvío de Coo con enlace. Nunca que el texto diga «OK» o «PROD» en algún sitio. (Una escritura que la guardia de sf corta de
  // verdad lo pide aparte, en atender-slack.sh.)
  const intento = d.oficina ? !!d.base : d.quien !== "Humano" ? !!(d.heredado || d.ref || d.refFallida) : !!(d.base || esOk(linea) || DOY_OK.test(linea));
  const pide = intento && avisa;
  const no = (causa) => ({ ok: false, alcance: [], pide, causa, sinEntorno: false });
  // v589c: un OK solo abre UN entorno: el que nombra, o el de la pregunta a la que responde. PROD, solo escrito por Humano.
  const conAlcance = () => {
    const falta = (causa) => ({ ok: false, alcance: [], pide: pide || avisa, causa, sinEntorno: true });
    if (alcance.length > 1) return falta(`el OK nombra varios entornos (${alcance.join(", ")})`);
    if (alcance.length === 1) return d.oficina && alcance[0] === "PROD" && BOTON.test(linea) ? falta("PROD lo tiene que escribir Humano en su mensaje, no vale un botón") : { ok: true, alcance, pide, causa: "", sinEntorno: false };
    // v758: el hilo puede dar varios (la pregunta de la IA + lo que Humano escribió antes). PROD, solo si lo escribió Humano.
    const p = alcanceDe(d.alcancePregunta), prodJ = /PROD\(humano\)/.test(String(d.alcancePregunta || ""));
    if (p.length && (!p.includes("PROD") || prodJ)) return { ok: true, alcance: p, pide, causa: "", sinEntorno: false };
    return falta(d.preguntaFallida ? `el OK no dice en qué entorno y no he podido leer la pregunta (${d.preguntaFallida})` : "el OK no dice en qué entorno, la pregunta de la IA no nombra uno no productivo y Humano no lo ha escrito antes en el hilo");
  };
  // v773: la oficina devuelve a la IA un paso que el OK de Humano ya cubre; vale solo si atender-slack.sh ha comprobado ese OK en Slack
  // (--camino: mensaje real de Humano, a mano, de este hilo y del mismo entorno) y es de UN entorno
  if (d.oficina && d.okCamino && d.heredado === true && d.ref) { const h = alcanceDe(d.alcanceHeredado);
    return h.length === 1 ? { ok: true, alcance: h, pide: true, causa: "", sinEntorno: false } : no("el OK que cubre el camino no es de un solo entorno"); }
  if (d.oficina) return d.base && d.quien === "Humano" ? conAlcance() : no(d.okCamino ? `el OK que cubre el camino no se ha podido comprobar${d.refFallida ? `: ${d.refFallida}` : ""}` : "la oficina no ha marcado este mensaje como OK de escritura");
  if (d.quien !== "Humano") {
    const h = alcanceDe(d.alcanceHeredado);
    if (d.heredado === true && d.ref && h.length === 1) return { ok: true, alcance: h, pide: true, causa: "", sinEntorno: false };
    return no(d.refFallida ? `el OK reenviado no se ha podido comprobar: ${d.refFallida}` : `el mensaje es de ${d.quien} y no apunta a un OK real de Humano en este hilo`);
  }
  if (!d.autorId || !d.humanoId) return no("no se puede comprobar el ID de Slack de quien escribe");
  if (d.autorId !== d.humanoId || d.appId) return no("el mensaje no lo ha escrito Humano a mano (ID de Slack)");
  if (!d.base && !okConAlcance(linea)) return no("no veo un OK claro de Humano en este mensaje");
  if (DUDA.test(linea)) return no("el OK lleva una pregunta, una negación o una condición");
  return conAlcance();
}

// El reenvío de Coo hereda el OK solo si enlaza a un mensaje real de Humano, escrito a mano, de este hilo y de este alcance.
function okHeredado({ encargo, canal, ts, mensajes, humanoId }) {
  const no = (causa) => ({ verificado: false, ref: "", alcance: [], causa });
  const e = String(encargo || "").match(/archives\/([A-Z0-9]+)\/p(\d{10})(\d{6})/);
  if (!e) return no("no enlaza al mensaje de Humano");
  if (!humanoId) return no("falta el ID de Slack de Humano");
  if (e[1] !== canal) return no("el enlace es de otro canal");
  const ref = `${e[2]}.${e[3]}`, m = (mensajes || []).find((x) => x.ts === ref);
  if (!m || parseFloat(ref) >= parseFloat(ts)) return no("ese mensaje no existe en este hilo");
  if (m.user !== humanoId || m.app_id || m.bot_id || m.subtype) return no("ese mensaje no lo escribió Humano a mano");
  const l = primeraLinea(m.text), alcance = alcanceDe(l);
  if (DUDA.test(l) || !(esOk(l) || okConAlcance(l))) return no("ese mensaje no es un OK claro");
  if (!alcance.length) return no("ese OK no dice para qué entorno");
  const pedido = alcanceDe(String(encargo).replace(/<?https?:\/\/\S+/g, " "));
  if (!pedido.length) return no("el encargo no dice en qué entorno");
  if (pedido.some((x) => !alcance.includes(x))) return no(`ese OK vale para ${alcance.join(", ")}, no para ${pedido.join(", ")}`);
  return { verificado: true, ref, alcance: pedido, causa: "" };
}
// v641 (auditoría 25/11, punto 5: a las 17:27 «Cámbialo…» con «enviaselo» y Coo volvió a pedir el OK): la tarjeta «Cámbialo…» de
// la oficina escribe «@X cámbialo: <lo de Humano>». Si lo de Humano SOLO aprueba (enviaselo, envíalo, mándalo, adelante, ok, sí,
// dale, tal cual, perfecto…: cada palabra, de aprobar), es su OK y sale como «@X ok, <lo suyo>». Cualquier otra palabra (un cambio,
// «pero», «sin», «no», una pregunta, a quién) es cámbialo: ante la duda, cámbialo. Devuelve el texto nuevo, o «» si no toca.
const FRASES_OK = /\b(tal cual|sin cambios|tal y como esta|asi esta bien|asi vale|asi mismo|esta bien|me vale|me parece bien|todo bien|de acuerdo|lo que has puesto)\b/g;
const PALABRAS_OK = new Set(["ok", "okey", "okay", "oki", "vale", "si", "sip", "dale", "venga", "adelante", "hazlo", "perfecto", "genial", "correcto", "bien", "listo", "estupendo", "claro", "bueno", "pues", "y", "ya",
  "envialo", "enviaselo", "enviaselos", "envialos", "enviala", "enviasela", "envialas", "envia", "enviar", "mandalo", "mandaselo", "mandala", "mandasela", "manda", "mandar", "subelo", "sube", "publicalo", "publica"]);
function okDeCambialo(t) {
  const m = String(t || "").match(/^(\s*(?:@[\w.-]+[\s,:]*)*)c[aá]mbialo\s*:\s*([\s\S]*)$/i);
  if (!m || /[?¿\n]/.test(m[2])) return "";
  const resto = m[2].trim(), llano = resto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.,;:!¡]+/g, " ").replace(FRASES_OK, " ok ").trim();
  const ps = llano.split(/\s+/).filter(Boolean);
  if (!ps.length || resto.length > 80 || !ps.every((p) => PALABRAS_OK.has(p))) return "";
  const menc = m[1].trim();
  return `${menc ? menc + " " : ""}ok${/^(ok|okey|okay)$/i.test(resto.replace(/[.!]+$/, "")) ? "" : ", " + resto}`;
}
// v773 «UN OK CUBRE EL CAMINO» (ejemplo: OK de Humano al objetivo y, horas después, una IA: «¿Bloqueo yo las apps desde Setup, o lo
// haces tú?»).
// Si en el hilo hay un OK de Humano al objetivo, un «te toca» que SOLO pregunta por el método o por quién lo hace no le llega: se le
// devuelve a la IA («hazlo: el OK de Humano de HH:MM cubre este paso»). Pasa (le llega) lo que amplía el alcance o no tiene vuelta
// atrás: desinstalar, borrar datos, un entorno que su OK no nombra (PROD solo si lo escribió él), dinero, terceros. Ante la duda, pasa.
const METODO = /(^|[^\p{L}])(lo hago yo|lo haces t[uú]|lo hace(?:s)? t[uú]|yo o t[uú]|t[uú] o yo|o lo haces|o prefieres hacerlo|qui[eé]n lo hace|por api o|o por api|o a mano|a mano o|desde setup o|o desde setup|por script o|o por script|c[oó]mo prefieres|qu[eé] m[eé]todo|de qu[eé] (?:forma|manera))(?!\p{L})/iu;
const AMPLIA = /desinstal|\bborr|elimin|\bdelete\b|\bdrop\b|truncat|\bpurg|sin vuelta atr[aá]s|irreversible|definitiv|dinero|\bpago|\bfactur|transferen|€|\beuros?\b|env[ií]a(?:r|rle|rles|lo)? (?:a |un correo|el correo)|manda(?:r|rle|rles|lo)? (?:a |un correo)|\bcliente|proveedor|terceros?\b|\bmarta\b/iu;
// oks: [{ t, texto, ts? }] mensajes de Humano ANTERIORES a la pregunta, en orden. Devuelve { cubre, ok, alcance, causa }.
function okCubreCamino({ pregunta, oks }) {
  const p = String(pregunta || "").replace(/<@[A-Z0-9]+>/g, " ");
  const pasa = (causa) => ({ cubre: false, ok: null, alcance: [], causa });
  if (!METODO.test(p)) return pasa("no pregunta solo por el método o por quién lo hace");
  if (AMPLIA.test(p)) return pasa("amplía el alcance o no tiene vuelta atrás");
  let ok = null, alcance = [];
  for (const m of oks || []) {
    const l = primeraLinea(m.texto);
    if (DUDA.test(l) && !/^\s*(@[\w.-]+[\s,:]*)*(ok|okey|okay)\b/i.test(l)) { if (/(^|[^\p{L}])(no|espera|cancela|para)(?!\p{L})/iu.test(l)) { ok = null; alcance = []; } continue; }
    if (esOk(l) || okConAlcance(l) || DOY_OK.test(l)) { ok = m; alcance = [...new Set([...alcance, ...alcanceDe(l)])]; }
    else { const a = alcanceDe(l); if (a.length && !DUDA.test(l)) alcance = [...new Set([...alcance, ...a])]; }
  }
  if (!ok) return pasa("no hay un OK de Humano al objetivo en este hilo");
  const pide = alcanceDe(p);
  if (pide.some((x) => !alcance.includes(x))) return pasa(`el OK de Humano no nombra ${pide.filter((x) => !alcance.includes(x)).join(", ")}`);
  return { cubre: true, ok, alcance: pide.length ? pide : alcance, causa: "" };
}
// v795 (#305): una IA bloqueada por la guardia preguntó «¿Lo desinstalas tú desde Setup o se autoriza el comando en la guardia?»
// y a Humano le llegaban dos botones.
// Un encargo que la IA tiene PARADO (la guardia o un permiso se lo bloquea) y que pregunta por el camino (quién lo hace, cómo, o
// autorizar la guardia) no le pide a Humano que elija el MÉTODO: eso se escala al coordinador. Lo crítico (desinstalar, borrar, sin
// vuelta atrás, dinero, terceros) sin su sí le sigue llegando, pero como UNA pregunta de sí o no (siNo) y sin botones de «cómo»
// Cuenta como su sí una orden suya que nombra esa acción y esos entornos («fuera PaqueteX en QA y
// PROD»), o su OK a un mensaje de la IA que los nombra; un «no/espera/cancela» después lo anula. Dinero o terceros: siempre sí/no.
const PARADA = /guardia[^.\n]{0,60}bloque|bloquead[oa]s?\b|no me deja|no (?:se )?puede|no puedo|rechaza|sin permiso|no tengo (?:acceso|permiso)/iu;
const CAMINO = /autoriz\w*[^?]{0,60}guardia|guardia[^?]{0,60}autoriz|desbloque/iu;
const SIEMPRE = /dinero|\bpago|\bfactur|transferen|€|\beuros?\b|env[ií]a(?:r|rle|rles|lo)? (?:a |un correo|el correo)|manda(?:r|rle|rles|lo)? (?:a |un correo)|\bcliente|proveedor|terceros?\b|\bmarta\b/iu;
const ACCIONES = [[/desinstal/iu, /desinstal|(^|[^\p{L}])(fuera|quita(?:r|lo)?)(?!\p{L})/iu, "desinstalar"],
  [/\bborr|elimin|\bdelete\b|\bdrop\b|truncat|\bpurg/iu, /\bborr|elimin|purg|(^|[^\p{L}])(fuera|quita(?:r|lo)?|limpia(?:r|lo)?)(?!\p{L})/iu, "borrar"]];
// texto: el mensaje de la IA; pregunta: su «te toca»; ordenes: [{ t, texto, responde? }] mensajes de Humano anteriores, en orden
// (responde: el mensaje de la IA al que contesta). Devuelve { escala, siNo, porque, causa }: escala = al coordinador, sin preguntar a
// Humano; siNo = la pregunta de sí o no que le llega (sin el cómo); ni una ni otra = como siempre.
function encargoParado({ texto, pregunta, ordenes }) {
  const t = String(texto || ""), p = String(pregunta || "").replace(/<@[A-Z0-9]+>/g, " ");
  const no = (causa) => ({ escala: false, siNo: "", porque: "", causa });
  if (!PARADA.test(t)) return no("la IA no dice que esté parada");
  if (!METODO.test(p) && !CAMINO.test(p)) return no("no pregunta solo por el camino");
  const porque = /guardia/i.test(t) ? "la guardia le bloquea el comando" : "no puede seguir solo (bloqueado)";
  const crit = ACCIONES.filter(([a]) => a.test(p)), dinero = SIEMPRE.test(p);
  if (dinero || crit.length || /sin vuelta atr[aá]s|irreversible|definitiv/iu.test(p)) {
    const ent = alcanceDe(t).length ? alcanceDe(t) : alcanceDe(p);
    const nombra = (x) => crit.length > 0 && crit.every(([, o]) => o.test(x)) && ent.every((e) => alcanceDe(x).includes(e));
    let orden = null;
    for (const o of ordenes || []) {
      const l = primeraLinea(o.texto);
      if (esOk(l) && o.responde && nombra(String(o.responde))) orden = o;
      else if (/(^|[^\p{L}])(no|espera|cancela)(?!\p{L})/iu.test(l)) orden = null;
      else if (!/\?/.test(l) && nombra(l)) orden = o;
    }
    if (dinero || !orden) {
      const que = crit.length ? crit.map(([, , n]) => n).join(" y ") : "hacerlo";
      const siNo = `¿Das el sí a ${que}${ent.length ? ` en ${ent.join(" y ")}` : ""}?${dinero ? " Hay dinero o terceros de por medio." : crit.length ? "" : " No tiene vuelta atrás."} El cómo lo resuelve el coordinador.`;
      return { escala: false, siNo, porque, causa: "acción crítica sin el sí de Humano: se le pregunta sí o no, sin el cómo" };
    }
  }
  return { escala: true, siNo: "", porque, causa: "" };
}
module.exports = { esOk, okDeCambialo, alcanceDe, alcanceDePregunta, decideEscritura, okHeredado, okCubreCamino, encargoParado, METODO, AMPLIA };

// atender-slack.sh: texto por stdin, datos por entorno; una línea «ok|alcance|pide|causa»
if (require.main === module && process.argv[2] === "--decide") {
  const e = process.env, texto = require("fs").readFileSync(0, "utf8");
  const r = decideEscritura({ texto, quien: e.OK_QUIEN, autorId: e.OK_AUTOR, humanoId: e.OK_HUMANO, appId: e.OK_APP, oficina: e.OK_OFICINA === "true", base: e.OK_BASE === "1", okCamino: e.OK_CAMINO === "1",
    heredado: e.OK_HEREDADO === "true", ref: e.OK_REF, alcanceHeredado: e.OK_ALCANCE, refFallida: e.OK_REF_FALLIDA, alcancePregunta: e.OK_PREGUNTA, preguntaFallida: e.OK_PREGUNTA_FALLO });
  process.stdout.write(`${r.ok ? 1 : 0}|${r.alcance.join(",")}|${r.pide ? 1 : 0}|${String(r.causa).replace(/[|\r\n]/g, " ")}|${r.sinEntorno ? 1 : 0}`);
}
// v589c: atender-slack.sh pregunta por el hilo solo si el OK no nombra entorno. Una línea «alcance|fallo». Sin leerlo, sin alcance.
if (require.main === module && process.argv[2] === "--pregunta") (async () => {
  const e = process.env, fs = require("fs"), sale = (a, f) => { process.stdout.write(`${a}|${f}`); };
  try {
    if (alcanceDe(primeraLinea(fs.readFileSync(0, "utf8"))).length) return sale("", "");
    let mensajes;
    if (e.OK_HILO_PRUEBA) mensajes = JSON.parse(fs.readFileSync(e.OK_HILO_PRUEBA, "utf8"));
    else {
      const c = {}; for (const l of fs.readFileSync(`${e.HOME}/.config/canal-slack.env`, "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=["']?([^"'\s]*)/); if (m) c[m[1]] = m[2]; }
      if (!c.SLACK_BOT_TOKEN) return sale("", "falta el token de Slack");
      const r = await fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: e.OK_CANAL, ts: e.OK_HILO, limit: "200" }), { headers: { Authorization: "Bearer " + c.SLACK_BOT_TOKEN }, signal: AbortSignal.timeout(8000) });
      const j = await r.json(); if (!j.ok) return sale("", "Slack no deja leer el hilo");
      mensajes = j.messages || []; e.OK_IDS_IA = [c.SLACK_COO_ID || "UCOO0000001", c.SLACK_CLAUDE_ID || "UCLAUDE0001", c.SLACK_CURSOR_ID || "UCURSOR0001"].join(",");
    }
    sale(alcanceDePregunta({ mensajes, ts: e.OK_TS, humanoId: e.OK_HUMANO, idsIA: String(e.OK_IDS_IA || "").split(",").filter(Boolean) }).join(","), "");
  } catch (x) { sale("", "no se ha podido leer el hilo"); }
})();
// v773: atender-slack.sh comprueba el OK que cubre el camino (el texto de la oficina enlaza al mensaje de Humano). Lee SOLO este hilo
// (OK_HILO_PRUEBA en las pruebas) y usa okHeredado. Una línea «1|ref|alcance» o «0|causa».
if (require.main === module && process.argv[2] === "--camino") (async () => {
  const e = process.env, fs = require("fs"), sale = (s) => process.stdout.write(s);
  try {
    const todo = fs.readFileSync(0, "utf8"), k = todo.lastIndexOf("(La oficina: hazlo.");
    if (k < 0) return sale("0|no es un aviso de la oficina con el OK enlazado");
    const encargo = todo.slice(k);   // (solo la nota de la oficina: el mensaje de la IA puede nombrar otros entornos)
    let mensajes;
    if (e.OK_HILO_PRUEBA) mensajes = JSON.parse(fs.readFileSync(e.OK_HILO_PRUEBA, "utf8"));
    else {
      const c = {}; for (const l of fs.readFileSync(`${e.HOME}/.config/canal-slack.env`, "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=["']?([^"'\s]*)/); if (m) c[m[1]] = m[2]; }
      if (!c.SLACK_BOT_TOKEN) return sale("0|falta el token de Slack");
      const r = await fetch("https://slack.com/api/conversations.replies?" + new URLSearchParams({ channel: e.OK_CANAL, ts: e.OK_HILO, limit: "200" }), { headers: { Authorization: "Bearer " + c.SLACK_BOT_TOKEN }, signal: AbortSignal.timeout(8000) });
      const j = await r.json(); if (!j.ok) return sale("0|Slack no deja leer el hilo");
      mensajes = j.messages || [];
    }
    // (el aviso de la oficina va después del OK: «ts» = el de la pregunta de la IA, siempre posterior al OK)
    const v = okHeredado({ encargo, canal: e.OK_CANAL, ts: e.OK_TS, mensajes, humanoId: e.OK_HUMANO });
    sale(v.verificado ? `1|${v.ref}|${v.alcance.join(",")}` : `0|${String(v.causa).replace(/[|\r\n]/g, " ")}`);
  } catch (x) { sale("0|no se ha podido leer el hilo"); }
})();
