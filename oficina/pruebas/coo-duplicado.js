// coo-duplicado.js - v779: Coo publicó dos veces el mismo texto con su conector (cuenta de Humano + app), con 24 s de
// diferencia, tras un solo aviso de la oficina. Ahora: 1) la oficina se queda con uno (en la sala y en lo que se cuenta); con 5 min
// de diferencia, los dos; 2) su propio envío al hilo no sale dos veces en 2 min; 3) a Coo se le dice «publica UNA sola vez».
// Sin Slack: fetch de mentira; el aviso a Coo con un webhook falso local.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");
const S = require("../server.js");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v779: el mismo texto de la misma app en el mismo hilo en menos de 2 min cuenta una vez; Coo publica una sola vez");
  const TEXTO = "Coo: Texto rehecho para Persona1 como tu jefe, sin comprometerte en persona.\n\n> Persona1, para los certificados que caducan a fin de mes te propongo una única ventana.";
  const coo = (ts, text = TEXTO) => ({ type: "message", user: "UHUMANO0001", app_id: "ACONECTOR01", text, ts, thread_ts: "1699973498.085219" });

  await prueba("v779: los dos mensajes de Coo (1700000000.953799 y 1700000024.232119, 24 s) → uno, el primero; con 5 min → dos", () => {
    igual(typeof S.quitaRepetidos, "function", "hay un filtro de repetidos");
    const r = S.quitaRepetidos([coo("1700000000.953799"), coo("1700000024.232119")]);
    igual(r.map((m) => m.ts), ["1700000000.953799"], "24 s: se queda el primero");
    const c = S.quitaRepetidos([coo("1700000000.953799"), coo("1700000300.953799")]);
    igual(c.map((m) => m.ts), ["1700000000.953799", "1700000300.953799"], "control, 5 min: los dos");
    const p = S.quitaRepetidos([{ user: "UHUMANO0001", text: "??", ts: "1700000000.953799" }, { user: "UHUMANO0001", text: "??", ts: "1700000024.232119" }]);
    igual(p.length, 2, "una persona que repite (sin app): los dos");
    const o = S.quitaRepetidos([coo("1700000000.953799"), coo("1700000024.232119", TEXTO + " Cambio.")]);
    igual(o.length, 2, "textos distintos: los dos");
  });

  await prueba("v779: leerSlack con el hilo de Certificados: Coo repetido a 24 s cuenta una vez; en otro hilo, a 5 min, dos", async () => {
    const f0 = global.fetch, ahoraR = Date.now() / 1000, t0 = process.env.OFICINA_PRUEBA_SLACK_TOKEN;
    process.env.OFICINA_PRUEBA_SLACK_TOKEN = "xoxb-de-mentira";   // sin depender del token de verdad del equipo (fetch es falso)
    const R1 = (ahoraR - 3 * 3600).toFixed(6), R2 = (ahoraR - 3 * 3600 + 7).toFixed(6);
    const a1 = (ahoraR - 1800).toFixed(6), a2 = (+a1 + 23.278320).toFixed(6), b2 = (+a1 + 300).toFixed(6);
    const raiz = (ts, latest) => ({ type: "message", user: "UHUMANO0001", text: `*Hilo: Certificados ${ts}*`, ts, thread_ts: ts, reply_count: 2, latest_reply: latest });
    const raices = [raiz(R1, a2), raiz(R2, b2)];
    const resp = { [R1]: [coo(a1), coo(a2)], [R2]: [coo(a1), coo(b2)] };
    global.fetch = async (url) => {
      const u = new URL(url), met = u.pathname.split("/").pop(), q = Object.fromEntries(u.searchParams);
      const body = met === "conversations.history" ? { ok: true, messages: raices }
        : { ok: true, messages: [raices.find((r) => r.ts === q.ts), ...(resp[q.ts] || []).map((m) => ({ ...m, thread_ts: q.ts }))] };
      return { status: 200, headers: { get: () => null }, json: async () => body };
    };
    try {
      const hs = await S.leerSlack(), h1 = hs.find((h) => h.ts === R1), h2 = hs.find((h) => h.ts === R2);
      igual([h1 && h1.msgs.length, h1 && h1.msgs.filter((m) => m.quien === "Coo").length], [2, 1], "Certificados: la raíz y un solo mensaje de Coo");
      igual(h2 && h2.msgs.filter((m) => m.quien === "Coo").length, 2, "control, 5 min: los dos de Coo");
    } finally { global.fetch = f0; if (t0 === undefined) delete process.env.OFICINA_PRUEBA_SLACK_TOKEN; else process.env.OFICINA_PRUEBA_SLACK_TOKEN = t0; }
  });

  await prueba("v779: el envío de la oficina al hilo es idempotente: el mismo texto al mismo hilo en 2 min no sale otra vez", () => {
    igual(typeof S.reservaEnvio, "function", "hay una reserva de envío");
    const mapa = new Map(), H = "1699973498.085219", t0 = 1700000000953;
    const a = S.reservaEnvio(H, TEXTO, t0, mapa); a.apunta("1700000000.953799");
    const b = S.reservaEnvio(H, TEXTO, t0 + 23278, mapa);
    igual([a.repetido, b.repetido, b.ts, b.hace], [false, true, "1700000000.953799", 23], "a los 24 s: repetido, con el enlace del primero");
    igual(S.reservaEnvio("1699882629.822259", TEXTO, t0 + 30000, mapa).repetido, false, "a otro hilo sí sale");
    igual(S.reservaEnvio(H, TEXTO, t0 + 300000, mapa).repetido, false, "control, 5 min: sale otra vez");
    const m2 = new Map(), c = S.reservaEnvio(H, "hola", t0, m2); c.suelta();
    igual(S.reservaEnvio(H, "hola", t0 + 1000, m2).repetido, false, "si Slack lo rechazó (se suelta), se puede reintentar");
    const src = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8"), env = src.slice(src.indexOf("function enviar(req, res)"), src.indexOf("function temaDeIA("));
    igual(env.indexOf("reservaEnvio(hilo, t)") > 0 && env.indexOf("reservaEnvio(hilo, t)") < env.indexOf("slackPost("), true, "POST /api/enviar reserva antes de publicar");
  });

  await prueba("v779: a Coo se le dice «publica UNA sola vez; si falla, lee el hilo antes de reintentar» (webhook falso)", async () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "coo-dup-")), H = path.join(T, "herr"), HOME = path.join(T, "home"), recibidos = [];
    const srv = http.createServer((q, r) => { let b = ""; q.on("data", (x) => b += x).on("end", () => { recibidos.push(b); r.statusCode = 200; r.end("{}"); }); });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    try {
      for (const d of [H, path.join(HOME, ".config"), path.join(HOME, ".canal-logs")]) fs.mkdirSync(d, { recursive: true });
      for (const s of ["avisar-coo.sh", "freno.sh", "formato-para-humano.txt", "llano.js"]) fs.copyFileSync(path.join(HERR, s), path.join(H, s));
      fs.writeFileSync(path.join(H, "responder-slack.sh"), "#!/usr/bin/env bash\nexit 0\n");
      fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), `SLACK_HUMANO_ID=U0HUMANO1\nCOO_WEBHOOK_URL=http://127.0.0.1:${srv.address().port}/webhook\nCOO_WEBHOOK_KEY=clave-de-prueba\n`);
      await new Promise((res) => spawn("bash", [path.join(H, "avisar-coo.sh"), "C0PRUEBA", "1699973498.085219", "Humano", "1699999960.033000"], { windowsHide: true, env: { ...process.env, HOME } }).on("exit", res));
      igual(recibidos.length, 1, "un aviso a Coo");
      const j = JSON.parse(recibidos[0] || "{}");
      casa(j.instruccion, /Publica UNA sola vez; si falla, lee el hilo antes de reintentar/, "en la instrucción");
      casa(j.una_vez, /UNA sola vez/, "y en su campo aparte");
    } finally { srv.close(); fs.rmSync(T, { recursive: true, force: true }); }
  });
};
