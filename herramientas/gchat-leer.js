// gchat-leer.js - v770: «Traer ya» tiene que traer lo de Google Chat sin esperar a Charla:
// lee chat.google.com con un perfil de navegador PROPIO (~/.oficina/navegador-gchat; nunca el de las pruebas ni el de nadie), headless,
// solo lectura: no escribe, no contesta, no marca nada (abrir la lista no da por leído ningún mensaje). Devuelve las conversaciones con
// mensajes sin leer. La primera vez Humano inicia sesión en Google en ese perfil con gchat-login.cmd (doble clic): ventana normal.
//   node herramientas/gchat-leer.js            → JSON { ok, items:[{nombre,texto,hora}], motivo?, diag }
//   node herramientas/gchat-leer.js --login    → abre ESE perfil en chat.google.com con ventana (solo para iniciar sesión)
//   node herramientas/gchat-leer.js --volcado  → además guarda en ~/.oficina/gchat-volcado.json lo que vio (para ajustar el lector)
// Mismo navegador para login y lectura (navegadorCompleto(): Chrome, si no el Chromium de Playwright): las cookies son del binario.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const URL_CHAT = process.env.GCHAT_URL || "https://chat.google.com/";
const perfil = () => process.env.GCHAT_PERFIL || path.join(os.homedir(), ".oficina", "navegador-gchat");
const VISTOS = () => process.env.GCHAT_VISTOS || path.join(os.homedir(), ".oficina", "gchat-vistos.json");
const VOLCADO = () => path.join(os.homedir(), ".oficina", "gchat-volcado.json");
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
const EXTRACTOR = `(() => {
  const host = location.hostname, txt = (e) => (e && (e.innerText || e.textContent) || "").trim();
  if (/^accounts\\.google\\./.test(host) || document.querySelector('input[type=email]')) return { sesion: false, host, items: [], candidatos: 0 };
  const sel = '[role=listitem],[role=treeitem],[role=option],[role=row],[data-group-id]';
  const vistos = new Set(), items = []; let candidatos = 0;
  const HORA = /^(\\d{1,2}[:.]\\d{2}( ?[ap]\\.? ?m\\.?)?|ayer|yesterday|ahora|now|lun|mar|mié|jue|vie|sáb|dom|mon|tue|wed|thu|fri|sat|sun|\\d{1,2}( de)? [a-zé]{3,})\\b/i;
  const NOLEIDO = /\\b(unread|no le[ií]d[oa]s?|sin leer|mensajes? nuevos?|new messages?)\\b/i;
  for (const e of document.querySelectorAll(sel)) {
    if (e.parentElement && e.parentElement.closest(sel)) continue;   // el de fuera manda
    const et = (e.getAttribute('aria-label') || '').trim(), lin = txt(e).split(/\\n+/).map((s) => s.trim()).filter(Boolean);
    if (!et && !lin.length) continue; candidatos++;
    const negrita = [...e.querySelectorAll('span,div')].slice(0, 6).some((s) => +getComputedStyle(s).fontWeight >= 600 && txt(s) && txt(s) === lin[0]);
    if (!(NOLEIDO.test(et) || negrita)) continue;
    const nombre = (lin[0] || et.split(',')[0] || '').replace(NOLEIDO, '').replace(/[,.]\\s*$/, '').trim();
    const hora = lin.find((s) => HORA.test(s)) || '';
    const texto = lin.slice(1).filter((s) => s !== hora && !NOLEIDO.test(s)).sort((a, b) => b.length - a.length)[0] || '';
    if (!nombre || vistos.has(nombre + '|' + texto)) continue; vistos.add(nombre + '|' + texto);
    items.push({ nombre: nombre.slice(0, 80), texto: texto.slice(0, 300), hora: hora.slice(0, 20) });
  }
  return { sesion: true, host, items, candidatos, titulo: document.title.slice(0, 80) };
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
    await manda("Page.navigate", { url: URL_CHAT }, S);
    const ev = async (x) => { const r = await manda("Runtime.evaluate", { expression: x, returnByValue: true }, S); return r.result && r.result.value; };
    const fin = Date.now() + tope; let r = null, quieto = 0, ult = -1;
    while (Date.now() < fin) {   // hasta que la lista se pinta y deja de cambiar (dos vueltas iguales) o el tope
      await espera(1500); try { r = await ev(EXTRACTOR); } catch (e) { r = null; }
      if (r && r.sesion === false) break;
      if (r && r.candidatos > 0) { quieto = r.candidatos === ult ? quieto + 1 : 0; ult = r.candidatos; if (quieto >= 1) break; }
    }
    if (volcado) { try { const d = await ev(`[...document.querySelectorAll('[role],[aria-label]')].slice(0,400).map(e=>[e.tagName,e.getAttribute('role'),(e.getAttribute('aria-label')||'').slice(0,160)])`); fs.writeFileSync(VOLCADO(), JSON.stringify({ t: Date.now(), r, d }, null, 1)); } catch (e) {} }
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
  spawn(nav, ["--user-data-dir=" + perfil(), ...FLAGS, URL_CHAT], { detached: true, stdio: "ignore" }).unref();
  console.log("Abierto Google Chat con el perfil de la oficina: inicia sesión con tu cuenta de Google del trabajo y, cuando veas tus chats, cierra esa ventana.");
}

module.exports = { leer, nuevos, haySesion, EXTRACTOR, perfil, login, sidsDe, guardaSesion, FLAGS };
if (require.main === module) {
  if (process.argv.includes("--login")) login();
  else leer({ volcado: process.argv.includes("--volcado") }).then((r) => console.log(JSON.stringify(r)));
}
