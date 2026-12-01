// gchat-leer.js - v770: «Traer ya» tiene que traer lo de Google Chat sin esperar a Charla:
// lee chat.google.com con un perfil de navegador PROPIO (~/.oficina/navegador-gchat; nunca el de las pruebas ni el de nadie), headless,
// solo lectura: no escribe, no contesta, no marca nada (abrir la lista no da por leído ningún mensaje). Devuelve las conversaciones con
// mensajes sin leer. La primera vez Humano inicia sesión en Google en ese perfil con gchat-login.cmd (doble clic): ventana normal.
//   node herramientas/gchat-leer.js            → JSON { ok, items:[{nombre,texto,hora}], motivo?, diag }
//   node herramientas/gchat-leer.js --login    → abre ESE perfil en chat.google.com con ventana (solo para iniciar sesión)
//   node herramientas/gchat-leer.js --volcado  → además guarda en %TEMP%\gchat-volcado.json (+ .png) lo que vio (para ajustar el lector; nombres reales: nunca al repo)
// Mismo navegador para login y lectura (navegadorCompleto(): Chrome, si no el Chromium de Playwright): las cookies son del binario.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const URL_CHAT = process.env.GCHAT_URL || "https://chat.google.com/";
const URL_LEER = process.env.GCHAT_URL || "https://chat.google.com/app/home";   // v789: siempre «Inicio": nunca abre una conversación (eso la daría por leída)
const perfil = () => process.env.GCHAT_PERFIL || path.join(os.homedir(), ".oficina", "navegador-gchat");
const VISTOS = () => process.env.GCHAT_VISTOS || path.join(os.homedir(), ".oficina", "gchat-vistos.json");
const VOLCADO = () => process.env.GCHAT_VOLCADO || path.join(os.tmpdir(), "gchat-volcado.json");   // v789: en %TEMP%, solo local
const navegador = () => process.env.GCHAT_NAV || require("../oficina/pruebas/navegadores.js").navegadorCompleto();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// ¿hay sesión guardada en el perfil? (sin ella ni se intenta: «sin-sesion» y el doble clic que toca)
const haySesion = (p = perfil()) => ["Default/Network/Cookies", "Default/Cookies"].some((f) => { try { return fs.statSync(path.join(p, f)).size > 0; } catch (e) { return false; } });
// v771 (login hasta chat.google.com/app/home y, en la lectura headless, «Sesión cerrada»: en el
// perfil quedaban OSID/NID/ACCOUNT_CHOOSER pero NINGUNA cookie de sesión de Google, SID/HSID/SSID/__Secure-1PSID…):
//  - login y lectura arrancan el MISMO navegador con los MISMOS flags; sin las credenciales ligadas al equipo (DBSC) de Google, que
//    atan la sesión a una clave del navegador con ventana: si el headless no la renueva, Google cierra la sesión y borra las SID.
//  - el perfil conserva las cookies de sesión al cerrar (restore_on_startup = 1): con SSO (SAML) Google puede darlas sin caducidad.
//  - antes de abrir Chat se mira que estén las SID (solo nombres): sin ellas, «sin-sesion» con el motivo exacto y sin tocar Google.
const FLAGS = ["--disable-features=EnableBoundSessionCredentials,DeviceBoundSessions,DeviceBoundSessionsRefreshQuota", "--no-first-run", "--no-default-browser-check"];
const SID = ["SID", "HSID", "SSID", "__Secure-1PSID", "__Secure-3PSID"];
const sidsDe = (cookies) => [...new Set((cookies || []).filter((c) => /(^|\.)google\.com$/.test(c.domain || "") && SID.includes(c.name)).map((c) => c.name))];
function guardaSesion(p = perfil()) {   // Default/Preferences → session.restore_on_startup = 1 (sin tocar lo demás)
  const f = path.join(p, "Default", "Preferences"); let j = {};
  try { j = JSON.parse(fs.readFileSync(f, "utf8")) || {}; } catch (e) {}
  if (j.session && j.session.restore_on_startup === 1) return false;
  j.session = { ...(j.session || {}), restore_on_startup: 1 };
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j)); return true; } catch (e) { return false; }
}
const LOG_COOKIES = () => process.env.GCHAT_LOG || path.join(os.homedir(), ".oficina", "gchat-sesion.log");
const anota = (s) => { try { fs.mkdirSync(path.dirname(LOG_COOKIES()), { recursive: true }); fs.appendFileSync(LOG_COOKIES(), `${new Date().toISOString()} ${s}\n`); } catch (e) {} };

