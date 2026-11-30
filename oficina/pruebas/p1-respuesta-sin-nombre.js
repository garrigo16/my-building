// p1-respuesta-sin-nombre.js - v632 (P1, decisión de Humano del 25/11 noche, «P1 = SÍ»): cuando Humano contesta EN UN HILO sin
// nombrar a ninguna IA, lo coge la IA que llevaba ese hilo (Claude o Cursor). Sin IA clara, nadie; un mensaje nuevo fuera de un
// hilo, nadie (como antes); si nombra a otra IA, va a la nombrada. Nunca dos a la vez.
// 1) La escucha DE VERDAD copiada a una carpeta temporal, con sus scripts de mentira (apuntan a quién se llamó), un Slack falso
//    local (Socket Mode + conversations.replies, por un --require que desvía slack.com a 127.0.0.1) y CANAL_PRUEBAS=1.
// 2) La oficina (analizar): si la escucha no lo recogió, el relanzo va a la misma IA. Nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), crypto = require("crypto"), { spawn } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const marco = (t) => { const b = Buffer.from(t, "utf8"), n = b.length; return Buffer.concat([n < 126 ? Buffer.from([0x81, n]) : Buffer.from([0x81, 126, n >> 8, n & 255]), b]); };

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  console.log("v632 P1: Humano contesta en un hilo sin nombrar a nadie → la IA que lo llevaba");
  const YO = "UCLAUDE0001", COO = "UCOO0000001", CURSOR = "UCURSOR0001", JJ = "UJJ0000001", OTRA = "UOTRA00001";

  await prueba("v632 P1 (escucha): «sí, adelante con eso» en un hilo de Claude → Claude; de Cursor → Cursor; sin IA → nadie; fuera de hilo → nadie; nombrando a otra → la nombrada", async () => {
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "p1-")), H = path.join(TMP, "herr"), HOME = path.join(TMP, "home");
    for (const d of [H, path.join(HOME, ".config"), path.join(HOME, ".canal-logs")]) fs.mkdirSync(d, { recursive: true });
    for (const s of ["escucha-slack.js", "regla-ok.js", "git-bash.js", "humano-activo.js", "lleva-hilo.js", "ids-slack.js", "coordinador.js"])
      if (fs.existsSync(path.join(HERR, s))) fs.copyFileSync(path.join(HERR, s), path.join(H, s));
    const llamadas = path.join(TMP, "llamadas.txt").replace(/\\/g, "/");
    for (const s of ["atender-slack.sh", "atender-cursor-slack.sh", "atender-grok.sh", "avisar-coo.sh"])
      fs.writeFileSync(path.join(H, s), `#!/usr/bin/env bash\nq=""; [ -f "\${1:-}" ] && q=$(node -e 'try{const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(j.quien+":"+j.ts)}catch(e){}' "$1")\n[ -f "\${1:-}" ] && rm -f "$1"\necho "${s} \${q:-$*}" >> '${llamadas}'\n`);
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), `SLACK_APP_TOKEN=xapp-prueba\nSLACK_CANAL_ID=C0PRUEBA\nSLACK_BOT_TOKEN=xoxb-prueba\nSLACK_HUMANO_ID=${JJ}\nSLACK_CLAUDE_ID=${YO}\nSLACK_COO_ID=${COO}\nSLACK_CURSOR_ID=${CURSOR}\n`);
    // Slack falso: los hilos (para conversations.replies) y el WebSocket de Socket Mode
    const hilos = new Map(), socks = [];
    const srv = http.createServer((q, r) => {
      r.setHeader("content-type", "application/json");
      const u = new URL(q.url, "http://x");
      if (u.pathname.endsWith("/conversations.replies")) return r.end(JSON.stringify({ ok: true, messages: hilos.get(u.searchParams.get("ts")) || [] }));
      r.end(JSON.stringify({ ok: true, url: `ws://127.0.0.1:${srv.address().port}/ws` }));
    });
    srv.on("upgrade", (req, sock) => { socks.push(sock); sock.on("error", () => {}); sock.on("data", () => {});
      const k = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
      sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${k}\r\n\r\n`); });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const puerto = srv.address().port, desvio = path.join(TMP, "desvio.js");
    fs.writeFileSync(desvio, `const f0 = global.fetch; global.fetch = (u, o) => f0(String(u).replace(/^https:\\/\\/slack\\.com\\//, "http://127.0.0.1:${puerto}/slack.com/"), o);\n`);
    const p = spawn(process.execPath, ["--require", desvio, path.join(H, "escucha-slack.js")], { stdio: "ignore", windowsHide: true,
      env: { ...process.env, CANAL_HOME: HOME, CANAL_PRUEBAS: "1", CANAL_BASH: "bash", SLACK_OPEN_URL: `http://127.0.0.1:${puerto}/open`, OFICINA_PORT: "" } });
    const espera = (ms) => new Promise((r) => setTimeout(r, ms));
    let n = 0;
    const nuevoTs = () => `1794960000.${String(++n).padStart(6, "0")}`;
    // un mensaje: queda en su hilo (lo que leerá conversations.replies) y, si se pide, llega a la escucha como evento
    const pon = (user, text, hilo, x) => { const ts = nuevoTs(), m = { ts, user, text, ...(hilo ? { thread_ts: hilo } : {}), ...(x || {}) };
      const k = hilo || ts; hilos.set(k, [...(hilos.get(k) || []), m]); return m; };
    const manda = (user, text, hilo) => { const m = pon(user, text, hilo);
      socks[socks.length - 1].write(marco(JSON.stringify({ type: "events_api", envelope_id: "e" + n, payload: { event: { type: "message", channel: "C0PRUEBA", ...m } } }))); return m.ts; };
    const lee = () => (fs.existsSync(llamadas) ? fs.readFileSync(llamadas, "utf8") : "").trim().split(/\r?\n/).filter(Boolean);
    const de = (ts) => lee().filter((x) => x.includes(ts)).map((x) => x.split(" ")[0]).sort();
    try {
      for (let i = 0; i < 50 && !socks.length; i++) await espera(100);
      await espera(500);
      const SI = "sí, adelante con eso";
      // hilo que lleva Claude: le preguntó a Humano con [te toca]
      const A = pon(JJ, "Tema A: revisar el informe").ts; pon(JJ, "claude, mira esto por favor", A); pon(YO, "He revisado el informe: falta el total. ¿Lo aplico así? [te toca: confirma]", A);
      // hilo que lleva Cursor (su app): pregunta con [te toca]
      const B = pon(JJ, "Tema B: el campo nuevo").ts; pon(CURSOR, "Falta el campo X en el layout. ¿Lo añado? [te toca: confirma]", B);
      // hilo sin ninguna IA: solo Humano y otra persona
      const Cc = pon(JJ, "Tema C: la reunión del jueves").ts; pon(OTRA, "Yo puedo a las 10", Cc);
      // hilo de Claude, pero Coo deja el paso a dos IAs: nadie (nunca dos a la vez)
      const D = pon(YO, "Tema D").ts; pon(COO, "Lo cruzamos. [lo hace: Cursor y Claude — revisar el delta]", D);
      // hilo de Claude con [lo hace: Cursor — …] dejado por Coo: Cursor
      const E = pon(JJ, "Tema E").ts; pon(YO, "Hecho el análisis.", E); pon(COO, `Se lo paso a Cursor. [lo hace: Cursor — revisar el layout]\n*Enviado usando* <@${CURSOR}>`, E, { app_id: "A0COO" });
      const t = {
        claude: manda(JJ, SI, A), cursor: manda(JJ, SI, B), nadie: manda(JJ, SI, Cc), fuera: manda(JJ, SI),
        dos: manda(JJ, "vale, mirad lo de ayer", D), etiqueta: manda(JJ, "mira también lo de ayer", E),
      };
      await espera(400);
      // nombrando a otra IA: en el hilo de Cursor, «claude, …» va a Claude (no a Cursor); en el de Claude, «@Cursor …» no despierta a Claude (lo oye la app de Cursor)
      t.aClaude = manda(JJ, "claude, mira tú esto", B); t.aCursor = manda(JJ, `<@${CURSOR}> mira tú esto`, A);
      const hasta = async (cond, ms = 20000) => { for (let i = 0; i < ms / 100 && !cond(); i++) await espera(100); return cond(); };
      await hasta(() => ["claude", "cursor", "etiqueta", "aClaude"].every((k) => de(t[k]).length));
      await espera(2500);   // (lo que no debe pasar tiene tiempo de pasar)
      const logE = (() => { try { return fs.readFileSync(path.join(HOME, ".canal-logs", "escucha-slack.log"), "utf8"); } catch (e) { return "(sin log)"; } })().replace(/\s+/g, " ").slice(-900);
      igual(de(t.claude), ["atender-slack.sh"], `hilo que lleva Claude: «${SI}» despierta a Claude [log: ${logE}]`);
      igual(lee().some((x) => x === `atender-slack.sh Humano:${t.claude}`), true, "…y le llega como mensaje de Humano (su OK, con sus frenos y permisos de siempre)");
      igual(de(t.cursor), ["atender-cursor-slack.sh"], "hilo que lleva Cursor: despierta a Cursor");
      igual(de(t.nadie), [], "hilo sin IA clara: nadie");
      igual(de(t.fuera), [], "mensaje nuevo fuera de un hilo, sin nombre: nadie");
      igual(de(t.dos), [], "el paso a dos IAs: nadie (nunca dos a la vez)");
      igual(de(t.etiqueta), ["atender-cursor-slack.sh"], "el último paso, [lo hace: Cursor — …] de Coo: Cursor (aunque Claude escribiera antes)");
      igual(de(t.aClaude), ["atender-slack.sh"], "nombrando a otra IA («claude» en el hilo de Cursor): va a la nombrada");
      igual(de(t.aCursor), [], "con @Cursor en el hilo de Claude: Claude no (lo atiende la app de Cursor)");
    } finally { try { p.kill(); } catch (e) {} socks.forEach((s) => s.destroy()); srv.close(); await espera(300); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} }
  });

  await prueba("v632 P1 (oficina): si la escucha no lo recogió, el relanzo va a la IA que llevaba el hilo; sin IA o fuera de hilo, a nadie", () => {
    const S = require("../server.js");
    const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
    const { m } = C;
    // (r: a quién relanza la oficina en ese hilo. En los casos «nadie», Coo no cuenta: oye a Humano él solo y, si nadie contesta, la
    // oficina ya lo despertaba antes de v632 (v474, «esperando a Coo»); eso no cambia)
    const relanzo = (...msgs) => { setAhora(T("10:20")); const a = S.analizar([{ ts: msgs[0].ts, msgs }], L0(), null, null, []), r = a.relanzar.map((x) => x.ia);
      return { r, sinCoo: r.filter((x) => x !== "Coo"), h: a.hilos[0] }; };
    const J = (txt, x) => m("10:10:00", "Humano", txt, x);
    const c = relanzo(m("10:00:00", "Humano", "_Hilo: Tema P1 Claude_\nrevisar el informe"), m("10:05:00", "Claude", "He revisado el informe. ¿Lo dejo así? [te toca: confirma]"), J("mira también lo de ayer"));
    igual(c.r, ["Claude"], "hilo que lleva Claude → relanza a Claude (motivo: " + c.h.motivo + ")");
    igual(/Claude/.test(c.h.motivo), true, "y espera a Claude, no a Coo: " + c.h.motivo);
    igual(relanzo(m("10:00:00", "Humano", "_Hilo: Tema P1 Cursor_\nel campo"), m("10:05:00", "Cursor", "Falta el campo X. ¿Lo añado? [te toca: confirma]"), J("mira también lo de ayer")).r, ["Cursor"], "hilo que lleva Cursor → Cursor");
    igual(relanzo(m("10:00:00", "Humano", "_Hilo: Tema P1 nadie_\nla reunión"), m("10:05:00", "Pepe", "yo puedo a las 10"), J("mira también lo de ayer")).sinCoo, [], "sin IA clara → nadie");
    igual(relanzo(m("10:10:00", "Humano", "_Hilo: Tema P1 fuera_\nmira también lo de ayer")).sinCoo, [], "mensaje nuevo fuera de un hilo → nadie");
    igual(relanzo(m("10:00:00", "Humano", "_Hilo: Tema P1 Charla_\nAle"), m("10:05:00", "Charla", "💬 Charla: Enviado a Ale."), J("mira también lo de ayer")).sinCoo, [], "lo lleva Charla (en Grok) → nadie desde aquí");
    igual(relanzo(m("10:00:00", "Humano", "_Hilo: Tema P1 nombra_\nel campo"), m("10:05:00", "Cursor", "Falta el campo X. ¿Lo añado? [te toca: confirma]"), J("claude, mira tú esto")).r, ["Claude"], "nombrando a otra IA → la nombrada");
    // un OK tardío no se relanza como tuyo (v212: no se ejecuta solo; lo coge la escucha al momento). Si nadie lo recogió, la oficina
    // despierta a la IA que espera (v474), que ahora es la del hilo y no Coo, y va marcado como de la oficina: sin permiso de escritura
    const a = S.analizar([{ ts: m("10:00:00", "Humano", "x").ts, msgs: [m("10:00:00", "Humano", "_Hilo: Tema P1 ok_\nel campo"), m("10:05:00", "Claude", "¿Lo aplico así? [te toca: confirma]"), J("sí, adelante con eso")] }], L0(), null, null, []);
    igual(a.relanzar.map((x) => [x.ia, !!x.oficina, /:despierta:/.test(x.clave)]), [["Claude", true, true]], "un OK tardío: solo el despertar de la oficina, a Claude y sin permiso de escritura");
  });
};
