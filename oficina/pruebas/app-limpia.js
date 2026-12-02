// app-limpia.js - v828 (un antivirus que vigila el comportamiento puede borrar Oficina.exe si se recompila sola con PowerShell
// oculto): rehacer Oficina.exe SIN autocompilado oculto, sin powershell
// -ExecutionPolicy Bypass, sin AttachThreadInput ni acceso directo desde un proceso oculto, e instalarla como usuario en
// %LOCALAPPDATA%\Programs\Oficina. NUNCA exclusiones ni tocar el antivirus. Todo en carpetas temporales: ni el %LOCALAPPDATA% real
// ni el menú Inicio real.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFile } = require("child_process");

const RAIZ = path.join(__dirname, "..", ".."), OF = path.join(__dirname, ".."), DIR = path.join(OF, "app-pc");
const INST = path.join(DIR, "instalar-oficina.cmd");
const CSC = path.join(process.env.WINDIR || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
const lee = (f) => { if (!fs.existsSync(f)) throw new Error("no existe " + path.relative(RAIZ, f)); return fs.readFileSync(f, "utf8"); };
const SUCIO = [[/AttachThreadInput/, "AttachThreadInput"], [/ExecutionPolicy/i, "ExecutionPolicy"], [/Bypass/i, "Bypass"],
  [/-WindowStyle\s+Hidden/i, "-WindowStyle Hidden"], [/CreateNoWindow/, "CreateNoWindow"]];
// stdin cerrado (execFile siempre da tubería; sin cerrarla, la pausa final del instalador se queda esperando)
const corre = (exe, args, opts) => new Promise((ok, ko) => execFile(exe, args, { windowsHide: true, encoding: "utf8", timeout: 180000, ...opts },
  (err, so, se) => err ? ko(new Error((err.message || "") + "\n" + so + se)) : ok(String(so))).stdin.end());

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v828: app de escritorio limpia (instalada como usuario, sin PowerShell ni procesos ocultos)");

  await prueba("v828: app-limpia: ni la app ni el instalador llevan AttachThreadInput, ExecutionPolicy/Bypass, -WindowStyle Hidden ni CreateNoWindow", async () => {
    const fs0 = fs.readdirSync(DIR).filter((f) => /\.cs$/.test(f)).map((f) => path.join(DIR, f));
    igual(fs0.length >= 2, true, "hay fuentes .cs");
    for (const f of [...fs0, INST, path.join(RAIZ, "Instalar Oficina.cmd"), path.join(RAIZ, "Oficina (app).cmd")]) {
      const t = lee(f);
      for (const [re, q] of SUCIO) igual(re.test(t), false, path.basename(f) + " sin " + q);
    }
  });

  await prueba("v828: app-limpia: el exe no lanza powershell, cmd ni csc, ni crea el acceso desde otro proceso (--crear-acceso fuera)", async () => {
    for (const f of ["OficinaApp.cs", "OficinaVentana.cs"]) {
      const t = lee(path.join(DIR, f));
      igual(/powershell|pwsh|cmd\.exe|"cmd"|csc\.exe|"csc"|construir\.ps1/i.test(t), false, f + " no lanza powershell/cmd/csc");
      igual(/--crear-acceso/.test(t), false, f + " sin --crear-acceso");
    }
    const a = lee(path.join(DIR, "OficinaApp.cs"));
    casa(a, /SetForegroundWindow/, "trae al frente con SetForegroundWindow (la 2.ª instancia ya tiene el primer plano)");
    casa(a, /OFICINA_ACCESOS/, "la carpeta de accesos se puede cambiar (pruebas)");
    casa(a, /SpecialFolder\.Programs/, "el acceso va al menú Inicio del usuario");
  });

  await prueba("v828: app-limpia: instalador visible sin PowerShell que compila con el csc de .NET 4 en %LOCALAPPDATA%\\Programs\\Oficina (o la carpeta que se le pase)", async () => {
    const t = lee(INST);
    igual(/powershell|pwsh|\.ps1|wscript|cscript|mshta/i.test(t), false, "sin PowerShell ni scripts de Windows");
    casa(t, /%LOCALAPPDATA%\\Programs\\Oficina/, "por defecto en %LOCALAPPDATA%\\Programs\\Oficina");
    casa(t, /%~1/, "argumento opcional: otra carpeta");
    casa(t, /Microsoft\.NET\\Framework64\\v4\.0\.30319\\csc\.exe/, "csc.exe de .NET Framework 4");
    casa(t, /oficina\.ico/, "icono ya hecho del repo"); casa(t, /webview2/i, "copia webview2 si existe");
    casa(t, /version\.js/, "la versión la calcula node con version.js");
    const r = lee(path.join(RAIZ, "Instalar Oficina.cmd")); casa(r, /instalar-oficina\.cmd/, "Instalar Oficina.cmd en la raíz llama al instalador");
    const o = lee(path.join(RAIZ, "Oficina (app).cmd"));
    igual(/powershell|construir\.ps1/i.test(o), false, "Oficina (app).cmd sin PowerShell");
    casa(o, /%LOCALAPPDATA%\\Programs\\Oficina\\Oficina\.exe/, "abre el exe instalado");
    casa(o, /Instalar Oficina/, "si no está, dice que se ejecute el instalador"); casa(o, /sin-exe\.txt/, "respaldo v811");
    igual(fs.existsSync(path.join(DIR, "construir.ps1")), false, "construir.ps1 fuera");
    const ico = fs.readFileSync(path.join(DIR, "oficina.ico"));
    igual([...ico.subarray(0, 4)], [0, 0, 1, 0], "oficina.ico es un .ico");
  });

  await prueba("v828: app-limpia: una sola cuenta de versión: app-pc/version.js la usan server.js y el instalador", async () => {
    const v = require(path.join(DIR, "version.js"));
    igual(Array.isArray(v.FUENTES) && v.FUENTES.includes("instalar-oficina.cmd") && !v.FUENTES.includes("construir.ps1"), true, "fuentes nuevas");
    casa(lee(path.join(OF, "server.js")), /require\([^)]*app-pc[\\/]+version(\.js)?["']\)/, "server.js usa version.js");
    igual(require(path.join(OF, "server.js")).versionAppPc(), v.version(), "misma versión");
  });

  const puede = process.platform === "win32" && fs.existsSync(CSC);
  await prueba("v828: app-limpia: instala en una carpeta temporal, el exe arranca, lleva su versión y crea su acceso sin duplicarlo" + (puede ? "" : " (sin csc: salta)"), async () => {
    if (!puede) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-limpia-")), lad = path.join(tmp, "lad"), acc = path.join(tmp, "accesos");
    const srv = http.createServer((q, r) => r.end("ok")); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    try {
      // sin argumento: %LOCALAPPDATA% de mentira -> lad\Programs\Oficina (stdin cerrado: la pausa final no espera)
      const so = await corre(process.env.ComSpec || "cmd.exe", ["/d", "/c", INST], { env: { ...process.env, LOCALAPPDATA: lad } });
      const exe = path.join(lad, "Programs", "Oficina", "Oficina.exe");
      igual(fs.existsSync(exe), true, "Oficina.exe en %LOCALAPPDATA%\\Programs\\Oficina"); casa(so, /Programs\\Oficina/, "dice dónde la deja");
      const ver = require(path.join(DIR, "version.js")).version();
      igual(fs.readFileSync(exe).includes(Buffer.from(ver)), true, "el exe lleva la versión de version.js");
      // con argumento: otra carpeta
      const otra = path.join(tmp, "otra"); await corre(process.env.ComSpec || "cmd.exe", ["/d", "/c", INST, otra]);
      igual(fs.existsSync(path.join(otra, "Oficina.exe")), true, "instala en la carpeta que se le pasa");
      const env = { ...process.env, USERPROFILE: tmp, OFICINA_PORT: String(srv.address().port), OFICINA_ACCESOS: acc };
      const j = JSON.parse((await corre(exe, ["--solo-decir"], { env })).trim());
      igual(j.responde, true, "el exe arranca y ve la oficina"); igual(j.url, `http://127.0.0.1:${srv.address().port}/`, "abre la oficina");
      const lnk = path.join(acc, "Oficina.lnk");
      igual(fs.existsSync(lnk), true, "crea el acceso «Oficina»");
      igual(fs.readFileSync(lnk).includes(Buffer.from(exe, "utf16le")), true, "el acceso apunta al exe instalado");
      // un acceso viejo que apunta a otro sitio (p. ej. el repo) se corrige; nunca dos
      await corre(path.join(otra, "Oficina.exe"), ["--solo-decir"], { env });
      igual(fs.readFileSync(lnk).includes(Buffer.from(path.join(otra, "Oficina.exe"), "utf16le")), true, "apunta al que se abre");
      await corre(path.join(otra, "Oficina.exe"), ["--solo-decir"], { env });
      igual(fs.readdirSync(acc).filter((f) => /\.lnk$/i.test(f)).length, 1, "un solo acceso");
    } finally { try { srv.close(); } catch (e) {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  });
};
