// horario-activo.js - v592: con Humano activo (Slack verificado por ID o un gesto en la oficina, últimos 90 min), el vigía actúa a
// cualquier hora. Sin esa señal, el corte L-V 8-20 sigue. Todo falso: HOME temporal, git local, lanzadores de mentira, bloques inventados.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync, execFileSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const Real = global.FechaReal || Date, MIN = 60e3;
const LUNES_20 = new Date(2026, 10, 23, 20, 0, 0).getTime(), SABADO_11 = new Date(2026, 10, 28, 11, 0, 0).getTime();
const marca = (logs, t) => fs.writeFileSync(path.join(logs, "humano-activo.json"), JSON.stringify({ t }));

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v592: el vigía despierto si Humano está activo");
  await prueba("v592 señal: solo cuenta un mensaje de Humano por su ID, escrito a mano", () => {
    const A = require(path.join(HERR, "humano-activo.js")), ID = "UHUMANO", ok = { type: "message", user: ID, ts: "1.0" };
    igual(A.esMensajeHumano(ok, ID), true, "a mano");
    igual(A.esMensajeHumano({ ...ok, subtype: "thread_broadcast" }, ID), true, "respuesta también al canal");
    for (const [n, e] of Object.entries({ otro: { ...ok, user: "UCOO" }, app: { ...ok, app_id: "A1" }, bot: { ...ok, bot_id: "B1" }, perfil: { ...ok, bot_profile: { id: "B" } },
      editado: { ...ok, subtype: "message_changed" }, botMsg: { ...ok, subtype: "bot_message" }, mencion: { ...ok, type: "app_mention" }, sinUsuario: { type: "message", ts: "1.0" } }))
      igual(A.esMensajeHumano(e, ID), false, n);
    igual(A.esMensajeHumano(ok, ""), false, "sin ID configurado no cuenta nadie");
    igual(A.esMensajeHumano({ ...ok, user: undefined }, undefined), false, "sin ID ni usuario");
  });
  await prueba("v592 señal: en la oficina solo un POST con gesto real; ni GET, ni toque, ni relevo, ni sin gesto", () => {
    const A = require(path.join(HERR, "humano-activo.js")), h = { "x-oficina-gesto": "1" };
    igual(A.esPostHumano({ method: "POST", url: "/api/enviar", headers: h }), true, "enviar con gesto");
    igual(A.esPostHumano({ method: "POST", url: "/api/enviar", headers: {} }), false, "sin gesto");
    for (const url of ["/api/toque", "/api/relevo", "/api/estado", "/api/eventos"]) igual(A.esPostHumano({ method: "POST", url, headers: h }), false, url);
    igual(A.esPostHumano({ method: "GET", url: "/api/enviar", headers: h }), false, "GET");
    const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
    casa(html, /e\.isTrusted[\s\S]{0,200}gestoT/, "la página solo atiende gestos reales del navegador");
  });
  await prueba("v592 marca: guarda solo la hora, no retrocede, no acepta futuro y sustituye una marca futura", () => {
    const A = require(path.join(HERR, "humano-activo.js")), d = fs.mkdtempSync(path.join(os.tmpdir(), "humano-activo-"));
    try {
      const f = path.join(d, "humano-activo.json"), t = LUNES_20;
      A.marca(d, t, t); igual(JSON.parse(fs.readFileSync(f, "utf8")), { t }, "solo la hora");
      A.marca(d, t - MIN, t); igual(A.lee(d, t).t, t, "un evento repetido y viejo no retrocede");
      A.marca(d, t + 5 * MIN, t + MIN); igual(A.lee(d, t + MIN).t, t + MIN, "un ts adelantado se recorta a ahora");
      fs.writeFileSync(f, JSON.stringify({ t: t + 3600e3 })); igual(A.lee(d, t).problema, "futura", "futura");
      A.marca(d, t, t); igual(A.lee(d, t), { t }, "una marca futura no bloquea las siguientes");
      igual(fs.readdirSync(d), ["humano-activo.json"], "sin temporales");
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });
  await prueba("v592 oficina: dice «despiertos» o «en reposo» y por qué", () => {
    const A = require(path.join(HERR, "humano-activo.js")), d = fs.mkdtempSync(path.join(os.tmpdir(), "humano-activo-"));
    try {
      const v = (t) => A.vigilancia({ logs: d, ahora: t });
      igual([v(LUNES_20).despiertos, v(LUNES_20).texto], [false, "En reposo: fuera de horario, sin actividad de Humano"], "sin marca");
      igual(v(LUNES_20 - 3600e3).texto, "Despiertos: en horario", "19:00");
      marca(d, LUNES_20 - 12 * MIN); igual([v(LUNES_20).despiertos, v(LUNES_20).texto], [true, "Despiertos: Humano activo hace 12 min"], "activo");
      const h = new Date(LUNES_20 - 100 * MIN).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
      marca(d, LUNES_20 - 100 * MIN); igual(v(LUNES_20).texto, `En reposo: fuera de horario, sin actividad desde las ${h}`, "pasados 90 min");
      fs.writeFileSync(path.join(d, "humano-activo.json"), "x"); igual([v(LUNES_20).despiertos, v(LUNES_20).problema], [false, "ilegible"], "ilegible");
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  // el vigía de verdad, con un canal git local y lanzadores de mentira
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "vigia-activo-")), H = path.join(T, "herr"), HOME = path.join(T, "home"), LOGS = path.join(HOME, ".canal-logs");
  try {
    const env0 = { ...process.env, HOME, CANAL_LOGS: LOGS, CANAL_PRUEBAS: "1", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_AUTHOR_NAME: "p", GIT_AUTHOR_EMAIL: "p@localhost", GIT_COMMITTER_NAME: "p", GIT_COMMITTER_EMAIL: "p@localhost" };
    const git = (cwd, ...a) => execFileSync("git", ["-C", cwd, ...a], { windowsHide: true, encoding: "utf8", env: env0, stdio: ["ignore", "pipe", "ignore"] }).trim();
    fs.mkdirSync(H, { recursive: true }); fs.mkdirSync(LOGS, { recursive: true });
    for (const f of ["vigia-canal-timbre.sh", "canal-pendientes.js", "canal-bloques.js", "coordinador.js", "tapar-secretos.js", "humano-activo.js"]) if (fs.existsSync(path.join(HERR, f))) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
    const LL = path.join(T, "llamadas.txt"), llamadas = () => (fs.existsSync(LL) ? fs.readFileSync(LL, "utf8") : "").split(/\r?\n/).filter((l) => /^(lanzar|timbre|avisar)/.test(l));
    for (const f of ["timbre.sh", "lanzar-claude.sh", "lanzar-cursor.sh", "avisar-coo.sh", "avisar-humano.sh"]) fs.writeFileSync(path.join(H, f), `#!/usr/bin/env bash\necho "${f} [$1]" >> '${LL.replace(/\\/g, "/")}'\nexit 0\n`);
    fs.writeFileSync(path.join(H, "vigila-oficina.js"), "process.exit(0);\n");
    const REM = path.join(T, "canal.git"); git(T, "init", "-q", "--bare", REM);
    const rama = (n, fich) => { const d = path.join(T, "src-" + fich); git(T, "init", "-q", d); git(d, "checkout", "-q", "-b", n); return (x) => { fs.writeFileSync(path.join(d, fich), x); git(d, "add", fich); git(d, "commit", "-q", "-m", "c"); git(d, "push", "-q", REM, `${n}:${n}`); }; };
    const principal = rama("canal/humano/claude-cursor", "CANAL_CLAUDE_CURSOR.md"), seg = rama("canal/proyecto/compartido", "CANAL_PROYECTO.md");
    const bloque = (id, t) => `<!-- para: JJ, Claude | id: ${id} | accion: analisis -->\n### ${id} · 23/11 · [PROY] ${t}\n\n${t}`;
    // bloques inventados: lo de antes (nadie lo pide ya) y una petición nueva de Grok a Claude y a Cursor
    const pide = (ia, i) => `<!-- para: ${ia} | id: GROK-${i} | accion: peticion | estado: lo hace: ${ia} — mirar esto -->\n### GROK-${i} · Grok [TEMA-${ia}] · 23/11 · Le toca a ${ia}\n\nSiguiente: ${ia} mira esto.`;
    const VIEJO = ["<!-- para: Coo | id: 1 | accion: info -->\n### 1 · Claude [ANTES] · 23/11 · antes\n\nnada"].join("\n\n---\n\n");
    const NUEVO = [pide("Claude", 2), pide("Cursor", 3)].join("\n\n---\n\n"); const P0 = [bloque("DA-CU-000", "Ya contestada"), "<!-- para: DA | id: Claude -1 | responde-a: DA-CU-000 | accion: analisis -->\n### Claude -1 · 23/11 · [PROY] Respuesta\n\nHecho", bloque("DA-CU-001", "Primera")];
    principal(VIEJO); seg(P0.join("\n\n---\n\n"));
    git(T, "clone", "-q", REM, path.join(HOME, "wt-canal-claude"));
    const pasa = (dh) => spawnSync("bash", [path.join(H, "vigia-canal-timbre.sh")], { windowsHide: true, encoding: "utf8", timeout: 180e3, env: { ...env0, VIGIA_DIA_HORA: dh } });
    const fMarca = path.join(LOGS, "humano-activo.json"), log = () => { try { return fs.readFileSync(path.join(LOGS, "vigia-canal.log"), "utf8"); } catch (e) { return ""; } };

    await prueba("v592 vigía: a las 20:00 sin señal no mira; con Humano activo mira y despierta UNA vez por lo acumulado, respetando sus marcas", () => {
      igual(pasa("1 10").status, 0, "en horario: apunta lo que hay");
      igual(llamadas(), [], "lo viejo no despierta a nadie");
      principal([VIEJO, NUEVO].join("\n\n---\n\n")); seg([...P0, bloque("DA-CU-002", "Segunda"), bloque("DA-CU-003", "Tercera")].join("\n\n---\n\n"));
      igual(pasa("1 20").status, 0, "sin señal"); igual(llamadas(), [], "reposo: no despierta");
      igual(fs.readFileSync(path.join(LOGS, "vigia-canal-vistos.txt"), "utf8").includes("DA-CU-002"), false, "en reposo no gasta las marcas");
      marca(LOGS, Real.now() - 12 * MIN); igual(pasa("1 20").status, 0, "activo");
      const l = llamadas();
      igual(l.filter((x) => x === "lanzar-claude.sh [proyecto]").length, 1, "un solo Claude para los dos bloques del segundo canal");
      igual(l.filter((x) => x === "lanzar-claude.sh [principal]").length, 1, "un solo Claude por el canal principal");
      igual(l.filter((x) => x === "lanzar-cursor.sh [principal]").length, 1, "un solo Cursor");
      const n = l.length; pasa("1 20"); igual(llamadas().length, n, "la pasada siguiente no repite nada");
    });
    await prueba("v592 vigía: sábado sin señal no mira; señal rota o futura = reposo, y se apunta una sola vez", () => {
      const n = llamadas().length; seg([...P0, ...[2, 3, 4].map((i) => bloque("DA-CU-00" + i, "B" + i))].join("\n\n---\n\n"));
      fs.rmSync(fMarca, { force: true }); pasa("6 11"); igual(llamadas().length, n, "sábado sin señal");
      fs.writeFileSync(fMarca, "{roto"); pasa("6 11"); pasa("6 11"); igual(llamadas().length, n, "ilegible");
      igual((log().match(/señal de Humano ilegible/g) || []).length, 1, "ilegible, una línea");
      fs.writeFileSync(fMarca, JSON.stringify({ t: Real.now() + 3600e3 })); pasa("6 11"); igual(llamadas().length, n, "futura");
      igual((log().match(/señal de Humano futura/g) || []).length, 1, "futura, una línea");
    });
  } finally { try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {} }
};
