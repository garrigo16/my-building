// aviso-caducidad.js - Miquel punto 6 (fase 2, 30/11): salud.js solo decía «token no válido» cuando el último Claude ya no
// había podido entrar. Ahora avisa ANTES: con la fecha en que caduca la sesión del CLI (refreshTokenExpiresAt de
// ~/.claude/.credentials.json, o CLAUDE_TOKEN_CADUCA si se usa CLAUDE_CODE_OAUTH_TOKEN), por el mismo «⚠/✘» de salud.js.
// Datos inventados y reloj fijo; no lee ninguna credencial real.
"use strict";
const fs = require("fs"), path = require("path");
const SALUD = path.join(__dirname, "..", "..", "herramientas", "salud.js");

module.exports = async ({ prueba, igual }) => {
  console.log("Miquel 6: aviso-caducidad de la CLI de Claude antes de que caduque");
  let s = {}; try { s = require(SALUD); } catch (e) {}
  const f = s.caducidadClaude || (() => ({ nivel: "sin función" }));
  const AHORA = Date.parse("2026-11-30T12:00:00Z"), DIA = 864e5;
  await prueba("aviso-caducidad: umbral de 3 días", () => igual(s.UMBRAL_CADUCIDAD_DIAS, 3));
  await prueba("aviso-caducidad: a 9 días, no avisa", () => igual(f(AHORA + 9 * DIA, AHORA).nivel, "bien"));
  await prueba("aviso-caducidad: a 3 días justos, aún no avisa", () => igual(f(AHORA + 3 * DIA, AHORA).nivel, "bien"));
  await prueba("aviso-caducidad: a 2 días y medio, avisa con los días que quedan", () => {
    const r = f(AHORA + 2.5 * DIA, AHORA);
    igual(r.nivel, "ojo"); igual(/caduca en 2 días/.test(r.texto), true); igual(/claude.*auth login|setup-token/.test(r.que || ""), true);
  });
  await prueba("aviso-caducidad: a 5 h, avisa en horas", () => { const r = f(AHORA + 5 * 3600e3, AHORA); igual(r.nivel, "ojo"); igual(/caduca en 5 h/.test(r.texto), true); });
  await prueba("aviso-caducidad: ya caducada, fallo con el remedio de hoy", () => {
    const r = f(AHORA - DIA, AHORA);
    igual(r.nivel, "fallo"); igual(/caducó/.test(r.texto), true); igual(/claude setup-token/.test(r.que || ""), true);
  });
  await prueba("aviso-caducidad: sin fecha, no inventa nada", () => igual(f(0, AHORA).nivel, "sin fecha"));
  await prueba("aviso-caducidad: el aviso de después (authClaude, «token no válido») sigue", () => {
    const src = fs.readFileSync(SALUD, "utf8");
    igual(/no pudo entrar: token no válido/.test(src), true); igual(/caducidadClaude\(/.test(src.split("Para trabajar")[1] || ""), true);
  });
  await prueba("aviso-caducidad: requerir salud.js no lo ejecuta", () => igual(typeof s.caducidadClaude, "function"));
};
