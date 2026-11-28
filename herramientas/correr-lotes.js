// correr-lotes.js - p1: los tests de zona de sube.sh repartidos en varios procesos de correr.js a la vez (objetivo: subida < 5 min).
// Antes (v652) sube.sh corría la zona entera en UN node de correr.js, en serie: 50-130 ficheros, 800-1275 s, casi todo en los ~40 que
// abren un navegador headless (20-30 s cada uno). Ahora cada fichero va en su propio «node correr.js» (OFICINA_PRUEBAS_FICHEROS=ese)
// y hay LOTES_N a la vez, los más lentos primero (tiempos de la última vez en LOTES_TIEMPOS; si no hay, los de navegador primero).
// Reintento único: si al acabar fallan como mucho LOTES_REINTENTOS ficheros, cada uno se repite UNA vez, solo y sin carga al lado.
// Si pasa al repetir cuenta como bien y la última línea lo dice («reintento pasado: x.js»); si vuelve a fallar, rojo como siempre.
// Uso (desde la raíz del repo o worktree):  OFICINA_PRUEBAS_FICHEROS=a.js,b.js node herramientas/correr-lotes.js
// Variables: LOTES_N (procesos a la vez; por defecto núcleos-2, entre 1 y 6), LOTES_NAV (de ellos, cuántos con navegador headless
// a la vez; por defecto 3), LOTES_TOPE_SEG (por fichero, 300), LOTES_REINTENTOS (3), LOTES_TIEMPOS, LOTES_CORRER (otro correr.js,
// para las pruebas). Última línea, la misma forma que correr.js: «✔ B bien, M mal · F ficheros · …» (sube.sh mira esa).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, execFileSync } = require("child_process");
const RAIZ = process.cwd();
const CORRER = process.env.LOTES_CORRER || path.join(RAIZ, "oficina", "pruebas", "correr.js");
const DIR = path.dirname(CORRER);
const FICHS = [...new Set((process.env.OFICINA_PRUEBAS_FICHEROS || "").split(",").map((x) => x.trim()).filter(Boolean))];
const N = Math.max(1, parseInt(process.env.LOTES_N, 10) || Math.min(6, Math.max(1, os.cpus().length - 2)));
const NAV = Math.max(1, parseInt(process.env.LOTES_NAV, 10) || Math.min(3, N));
const TOPE = (parseInt(process.env.LOTES_TOPE_SEG, 10) || 300) * 1000;
const REINT = process.env.LOTES_REINTENTOS !== undefined ? parseInt(process.env.LOTES_REINTENTOS, 10) || 0 : 3;
const TIEMPOS = process.env.LOTES_TIEMPOS || path.join(os.homedir(), ".oficina", "tiempos-tests.json");

const leeJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (_) { return {}; } };
const tiempos = leeJson(TIEMPOS);
const conNavegador = (f) => { try { return /remote-debugging-port|headless/.test(fs.readFileSync(path.join(DIR, f), "utf8")); } catch (_) { return false; } };
const nav = new Map(FICHS.map((f) => [f, conNavegador(f)]));
const estima = (f) => tiempos[f] || (nav.get(f) ? 30000 : 3000);

function mata(pr) {  // el árbol entero: correr.js lanza bash, navegadores…
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/T", "/F", "/PID", String(pr.pid)], { stdio: "ignore" }); } catch (_) {} }
  else { try { pr.kill("SIGKILL"); } catch (_) {} }
}
function uno(f) {
  return new Promise((ok) => {
    const t0 = Date.now(); let out = "", tope = false;
    const pr = spawn(process.execPath, [CORRER], { cwd: RAIZ, env: { ...process.env, OFICINA_PRUEBAS_FICHEROS: f }, windowsHide: true });
    pr.stdout.on("data", (d) => { out += d; }); pr.stderr.on("data", (d) => { out += d; });
    const reloj = setTimeout(() => { tope = true; mata(pr); }, TOPE);
    pr.on("close", (rc) => {
      clearTimeout(reloj);
      const m = [...out.matchAll(/(\d+) bien, (\d+) mal/g)].pop();
      let bien = m ? +m[1] : 0, mal = m ? +m[2] : 0;
      if (tope) { mal++; out += `\n  ✘ ${f}: pasa de ${TOPE / 1000} s, cortado`; }
      else if (rc !== 0 && !mal) { mal = 1; out += `\n  ✘ ${f}: sale con código ${rc} sin decir qué falla`; }
      ok({ f, rc: tope ? 1 : rc, bien, mal, ms: Date.now() - t0, out });
    });
  });
}
async function reparte(lista, n) {  // cola: cada hueco libre coge el siguiente; los de navegador, como mucho NAV a la vez
  const cola = [...lista].sort((a, b) => estima(b) - estima(a)), res = new Map();
  let navVivos = 0;
  await new Promise((fin) => {
    let vivos = 0;
    const siguiente = () => {
      while (vivos < n && cola.length) {
        let i = cola.findIndex((f) => !nav.get(f) || navVivos < NAV); if (i < 0) break;
        const f = cola.splice(i, 1)[0], esNav = nav.get(f); vivos++; if (esNav) navVivos++;
        uno(f).then((r) => { res.set(f, r); vivos--; if (esNav) navVivos--; siguiente(); });
      }
      if (!vivos && !cola.length) fin();
    };
    siguiente();
  });
  return res;
}
const limpia = (out) => out.split("\n").filter((l) => !/^Git Bash para las pruebas|^\s*[✔✘] \d+ bien, \d+ mal/.test(l) && l.trim() !== "").join("\n");

(async () => {
  const t0 = Date.now();
  if (!FICHS.length) { console.log("✘ 0 bien, 1 mal · 0 ficheros (OFICINA_PRUEBAS_FICHEROS vacío)"); process.exit(1); }
  console.log(`correr-lotes: ${FICHS.length} ficheros, ${Math.min(N, FICHS.length)} a la vez (navegador: ${NAV})`);
  const res = await reparte(FICHS, N);
  const fallan = FICHS.filter((f) => res.get(f).mal || res.get(f).rc);
  const pasados = [];
  if (fallan.length && fallan.length <= REINT) {
    for (const f of fallan) {  // solo, sin nada al lado
      const r = await uno(f), r0 = res.get(f);
      if (!r.mal && !r.rc) { pasados.push(f); res.set(f, { ...r, out: r.out + `\n  ↻ ${f}: falló (${r0.mal} mal) y pasa al repetirlo solo:\n      ` + limpia(r0.out).split("\n").filter((l) => /✘/.test(l)).join("\n      ").replace(/✘/g, "×") }); }
      else res.set(f, { ...r, out: r0.out + `\n  ↻ ${f}: repetido solo, vuelve a fallar` });
    }
  }
  let bien = 0, mal = 0;
  for (const f of FICHS) { const r = res.get(f); bien += r.bien; mal += r.mal; console.log(`── ${f} (${(r.ms / 1000).toFixed(1)} s)\n${limpia(r.out)}`); }
  try { const t = leeJson(TIEMPOS); for (const [f, r] of res) t[f] = r.ms; fs.mkdirSync(path.dirname(TIEMPOS), { recursive: true }); fs.writeFileSync(TIEMPOS, JSON.stringify(t)); } catch (_) {}
  console.log(`\n${mal ? "✘" : "✔"} ${bien} bien, ${mal} mal · ${FICHS.length} ficheros · ${Math.min(N, FICHS.length)} a la vez · ${Math.round((Date.now() - t0) / 1000)} s` +
    (pasados.length ? ` · reintento pasado: ${pasados.join(",")}` : ""));
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
