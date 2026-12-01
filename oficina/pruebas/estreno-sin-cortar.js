// estreno-sin-cortar.js - v588: un estreno AUTOMÁTICO no reinicia la oficina con un `claude -p` vivo en el equipo. Repos git de
// verdad en una carpeta temporal (sin red) y la lista de procesos siempre inyectada: no se mira ni se toca ningún proceso real.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process"), { EventEmitter } = require("events");
const S = require("../server.js");

const LIBRE = { ok: true, n: 0, dudosas: 0, pids: [] }, VIVA = { ok: true, n: 1, dudosas: 0, pids: [4242] };
const H = 3600e3;

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v588: el estreno automático espera a que no haya un claude -p vivo");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "estreno-ia-"));
  const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const escribe = (dir, f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  const E = S.errores || {}, G = S.ganchosEstreno || {}, listaAntes = G.listaIAs, estrenaAntes = G.estrena;
  const pon = (x) => { let n = 0; G.listaIAs = async () => { n++; if (x instanceof Error) throw x; return typeof x === "function" ? x() : x; }; return () => n; };
  const limpia = () => { if (S.aplazoEstreno) for (const k of Object.keys(S.aplazoEstreno)) delete S.aplazoEstreno[k]; delete E.estrenoAplazado; delete E.alDia; S.upd.mem = {}; S.upd.lista = null; S.upd.cocina = []; };
  // en esta versión, sin config el modo es «manual»: estas pruebas son del estreno AUTOMÁTICO
  const cfgAntes = S.upd.cfg; S.upd.cfg = { ...cfgAntes, actualizar: "auto" };
  try {
    const O = path.join(T, "origin.git"), EQ = path.join(T, "eq"), CA = path.join(T, "casa");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", O], { windowsHide: true });
    execFileSync("git", ["clone", "-q", O, CA], { windowsHide: true, stdio: "ignore" });
    for (const f of ["oficina/server.js", "oficina/public/index.html", "herramientas/escucha-slack.js"]) escribe(CA, f, "v1\n");
    git(CA, "add", "-A"); git(CA, "commit", "-q", "-m", "v100: inicio"); git(CA, "push", "-q", "origin", "HEAD:main");
    execFileSync("git", ["clone", "-q", "-b", "main", O, EQ], { windowsHide: true, stdio: "ignore" });
    let v = 100; const sube = (f) => { v++; escribe(CA, f, `v${v}\n`); git(CA, "commit", "-q", "-am", `v${v}: cambio`); git(CA, "push", "-q", "origin", "HEAD:main"); return git(CA, "rev-parse", "HEAD"); };
    const pasa = async (o = {}) => { const x = { ofi: [], esc: 0 }; const r = await S.repasaCodigo({ repo: EQ, reinicia: (q) => x.ofi.push(q), reiniciaEsc: async () => { x.esc++; }, ...o }); return { r, x }; };

    await prueba("v588 con un claude -p vivo, un cambio de la oficina se trae pero NO la reinicia; al quedar libre se estrena sola, con el sha para deshacerla", async () => {
      limpia(); const antes = git(EQ, "rev-parse", "HEAD"), nuevo = sube("oficina/server.js");
      const veces = pon(VIVA); let p = await pasa();
      igual([p.x.ofi.length, git(EQ, "rev-parse", "HEAD") === nuevo], [0, true], "con la IA viva: merge sí, reinicio no");
      igual(veces(), 1, "la lista se consulta una sola vez por pasada");
      pon(LIBRE); p = await pasa();
      igual([p.r.que, p.x.ofi.length], ["estrenar", 1], "libre: se estrena lo que ya está en disco");
      igual([p.x.ofi[0].deSha === antes, p.x.ofi[0].aSha === nuevo], [true, true], "si no arranca, el rollback vuelve a la versión de antes");
      igual((await pasa()).x.ofi.length, 0, "y no se reinicia otra vez");
    });
    await prueba("v588 la escucha también espera y se estrena al quedar libre", async () => {
      limpia(); sube("herramientas/escucha-slack.js");
      pon(VIVA); let p = await pasa(); igual([p.x.esc, p.x.ofi.length], [0, 0], "aplazada");
      pon(LIBRE); p = await pasa(); igual([p.r.que, p.x.esc, p.x.ofi.length], ["estrenar", 1, 0], "solo la escucha");
    });
    await prueba("v588 si llega otra versión que no toca la oficina, lo aplazado no se pierde", async () => {
      limpia(); const antes = git(EQ, "rev-parse", "HEAD"); sube("oficina/server.js");
      pon(VIVA); await pasa(); sube("oficina/public/index.html");
      pon(LIBRE); const p = await pasa();
      igual([p.r.que, p.x.ofi.length, p.x.ofi[0] && p.x.ofi[0].deSha === antes], ["actualizado", 1, true], "se estrena con el sha del primero");
    });
    await prueba("v588 un cambio que no pide reinicio no consulta procesos", async () => {
      limpia(); sube("oficina/public/index.html"); const veces = pon(VIVA);
      const p = await pasa(); igual([p.r.que, p.x.ofi.length, veces()], ["actualizado", 0, 0], "solo la página");
    });
    await prueba("v588 si la lista de procesos falla, o hay un claude.exe sin línea de comandos, se aplaza (lado seguro)", async () => {
      limpia(); sube("oficina/server.js");
      pon(new Error("WMI roto")); igual((await pasa()).x.ofi.length, 0, "excepción");
      pon({ ok: false, motivo: "cortado" }); igual((await pasa()).x.ofi.length, 0, "error");
      pon({ ok: true, n: 0, dudosas: 1, pids: [] }); igual((await pasa()).x.ofi.length, 0, "dudosa");
      pon(LIBRE); igual((await pasa()).x.ofi.length, 1, "al leerse bien, se estrena");
    });
    await prueba("v588 tope de 2 h: NO reinicia; deja un solo aviso con la causa, y se quita al quedar libre", async () => {
      limpia(); sube("oficina/server.js"); pon(VIVA); const t0 = Date.now();
      await pasa({ ahora: t0 }); igual(E.estrenoAplazado, undefined, "al principio, sin aviso");
      await pasa({ ahora: t0 + 2 * H - 1 }); igual(E.estrenoAplazado, undefined, "justo antes del tope");
      let p = await pasa({ ahora: t0 + 2 * H }); igual(p.x.ofi.length, 0, "en el tope sigue sin reiniciar");
      const aviso = E.estrenoAplazado; casa(aviso, /claude -p.*4242/, "dice la causa");
      pon({ ok: true, n: 2, dudosas: 0, pids: [1, 2] }); await pasa({ ahora: t0 + 3 * H }); igual(E.estrenoAplazado, aviso, "una sola entrada, sin reescribirse");
      pon(LIBRE); p = await pasa({ ahora: t0 + 3 * H + 1 }); igual([p.x.ofi.length, E.estrenoAplazado], [1, undefined], "libre: estrena y quita el aviso");
    });
    await prueba("v588 «Actualizar ahora» no espera a la IA", async () => {
      limpia(); sube("oficina/server.js"); const veces = pon(VIVA);
      const p = await pasa({ ahoraMismo: true }); igual([p.r.que, p.x.ofi.length, veces()], ["actualizado", 1, 0], "es decisión de Humano");
    });
    await prueba("v588 los botones siguen funcionando y la respuesta dice si hay una IA viva", async () => {
      limpia(); const pide = (que) => new Promise((ok) => {
        const req = new EventEmitter(); req.headers = { host: `127.0.0.1:${S.puertoOficina}`, origin: `http://127.0.0.1:${S.puertoOficina}`, "sec-fetch-site": "same-origin" }; req.destroy = () => {};
        const res = { writeHead(c) { this.c = c; }, end(t) { ok({ c: this.c, j: JSON.parse(t) }); } };
        S.actualizarRuta(req, res); req.emit("data", JSON.stringify({ k: S.claveOficina, que })); req.emit("end");
      });
      let n = 0; G.estrena = () => { n++; };
      pon(VIVA); let a = await pide("reiniciar"); igual([a.c, a.j.ok, a.j.iaViva, n], [200, true, 1, 1], "con IA: reinicia y lo dice"); casa(a.j.avisoIA, /IA/, "aviso");
      pon(LIBRE); a = await pide("reiniciar"); igual([a.j.iaViva, a.j.avisoIA, n], [0, undefined, 2], "sin IA: sin aviso");
      pon(new Error("x")); a = await pide("reiniciar"); igual([a.j.ok, a.j.iaViva, n], [true, null, 3], "sin lista: reinicia y dice que no lo sabe"); casa(a.j.avisoIA, /comprobar/, "aviso");
    });
    await prueba("v588 qué cuenta como IA viva: claude.exe con -p (también restringido); el escritorio y un -p dentro de un texto, no", async () => {
      const c = (CommandLine, ProcessId = 1, Name = "claude.exe") => ({ ProcessId, Name, CommandLine });
      const R = "C:\\Users\\x\\AppData\\Roaming\\Claude\\claude-code\\2.0\\bin\\claude.exe";
      igual(S.cuentaIAs([c(`"${R}" -p --model claude-sonnet-5-5 --effort medium --restricted --permission-mode dontAsk --tools Read,Grep,Glob --no-session-persistence`, 7)]), { n: 1, dudosas: 0, pids: [7] }, "restringido, sin sesión");
      igual(S.cuentaIAs([c(`${R} --resume 11111111-1111-1111-1111-111111111111 -p`, 8)]).n, 1, "con sesión");
      igual(S.cuentaIAs(Array.from({ length: 14 }, (_, i) => c(`"${R}" --output-format stream-json --input-format stream-json --verbose`, i))).n, 0, "los 14 del escritorio");
      igual(S.cuentaIAs([c(`"${R}" --append-system-prompt "usa claude -p para esto" --verbose`)]).n, 0, "-p dentro de un texto entre comillas");
      igual(S.cuentaIAs([c(`"C:\\carpeta -p\\claude.exe" --verbose`)]).n, 0, "-p en la ruta");
      igual(S.cuentaIAs([c("node x.js -p", 3, "node.exe")]).n, 0, "otro programa");
      igual(S.cuentaIAs([c(null, 9)]), { n: 0, dudosas: 1, pids: [] }, "sin línea de comandos: dudosa");
    });
    await prueba("v588b solo cuentan los claude -p de la oficina (árbol real medido: claude < bash < bash del lanzador)", async () => {
      const R = "C:\\Users\\x\\AppData\\Roaming\\Claude\\claude-code\\2.0\\bin\\claude.exe", BASH = "C:\\Git\\bin\\bash.exe", H_ = "C:/Users/x/.claude/relevo/herramientas";
      const FIRMA = "--strict-mcp-config --tools Bash,Read --disable-slash-commands --max-budget-usd 3";
      const pr = (ProcessId, ParentProcessId, Name, CommandLine) => ({ ProcessId, ParentProcessId, Name, CommandLine, CreationDate: `/Date(${1000 + ProcessId})/` });
      const ajeno = [pr(1, 0, "powershell.exe", "powershell -File arranca.ps1"), pr(2, 1, "python.exe", "python D:\\otro\\main.py"), pr(3, 2, "python.exe", "python D:\\otro\\main.py"),
        pr(4, 3, "claude.exe", `"${R}" -p --model m --output-format stream-json --strict-mcp-config --allowedTools Read`)];
      const envoltorio = 'bash -c "printf x > $PIDF; [ -n ${CANAL_GUARDIAN_DIR:-} ] && echo; rm -f $PIDF" ';
      const lanzar = (a, extra = FIRMA) => [pr(a, 999, "bash.exe", BASH + " " + envoltorio + R), pr(a + 1, a, "bash.exe", BASH + " " + envoltorio + R), pr(a + 2, a + 1, "claude.exe", `"${R}" -p --model m ${extra}`)];
      const atender = (a, extra = FIRMA) => [pr(a, 999, "bash.exe", `${BASH} "${H_}/atender-slack.sh" C:\\t\\e.json`), pr(a + 1, a, "bash.exe", `${BASH} "${H_}/atender-slack.sh" C:\\t\\e.json`), pr(a + 2, a + 1, "claude.exe", `"${R}" -p --resume 11111111-1111-1111-1111-111111111111 --model m ${extra}`)];
      const restringido = (a) => lanzar(a, "--restricted --permission-mode dontAsk --strict-mcp-config --tools Read,Grep,Glob --disable-slash-commands --no-session-persistence --max-budget-usd 1");
      igual(S.cuentaIAs(ajeno), { n: 0, dudosas: 0, pids: [] }, "solo ajeno (padre python, otra carpeta): no aplaza");
      igual(S.cuentaIAs(lanzar(10)).pids, [12], "lanzar-claude.sh normal");
      igual(S.cuentaIAs(atender(20)).pids, [22], "atender-slack.sh");
      igual(S.cuentaIAs(restringido(30)).pids, [32], "restringido del guardián");
      igual(S.cuentaIAs(lanzar(40, "")).pids, [42], "por el árbol, aunque cambien sus argumentos");
      igual(S.cuentaIAs(atender(45, "")).pids, [47], "atender por el árbol, sin firma");
      igual(S.cuentaIAs([pr(52, 777, "claude.exe", `"${R}" -p ${FIRMA}`)]).pids, [52], "huérfano de la oficina (sin su bash): por sus argumentos");
      igual(S.cuentaIAs([...ajeno, ...atender(60)]).pids, [62], "ajeno + oficina: aplaza y cuenta solo el de la oficina");
      igual(S.cuentaIAs([...ajeno, pr(70, 3, "claude.exe", `"${R}" --output-format stream-json --verbose`)]).n, 0, "app de escritorio: no cuenta");
      igual(S.cuentaIAs([pr(80, 777, "claude.exe", `"${R}" -p --model m`)]).pids, [80], "dudoso: padre desaparecido y sin firma, aplaza");
      igual(S.cuentaIAs([pr(81, 0, "bash.exe", null), pr(82, 81, "claude.exe", `"${R}" -p --model m`)]).pids, [82], "dudoso: padre sin línea de comandos, aplaza");
      igual(S.cuentaIAs([{ ...pr(90, 91, "python.exe", "python x.py"), CreationDate: "/Date(5000)/" }, pr(91, 90, "claude.exe", `"${R}" -p --model m`)]).pids, [91], "dudoso: el pid del padre es de un proceso posterior (reutilizado)");
      igual(S.cuentaIAs([pr(100, 0, "bash.exe", `${BASH} D:/otro/atender-slack.sh.txt`), pr(101, 100, "claude.exe", `"${R}" -p --model m`)]).n, 0, "un fichero que solo se parece no es el lanzador");
      const q = []; const r = await S.iasVivas(async (c, a) => { q.push(a.join(" ")); return { ok: true, out: JSON.stringify(ajeno), err: "" }; });
      igual([r.ok, r.n], [true, 0], "la consulta real trae el árbol"); casa(q[0], /ParentProcessId/, "pide el padre"); igual(/Filter/.test(q[0]), false, "y todos los procesos (el padre puede ser cualquiera)");
      igual((await S.iasVivas(async () => ({ ok: false, err: "x" }))).ok, false, "lista rota: se sigue aplazando");
    });
    await prueba("v588 la consulta real: con tope, y una salida vacía o rota nunca es «no hay nadie»", async () => {
      let visto = null; const ej = (out, ok = true) => async (cmd, args, o) => { visto = o; return { ok, out, err: ok ? "" : "fallo" }; };
      igual((await S.iasVivas(ej("[]"))).n, 0, "lista vacía de verdad"); igual(visto.timeout > 0 && visto.timeout <= 30e3, true, "con tope");
      igual((await S.iasVivas(ej('[{"ProcessId":5,"Name":"claude.exe","CommandLine":"claude.exe -p"}]'))).pids, [5], "una viva");
      for (const [o, k] of [["", true], ["no es json", true], ["[]", false]]) igual((await S.iasVivas(ej(o, k))).ok, false, `falla: «${o}»`);
    });
  } finally { limpia(); S.upd.cfg = cfgAntes; G.listaIAs = listaAntes; G.estrena = estrenaAntes; try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) {} }
};