// Se ejecuta DENTRO de la página. No depende de clases (cambian): roles y aria-label de la lista de conversaciones; «sin leer» por la
// etiqueta accesible (es/en) o porque el nombre va en negrita. Sin sesión: la página de cuentas de Google o un campo de correo.
// v789 (#317, volcado real: 0 de 75 con 1 sin leer en «Inicio»): las 75 eran la lista de la izquierda (primera línea el
// estado de la persona, «No disponible», o «No leídos») y las 25 de «Inicio»; ninguna con aria-label y la negrita no caía en las 6
// primeras cajas. Ahora: «sin leer» por data-is-unread="true" o el texto oculto «No leídos» (además de aria-label y negrita); texto por
// trozos del DOM (no innerText, que parte las menciones en líneas) quitando botones, tooltips y lo aria-hidden; ruido conocido fuera
// («Pulsa el tabulador…», «Resumir», «1 notificación», estado de la persona…); hora por data-display-timestamp (estable: «14 min»
// cambiaba en cada lectura y nuevos() lo daba por nuevo); la misma conversación a la izquierda y en «Inicio» sale una vez.
function horaDe(ms, ahora = Date.now()) {
  const o = { timeZone: "Europe/Madrid" }, d = new Date(ms), h = d.toLocaleTimeString("es-ES", { ...o, hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("es-ES", o) === new Date(ahora).toLocaleDateString("es-ES", o) ? h : d.toLocaleDateString("es-ES", { ...o, day: "2-digit", month: "2-digit" }) + " " + h;
}
const EXTRACTOR = `(() => {
  const host = location.hostname, horaDe = ${horaDe.toString()};
  if (/^accounts\\.google\\./.test(host) || document.querySelector('input[type=email]')) return { sesion: false, host, items: [], candidatos: 0 };
  const sel = '[role=listitem],[role=treeitem],[role=option],[role=row],[data-group-id]';
  const HORA = /^(\\d{1,2}[:.]\\d{2}(\\s?[ap]\\.?\\s?m\\.?)?|ayer|yesterday|ahora|now|lun|mar|mié|jue|vie|sáb|dom|mon|tue|wed|thu|fri|sat|sun|\\d{1,2}\\s?(min|h|d)|\\d{1,2}(\\s+de)?\\s+[a-zé]{3,}\\.?)$/i;
  const NOLEIDO = /\\b(unread|no le[ií]d[oa]s?|sin leer|mensajes? nuevos?|new messages?)\\b/i, MARCA = /^(no le[ií]d[oa]s?|unread|sin leer)$/i;
  const RUIDO = /^(pulsa (el )?tabulador.*|press tab.*|abrir en una ventana emergente|open in a pop-?up( window)?|opciones|options|m[aá]s opciones|more options|resumir|summari[sz]e|cerrar|close|\\d+ notificaci[oó]n(es)?|\\d+ notifications?|espacio|space|conversaci[oó]n de la reuni[oó]n|meeting chat|silenciado,?|muted,?|activo|active|ausente|away|no disponible|inactivo|inactive|no molestar|do not disturb|desconectado|offline)$/i;
  const trozos = (raiz) => { const out = [];
    const rec = (el) => { if (el.nodeType !== 1 || /^(BUTTON|SCRIPT|STYLE|svg|SVG|IMG)$/.test(el.tagName) || el.getAttribute('aria-hidden') === 'true' || el.getAttribute('role') === 'tooltip') return;
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const t = el.textContent.replace(/\\s+/g, ' ').trim(); if (t) out.push({ t, el }); return; }
      for (const c of el.children) rec(c); };
    rec(raiz); return out; };
  const porClave = new Map(); let candidatos = 0, inicio = 0;
  for (const e of document.querySelectorAll(sel)) {
    if (e.parentElement && e.parentElement.closest(sel)) continue;   // el de fuera manda
    const et = (e.getAttribute('aria-label') || '').trim(), tz = trozos(e);
    if (!et && !tz.length) continue; candidatos++;
    const attr = e.getAttribute('data-is-unread'); if (attr !== null) inicio++;
    const limpios = tz.filter((x) => !MARCA.test(x.t) && !RUIDO.test(x.t));
    const ts = +e.getAttribute('data-display-timestamp') || 0;
    const nombre = ((limpios.find((x) => !HORA.test(x.t)) || {}).t || et.split(',')[0] || '').replace(NOLEIDO, '').replace(/[,.]\\s*$/, '').trim();
    const horaT = (limpios.find((x) => HORA.test(x.t)) || {}).t || '';
    const texto = limpios.filter((x) => x.t !== nombre && x.t !== horaT).map((x) => x.t).join(' ').replace(/@ /g, '@').trim();
    const elN = (limpios.find((x) => x.t === nombre) || {}).el;
    const negrita = attr === null && !!elN && +getComputedStyle(elN).fontWeight >= 600;
    const noLeido = attr === 'true' || tz.some((x) => MARCA.test(x.t)) || NOLEIDO.test(et) || negrita;
    if (!nombre) continue;
    const k = e.getAttribute('data-group-id') || nombre, ya = porClave.get(k), it = { nombre, texto, hora: ts ? horaDe(ts) : horaT, ts, noLeido };
    if (!ya) porClave.set(k, it); else { ya.noLeido = ya.noLeido || noLeido; if (!ya.texto && texto) Object.assign(ya, { nombre, texto, hora: it.hora, ts: ts || ya.ts }); }
  }
  const items = [...porClave.values()].filter((x) => x.noLeido).sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .map((x) => ({ nombre: x.nombre.slice(0, 80), texto: (x.texto || 'sin vista previa').slice(0, 300), hora: String(x.hora).slice(0, 20) }));
  return { sesion: true, host, ruta: location.pathname, items, candidatos, inicio, titulo: document.title.slice(0, 80) };
})()`;

// v789 --volcado: lo que hay en la página para ajustar el lector (URL, marcos, roles y los candidatos con su HTML recortado). Solo local.
const VOLCAR = `(() => {
  const sel = '[role=listitem],[role=treeitem],[role=option],[role=row],[data-group-id]', txt = (e) => (e && (e.innerText || e.textContent) || "").trim();
  const cand = [...document.querySelectorAll(sel)].filter((e) => !(e.parentElement && e.parentElement.closest(sel)));
  const roles = {}; for (const e of document.querySelectorAll('[role]')) { const k = e.getAttribute('role'); roles[k] = (roles[k] || 0) + 1; }
  return { url: location.href, titulo: document.title, roles,
    marcos: [...document.querySelectorAll('iframe')].map((f) => ({ src: (f.src || '').slice(0, 200), name: f.name, aria: f.getAttribute('aria-label') })),
    candidatos: cand.slice(0, 120).map((e) => ({ tag: e.tagName, role: e.getAttribute('role'), aria: (e.getAttribute('aria-label') || '').slice(0, 300),
      attrs: [...e.attributes].map((a) => a.name + '=' + a.value.slice(0, 80)), lineas: txt(e).split(/\\n+/).slice(0, 10),
      pesos: [...e.querySelectorAll('*')].filter((s) => s.childElementCount === 0 && txt(s)).slice(0, 12).map((s) => [txt(s).slice(0, 60), getComputedStyle(s).fontWeight, s.tagName]),
      html: e.outerHTML.slice(0, 5000) })) };
})()`;

// solo lo que no se trajo antes (nombre + hora + texto); guarda la marca. Devuelve los nuevos.
function nuevos(items, { f = VISTOS(), ahora = Date.now() } = {}) {
  let v = {}; try { v = JSON.parse(fs.readFileSync(f, "utf8")) || {}; } catch (e) {}
  const out = [];
  for (const it of items || []) { const k = [it.nombre, it.hora, it.texto].join("|"); if (v[k]) continue; v[k] = ahora; out.push(it); }
  for (const k of Object.keys(v)) if (ahora - v[k] > 7 * 864e5) delete v[k];   // una semana basta
  try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); } catch (e) {}
  return out;
}

