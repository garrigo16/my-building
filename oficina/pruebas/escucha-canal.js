// escucha-canal.js - v690 (feedback de Miquel, punto 2): la escucha solo atiende el canal de las IAs (SLACK_CANAL_ID o el de
// config.js) y el canal de pruebas si está configurado (CANAL_PRUEBAS_ID). Un «claude …» de la persona en otro canal o en un DM no
// lanza nada. Slack falso local por el socket (como escucha-conexion.js); CANAL_BASH apunta a un bash que no existe: aunque algo
// se disparara, no se lanzaría nada. Carpeta de usuario de prueba (CANAL_HOME). Nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), crypto = require("crypto"), { spawn } = require("child_process");
const ESCUCHA = path.join(__dirname, "..", "..", "herramientas", "escucha-slack.js");
const trama = (obj) => { const p = Buffer.from(JSON.stringify(obj)); return Buffer.concat([p.length < 126 ? Buffer.from([0x81, p.length]) : Buffer.from([0x81, 126, p.length >> 8, p.length & 255]), p]); };

async function corre(env, eventos, ms = 3500) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "escucha-canal-")); fs.mkdirSync(path.join(d, ".config"));
  fs.writeFileSync(path.join(d, ".config", "canal-slack.env"), "SLACK_APP_TOKEN=xapp-prueba\nSLACK_HUMANO_ID=U0HUMANO1\n" + env);
  const socks = [];
  const srv = http.createServer((q, r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ ok: true, url: `ws://127.0.0.1:${srv.address().port}/ws` })); });
  srv.on("upgrade", (req, sock) => {
    socks.push(sock); sock.on("error", () => {}); sock.on("data", () => {});
    const k = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${k}\r\n\r\n`);
    setTimeout(() => eventos.forEach((ev, i) => sock.write(trama({ envelope_id: "sobre-" + i, type: "events_api", payload: { event: ev } }))), 600);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const p = spawn(process.execPath, [ESCUCHA], { stdio: "ignore", windowsHide: true,
    env: { ...process.env, CANAL_HOME: d, CANAL_PRUEBAS: "1", CANAL_BASH: path.join(d, "no-existe", "bash.exe"), SLACK_OPEN_URL: `http://127.0.0.1:${srv.address().port}/open` } });
  await new Promise((r) => setTimeout(r, ms));
  p.kill(); socks.forEach((s) => s.destroy()); srv.close();
  const log = (() => { try { return fs.readFileSync(path.join(d, ".canal-logs", "escucha-slack.log"), "utf8"); } catch (e) { return ""; } })();
  fs.rmSync(d, { recursive: true, force: true });
  return log;
}
const ev = (channel, ts) => ({ type: "message", user: "U0HUMANO1", text: "claude mira esto", channel, ts });
const atiende = (log, canal) => new RegExp(`mensaje de Humano en ${canal} \\(\\d+\\.\\d+\\) para atender-slack\\.sh: lo atiendo`).test(log);

module.exports = async ({ prueba, igual }) => {
  console.log("la escucha solo atiende el canal de las IAs");
  await prueba("v690: «claude …» de la persona en el canal de las IAs se atiende; en otro canal o en un DM, no (y se apunta por qué)", async () => {
    const [def, propio] = await Promise.all([
      corre("SLACK_CANAL_ID=C0CANAL0001\n", [ev("C0OTRO", "1794960000.000100"), ev("D0PRIVADO", "1794960000.000200"), ev("C0CANAL0001", "1794960000.000300")]),
      corre("SLACK_CANAL_ID=C0PROPIO\nCANAL_PRUEBAS_ID=C0PRUEBAS\n", [ev("C0CANAL0001", "1794960000.000400"), ev("C0PRUEBAS", "1794960000.000500"), ev("C0PROPIO", "1794960000.000600")]),
    ]);
    igual([atiende(def, "C0OTRO"), atiende(def, "D0PRIVADO"), atiende(def, "C0CANAL0001")], [false, false, true], "con SLACK_CANAL_ID: solo ese canal");
    igual([/en C0OTRO: no es el canal de las IAs, lo ignoro/.test(def), /en D0PRIVADO: no es el canal de las IAs, lo ignoro/.test(def)], [true, true], "lo ignorado queda en el log");
    igual([atiende(propio, "C0CANAL0001"), atiende(propio, "C0PRUEBAS"), atiende(propio, "C0PROPIO")], [false, true, true], "con SLACK_CANAL_ID y CANAL_PRUEBAS_ID: esos dos y ningún otro");
  });
};
