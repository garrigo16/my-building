// reinicia-oficina.js - v680c: si la tarea programada sigue «Running» (MultipleInstances=IgnoreNew), Start-ScheduledTask se
// ignora y no queda oficina (humo de sube.sh en rojo). Se ejecuta el ps1 de verdad con las órdenes de tareas simuladas.
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const PS1 = path.join(__dirname, "..", "..", "herramientas", "reinicia-oficina.ps1");

function simula(dir, pegajosa) {
  // pegajosa: la tarea sigue Running aunque se mate el node (el wscript de oculto-node.vbs aún vivo) hasta un Stop-ScheduledTask
  const doble = path.join(dir, "doble.ps1");
  fs.writeFileSync(doble, `
$global:est = @{ 'Canal IAs - escucha Slack' = 'Ready'; 'Canal IAs - oficina' = '${pegajosa ? "Running" : "Ready"}' }
$global:log = @()
function Get-CimInstance { @() }
function Start-Sleep { }
function Get-ScheduledTask([string]$TaskName) { [pscustomobject]@{ State = $global:est[$TaskName] } }
function Stop-ScheduledTask([string]$TaskName) { $global:log += "stop $TaskName"; $global:est[$TaskName] = 'Ready' }
function Start-ScheduledTask([string]$TaskName) {
  if ($global:est[$TaskName] -eq 'Running') { $global:log += "ignorado $TaskName" } else { $global:log += "arranca $TaskName"; $global:est[$TaskName] = 'Running' }
}
. '${PS1.replace(/'/g, "''")}' -Repo '${dir.replace(/'/g, "''")}'
$global:log | ForEach-Object { "LOG $_" }
`);
  return execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", doble], { windowsHide: true, encoding: "utf8" });
}

module.exports = async ({ prueba, casa }) => {
  if (process.platform !== "win32") return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reinicia-"));
  try {
    await prueba("reinicia-oficina.ps1: tarea que sigue Running tras la espera → la para y la arranca (no se queda sin oficina)", async () => {
      const s = simula(dir, true);
      casa(s, /LOG stop Canal IAs - oficina/, "para la tarea pegada");
      casa(s, /LOG arranca Canal IAs - oficina/, "la oficina arranca de verdad");
      if (/LOG ignorado Canal IAs - oficina\s*$/.test(s)) throw new Error("el último arranque se ignoró:\n" + s);
    });
    await prueba("reinicia-oficina.ps1: tarea parada → arranca sin Stop-ScheduledTask", async () => {
      const s = simula(dir, false);
      casa(s, /LOG arranca Canal IAs - oficina/, "arranca");
      if (/LOG stop /.test(s)) throw new Error("no debe parar una tarea que no estaba en marcha:\n" + s);
    });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
