// ruta-windows-emoji.js - v670. Dos fallos vistos en el hilo de un tema: (1) un texto con una ruta de Windows enviado desde la
// oficina llegaba sin barras invertidas («C:Usershumano.claude…»); (2) la vista enseñaba los «:shortcodes:» de Slack crudos.
// La oficina de verdad en un proceso hijo, aislada (HOME temporal, Slack falso): nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");

const RUTA = "C:\\Users\\humano\\.claude\\relevo\\salida\\x.csv";

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v670: rutas de Windows y emojis en el hilo");
  await prueba("v670: una ruta de Windows enviada desde la oficina se publica con sus barras y vuelve igual a la vista; los :shortcodes: de Slack se pintan como emoji (los desconocidos se quedan)", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "v670-")), LOG = path.join(d, "slack-publicado.log"), MARCA = path.join(d, "fetch-falso-cargado");
    fs.mkdirSync(path.join(d, ".config"));
    fs.writeFileSync(path.join(d, ".config", "canal-slack.env"), "SLACK_BOT_TOKEN=xoxb-falso-bot\r\n");
    fs.writeFileSync(path.join(d, ".config", "oficina-slack.env"), "SLACK_USER_TOKEN=xoxp-falso-oficina\r\n");
    const ahora = (global.FechaReal || Date).now() / 1000, RAIZ = (ahora - 3 * 3600).toFixed(6), RESP = (ahora - 2 * 3600).toFixed(6);
    const raiz = { ts: RAIZ, thread_ts: RAIZ, user: "UCOO0000001", text: "*Hilo: Respuesta a Eva*\n🎯 Objetivo: contestar a Eva", reply_count: 1, latest_reply: RESP };
    const resp = { ts: RESP, thread_ts: RAIZ, user: "UCURSOR0002", text: "Borrador para Eva:\n> Hola Eva, el test ya está arreglado en la V2.\n[te toca: ¿OK a enviar el borrador a Eva?]" };
    const FF = path.join(d, "fetch-falso.js");
    // (lo que se publica entra en el hilo, como en Slack: así se ve si el tema sigue en «te toca»)
    fs.writeFileSync(FF, `const fs = require("fs"); fs.writeFileSync(${JSON.stringify(MARCA)}, "sí");
const R = (j) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) });
let n = 0; const mios = [];
globalThis.fetch = async (url, o = {}) => {
  if (!/^https:\\/\\/slack\\.com\\/api\\//.test(String(url))) throw new Error("fetch no permitido en la prueba");
  const m = String(url).slice(22).split("?")[0], q = new URLSearchParams(String(url).split("?")[1] || "");
  if (m === "chat.postMessage") { const b = JSON.parse(o.body), ts = (${Number(RESP)} + 60 * ++n).toFixed(6); fs.appendFileSync(${JSON.stringify(LOG)}, JSON.stringify(b) + "\\n");
    mios.push({ ts, thread_ts: b.thread_ts, user: "UCOO0000001", text: b.text }); return R({ ok: true, ts }); }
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
      const k = ((await pide("GET", "/api/estado")).j.envio || {}).k;
      const texto = `@Coo mira ${RUTA} y dime :heavy_minus_sign: :double_vertical_bar: :white_check_mark: :cosa_rara_que_no_existe:`;
      const r = await pide("POST", "/api/enviar", { k, hilo: RAIZ, texto }, DE_LA_PAGINA);
      const p1 = (publicados()[0] || {}).text || "";
      igual(r.st, 200, "la oficina publica el mensaje");
      igual(p1.includes(RUTA), true, `a Slack llega la ruta con sus barras invertidas («${p1}»)`);
      let m = null;
      for (let i = 0; i < 20; i++) { await new Promise((x) => setTimeout(x, 750)); h = await tema(); m = h && (h.msgs || []).find((x) => /mira/.test(x.texto)); if (m) break; }
      igual(!!m, true, "la vista ve el mensaje publicado");
      if (!m) return;
      igual(m.texto.includes(RUTA), true, `la vista enseña la ruta con sus barras invertidas («${m.texto}»)`);
      casa(m.texto, /➖ ⏸️ ✅ :cosa_rara_que_no_existe:/, `los shortcodes salen como emoji y el desconocido se queda («${m.texto}»)`);
    } finally {
      try { p.kill(); } catch (e) {} await new Promise((x) => setTimeout(x, 400));
      for (const f of fs.readdirSync(os.tmpdir())) if (/^slack-(mencion|relanzo|cursor)-\d+-/.test(f)) { const q = path.join(os.tmpdir(), f); try { if (fs.statSync(q).mtimeMs >= t0) fs.unlinkSync(q); } catch (e) {} }
      fs.rmSync(d, { recursive: true, force: true });
    }
  });
};
