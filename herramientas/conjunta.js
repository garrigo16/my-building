// conjunta.js - v643 (reprueba real de v638, 26/11 13:51, hilo 1795697489.900004): Humano pidió a Coo, Claude y Cursor a la vez una
// respuesta; Coo encargó la lectura a Claude con «[lo hace: Claude — …]» y ese Claude (lanzado «de Coo», encargo de solo lectura, v618)
// contestó en Slack él mismo: tres respuestas en vez de una. avisar-coo.sh apunta aquí cada «respuesta conjunta» que pide a Coo
// (hilo, IAs, hora); atender-slack.sh lo mira cuando le despierta una IA en ese hilo: mientras dure (la hora + 5 min), Claude no escribe
// en Slack y le pasa su parte a Coo por el canal git, que es quien da la respuesta única.
// Uso: node conjunta.js marca <hilo> <ias «Claude,Cursor»> <hora HH:MM>   → apunta (ahora)
//      node conjunta.js activa <hilo> <ia>                                → escribe la hora y sale con 0 si hay una en marcha para esa IA; 1 si no
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const DURA = 25 * 60e3;   // los 20 min de la respuesta conjunta + 5 de margen
const fich = (home) => path.join(home || process.env.HOME || os.homedir(), ".canal-logs", "conjunta.json");
const lee = (home) => { try { return JSON.parse(fs.readFileSync(fich(home), "utf8")) || {}; } catch (e) { return {}; } };
function marca(hilo, ias, hora, o) {
  const home = o && o.home, ahora = (o && o.ahora) || Date.now(), m = lee(home);
  for (const [k, v] of Object.entries(m)) if (!(v && ahora - v.t < DURA)) delete m[k];   // lo viejo se va solo
  m[String(hilo)] = { t: ahora, ias: String(ias || "").split(/[,\s]+|\by\b/).map((x) => x.trim()).filter(Boolean), hora: String(hora || "") };
  fs.mkdirSync(path.dirname(fich(home)), { recursive: true }); fs.writeFileSync(fich(home), JSON.stringify(m));
  return m[String(hilo)];
}
function activa(hilo, ia, o) {
  const ahora = (o && o.ahora) || Date.now(), v = lee(o && o.home)[String(hilo)];
  if (!v || !(ahora - v.t >= 0 && ahora - v.t < DURA)) return null;
  if (ia && !(v.ias || []).some((x) => x.toLowerCase() === String(ia).toLowerCase())) return null;
  return v;
}
// v643 plan B (26/11, decisión del coordinador tras las repruebas reales 4, 5 y 6: la ejecución de Coo que solo tenía que escribir la
// línea no escribió nada, con webhook 200, y desde aquí no se ven sus ejecuciones de Slack). La línea «Claude y Cursor están en ello,
// respuesta conjunta hacia las HH:MM» ya no depende de la routine de Coo: avisar-coo.sh llama a Coo UNA vez por hilo y lanza esto, que
// a los N s (COO_ESPERA_LINEA, 90) mira el hilo y, si nadie ha puesto la línea y Coo no ha dado aún la respuesta, la pone la oficina. Una vez por
// hilo (se apunta en conjunta.json); si Coo ya la puso o ya contestó, no sale otra.
// v706 (fase 2): la línea sale con el nombre configurado del coordinador («Coo» sin config)
const visible = (() => { try { return require("./coordinador.js").visible; } catch (e) { return (t) => String(t == null ? "" : t); } })();
const RE_LINEA = /respuesta conjunta hacia las \d{1,2}:\d{2}/i;
const textoLinea = (v) => { const l = (v && v.ias) || [], ias = l.length > 1 ? l.slice(0, -1).join(", ") + " y " + l[l.length - 1] : (l[0] || "Claude y Cursor");
  // v661 (PRJB-1483 19:20: «Humano: Claude y Cursor están en ello…» con su nombre, y no lo escribió él): sale con el prefijo de la oficina
  return visible(`🤖 Oficina: ${ias} ${/ y /.test(ias) ? "están" : "está"} en ello, respuesta conjunta hacia las ${(v && v.hora) || "HH:MM"} [lo hace: Coo — juntar la respuesta]`); };
