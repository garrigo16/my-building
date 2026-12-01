// gchat-sesion.js - v771: Humano inició sesión con gchat-login.cmd (hasta chat.google.com/app/home) y la
// lectura headless salía «la sesión de Google caducó»: en el perfil quedaban OSID/NID/ACCOUNT_CHOOSER y NINGUNA cookie SID de Google
// (SID, HSID, SSID, __Secure-1PSID…). Ahora: login y lectura con los mismos flags (sin credenciales ligadas al equipo, DBSC), el perfil
// guarda las cookies de sesión al cerrar (restore_on_startup = 1) y, sin SID, el lector dice el motivo exacto sin abrir Google. Todo
// falso: perfil temporal, sin navegador.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const G = require("../../herramientas/gchat-leer.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v771: la sesión de Google del lector de Google Chat (SID, flags y cookies de sesión)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "gchat-ses-"));
  try {
    await prueba("v771: sidsDe solo cuenta las cookies de sesión de Google (las de OSID/NID/ACCOUNT_CHOOSER no son sesión)", () => {
      const sin = [{ domain: "chat.google.com", name: "OSID" }, { domain: ".google.com", name: "NID" }, { domain: "accounts.google.com", name: "ACCOUNT_CHOOSER" }, { domain: ".otro.com", name: "SID" }];
      igual(typeof G.sidsDe === "function" && G.sidsDe(sin), [], "un perfil sin SID");
      igual(typeof G.sidsDe === "function" && G.sidsDe([...sin, { domain: ".google.com", name: "SID" }, { domain: ".google.com", name: "__Secure-1PSID" }]), ["SID", "__Secure-1PSID"], "con sesión");
    });
    await prueba("v771: el perfil guarda las cookies de sesión al cerrar (restore_on_startup = 1) sin tocar el resto de preferencias", () => {
      const p = path.join(T, "perfil"), f = path.join(p, "Default", "Preferences");
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ profile: { name: "x" }, session: { otra: 2 } }));
      igual(typeof G.guardaSesion === "function" && G.guardaSesion(p), true, "lo cambia");
      const j = JSON.parse(fs.readFileSync(f, "utf8"));
      igual([j.session.restore_on_startup, j.session.otra, j.profile.name], [1, 2, "x"], "preferencias");
      igual(G.guardaSesion(p), false, "la segunda vez no reescribe");
    });
    await prueba("v771: login y lectura usan los mismos flags, sin las credenciales ligadas al equipo (DBSC) de Google", () => {
      const src = fs.readFileSync(require.resolve("../../herramientas/gchat-leer.js"), "utf8");
      igual(Array.isArray(G.FLAGS) && G.FLAGS.some((f) => /^--disable-features=.*EnableBoundSessionCredentials/.test(f)), true, "flag DBSC");
      igual((src.match(/\.\.\.FLAGS/g) || []).length, 2, "login y lectura con ...FLAGS");
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
