// sandbox-dev.js - v750: la sandbox de desarrollo PROPIA de cada uno (su alias de sf) ya no se escribe en
// regla-ok.js, guardia-sf.js ni atender-slack.sh (al actualizar se pisaba): va en config.local.json, como los IDs de Slack (ids-slack.js):
//   { "sandbox": "<ALIAS>" }
// Con ella, un OK que nombra ese alias abre las escrituras SOLO en esa sandbox, con las mismas reglas que QA/UAT (OK de Humano, un único
// entorno, --target-org exacto). Nunca producción: un nombre con «prod» (PRODOCA, PROD, PRODUCCION…), QA, UAT o algo que no sea un alias
// simple se rechaza con aviso y queda como si no hubiera clave. Sin clave (o sin fichero): todo exactamente como antes.
// Uso en shell: eval "$(node sandbox-dev.js --sh)"  ->  export SANDBOX_DEV='<ALIAS>' (vacío si no hay o no vale).
"use strict";
const fs = require("fs"), path = require("path");
const RESERVADOS = new Set(["QA", "UAT", "SIN-ORG-INDICA-TARGET-ORG"]);

// ¿Por qué no vale este nombre? "" si vale.
function motivoRechazo(n) {
  const s = String(n || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(s)) return `«${s}» no es un alias de sf simple (letras, números, _ o -)`;
  if (/prod/i.test(s) || /producci/i.test(s)) return `«${s}» nombra producción: la sandbox de desarrollo nunca puede ser producción`;
  if (RESERVADOS.has(s.toUpperCase())) return `«${s}» ya es un entorno compartido, no una sandbox propia`;
  return "";
}

function leeSandbox({ dir = __dirname, env = process.env, leer = (f) => fs.readFileSync(f, "utf8") } = {}) {
  const cand = env.EDIFICIO_CONFIG === "ninguno" ? [] : [env.EDIFICIO_CONFIG, path.join(dir, "..", "config.local.json"), path.join(dir, "..", "oficina", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) {
    try {
      const x = JSON.parse(String(leer(f)).replace(/^﻿/, ""));
      if (!x || typeof x !== "object") continue;
      if (x.sandbox == null || String(x.sandbox).trim() === "") return { sandbox: "", aviso: "", fichero: f };
      const n = String(x.sandbox).trim(), m = motivoRechazo(n);
      return m ? { sandbox: "", aviso: `sandbox de config.local.json rechazada: ${m}`, fichero: f } : { sandbox: n, aviso: "", fichero: f };
    } catch (e) {}
  }
  return { sandbox: "", aviso: "", fichero: "" };
}

let cache = null;
// La sandbox válida de este equipo ("" si no hay). Avisa una vez por stderr si la clave se rechaza.
function sandbox(opc) {
  if (opc) return leeSandbox(opc).sandbox;
  if (cache === null) { const r = leeSandbox(); if (r.aviso) try { process.stderr.write("sandbox-dev: " + r.aviso + "\n"); } catch (e) {} cache = r.sandbox; }
  return cache;
}

module.exports = { leeSandbox, motivoRechazo, sandbox };

if (require.main === module && process.argv[2] === "--sh") {
  const r = leeSandbox();
  if (r.aviso) process.stderr.write("sandbox-dev: " + r.aviso + "\n");
  process.stdout.write(`export SANDBOX_DEV='${r.sandbox}'\n`);
} else if (require.main === module && process.argv[2] === "--nombre") {   // solo el nombre ("" si no hay o no vale), para $(...)
  const r = leeSandbox();
  if (r.aviso) process.stderr.write("sandbox-dev: " + r.aviso + "\n");
  process.stdout.write(r.sandbox);
}
