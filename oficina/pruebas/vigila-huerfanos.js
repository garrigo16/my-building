// vigila-huerfanos.js - herramientas/vigila-ventanas.ps1 (el vigilante de sube.sh) con una lista de procesos INVENTADA: el test tapa
// Get-CimInstance con una función que lee la «foto» del momento de un fichero JSON. Nada real: sin ventanas, sin lanzar nada más que powershell.
// El fallo de v669 (903 bien, 0 mal y parada por «huérfanos» svchost/SearchProtocolHost/sleep): Windows reutiliza los PID; un proceso de la
// suite que nace con el PID de un padre YA MUERTO de wininit o de la bash de otra sesión hacía que la cadena de ParentProcessId de cualquier
// proceso del sistema «colgase» de la suite. Un padre nacido DESPUÉS que su hijo no es su padre.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const PS1 = path.join(__dirname, "..", "..", "herramientas", "vigila-ventanas.ps1");
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

module.exports = async ({ prueba, igual, casa }) => {
  console.log("vigila-ventanas.ps1: huérfanos solo del árbol de la subida (PID reutilizados)");
  await prueba("vigila: un proceso ajeno nacido durante la subida (padre con PID reutilizado por la suite) no cuenta; un hijo de la suite que queda vivo, sí", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "vigila-huer-")), FOTO = path.join(d, "foto.json");
    const ayer = new Date(Date.now() - 86400000).toISOString(), t = (s) => new Date(Date.now() + s * 1000).toISOString();
    const p = (id, pp, n, c) => ({ ProcessId: id, ParentProcessId: pp, Name: n, CreationDate: c });
    // base: wininit (su padre 300 murió hace mucho), services, la bash de OTRA sesión de Claude (su padre 650 también murió) y la de sube.sh
    const base = [p(4, 0, "System", ayer), p(500, 300, "wininit.exe", ayer), p(600, 500, "services.exe", ayer), p(700, 650, "bash.exe", ayer), p(800, 1, "bash.exe", ayer)];
    const pon = (l) => fs.writeFileSync(FOTO + ".tmp", JSON.stringify(l)) || fs.renameSync(FOTO + ".tmp", FOTO);
    pon(base);
    const fake = "function global:Get-CimInstance { (Get-Content -Raw -Encoding utf8 $env:VH_FOTO | ConvertFrom-Json) | % { [pscustomobject]@{ ProcessId = [int]$_.ProcessId; " +
      "ParentProcessId = [int]$_.ParentProcessId; Name = $_.Name; CreationDate = [datetime]$_.CreationDate } } }; " +
      "& $env:VH_PS1 -Salida $env:VH_SAL -Fin $env:VH_FIN -PidFile $env:VH_PID -Ms 300";
    const SAL = path.join(d, "vigila.txt"), FIN = path.join(d, "fin"), PIDF = path.join(d, "pid");
    const ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", fake], { windowsHide: true,
      env: { ...process.env, VH_FOTO: FOTO, VH_PS1: PS1, VH_SAL: SAL, VH_FIN: FIN, VH_PID: PIDF } });
    let err = ""; ps.stderr.on("data", (x) => (err += x));
    const acaba = new Promise((ok) => ps.on("exit", ok));
    try {
      for (let i = 0; i < 100 && !fs.existsSync(SAL); i++) await espera(200);
      await espera(800);
      // la suite: raíz 1000 (hija de la bash de sube.sh) → node 1100 → headless 1200; y dos node que caen en los PID muertos 300 y 650
      const suite = [p(1000, 800, "bash.exe", t(0)), p(1100, 1000, "node.exe", t(1)), p(1200, 1100, "chrome-headless-shell.exe", t(2)),
        p(300, 1000, "node.exe", t(3)), p(650, 1000, "node.exe", t(4))];
      fs.writeFileSync(PIDF, "1000"); pon([...base, ...suite]); await espera(1500);
      // durante la subida nacen un svchost (de services) y un sleep (de la bash de la otra sesión): ajenos
      pon([...base, ...suite, p(2000, 600, "svchost.exe", t(5)), p(2100, 700, "sleep.exe", t(6))]); await espera(1500);
      // fin de la suite: muere todo menos el headless 1200 (huérfano de verdad); el svchost y el sleep siguen
      pon([...base, p(1200, 1100, "chrome-headless-shell.exe", t(2)), p(2000, 600, "svchost.exe", t(5)), p(2100, 700, "sleep.exe", t(6))]);
      await espera(500); fs.writeFileSync(FIN, "");
      await Promise.race([acaba, espera(40000)]);
      const txt = fs.existsSync(SAL) ? fs.readFileSync(SAL, "utf8") : "";
      const h = (txt.match(/HU\S*RFANOS: (.*)/) || [, ""])[1];
      igual(/svchost|sleep/.test(h), false, "ni el svchost ni el sleep ajenos cuentan (" + h + ")");
      casa(h, /chrome-headless-shell\.exe\(1200\)/, "el headless de la suite que sigue vivo, sí");
      casa(txt, /RESUMEN 0\/0\/0\/1\s*$/, "resumen (" + txt.slice(-300) + err.slice(-300) + ")");
    } finally { try { fs.writeFileSync(FIN, ""); } catch {} try { ps.kill(); } catch {} fs.rmSync(d, { recursive: true, force: true }); }
  });

  await prueba("vigila: un ajeno que cuelga de un PID muerto de la suite (padre intermedio nunca visto) y un hijo con padre vivo no cuentan", async () => {
    // v67x: sleep.exe 60 / bash.exe de OTRAS sesiones salían huérfanos. Un node de la suite (1300) muere; Windows da su PID a un proceso ajeno
    // de vida corta que el vigilante no llega a ver, y éste lanza una bash (3000) que lanza un sleep (3100). Con la ficha vieja de 1300 (de la
    // suite, nacida antes) la bash y el sleep «colgaban» de la suite. Además: un hijo cuyo padre sigue vivo no es huérfano (lo es el de arriba).
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "vigila-huer-")), FOTO = path.join(d, "foto.json");
    // hora REAL (correr.js fija Date.now() al arrancar): el vigilante compara con Get-Date al ver morir a 1300; con el reloj fijo, t(8) caía
    // antes de esa muerte y la bash 3000 «nacía» con el padre aún vivo
    const R = global.FechaReal || Date, ayer = new R(R.now() - 86400000).toISOString(), t = (s) => new R(R.now() + s * 1000).toISOString();
    const p = (id, pp, n, c) => ({ ProcessId: id, ParentProcessId: pp, Name: n, CreationDate: c });
    const base = [p(4, 0, "System", ayer), p(800, 1, "bash.exe", ayer)];   // fechas en hora local, como Get-Date (la hora de la muerte)
    const pon = (l) => fs.writeFileSync(FOTO + ".tmp", JSON.stringify(l)) || fs.renameSync(FOTO + ".tmp", FOTO);
    pon(base);
    const fake = "function global:Get-CimInstance { (Get-Content -Raw -Encoding utf8 $env:VH_FOTO | ConvertFrom-Json) | % { [pscustomobject]@{ ProcessId = [int]$_.ProcessId; " +
      "ParentProcessId = [int]$_.ParentProcessId; Name = $_.Name; CreationDate = ([datetime]$_.CreationDate).ToLocalTime() } } }; " +
      "& $env:VH_PS1 -Salida $env:VH_SAL -Fin $env:VH_FIN -PidFile $env:VH_PID -Ms 300";
    const SAL = path.join(d, "vigila.txt"), FIN = path.join(d, "fin"), PIDF = path.join(d, "pid");
    const ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", fake], { windowsHide: true,
      env: { ...process.env, VH_FOTO: FOTO, VH_PS1: PS1, VH_SAL: SAL, VH_FIN: FIN, VH_PID: PIDF } });
    let err = ""; ps.stderr.on("data", (x) => (err += x));
    const acaba = new Promise((ok) => ps.on("exit", ok));
    try {
      for (let i = 0; i < 100 && !fs.existsSync(SAL); i++) await espera(200);
      await espera(800);
      const raiz = p(1000, 800, "bash.exe", t(0)), n1300 = p(1300, 1000, "node.exe", t(1));
      // la suite deja vivo un headless 1400 (padre 1300) con un hijo 1410 (su padre 1400 sigue vivo)
      const h1400 = p(1400, 1300, "chrome-headless-shell.exe", t(2)), h1410 = p(1410, 1400, "chrome-headless-shell.exe", t(3));
      fs.writeFileSync(PIDF, "1000"); pon([...base, raiz, n1300, h1400, h1410]); await espera(1500);
      pon([...base, raiz, h1400, h1410]); await espera(1500);   // muere el node 1300
      // nace la bash ajena 3000 (padre: PID 1300, ya de otro proceso que no se ve) y su sleep 3100
      pon([...base, raiz, h1400, h1410, p(3000, 1300, "bash.exe", t(8)), p(3100, 3000, "sleep.exe", t(9))]); await espera(1500);
      pon([...base, h1400, h1410, p(3000, 1300, "bash.exe", t(8)), p(3100, 3000, "sleep.exe", t(9))]);   // acaba la suite
      await espera(500); fs.writeFileSync(FIN, "");
      await Promise.race([acaba, espera(40000)]);
      const txt = fs.existsSync(SAL) ? fs.readFileSync(SAL, "utf8") : "";
      const h = (txt.match(/HU\S*RFANOS: (.*)/) || [, ""])[1];
      igual(/bash|sleep/.test(h), false, "ni la bash ni el sleep ajenos cuentan (" + h + ")");
      igual(/\(1410\)/.test(h), false, "el hijo con padre vivo no cuenta (" + h + ")");
      casa(h, /chrome-headless-shell\.exe\(1400\)/, "el headless de la suite sin padre, sí");
      casa(txt, /RESUMEN 0\/0\/0\/1\s*$/, "resumen (" + txt.slice(-300) + err.slice(-300) + ")");
    } finally { try { fs.writeFileSync(FIN, ""); } catch {} try { ps.kill(); } catch {} fs.rmSync(d, { recursive: true, force: true }); }
  });

  await prueba("vigila (procesos de verdad, sin ventanas): un node nieto de la raíz que sigue vivo al acabar es huérfano; el resto del equipo no", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "vigila-huer-")), SAL = path.join(d, "vigila.txt"), FIN = path.join(d, "fin"), PIDF = path.join(d, "pid"), NIETO = path.join(d, "nieto");
    const ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", PS1, "-Salida", SAL, "-Fin", FIN, "-PidFile", PIDF, "-Ms", "300"], { windowsHide: true });
    const acaba = new Promise((ok) => ps.on("exit", ok)); let nieto = 0;
    try {
      for (let i = 0; i < 100 && !fs.existsSync(SAL); i++) await espera(200);
      // la «suite»: un node que escribe su PID, lanza un nieto suelto (vive 40 s) y se va
      const js = "const fs=require('fs'),{spawn}=require('child_process');fs.writeFileSync(process.argv[1],String(process.pid));setTimeout(()=>{" +
        "const n=spawn(process.execPath,['-e','setTimeout(()=>{},40000)'],{detached:true,stdio:'ignore',windowsHide:true});fs.writeFileSync(process.argv[2],String(n.pid));n.unref();setTimeout(()=>process.exit(0),1500)},1500)";
      const raiz = spawn(process.execPath, ["-e", js, PIDF, NIETO], { windowsHide: true, stdio: "ignore" });
      await new Promise((ok) => raiz.on("exit", ok)); nieto = +fs.readFileSync(NIETO, "utf8");
      await espera(500); fs.writeFileSync(FIN, "");
      await Promise.race([acaba, espera(40000)]);
      const txt = fs.existsSync(SAL) ? fs.readFileSync(SAL, "utf8") : "";
      casa(txt, new RegExp("HU\\S*RFANOS: node\\.exe\\(" + nieto + "\\)\\s*\\r?\\nRESUMEN 0/0/0/1\\s*$"), "solo el nieto (" + txt.slice(-300) + ")");
    } finally { try { if (nieto) process.kill(nieto); } catch {} try { fs.writeFileSync(FIN, ""); } catch {} try { ps.kill(); } catch {} fs.rmSync(d, { recursive: true, force: true }); }
  });
};
