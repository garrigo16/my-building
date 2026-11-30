#!/usr/bin/env node
// crear-tema.js - v685: nada sale en Slack con el nombre de la persona si no lo ha escrito ella. Un tema que abre una IA se publica
// con el BOT de las IAs y lo dice («🤖 Tema abierto por …»), nunca con el token de la persona. El botón «Abrir tema» de la página,
// que pulsa la persona, sigue como estaba.
// Uso: node herramientas/crear-tema.js "<título>" "<objetivo>" [--quien "Claude (portátil)"] [--detalle "<texto>"] [--prueba] [--trabajando ["<qué hago>"]]
// Canal: SLACK_CANAL_ID del entorno o slack.canalId de herramientas/config.js. Secreto: SLACK_BOT_TOKEN de ~/.config/canal-slack.env
// (nunca se imprime). Códigos: 0 ok · 2 uso · 8 sin token · 9 Slack rechazó.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
function conf() { try { return require("./config.js").config(); } catch (e) { return null; } }
function texto({ titulo, objetivo, quien, detalle, persona }) {
  const l = [`*Hilo: ${String(titulo || "").replace(/\s+/g, " ").trim().slice(0, 90)}*`];
  if (objetivo) l.push(`🎯 Objetivo: ${String(objetivo).replace(/\s+/g, " ").trim().slice(0, 220)}`);
  l.push(`🤖 Tema abierto por ${quien || "Claude"} (una IA, no ${persona || "la persona"})`);
  if (detalle) l.push("", String(detalle).slice(0, 2500));
  return l.join("\n");
}
// qué token usa: SIEMPRE el del bot; si no hay, no publica (nunca cae al de la persona)
function tokenIA(leer = (f) => fs.readFileSync(f, "utf8"), home = os.homedir()) {
  let t = ""; try { for (const x of leer(path.join(home, ".config", "canal-slack.env")).split("\n")) { const m = x.replace("\r", "").match(/^\s*SLACK_BOT_TOKEN\s*=\s*["']?([^"'\s]+)/); if (m) t = m[1]; } } catch (e) {}
  return t;
}
// a qué canal: el del entorno o el de la configuración (nunca escrito aquí)
function canal(env = process.env, c = conf()) { return env.SLACK_CANAL_ID || (c && c.slack && c.slack.canalId) || ""; }
// v693 (jefe 12:35): un tema que la IA abre con el encargo ya en marcha sale «Trabajando» desde el primer momento: con --trabajando
// [«qué hago»] (al final; sin texto, el objetivo), al publicar se pone el latido (trabajando.js <ts> «qué hago» --quien <quien>).
const CON_VALOR = ["--quien", "--detalle"];
function opciones(a) {
  const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] || "" : ""; };
  const it = a.indexOf("--trabajando"), vt = it >= 0 && a[it + 1] && !a[it + 1].startsWith("--") ? a[it + 1] : null;
  const libres = a.filter((x, i) => !x.startsWith("--") && !CON_VALOR.includes(a[i - 1]) && !(vt !== null && i === it + 1));
  const [titulo, objetivo] = libres;
  return { titulo, objetivo, quien: opt("--quien"), detalle: opt("--detalle"), prueba: a.includes("--prueba"),
    trabajando: it < 0 ? null : String(vt || objetivo || titulo || "").trim() || "trabajando" };
}
// el latido, con el mismo nombre que firma el tema; sin --quien, el de trabajando.js. Devuelve [ok, salida]
function latido(ts, quien, que, run = require("child_process").spawnSync) {
  const args = [path.join(__dirname, "trabajando.js"), ts, que, ...(quien ? ["--quien", quien] : [])];
  const r = run(process.execPath, args, { encoding: "utf8", windowsHide: true, timeout: 120e3 });
  return [r.status === 0, String((r.stdout || "") + (r.stderr || "")).trim()];
}
module.exports = { texto, tokenIA, canal, opciones, latido };
if (require.main === module) (async () => {
  const o = opciones(process.argv.slice(2)), { titulo, objetivo } = o; if (!titulo) { console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(4, 5).join("\n")); process.exit(2); }
  const c = conf(), t = texto({ titulo, objetivo, quien: o.quien, detalle: o.detalle, persona: c && c.persona && c.persona.nombre });
  if (o.prueba) { console.log(t + (o.trabajando !== null ? `
(y latido «${o.trabajando}»${o.quien ? ` de ${o.quien}` : ""})` : "")); process.exit(0); }
  const tok = tokenIA(); if (!tok) { console.error("sin SLACK_BOT_TOKEN en ~/.config/canal-slack.env: no se publica (nunca con la cuenta de la persona)"); process.exit(8); }
  const ch = canal(process.env, c); if (!ch) { console.error("sin canal (SLACK_CANAL_ID o config.local.json)"); process.exit(2); }
  const r = await (await fetch("https://slack.com/api/chat.postMessage", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ channel: ch, text: t }) })).json().catch(() => ({ ok: false, error: "red" }));
  if (!r.ok) { console.error("Slack: " + r.error); process.exit(9); }
  console.log(`tema abierto como IA: ${r.ts}`);
  if (o.trabajando !== null) { const [ok, sal] = latido(r.ts, o.quien, o.trabajando); console.log(ok ? sal : `aviso: el tema está abierto pero el latido no se puso (${sal.slice(0, 200)}); ponlo a mano: node herramientas/trabajando.js ${r.ts} "<qué hago>"`); }
})();