// Coo escribe con su bot (SLACK_COO_ID) o con la cuenta de Humano a través de una app que no es la de la oficina («Enviado usando Cursor»)
const esDeCoo = (m, ids) => m.user === ids.coo || require("./ids-slack.js").esCooBot(m, { COO_BOT_ID: ids.cooBot, COO_APP_ID: ids.cooApp }) || (m.user === ids.humano && !!m.app_id && m.app_id !== ids.appOfi);
function apuntaLinea(hilo, o) {
  const home = o && o.home, m = lee(home), k = String(hilo);
  m[k] = { ...(m[k] || { t: (o && o.ahora) || Date.now(), ias: [], hora: "" }), linea: (o && o.ahora) || Date.now() };
  fs.mkdirSync(path.dirname(fich(home)), { recursive: true }); fs.writeFileSync(fich(home), JSON.stringify(m));
}
async function lineaPlanB(o) {
  const ids = { coo: "UCOO0000001", humano: "", appOfi: "AOFICINA001", ...(o.ids || {}) };
  if (o.espera > 0) await (o.dormir || ((ms) => new Promise((r) => setTimeout(r, ms))))(o.espera);
  const v = lee(o.home)[String(o.hilo)];
  if (v && v.linea) return "ya-puesta";
  let msgs = null; try { msgs = await o.leer(); } catch (e) { msgs = null; }
  const desp = (msgs || []).filter((m) => parseFloat(m.ts) > parseFloat(o.desde));
  if (desp.some((m) => RE_LINEA.test(m.text || ""))) { apuntaLinea(o.hilo, o); return "ya-en-el-hilo"; }
  // Coo ya ha dado la respuesta ([hecho]): un «están en ello» detrás sobraría. Un acuse suyo sin la línea no la sustituye.
  if (desp.some((m) => esDeCoo(m, ids) && /\[\s*hecho\b/i.test(m.text || ""))) return "coo-ya-contesto";
  // (si no se puede leer el hilo, se pone igual: a Coo se le dice que esa línea no la escriba él)
  const ok = await o.enviar(textoLinea(v)).catch(() => false);
  if (!ok) return "no-salio";
  apuntaLinea(o.hilo, o); return "puesta";
}
// Miquel punto 3: Coo es el bot Grok; GROK_ESPERA_LINEA manda y COO_ESPERA_LINEA sigue valiendo como alias (90 s por defecto)
function esperaLinea(e) { const v = e.GROK_ESPERA_LINEA !== undefined ? e.GROK_ESPERA_LINEA : e.COO_ESPERA_LINEA; return (v !== undefined ? +v : 90) * 1000; }
module.exports = { marca, activa, DURA, lineaPlanB, textoLinea, RE_LINEA, esperaLinea };
if (require.main === module) {
  const [, , que, hilo, a, b, c] = process.argv;
  if (que === "marca" && hilo) { marca(hilo, a, b); process.exit(0); }
  if (que === "activa" && hilo) { const v = activa(hilo, a); if (v) { process.stdout.write(v.hora || "-"); process.exit(0); } process.exit(1); }
  if (que === "linea" && hilo && a && b) {   // node conjunta.js linea <canal> <hilo> <ts del mensaje de Humano>   (hilo = argv[3]: aquí el canal)
    const canal = hilo, hi = a, desde = b, HOME = process.env.HOME || os.homedir();
    const env = {}; for (const f of ["canal-slack.env", "oficina-slack.env"]) try { for (const l of fs.readFileSync(path.join(HOME, ".config", f), "utf8").split("\n")) { const m = l.replace("\r", "").match(/^([A-Z_]+)=\s*["']?([^"'\s]*)/); if (m) env[m[1]] = m[2]; } } catch (e) {}
    const pruebas = process.env.CANAL_PRUEBAS === "1", API = pruebas ? process.env.SLACK_API_URL : "https://slack.com/api";
    const log = (t) => { try { fs.appendFileSync(path.join(HOME, ".canal-logs", "avisar-coo.log"), `${new Date().toISOString()} línea de la respuesta conjunta (plan B, hilo ${hi}): ${t}\n`); } catch (e) {} };
    if (!API) { log("sin Slack (pruebas sin SLACK_API_URL)"); process.exit(0); }
    const llama = async (metodo, tok, cuerpo) => { const r = await fetch(`${API}/${metodo}`, { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(20e3) }); return r.json(); };
    const espera = esperaLinea(process.env);
    lineaPlanB({ hilo: hi, desde, espera, home: HOME, ids: { humano: env.SLACK_HUMANO_ID || "", ...(env.SLACK_COO_ID ? { coo: env.SLACK_COO_ID } : {}), ...(env.OFICINA_APP_ID ? { appOfi: env.OFICINA_APP_ID } : {}), cooBot: env.COO_BOT_ID || "", cooApp: env.COO_APP_ID || "" },
      leer: async () => { const j = await llama("conversations.replies", env.SLACK_BOT_TOKEN, { channel: canal, ts: hi, limit: 200 }); if (!j.ok) throw new Error(j.error); return j.messages || []; },
      // v661: NUNCA con la cuenta de Humano (SLACK_USER_TOKEN): con el bot de la oficina y el prefijo «🤖 Oficina:» (la escucha no lo atiende)
      enviar: async (t) => { for (const tok of [env.SLACK_BOT_TOKEN].filter(Boolean)) { const j = await llama("chat.postMessage", tok, { channel: canal, thread_ts: hi, text: t }).catch(() => ({})); if (j.ok) return true; } return false; },
    }).then((r) => { log(r); process.exit(0); }, (e) => { log("error " + e.message); process.exit(1); });
  } else process.exit(2);
}
