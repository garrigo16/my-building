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

  await prueba("v622: app-pc: hay acceso para Humano en la raíz (Oficina (app).cmd) que construye y abre la app", async () => {
    const t = lee(path.join(RAIZ, "Oficina (app).cmd"));
    casa(t, /app-pc/, "usa oficina/app-pc"); casa(t, /construir\.ps1/, "construye si hace falta");
  });

  // compila de verdad y le pregunta qué abriría (--solo-decir: no abre ventanas ni busca la abierta)
  const puedeCompilar = process.platform === "win32" && fs.existsSync(CSC) && fs.existsSync(path.join(DIR, "construir.ps1"));
  await prueba("v622: app-pc: compila con el csc de Windows y abre la oficina si responde y la espera si no" + (puedeCompilar ? "" : " (sin csc: solo existe)"), async () => {
    lee(path.join(DIR, "construir.ps1"));
    if (!puedeCompilar) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-pc-")), exe = path.join(tmp, "Oficina.exe");
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(DIR, "construir.ps1"), "-Salida", exe, "-SinAccesos"], { windowsHide: true, stdio: "pipe" });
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

  // v811: un antivirus o una política del equipo se queda Oficina.exe («Acceso denegado» y desaparece). Sin forzar ni
  // reintentar: acceso «Oficina» al navegador en modo ventana (--app=http://127.0.0.1:<puerto>/), sin duplicar uno que ya haya.
  // Todo en carpetas temporales: -Accesos (no el menú Inicio real), USERPROFILE (la marca sin-exe.txt) y -Navegadores falsos.
  const ps1 = path.join(DIR, "construir.ps1"), enWin = process.platform === "win32";
  const construye = (args, home) => execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, ...args],
    { windowsHide: true, stdio: "pipe", encoding: "latin1", timeout: 120000, env: { ...process.env, USERPROFILE: home, OFICINA_PORT: "" } });
  const psCmd = (c) => execFileSync("powershell", ["-NoProfile", "-Command", c], { windowsHide: true, stdio: "pipe", encoding: "utf8", timeout: 60000 });
  const lnks = (d) => { const j = JSON.parse(psCmd(`$sh = New-Object -ComObject WScript.Shell; ConvertTo-Json -Compress -InputObject @(Get-ChildItem -LiteralPath '${d}' -Recurse -Filter *.lnk | ForEach-Object { $l = $sh.CreateShortcut($_.FullName); [pscustomobject]@{ nombre = $_.Name; destino = $l.TargetPath; args = $l.Arguments; icono = $l.IconLocation } })`).trim() || "[]"); return Array.isArray(j) ? j : [j]; };
  // navegadores de mentira (ficheros vacíos, nunca se lanzan): -Navegadores es la lista de candidatos en el orden Edge, Brave, Chrome
  const navFalsos = (tmp, cuales) => { const d = path.join(tmp, "nav"); fs.mkdirSync(d, { recursive: true }); for (const n of cuales) fs.writeFileSync(path.join(d, n), ""); return ["edge-falso.exe", "brave-falso.exe", "chrome-falso.exe"].map((n) => path.join(d, n)).join(";"); };
  const YA_CREADO = /Tu equipo no deja abrir Oficina\.exe; he creado el acceso .{1,3}Oficina.{1,3} que abre la oficina en una ventana del navegador/;

  await prueba("v811: app-pc: si Oficina.exe no arranca (bloqueado), crea el acceso «Oficina» al navegador con --app y no lo duplica" + (enWin ? "" : " (sin Windows: no aplica)"), async () => {
    if (!enWin) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-pc-v811-")), acc = path.join(tmp, "accesos"), exe = path.join(tmp, "bin", "Oficina.exe");
    try {
      // un «exe» que Windows no puede arrancar y más nuevo que las fuentes (-SiHaceFalta no compila): lo que ve construir.ps1 tras el bloqueo
      fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, "no soy un exe");
      const futuro = new Date(Date.now() + 86400000); fs.utimesSync(exe, futuro, futuro);
      const navs = navFalsos(tmp, ["brave-falso.exe", "chrome-falso.exe"]);   // sin Edge: el siguiente, Brave
      const args = ["-Salida", exe, "-SiHaceFalta", "-Accesos", acc, "-Puerto", "4999", "-Navegadores", navs];
      const so = construye(args, tmp);
      casa(so, YA_CREADO, "lo dice en una línea sin jerga");
      let l = lnks(acc); igual(l.length, 1, "un acceso");
      igual(l[0].nombre, "Oficina.lnk", "se llama Oficina"); igual(path.basename(l[0].destino), "brave-falso.exe", "Edge no está: Brave");
      igual(l[0].args, "--app=http://127.0.0.1:4999/", "modo ventana a la oficina en su puerto");
      casa(l[0].icono, /oficina\.ico,0$/, "con el icono de la oficina"); igual(fs.existsSync(path.join(tmp, ".oficina", "app-pc", "oficina.ico")), true, "el icono existe");
      igual(fs.readFileSync(path.join(tmp, ".oficina", "app-pc", "sin-exe.txt"), "latin1").split(/\r?\n/)[0], path.join(acc, "Oficina.lnk"), "sin-exe.txt apunta al acceso (lo abre Oficina (app).cmd)");
      const so2 = construye(args, tmp);
      casa(so2, /ya tienes el acceso .{1,3}Oficina.{1,3} que abre la oficina en una ventana del navegador/, "la segunda vez no lo rehace");
      igual(lnks(acc).length, 1, "sin duplicar");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });

  await prueba("v811: app-pc: si ya hay un acceso de navegador a la oficina (--app-id «Oficina de las IAs»), no crea otro" + (enWin ? "" : " (sin Windows: no aplica)"), async () => {
    if (!enWin) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-pc-v811-")), acc = path.join(tmp, "accesos"), sub = path.join(acc, "Aplicaciones de Brave");
    try {
      fs.mkdirSync(sub, { recursive: true });
      const proxy = path.join(tmp, "chrome_proxy.exe"); fs.writeFileSync(proxy, "");
      psCmd(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut('${path.join(sub, "Oficina de las IAs.lnk")}'); $s.TargetPath = '${proxy}'; $s.Arguments = '--profile-directory="Profile 4" --app-id=pebcbnejoidnjeiihpecknaboaeipfpj'; $s.Save()`);
      // la marca de un intento anterior: -SiHaceFalta no compila y el exe no está (como tras la cuarentena)
      fs.mkdirSync(path.join(tmp, ".oficina", "app-pc"), { recursive: true }); fs.writeFileSync(path.join(tmp, ".oficina", "app-pc", "sin-exe.txt"), "\r\n");
      const so = construye(["-Salida", path.join(tmp, "no-esta", "Oficina.exe"), "-SiHaceFalta", "-Accesos", acc, "-Navegadores", navFalsos(tmp, ["edge-falso.exe"])], tmp);
      casa(so, /ya tienes el acceso .{1,3}Oficina de las IAs.{1,3} que abre la oficina en una ventana del navegador/, "usa el que hay");
      const l = lnks(acc); igual(l.length, 1, "no hay otro"); igual(l[0].nombre, "Oficina de las IAs.lnk", "el de Brave");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });

  await prueba("v811: app-pc: compila, el antivirus se lleva el exe y queda el acceso al navegador; -SiHaceFalta no vuelve a compilar" + (puedeCompilar ? "" : " (sin csc: no aplica)"), async () => {
    if (!puedeCompilar) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-pc-v811-")), acc = path.join(tmp, "accesos"), exe = path.join(tmp, "bin", "Oficina.exe");
    try {
      const navs = navFalsos(tmp, ["edge-falso.exe", "brave-falso.exe", "chrome-falso.exe"]);
      const so = construye(["-Salida", exe, "-Accesos", acc, "-Navegadores", navs, "-PruebaBorraExe"], tmp);
      igual(fs.existsSync(exe), false, "el exe ya no está"); casa(so, YA_CREADO, "lo dice");
      const l = lnks(acc); igual(l.length, 1, "un acceso"); igual(path.basename(l[0].destino), "edge-falso.exe", "Edge primero");
      igual(l[0].args, "--app=http://127.0.0.1:4317/", "4317 por defecto");
      const so2 = construye(["-Salida", exe, "-SiHaceFalta", "-Accesos", acc, "-Navegadores", navs], tmp);
      igual(/Oficina\.exe listo/.test(so2), false, "no recompila (sería otra cuarentena)"); igual(lnks(acc).length, 1, "sin duplicar");
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