// La lectura: headless, perfil propio, sin ventana ni foco. Con el perfil en uso (la ventana de login abierta) Chrome no arranca otro.
async function leer({ tope = 30e3, volcado = false } = {}) {
  const nav = navegador(), p = perfil();
  if (!nav) return { ok: false, motivo: "sin-navegador", error: "no hay Chrome ni Chromium en este equipo" };
  if (!haySesion(p)) return { ok: false, motivo: "sin-sesion", error: "falta iniciar sesión en Google: doble clic en herramientas\\gchat-login.cmd" };
  try { fs.rmSync(path.join(p, "DevToolsActivePort"), { force: true }); } catch (e) {}
  guardaSesion(p);
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + p, ...FLAGS,
    "--disable-extensions", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null;
  try {
    let linea = ""; for (let i = 0; i < 100 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(p, "DevToolsActivePort"), "utf8"); } catch (e) {} if (pr.exitCode !== null) break; }
    if (!linea) return { ok: false, motivo: "perfil-en-uso", error: "el navegador de Google Chat no arranca (¿la ventana de login sigue abierta? ciérrala)" };
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const sids = sidsDe((await manda("Storage.getCookies")).cookies);
    anota(`antes de leer: SID de Google ${sids.length ? sids.join(",") : "NINGUNA"}`);
    if (!sids.length) return { ok: false, motivo: "sin-sesion", error: "Google cerró la sesión de este perfil (no quedan sus cookies SID): doble clic en herramientas\\gchat-login.cmd", diag: { sids: 0 } };
    const tid = (await manda("Target.createTarget", { url: "about:blank" })).targetId, S =(await manda("Target.attachToTarget", { targetId: tid, flatten: true })).sessionId;
    const ua = (await manda("Browser.getVersion")).userAgent.replace(/HeadlessChrome/g, "Chrome");   // Google no sirve Chat a «HeadlessChrome»
    await manda("Network.setUserAgentOverride", { userAgent: ua }, S); await manda("Page.enable", {}, S);
    await manda("Page.navigate", { url: URL_LEER }, S);
    const ev = async (x) => { const r = await manda("Runtime.evaluate", { expression: x, returnByValue: true }, S); return r.result && r.result.value; };
    const fin = Date.now() + tope; let r = null, quieto = 0, ult = -1;
    while (Date.now() < fin) {   // hasta que la lista se pinta y deja de cambiar (dos vueltas iguales) o el tope
      await espera(1500); try { r = await ev(EXTRACTOR); } catch (e) { r = null; }
      if (r && r.sesion === false) break;
      if (r && r.candidatos > 0) { quieto = r.candidatos === ult ? quieto + 1 : 0; ult = r.candidatos; if (quieto >= (r.inicio ? 1 : 3)) break; }
    }
    if (volcado) { try { const d = await ev(VOLCAR); let png = ""; try { png = (await manda("Page.captureScreenshot", { format: "png" }, S)).data; fs.writeFileSync(VOLCADO().replace(/\.json$/, ".png"), Buffer.from(png, "base64")); } catch (e) {}
      fs.writeFileSync(VOLCADO(), JSON.stringify({ t: Date.now(), r, d }, null, 1)); } catch (e) {} }
    if (!r) return { ok: false, motivo: "sin-pagina", error: "Google Chat no cargó en " + Math.round(tope / 1000) + " s" };
    if (r.sesion === false) return { ok: false, motivo: "sin-sesion", error: "la sesión de Google caducó: doble clic en herramientas\\gchat-login.cmd" };
    if (!r.candidatos) return { ok: false, motivo: "sin-lista", error: "no encuentro la lista de conversaciones (¿cambió Google Chat?)", diag: { titulo: r.titulo, host: r.host } };
    return { ok: true, items: r.items, diag: { candidatos: r.candidatos, host: r.host } };
  } catch (e) { return { ok: false, motivo: "error", error: String(e.message || e).slice(0, 200) }; }
  finally {
    // (v771: si una lectura le cierra la sesión a Google, aquí se ve: SID antes y después, solo nombres)
    try { if (ws && ws.readyState === 1) { const r2 = await Promise.race([new Promise((ok) => { const i = 1e6; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === i) ok(m.result); }; ws.send(JSON.stringify({ id: i, method: "Storage.getCookies" })); }), espera(3000)]);
      if (r2) { const s2 = sidsDe(r2.cookies); anota(`después de leer: SID de Google ${s2.length ? s2.join(",") : "NINGUNA"}`); } } } catch (e) {}
    try { ws && ws.close(); } catch (e) {} try { pr.kill(); } catch (e) {}
  }
}

// Login: ventana normal con ese perfil (lo lanza Humano con doble clic; nunca la oficina ni las pruebas)
function login() {
  const nav = navegador(); if (!nav) { console.log("No hay Chrome ni Chromium en este equipo."); process.exitCode = 1; return; }
  fs.mkdirSync(perfil(), { recursive: true }); guardaSesion();
  spawn(nav, ["--user-data-dir=" + perfil(), ...FLAGS, URL_CHAT], { windowsHide: true, detached: true, stdio: "ignore" }).unref();
  console.log("Abierto Google Chat con el perfil de la oficina: inicia sesión con tu cuenta de Google del trabajo y, cuando veas tus chats, cierra esa ventana.");
}

module.exports = { leer, nuevos, haySesion, EXTRACTOR, perfil, login, sidsDe, guardaSesion, FLAGS, horaDe, VOLCADO, URL_LEER };
if (require.main === module) {
  if (process.argv.includes("--login")) login();
  else leer({ volcado: process.argv.includes("--volcado") }).then((r) => console.log(JSON.stringify(r)));
}
