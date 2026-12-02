// app-pc.js - v622: la «app ligera de PC» (oficina/app-pc): un Oficina.exe que abre la oficina en una ventana propia.
// Comprueba lo que se puede sin abrir ventanas: que solo apunta a 127.0.0.1, que es instancia única, que el puerto se puede
// cambiar (OFICINA_PORT / --puerto) y, si el equipo trae el compilador de C# de Windows, que compila y decide bien qué abrir:
// la oficina si responde, o la página de espera (que reintenta sola) si no.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync, execFile } = require("child_process");

const RAIZ = path.join(__dirname, "..", ".."), DIR = path.join(__dirname, "..", "app-pc");
const CS = path.join(DIR, "OficinaApp.cs"), ESPERA = path.join(DIR, "espera.html");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const lee = (f) => { if (!fs.existsSync(f)) throw new Error("no existe " + path.relative(RAIZ, f)); return fs.readFileSync(f, "utf8"); };
// v828: se compila con el instalador visible (instalar-oficina.cmd: csc de .NET 4, sin PowerShell) a una carpeta temporal; construir.ps1
// y los casos v811 que lo corrían (con -ExecutionPolicy Bypass) fuera. El respaldo v811 queda en «Oficina (app).cmd» (app-limpia.js).
const instala = (dest) => execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/c", path.join(DIR, "instalar-oficina.cmd"), dest],
  { windowsHide: true, stdio: "pipe", input: "", timeout: 180000 });

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v622: app ligera de PC (oficina/app-pc)");

  await prueba("v622: app-pc: el lanzador y la página de espera solo apuntan a 127.0.0.1", async () => {
    for (const f of [CS, ESPERA]) {
      const t = lee(f), urls = t.match(/(?:https?|wss?):\/\/[^\s"'`<>)\\]+/g) || [];
      igual(urls.length > 0, true, path.basename(f) + " trae alguna URL");
      for (const u of urls) casa(u, /^https?:\/\/127\.0\.0\.1[:/"']?/, path.basename(f) + " solo 127.0.0.1");
      igual(/0\.0\.0\.0|localhost|tailscale|ts\.net|--remote-debugging/i.test(t), false, path.basename(f) + " sin otros hosts ni depuración remota");
    }
  });

  await prueba("v622: app-pc: instancia única (mutex + trae al frente la ventana abierta) y puerto por OFICINA_PORT o --puerto", async () => {
    const t = lee(CS);
    casa(t, /new Mutex\(/, "mutex con nombre"); casa(t, /SetWindowPlacement/, "recuerda tamaño y posición"); casa(t, /SetForegroundWindow/, "trae al frente");
    casa(t, /OFICINA_PORT/, "OFICINA_PORT"); casa(t, /--puerto/, "--puerto"); casa(t, /4317/, "4317 por defecto");
    casa(t, /\.oficina[\\/"]+[^"]*app-pc|"app-pc"/, "datos propios en ~/.oficina/app-pc");
  });

  await prueba("v622: app-pc: la página de espera avisa y reintenta sola, sin lanzar ni reiniciar la oficina", async () => {
    const t = lee(ESPERA);
    casa(t, /no responde/i, "aviso claro"); casa(t, /setTimeout|setInterval/, "reintenta sola");
    igual(/\/api\/(reinici|relanz|arranc)/i.test(t), false, "no reinicia nada");
  });

  await prueba("v622: app-pc: hay acceso para Humano en la raíz (Oficina (app).cmd) que abre la app instalada (v828: no compila)", async () => {
    const t = lee(path.join(RAIZ, "Oficina (app).cmd"));
    casa(t, /Programs\\Oficina\\Oficina\.exe/, "abre la instalada"); casa(t, /Instalar Oficina/, "si no está, manda al instalador");
    igual(/construir\.ps1|powershell|csc\.exe/i.test(t), false, "no compila ni lanza PowerShell");
  });

  // compila de verdad y le pregunta qué abriría (--solo-decir: no abre ventanas ni busca la abierta)
  const puedeCompilar = process.platform === "win32" && fs.existsSync(CSC);
  await prueba("v622: app-pc: compila con el csc de Windows y abre la oficina si responde y la espera si no" + (puedeCompilar ? "" : " (sin csc: solo existe)"), async () => {
    lee(path.join(DIR, "instalar-oficina.cmd"));
    if (!puedeCompilar) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-pc-")), exe = path.join(tmp, "Oficina.exe");
    instala(tmp);
    igual(fs.existsSync(exe), true, "Oficina.exe compilado");
    const srv = http.createServer((q, r) => r.end("ok")); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const p = srv.address().port, env = { ...process.env, USERPROFILE: tmp, OFICINA_PORT: String(p) };
    try {
      // asíncrono: con execFileSync el servidor de prueba (en este mismo proceso) no podría contestar
      const sale = (e, args = []) => new Promise((ok, ko) => execFile(exe, ["--solo-decir", ...args], { windowsHide: true, env: e, encoding: "utf8", timeout: 20000 }, (err, so) => err ? ko(err) : ok(JSON.parse(String(so).trim()))));
      const a = await sale(env); igual(a.responde, true, "con oficina responde"); igual(a.url, `http://127.0.0.1:${p}/`, "abre la oficina");
      casa(a.datos, /\.oficina[\\/]app-pc$/, "datos en ~/.oficina/app-pc");
      await new Promise((ok) => srv.close(ok));
      const b = await sale(env); igual(b.responde, false, "sin oficina no responde"); casa(b.url, /^file:\/\/\/.*espera\.html\?puerto=\d+$/, "abre la espera");
      igual((await sale(env, ["--puerto", "4999"])).puerto, 4999, "--puerto manda");
      igual((await sale({ ...env, OFICINA_PORT: "" })).puerto, 4317, "4317 por defecto");
    } finally { try { srv.close(); } catch (e) {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
