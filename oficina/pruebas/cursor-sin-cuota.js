// cursor-sin-cuota.js - v648 (26/11, la cuota de Cursor Team está al 100 % hasta el 7/12): la API rechaza el lanzamiento por cuota.
// Antes: lanzar-cursor.sh salía con 10 sin desviar; atender-cursor-slack.sh llamaba a la API en cada recado y avisaba en el hilo cada vez.
// v649 (Humano: «prioridad 1 cuentas de la empresa... cuentas personales pero que el trabajo no pare»): Team SIEMPRE primero; la personal solo si Team está agotado; el freno de Team se reprueba cada hora (acepta = se borra).
// Ahora: se detecta (402/429 o usage/limit/quota), UNA línea por hilo, aviso a Claude (el PC), freno por cuenta en
// ~/.canal-logs/cursor-sin-cuota.json (Team hasta el 7/12, personal solo hoy) y sin saltar nunca de la personal a Team.
// La API es la falsa de atender-cursor.js (curl falso) y un servidor local para lanzar-cursor.sh. Nada sale del equipo.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");
const { montar } = require("./atender-cursor.js");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v648: Cursor sin cuota");
  const L_TEAM = "Cursor sin cuota (Team se vuelve a probar cada hora): la consulta la hace Claude desde el PC";
  const L_PERS = "Cursor (cuenta personal) sin cuota por hoy: la consulta la hace Claude desde el PC";
  const Q402 = '{"error":{"code":"usage_limit_exceeded","message":"Usage limit reached for your team"}}';
  const conClaude = (m) => { const f = path.join(m.T, "a-claude.json").replace(/\\/g, "/");
    fs.writeFileSync(path.join(m.H, "atender-slack.sh"), `#!/usr/bin/env bash\ncp "$1" '${f}'\necho llamado >> '${f}.n'\n`); return f; };
  const hilo = (r) => r.ll.filter((l) => l.startsWith("hilo ")).map((l) => l.replace(/^hilo \S+: /, ""));
  const frenoDe = (m) => { try { return JSON.parse(fs.readFileSync(path.join(m.HOME, ".canal-logs", "cursor-sin-cuota.json"), "utf8")); } catch (e) { return {}; } };

  await prueba("v648: se reconoce el rechazo por cuota (402, 429, o usage/limit/quota en un 4xx) y no se confunde con otros errores", () => {
    const S = require("../../herramientas/cursor-sin-cuota.js");
    igual([S.esCuota("402", "{}"), S.esCuota("429", ""), S.esCuota("400", Q402), S.esCuota("403", '{"error":"quota exceeded"}')], [true, true, true, true], "cuota");
    igual([S.esCuota("400", '{"error":"[invalid_argument] Error"}'), S.esCuota("400", "Failed to verify existence of branch x"), S.esCuota("401", "{}"), S.esCuota("503", "usage limit"), S.esCuota("000", "")],
      [false, false, false, false, false], "lo demás no es cuota");
  });

  await prueba("v649: Team sin cuota (402) y sin clave personal: UNA línea por hilo, el encargo pasa a Claude, freno de Team y sin volver a llamar a la API durante la hora", () => {
    const m = montar(); try { igual(m.puestos, true, "falsos puestos: " + m.diag); const f = conClaude(m);
      let r = m.atiende("Humano", "<@U0CJ98G7LJU> ¿cuántas Account hay en QA?", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_ESPERAS: "1 1 0" });
      igual([r.api.trim().split("\n").length, hilo(r)], [1, [L_TEAM]], "un solo intento (402 no se reintenta) y una línea en el hilo");
      igual(/Cursor no ha arrancado/.test(r.ll.join("/")), false, "sin el «no ha arrancado» de siempre");
      igual(fs.existsSync(f), true, "el encargo pasa a Claude"); casa(JSON.parse(fs.readFileSync(f, "utf8")).text.split("\n")[0], /sin cuota .*sin escribir en ningún org/, "con su motivo y sin escritura");
      const fr = frenoDe(m); igual([!!fr.team, fr.personal], [true, undefined], "freno de Team (y la personal, intacta)");
      casa(fr.team.motivo, /http 402/, "con el código real");
      fs.unlinkSync(f);
      r = m.atiende("Humano", "<@U0CJ98G7LJU> otra vez", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402" });
      igual([r.api, hilo(r), fs.existsSync(f)], ["", [], true], "con el freno reciente: ni una llamada a la API, ninguna línea más en ese hilo, y a Claude otra vez");
    } finally { m.fin(); }
  });

  await prueba("v649: el freno de Team NO dura hasta el 7/12: pasada la hora se vuelve a probar Team y, si acepta, se borra", () => {
    const m = montar(); try { igual(m.puestos, true, "falsos puestos"); const f = conClaude(m);
      let r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402" });
      igual(frenoDe(m).team && frenoDe(m).team.hasta, "2026-12-07", "freno puesto (con tope el 7/12)");
      fs.unlinkSync(f);
      const mas = (min) => String(Date.now() + min * 60e3);
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_AHORA_MS: mas(30) });
      igual([r.api, fs.existsSync(f)], ["", true], "a la media hora, sigue frenado");
      fs.unlinkSync(f);
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_AHORA_MS: mas(61) });
      igual([r.api.trim(), fs.existsSync(f)], ["POST", true], "pasada la hora vuelve a probar Team (y rechaza otra vez: renueva el freno y a Claude)");
      fs.unlinkSync(f);
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.", { CURSOR_AHORA_MS: mas(180) });
      igual([r.api.trim(), r.claves, fs.existsSync(f), frenoDe(m).team], ["POST", ["clave-cursor-falsa"], false, undefined], "otra hora después Team acepta: trabaja Cursor y el freno desaparece");
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.");
      igual([r.api.trim(), fs.existsSync(f)], ["POST", false], "y sigue con Team");
    } finally { m.fin(); }
  });

  await prueba("v649: con las dos claves, Team va PRIMERO; si Team rechaza por cuota, la personal en el mismo recado (log «Team sin cuota → personal»); en cuanto Team acepta, vuelve a Team", () => {
    const m = montar(); try { igual(m.puestos, true, "falsos puestos"); const f = conClaude(m);
      fs.appendFileSync(path.join(m.HOME, ".config", "canal-slack.env"), "CURSOR_API_KEY_PERSONAL=clave-personal-falsa\r\n");
      const log = () => m.leer(path.join(m.HOME, ".canal-logs", "cursor-arranques.log"));
      let r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.");
      igual([r.claves, fs.existsSync(f), /Team sin cuota → personal/.test(log())], [["clave-cursor-falsa"], false, false], "las dos claves y sin freno: trabaja Team");
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_PERSONAL_CODIGO: "201" });
      igual([r.claves, fs.existsSync(f), hilo(r).some((l) => /sin cuota/.test(l))], [["clave-cursor-falsa", "clave-personal-falsa"], false, false], "Team rechaza (402): se repite con la personal, sin Claude y sin línea de «sin cuota»");
      igual(hilo(r).some((l) => /Cursor \(vía API\)/.test(l)), true, "y contesta Cursor");
      casa(log(), /Team sin cuota → personal/, "el log lo dice en una línea");
      igual(!!frenoDe(m).team && !frenoDe(m).personal, true, "freno de Team puesto; el de la personal, no");
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_PERSONAL_CODIGO: "201" });
      igual(r.claves, ["clave-personal-falsa"], "con Team frenado (menos de una hora), directo a la personal");
      r = m.atiende("Humano", "<@U0CJ98G7LJU> mira", "Hecho.", { CURSOR_AHORA_MS: String(Date.now() + 61 * 60e3) });
      igual([r.claves, frenoDe(m).team, fs.existsSync(f)], [["clave-cursor-falsa"], undefined, false], "pasada la hora Team vuelve a tener cuota: se usa Team y se borra su freno");
      // las dos agotadas: una línea, freno de la personal (solo hoy) y a Claude; sin más llamadas
      r = m.atiende("Humano", "<@U0CJ98G7LJU> y otra", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402", CURSOR_PERSONAL_CODIGO: "429" });
      igual([r.claves, hilo(r), fs.existsSync(f)], [["clave-cursor-falsa", "clave-personal-falsa"], [L_PERS], true], "Team 402 y personal 429: una línea, y a Claude");
      const fr = frenoDe(m); igual([!!fr.team, !!fr.personal && fr.personal.hasta > fr.personal.desde], [true, true], "los dos frenos puestos (la personal caduca al día siguiente)");
      fs.unlinkSync(f);
      r = m.atiende("Humano", "<@U0CJ98G7LJU> y otra", "x", { CURSOR_CUERPO: Q402, CURSOR_CODIGO: "402" });
      igual([r.api, hilo(r), fs.existsSync(f)], ["", [], true], "ambas frenadas: ni una llamada a la API, ninguna línea más, y a Claude");
      r = m.atiende("Humano", "<@U0CJ98G7LJU> y otra", "Hecho.", { CURSOR_HOY: fr.personal.hasta, CURSOR_AHORA_MS: String(Date.now() + 25 * 3600e3) });
      igual(r.claves, ["clave-cursor-falsa"], "al día siguiente se vuelve a probar, y primero Team");
    } finally { m.fin(); }
  });

  await prueba("v649: lanzar-cursor.sh (canal git): Team primero, a la personal si Team rechaza, a Claude si ambas, y Team vuelve cuando acepta", async () => {
    const T = fs.mkdtempSync(path.join(os.tmpdir(), "lcurq-")), H = path.join(T, "herr"), HOME = path.join(T, "home");
    const codigos = { team: 402, personal: 402 }, vistas = [];
    const srv = http.createServer((q, r) => { q.resume(); q.on("end", () => {
      const k = Buffer.from(String(q.headers.authorization || "").replace(/^Basic /, ""), "base64").toString().replace(/:$/, "");
      const quien = k === "clave-team-falsa" ? "team" : k === "clave-personal-falsa" ? "personal" : "?"; vistas.push(quien);
      r.statusCode = codigos[quien] || 400; r.end(r.statusCode === 201 ? '{"agent":{"id":"bc-1"}}' : Q402); }); });
    await new Promise((x) => srv.listen(0, "127.0.0.1", x));
    const sl = (p) => p.replace(/\\/g, "/");
    try {
      for (const d of [H, path.join(HOME, ".config"), path.join(HOME, ".canal-logs")]) fs.mkdirSync(d, { recursive: true });
      for (const s of ["lanzar-cursor.sh", "validar-nota.sh", "cursor-cuenta.sh", "cursor-sin-cuota.js"]) fs.copyFileSync(path.join(HERR, s), path.join(H, s));
      const reg = sl(path.join(T, "claude.txt"));
      fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
      fs.writeFileSync(path.join(H, "esperar-cursor.sh"), "#!/usr/bin/env bash\nexit 0\n");
      fs.writeFileSync(path.join(H, "lanzar-claude.sh"), `#!/usr/bin/env bash\necho "claude $CANAL_DESVIO_CURSOR $1" >> '${reg}'\n`);
      const envf = path.join(HOME, ".config", "canal-slack.env");
      fs.writeFileSync(envf, "CURSOR_API_KEY=clave-team-falsa\r\n");
      const nota = path.join(T, "nota.txt"); fs.writeFileSync(nota, "para: Cursor\n@cursor\nCoinciden: el cálculo\nNo coinciden: el redondeo\nTu OK: no hace falta\nTercera lectura: no\n");
      const lanza = (extra = {}) => new Promise((res) => { let o = ""; vistas.length = 0;
        const p = spawn("bash", [path.join(H, "lanzar-cursor.sh"), "principal", nota, "a".repeat(40), "b".repeat(40)], { windowsHide: true,
          env: { ...process.env, HOME, CURSOR_API_KEY: "", CURSOR_API_KEY_PERSONAL: "", CANAL_PRUEBAS: "1", CURSOR_API_URL: `http://127.0.0.1:${srv.address().port}/v1/agents`, CURSOR_HOY: "", CURSOR_AHORA_MS: "", CURSOR_REINTENTO: "", ...extra } });
        p.stdout.on("data", (x) => o += x); p.stderr.on("data", (x) => o += x); p.on("exit", (rc) => res({ rc, out: o, v: vistas.slice() })); });
      const leer = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
      const nClaude = () => leer(reg).trim().split("\n").filter(Boolean).length;
      const freno = () => JSON.parse(leer(path.join(HOME, ".canal-logs", "cursor-sin-cuota.json")) || "{}");
      const mas = (min) => String(Date.now() + min * 60e3);
      // sin clave personal
      let r = await lanza();
      igual([r.rc, r.v, leer(reg).trim()], [0, ["team"], "claude 1 principal"], "solo Team y 402: pasa a Claude (con la marca del desvío) tras UNA llamada");
      igual([!!freno().team, /DESVIO canal principal aaaaaaaaaa a Claude \(Cursor sin cuota en la cuenta team, http 402/.test(leer(path.join(HOME, ".canal-logs", "cursor-arranques.log")))], [true, true], "freno de Team puesto y apuntado");
      r = await lanza();
      igual([r.rc, r.v, nClaude()], [0, [], 2], "con el freno reciente: sin llamada a la API y otra vez a Claude");
      // con clave personal: Team frenado → personal; ambas 402 → Claude
      fs.appendFileSync(envf, "CURSOR_API_KEY_PERSONAL=clave-personal-falsa\r\n");
      r = await lanza();
      igual([r.rc, r.v, nClaude()], [0, ["personal"], 3], "Team frenado: va a la personal (que también da 402) y pasa a Claude");
      casa(leer(path.join(HOME, ".canal-logs", "cursor-arranques.log")), /Team sin cuota → personal/, "el log lo dice");
      r = await lanza();
      igual([r.rc, r.v, nClaude()], [0, [], 4], "ambas frenadas: sin llamadas y a Claude");
      // Team vuelve: pasada la hora se prueba Team primero, acepta y el freno se borra
      codigos.team = 201;
      r = await lanza({ CURSOR_AHORA_MS: mas(61) });
      igual([r.rc, r.v, nClaude(), freno().team], [0, ["team"], 4, undefined], "pasada la hora: Team primero, acepta (lanza a Cursor), y su freno desaparece");
      // Team rechaza en el momento y la personal acepta, en el mismo lanzamiento
      fs.writeFileSync(path.join(HOME, ".canal-logs", "cursor-sin-cuota.json"), "{}");
      codigos.team = 402; codigos.personal = 201;
      r = await lanza();
      igual([r.rc, r.v, nClaude()], [0, ["team", "personal"], 4], "Team rechaza (402) y se repite con la personal en el mismo lanzamiento: Cursor trabaja, sin Claude");
      igual(/clave-(team|personal)-falsa/.test(r.out + leer(path.join(HOME, ".canal-logs", "cursor-arranques.log")) + leer(path.join(HOME, ".canal-logs", "cursor-sin-cuota.json"))), false, "ninguna clave sale a pantalla ni a logs");
    } finally { srv.close(); await new Promise((x) => setTimeout(x, 300)); fs.rmSync(T, { recursive: true, force: true }); }
  });
};
