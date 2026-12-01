// oficina-hija.js - v656: la oficina DE VERDAD (server.js) en un proceso hijo y AISLADA, como enviar.js: carpeta de usuario temporal (HOME,
// USERPROFILE, TEMP) con tokens falsos, un fetch falso (NODE_OPTIONS) que hace de Slack (da un tema, apunta TODA llamada y lo que se
// publica; cualquier otra dirección, error) y CANAL_BASH a un bash que no existe (no se lanza ningún script: el encargo de Claude se queda
// en TEMP para mirarlo). Nada sale del equipo. No es un fichero de casos (exporta un objeto): correr.js no lo carga.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");

async function arranca(nombre) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), nombre + "-")), LOG = path.join(d, "slack-llamadas.log"), MARCA = path.join(d, "fetch-falso-cargado"), TMP = path.join(d, "tmp");
  fs.mkdirSync(path.join(d, ".config")); fs.mkdirSync(TMP);
  fs.writeFileSync(path.join(d, ".config", "canal-slack.env"), "SLACK_BOT_TOKEN=xoxb-falso-bot\r\n");
  fs.writeFileSync(path.join(d, ".config", "oficina-slack.env"), "SLACK_USER_TOKEN=xoxp-falso-oficina\r\n");
  const ahora = (global.FechaReal || Date).now() / 1000, RAIZ = (ahora - 3600).toFixed(6), RESP = (ahora - 1800).toFixed(6);
  const raiz = { ts: RAIZ, thread_ts: RAIZ, user: "UCOO0000001", text: "*Hilo: Pruebas de adjuntos*\n🎯 Objetivo: probar los adjuntos", reply_count: 1, latest_reply: RESP };
  const resp = { ts: RESP, thread_ts: RAIZ, user: "UHUMANO0001", text: "¿Me pasas una captura?" };
  const FF = path.join(d, "fetch-falso.js");
  fs.writeFileSync(FF, `const fs = require("fs"); fs.writeFileSync(${JSON.stringify(MARCA)}, "sí");
const R = (j) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = async (url, o = {}) => {
  if (!/^https:\\/\\/slack\\.com\\/api\\//.test(String(url))) throw new Error("fetch no permitido en la prueba");
  const m = String(url).slice(22).split("?")[0], q = new URLSearchParams(String(url).split("?")[1] || "");
  const b = o.body; fs.appendFileSync(${JSON.stringify(LOG)}, JSON.stringify({ m, body: typeof b === "string" ? (() => { try { return JSON.parse(b); } catch (e) { return b.slice(0, 200); } })() : (b ? "BINARIO" : null) }) + "\\n");
  if (m === "chat.postMessage") return R({ ok: true, ts: "1799999999.000100" });
  if (m === "conversations.history") return R({ ok: true, messages: q.get("channel") === "CCANAL00001" ? [${JSON.stringify(raiz)}] : [], has_more: false });
  if (m === "conversations.replies") return R({ ok: true, messages: [${JSON.stringify(raiz)}, ${JSON.stringify(resp)}], has_more: false });
  return R({ ok: true });
};
`);
  const puerto = await new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  // v798 (cero ventanas): sin ponerse al día ni estrenar en caliente (como arranque.js, v566). Si no, cuando main iba por delante de la
  // copia de la suite, la hija se relanzaba por WMI (cmd.exe sin consola -> Windows Terminal delante de Humano) y quedaba huérfana
  const p = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { windowsHide: true, stdio: "ignore",
    env: { ...process.env, HOME: d, USERPROFILE: d, TEMP: TMP, TMP, OFICINA_SIN_AL_DIA: "1", OFICINA_RELEVO_LANZA: "directo", OFICINA_PORT: String(puerto), OFICINA_REPO: path.join(d, "no-hay-repo"), CANAL_BASH: path.join(d, "no-existe", "bash.exe"), NODE_OPTIONS: `--require "${FF.replace(/\\/g, "/")}"` } });
  // pide(metodo, ruta, cuerpo (objeto → JSON; Buffer → tal cual), cabeceras)
  const pide = (metodo, ruta, cuerpo, cab = {}) => new Promise((r) => {
    const bin = Buffer.isBuffer(cuerpo);
    const q = http.request({ host: "127.0.0.1", port: puerto, method: metodo, path: ruta, headers: { ...(bin ? {} : { "Content-Type": "application/json" }), ...cab } }, (x) => {
      let b = ""; x.on("data", (c) => b += c).on("end", () => { let j = null; try { j = JSON.parse(b); } catch (e) {} r({ st: x.statusCode, j }); }); });
    q.on("error", () => r({ st: 0, j: null }));
    if (cuerpo) q.write(bin ? cuerpo : JSON.stringify(cuerpo)); q.end(); });
  const DE_LA_PAGINA = { Host: `127.0.0.1:${puerto}`, Origin: `http://127.0.0.1:${puerto}`, "Sec-Fetch-Site": "same-origin" };
  const llamadas = () => { try { return fs.readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
  const publicados = () => llamadas().filter((x) => x.m === "chat.postMessage");
  const encargos = () => { try { return fs.readdirSync(TMP).filter((f) => /^slack-(mencion|cursor)-.*-oficina\.json$/.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(TMP, f), "utf8"))); } catch (e) { return []; } };
  let est = null;
  for (let i = 0; i < 60; i++) { await new Promise((x) => setTimeout(x, 750)); const r = await pide("GET", "/api/estado");
    if (r.j && (r.j.hilos || []).some((h) => h.ts === RAIZ)) { est = r.j; break; } }
  const cierra = () => {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else { try { p.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 10; i++) { try { fs.rmSync(d, { recursive: true, force: true }); break; } catch (e) { spawnSync(process.execPath, ["-e", "setTimeout(()=>{},300)"], { windowsHide: true }); } }
  };
  return { d, puerto, RAIZ, listo: fs.existsSync(MARCA) && !!est, k: est && est.envio && est.envio.k, pide, DE_LA_PAGINA, llamadas, publicados, encargos, cierra,
    url: `http://127.0.0.1:${puerto}/`, ADJ: path.join(d, ".canal-logs", "adjuntos"), pid: p.pid };
}
// un PNG y un MP4 de verdad, hechos con ffmpeg (null si no hay ffmpeg)
function medios(dir) {
  const png = path.join(dir, "captura.png"), mp4 = path.join(dir, "video-corto.mp4");
  const a = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=1", "-frames:v", "1", png], { windowsHide: true });
  const b = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=4", "-pix_fmt", "yuv420p", "-c:v", "libx264", mp4], { windowsHide: true });
  if (a.status !== 0 || b.status !== 0 || !fs.existsSync(png) || !fs.existsSync(mp4)) return null;
  return { png, mp4 };
}
module.exports = { arranca, medios };
