// grok-alias.js - feedback de Miquel, punto 3: Coo es el bot Grok, así que sus variables COO_* tienen GROK_* como alias.
// Si existe GROK_X manda; si no, vale COO_X (nadie se queda sin servicio). Webhook (avisar-coo.sh) de punta a punta con un
// webhook falso local, la espera de la línea conjunta (conjunta.js) y el plazo (avisar-coo.sh). Datos inventados; nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual }) => {
  console.log("GROK_* como alias de COO_*");
  await prueba("Miquel 3: webhook de Coo con solo GROK_*, con solo COO_* y con los dos (gana GROK_*)", async () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "grok-alias-")), H = path.join(T, "herr"), HOME = path.join(T, "home");
    const recibidos = [];
    const srv = http.createServer((q, r) => { let b = ""; q.on("data", (x) => b += x).on("end", () => { recibidos.push(q.url + " " + q.headers.authorization); r.statusCode = 200; r.end("{}"); }); });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    try {
      for (const d of [H, path.join(HOME, ".config"), path.join(HOME, ".canal-logs")]) fs.mkdirSync(d, { recursive: true });
      for (const s of ["avisar-coo.sh", "freno.sh", "formato-para-humano.txt", "llano.js"]) fs.copyFileSync(path.join(HERR, s), path.join(H, s));
      fs.writeFileSync(path.join(H, "responder-slack.sh"), "#!/usr/bin/env bash\nexit 0\n");
      const U = `http://127.0.0.1:${srv.address().port}`;
      const lanza = (lineas, hilo) => new Promise((res) => {
        fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), ["SLACK_HUMANO_ID=U0HUMANO1", ...lineas].join("\n") + "\n");
        const env = { ...process.env, HOME }; for (const k of Object.keys(env)) if (/^(COO|GROK)_/.test(k)) delete env[k];
        spawn("bash", [path.join(H, "avisar-coo.sh"), "C0PRUEBA", hilo, "Humano", hilo], { windowsHide: true, env }).on("exit", res);
      });
      await lanza([`GROK_WEBHOOK_URL=${U}/grok`, "GROK_WEBHOOK_KEY=clave-grok"], "1794960000.000100");
      await lanza([`COO_WEBHOOK_URL=${U}/coo`, "COO_WEBHOOK_KEY=clave-coo"], "1794960000.000200");
      await lanza([`COO_WEBHOOK_URL=${U}/coo`, "COO_WEBHOOK_KEY=clave-coo", `GROK_WEBHOOK_URL=${U}/grok`, "GROK_WEBHOOK_KEY=clave-grok"], "1794960000.000300");
      igual(recibidos, ["/grok Bearer clave-grok", "/coo Bearer clave-coo", "/grok Bearer clave-grok"], "solo GROK_*, solo COO_*, los dos → GROK_*");
    } finally { srv.close(); fs.rmSync(T, { recursive: true, force: true }); }
  });
  await prueba("Miquel 3: espera de la línea conjunta (conjunta.js): GROK_ESPERA_LINEA manda, COO_ESPERA_LINEA sigue valiendo, 90 s por defecto", async () => {
    const { esperaLinea } = require(path.join(HERR, "conjunta.js"));
    igual(typeof esperaLinea, "function", "conjunta.js exporta esperaLinea");
    if (typeof esperaLinea !== "function") return;
    igual([esperaLinea({ GROK_ESPERA_LINEA: "5" }), esperaLinea({ COO_ESPERA_LINEA: "7" }), esperaLinea({ COO_ESPERA_LINEA: "7", GROK_ESPERA_LINEA: "5" }), esperaLinea({}), esperaLinea({ GROK_ESPERA_LINEA: "0" })],
      [5000, 7000, 5000, 90000, 0], "solo GROK, solo COO, los dos, ninguno, GROK a 0");
  });
  await prueba("Miquel 3: avisar-coo.sh lee GROK_PLAZO_MIN y GROK_ESPERA_LINEA del .env y GROK_PLAZO_MIN manda sobre COO_PLAZO_MIN", async () => {
    const t = fs.readFileSync(path.join(HERR, "avisar-coo.sh"), "utf8");
    const pide = (t.match(/lee_env "\$CFG" ([A-Z_ ]+)/) || [])[1] || "";
    igual(["GROK_PLAZO_MIN", "GROK_ESPERA_LINEA", "COO_PLAZO_MIN", "COO_ESPERA_LINEA"].filter((k) => !pide.split(" ").includes(k)), [], "claves que lee_env no pide");
    igual(/\$\{GROK_PLAZO_MIN:-\$\{COO_PLAZO_MIN:-20\}\}/.test(t), true, "plazo: GROK_PLAZO_MIN, si no COO_PLAZO_MIN, si no 20");
  });
};
