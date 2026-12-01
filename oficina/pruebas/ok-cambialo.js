// ok-cambialo.js - v641 (auditoría 25/11, punto 5). A las 17:27 Humano contestó a una petición de OK con la tarjeta «Cámbialo…»
// escribiendo «enviaselo». La oficina publicó «@Coo cámbialo: enviaselo»: para Coo (y para regla-ok.js) eso no era un OK, era un
// cambio sin decir cuál, y le volvió a pedir el OK. Un «Cámbialo» cuyo texto solo aprueba («enviaselo», «tal cual», «perfecto»…)
// es un OK: sale como «@Coo ok, enviaselo». Con un cambio de verdad (o aprobación más cambio) sigue siendo «cámbialo».
// La oficina de verdad en un proceso hijo, aislada (HOME temporal, Slack falso, sin bash): nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");
const R = require("../../herramientas/regla-ok.js");

const APRUEBA = ["enviaselo", "envíalo", "mándalo", "adelante", "ok", "sí", "dale", "tal cual", "perfecto", "ENVÍASELO", "Envíaselo, perfecto.", "Sí, TAL CUAL"];
const CAMBIA = ["quita la frase 2", "ponlo más corto", "enviaselo pero sin el punto 1", "Envíaselo sin el punto 1", "¿envíaselo?", "no lo envíes", "enviaselo a Eva"];

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v641: «Cámbialo» con un texto que solo aprueba es un OK");
  await prueba("v641: «@Coo cámbialo: enviaselo» (y envíalo, mándalo, adelante, ok, sí, dale, tal cual, perfecto, con mayúsculas o tildes) es un OK; «quita la frase 2», «ponlo más corto», «enviaselo pero sin el punto 1», cámbialo", () => {
    igual(typeof R.okDeCambialo, "function", "regla-ok.js sabe leer un «Cámbialo» (okDeCambialo)");
    for (const t of APRUEBA) {
      const sale = R.okDeCambialo(`@Coo cámbialo: ${t}`);
      casa(sale, /^@Coo ok\b/, `«@Coo cámbialo: ${t}» sale como OK`);
      igual(R.esOk(sale), true, `y es un OK para la oficina, la escucha y atender-slack.sh («${sale}»)`);
    }
    igual(R.okDeCambialo("@Coo cámbialo: enviaselo"), "@Coo ok, enviaselo", "las palabras de Humano siguen ahí, detrás del ok");
    igual(R.okDeCambialo("@Claude cambialo: OK"), "@Claude ok", "un «ok» solo, sin repetirlo");
    for (const t of CAMBIA) igual(R.okDeCambialo(`@Coo cámbialo: ${t}`), "", `«@Coo cámbialo: ${t}» sigue siendo cámbialo`);
    igual(R.okDeCambialo("@Coo cámbialo: "), "", "un «Cámbialo» vacío no es un OK");
    igual(R.okDeCambialo("@Coo enviaselo"), "", "solo toca los mensajes de la tarjeta «Cámbialo»");
  });

  await prueba("v641: desde la oficina de verdad, «@Coo cámbialo: enviaselo» se publica como «ok, enviaselo» (Coo lee un OK y no lo vuelve a pedir) y el tema sale de «te toca»; «cámbialo: quita la frase 2», tal cual", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "v641-")), LOG = path.join(d, "slack-publicado.log"), MARCA = path.join(d, "fetch-falso-cargado");
    fs.mkdirSync(path.join(d, ".config"));
    fs.writeFileSync(path.join(d, ".config", "canal-slack.env"), "SLACK_BOT_TOKEN=xoxb-falso-bot\r\n");
    fs.writeFileSync(path.join(d, ".config", "oficina-slack.env"), "SLACK_USER_TOKEN=xoxp-falso-oficina\r\n");
    const ahora = (global.FechaReal || Date).now() / 1000, RAIZ = (ahora - 3 * 3600).toFixed(6), RESP = (ahora - 2 * 3600).toFixed(6);
    const raiz = { ts: RAIZ, thread_ts: RAIZ, user: "UHUMANO0001", text: "*Hilo: Respuesta a Ximena*\n🎯 Objetivo: contestar a Ximena", reply_count: 1, latest_reply: RESP };
    const resp = { ts: RESP, thread_ts: RAIZ, user: "UCOO0000001", text: "Borrador para Ximena:\n> Hola Ximena, el test ya está arreglado en la V2.\n[te toca: ¿OK a enviar el borrador a Ximena?]" };
    const FF = path.join(d, "fetch-falso.js");
    // (lo que se publica entra en el hilo, como en Slack: así se ve si el tema sigue en «te toca»)
    fs.writeFileSync(FF, `const fs = require("fs"); fs.writeFileSync(${JSON.stringify(MARCA)}, "sí");
const R = (j) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) });
let n = 0; const mios = [];
globalThis.fetch = async (url, o = {}) => {
  if (!/^https:\\/\\/slack\\.com\\/api\\//.test(String(url))) throw new Error("fetch no permitido en la prueba");
  const m = String(url).slice(22).split("?")[0], q = new URLSearchParams(String(url).split("?")[1] || "");
  if (m === "chat.postMessage") { const b = JSON.parse(o.body), ts = (${Number(RESP)} + 60 * ++n).toFixed(6); fs.appendFileSync(${JSON.stringify(LOG)}, JSON.stringify(b) + "\\n");
    mios.push({ ts, thread_ts: b.thread_ts, user: "UHUMANO0001", text: b.text }); return R({ ok: true, ts }); }
  if (m === "conversations.history") return R({ ok: true, messages: q.get("channel") === "CCANAL00001" ? [${JSON.stringify(raiz)}] : [], has_more: false });
  if (m === "conversations.replies") return R({ ok: true, messages: [${JSON.stringify(raiz)}, ${JSON.stringify(resp)}, ...mios], has_more: false });
  return R({ ok: true });
};
`);
    const puerto = await new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
    const t0 = Date.now();
    const p = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { windowsHide: true, stdio: "ignore",
      env: { ...process.env, OFICINA_SIN_AL_DIA: "1", OFICINA_RELEVO_LANZA: "directo", HOME: d, USERPROFILE: d, OFICINA_PORT: String(puerto), OFICINA_REPO: path.join(d, "no-hay-repo"), CANAL_BASH: path.join(d, "no-existe", "bash.exe"), NODE_OPTIONS: `--require "${FF.replace(/\\/g, "/")}"` } });
    const pide = (metodo, ruta, cuerpo, cab = {}) => new Promise((r) => {
      const q = http.request({ host: "127.0.0.1", port: puerto, method: metodo, path: ruta, headers: { "Content-Type": "application/json", ...cab } }, (x) => {
        let b = ""; x.on("data", (c) => b += c).on("end", () => { let j = null; try { j = JSON.parse(b); } catch (e) {} r({ st: x.statusCode, j }); }); });
      q.on("error", () => r({ st: 0, j: null })); if (cuerpo) q.write(JSON.stringify(cuerpo)); q.end(); });
    const DE_LA_PAGINA = { Host: `127.0.0.1:${puerto}`, Origin: `http://127.0.0.1:${puerto}`, "Sec-Fetch-Site": "same-origin" };
    const publicados = () => { try { return fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
    // (de noche la caja es «esperando» por el horario: lo que cuenta es por qué)
    const toca = (h) => h.caja === "toca" || h.cajaPor === "depende de ti";
    const tema = async () => { const r = await pide("GET", "/api/estado"); return ((r.j && r.j.hilos) || []).find((h) => h.ts === RAIZ); };
    try {
      let h = null;
      for (let i = 0; i < 60; i++) { await new Promise((x) => setTimeout(x, 750)); h = await tema(); if (h) break; }
      igual([fs.existsSync(MARCA), !!h], [true, true], "el Slack falso está puesto y la oficina ve el tema (si no, no sigue)");
      if (!h) return;
      igual(toca(h), true, `antes de contestar: te toca dar el OK al borrador (${h.estado}, ${h.cajaPor}, ${h.motivo})`);
      const k = ((await pide("GET", "/api/estado")).j.envio || {}).k;
      let r = await pide("POST", "/api/enviar", { k, hilo: RAIZ, texto: "@Coo cámbialo: enviaselo" }, DE_LA_PAGINA);
      const p1 = (publicados()[0] || {}).text || "";
      igual([r.st, p1], [200, "<@UCOO0000001> ok, enviaselo"], "«Cámbialo: enviaselo» se publica como un OK a Coo");
      igual(require("../server.js").esOkHumano(p1), true, "y la oficina lo cuenta como OK");
      for (let i = 0; i < 20; i++) { await new Promise((x) => setTimeout(x, 750)); h = await tema(); if (h && !toca(h)) break; }
      igual(!!h && !toca(h), true, `tras el OK el tema ya no está en «te toca» (${h && h.estado}, ${h && h.cajaPor}, ${h && h.motivo})`);
      r = await pide("POST", "/api/enviar", { k, hilo: RAIZ, texto: "@Coo cámbialo: enviaselo pero sin el punto 1" }, DE_LA_PAGINA);
      igual([r.st, (publicados()[1] || {}).text], [200, "<@UCOO0000001> cámbialo: enviaselo pero sin el punto 1"], "aprobación más cambio: sigue siendo cámbialo, tal cual");
    } finally {
      try { p.kill(); } catch (e) {} await new Promise((x) => setTimeout(x, 400));
      for (const f of fs.readdirSync(os.tmpdir())) if (/^slack-(mencion|relanzo|cursor)-\d+-/.test(f)) { const q = path.join(os.tmpdir(), f); try { if (fs.statSync(q).mtimeMs >= t0) fs.unlinkSync(q); } catch (e) {} }
      fs.rmSync(d, { recursive: true, force: true });
    }
  });
};
