// adjuntos-pagina.js - v656: la prueba de verdad de los adjuntos en la página, con chrome-headless-shell (SOLO ese: sin él, no se corre)
// y perfil temporal, contra la oficina de verdad en un proceso hijo aislado (oficina-hija.js: Slack falso; nada sale del equipo).
// En un hilo de pruebas: pega (Ctrl+V, un ClipboardEvent con la captura) una captura, adjunta con 📎 un vídeo corto (mp4 hecho con
// ffmpeg), quita uno pegado de más con su ×, escribe «@Claude …» y envía. Comprueba: miniaturas, que Slack recibe solo el texto y
// «📎 nombre (adjunto local)», que el encargo de Claude lleva la ruta de la captura, la del vídeo, la hoja de contactos y los 5
// fotogramas (y que existen), el 📎 en la vista móvil A, ninguna ventana (EnumWindows: ni visible ni cloaked) y ningún proceso
// vivo al acabar, ni Edge, Brave o Chrome nuevos.
// Antes: rojo (no hay 📎 ni /api/adjunto). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, spawnSync } = require("child_process");
const { NAVS } = require("./navegadores.js");
const { arranca, medios } = require("./oficina-hija.js");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const SHELL = NAVS.find((f) => /headless-shell/i.test(f) && fs.existsSync(f));

const procesos = () => { if (process.platform !== "win32") return [];
  const r = spawnSync("tasklist", ["/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true });
  return String(r.stdout || "").split(/\r?\n/).map((l) => l.split('","').map((x) => x.replace(/"/g, ""))).filter((c) => /^(chrome|msedge|brave|chrome-headless-shell)\.exe$/i.test(c[0])).map((c) => c[0].toLowerCase() + ":" + c[1]); };
function ventanasDe(pid) {
  const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "ventanas.ps1"), "-Raices", String(pid)], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  if (r.status !== 0) throw new Error("ventanas.ps1: " + (r.stderr || r.status));
  const j = JSON.parse(r.stdout.trim()); return { pids: j.pids || [], ventanas: [].concat(j.ventanas || []) };
}

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v656: adjuntos en la página (chrome-headless-shell, oficina hija aislada)");
  if (!SHELL) { console.log("  ⚠ sin chrome-headless-shell: no se prueba la página de los adjuntos"); return; }
  const W = fs.mkdtempSync(path.join(os.tmpdir(), "adj-pag-")), M = medios(W);
  if (!M) { console.log("  ⚠ sin ffmpeg: no se prueba la página de los adjuntos"); fs.rmSync(W, { recursive: true, force: true }); return; }
  const antes = new Set(procesos());
  const O = await arranca("adjuntos-pagina");
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "adj-perfil-"));
  let pr = null, ws = null, pidsNav = [];
  try {
    await prueba("v656: página: pegar una captura y adjuntar un vídeo con 📎; miniaturas; quitar con ×; enviar lleva las rutas y los fotogramas a Claude y a Slack solo la mención", async () => {
      igual(O.listo, true, "la oficina hija está lista"); if (!O.listo) return;
      pr = spawn(SHELL, ["--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--window-size=1400,900", "about:blank"], { stdio: "ignore", windowsHide: true });
      let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
      if (!linea) throw new Error("chrome-headless-shell no arranca");
      const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
      let id = 0; const pend = new Map(), errores = [];
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
      const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
      const tid = (await manda("Target.createTarget", { url: "about:blank" })).targetId, S = (await manda("Target.attachToTarget", { targetId: tid, flatten: true })).sessionId;
      await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("DOM.enable", {}, S);
      const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
      const hasta = async (expr, q, n = 200) => { for (let i = 0; i < n; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
      await manda("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }, S);
      await manda("Page.navigate", { url: O.url + "?movil=clasico" }, S);
      await hasta(`typeof J!=='undefined'&&J&&(J.hilos||[]).some(h=>h.ts==='${O.RAIZ}')&&!!window.ADJ&&!!document.getElementById('p-clip')`, "la página con el hilo de pruebas y el 📎");
      await ev(`abrir('${O.RAIZ}'),1`); await hasta("document.getElementById('panel').offsetWidth>0", "el panel del hilo");
      const ve = ev("(()=>{const b=document.getElementById('p-clip').getBoundingClientRect();return b.width>0&&b.height>0})()");
      igual(await ve, true, "el 📎 se ve junto a «Enviar al hilo»");
      // pegar: un ClipboardEvent con la captura, como Ctrl+V de una captura de pantalla (el portapapeles no trae nombre)
      const b64 = fs.readFileSync(M.png).toString("base64");
      const pega = `(()=>{const b=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0)), dt=new DataTransfer(); dt.items.add(new File([b],'image.png',{type:'image/png'}));
        const ta=document.getElementById('p-txt'); ta.focus(); return ta.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))===false})()`;
      igual(await ev(pega), true, "el pegado de una imagen lo coge la oficina (no va como texto)");
      // 📎: el vídeo por el selector de ficheros
      const doc = await manda("DOM.getDocument", { depth: 0 }, S), nodo = await manda("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "#p-fich" }, S);
      await manda("DOM.setFileInputFiles", { nodeId: nodo.nodeId, files: [M.mp4] }, S);
      await hasta("ADJ.lista().length===2&&ADJ.subiendo()===0", "las dos subidas", 300);
      const l = await ev("ADJ.lista()");
      igual(l.map((a) => a.estado), ["listo", "listo"], "subidos: " + JSON.stringify(l.map((a) => a.error || a.estado)));
      igual(await ev("[document.querySelectorAll('#p-adj .adj img').length,document.querySelectorAll('#p-adj .adj video').length]"), [1, 1], "miniaturas: la captura y el vídeo");
      // uno de más, y se quita con su ×
      await ev(pega); await hasta("ADJ.lista().length===3&&ADJ.subiendo()===0", "la tercera");
      await ev("document.querySelectorAll('#p-adj .adj-q')[2].click(),1");
      igual(await ev("[ADJ.lista().length,document.querySelectorAll('#p-adj .adj').length]"), [2, 2], "quitado con ×");
      // enviar
      const pubAntes = O.publicados().length;
      await ev("(()=>{const ta=document.getElementById('p-txt'); ta.value='@Claude mira la captura y el vídeo'; document.getElementById('p-enviar').click(); return 1})()");
      await hasta("/Enviado/.test(document.getElementById('p-res').textContent)", "«Enviado»", 900);
      igual(await ev("[ADJ.lista().length,document.querySelectorAll('#p-adj .adj').length]"), [0, 0], "tras enviar, la tira de adjuntos queda vacía");
      const pub = O.publicados().slice(pubAntes);
      igual(pub.length, 1, "un mensaje a Slack");
      casa(pub[0].body.text, /^@Claude mira la captura y el vídeo\n📎 image\.png \(adjunto local\)\n📎 video-corto\.mp4 \(adjunto local\)$/, "a Slack, solo el texto y la mención de cada adjunto");
      igual(O.llamadas().filter((x) => /^files\.|upload/i.test(x.m) || x.body === "BINARIO").length, 0, "ninguna subida de ficheros a Slack");
      const e = O.encargos().filter((x) => /mira la captura/.test(x.text)).pop(); if (!e) throw new Error("no está el encargo de Claude");
      const rutas = (e.text.match(/[A-Z]:\\[^\s]+\.(png|mp4|jpg)/g) || []);
      igual([rutas.filter((r) => r.endsWith(".png")).length, rutas.filter((r) => r.endsWith(".mp4")).length, rutas.filter((r) => /contactos\.jpg$/.test(r)).length, rutas.filter((r) => /fotograma-\d\.jpg$/.test(r)).length],
        [1, 1, 1, 5], "Claude recibe la ruta de la captura, la del vídeo, la hoja de contactos y 5 fotogramas");
      igual(rutas.every((r) => fs.existsSync(r) && r.startsWith(O.ADJ)), true, "todas existen y están en ~/.canal-logs/adjuntos");
      // móvil, vista A: el 📎 en la caja de abajo, dentro de la pantalla
      await manda("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 3, mobile: true }, S);
      await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, S);
      await manda("Page.navigate", { url: O.url + "?movil=a" }, S);
      await hasta(`typeof J!=='undefined'&&J&&(J.hilos||[]).length>0&&!!document.getElementById('p-clip')&&document.documentElement.classList.contains('mv-a')`, "la vista móvil A");
      await ev(`abrir('${O.RAIZ}'),1`); await espera(800);
      const mv = await ev("(()=>{const b=document.getElementById('p-clip').getBoundingClientRect(),e=document.getElementById('p-enviar').getBoundingClientRect();return {b:[b.left,b.top,b.right,b.bottom],e:[e.left,e.top,e.right,e.bottom],vw:innerWidth,vh:innerHeight,sx:document.documentElement.scrollWidth>innerWidth+1}})()");
      igual([mv.b[2] > mv.b[0], mv.b[0] >= 0, mv.b[2] <= mv.vw, mv.b[3] <= mv.vh, mv.sx], [true, true, true, true, false], "móvil A: el 📎 a la vista, sin scroll de lado " + JSON.stringify(mv));
      const solapa = mv.b[0] < mv.e[2] && mv.e[0] < mv.b[2] && mv.b[1] < mv.e[3] && mv.e[1] < mv.b[3]; igual(solapa, false, "el 📎 no pisa «Enviar»");
      // ventanas: ninguna del navegador (ni visible ni cloaked)
      if (process.platform === "win32") { const v = ventanasDe(pr.pid); pidsNav = v.pids; igual(v.ventanas.filter((x) => x.visible || x.oculta || /^Chrome_WidgetWin/.test(x.clase || "")).map((x) => `${x.exe}:${x.titulo}:${x.visible ? "visible" : ""}${x.oculta ? "cloaked" : ""}`), [], "ventanas de chrome-headless-shell"); }
      const errs = errores.filter((x) => !/ResizeObserver/.test(x)); if (errs.length) throw new Error("errores en la página: " + errs.slice(0, 2).join(" | "));
    });
  } finally {
    if (ws) { try { ws.send(JSON.stringify({ id: 99999, method: "Browser.close" })); } catch (e) {} await espera(800); try { ws.close(); } catch (e) {} }
    if (pr && process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); else if (pr) { try { pr.kill("SIGKILL"); } catch (e) {} }
    O.cierra();
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
    fs.rmSync(W, { recursive: true, force: true });
  }
  await prueba("v656: página: al acabar, ningún proceso del navegador vivo ni Edge, Brave o Chrome nuevos", async () => {
    // los headless-shell de otras suites que corren a la vez no son nuestros: los nuestros se miran por pid (abajo)
    let nuevos = []; for (let i = 0; i < 30; i++) { nuevos = procesos().filter((p) => !antes.has(p) && !/^chrome-headless-shell/.test(p)); if (!nuevos.length) break; await espera(500); }
    igual(nuevos, [], "procesos nuevos de Edge, Brave o Chrome");
    if (process.platform === "win32" && !pidsNav.length) throw new Error("no se llegó a mirar el navegador de la prueba");
    // con la suite cargada un hijo tarda en morir tras taskkill /T /F, y un pid muerto puede reutilizarlo otro programa:
    // se espera hasta 15 s y solo cuenta el pid que siga siendo un chrome-headless-shell
    const shell = () => new Set(procesos().filter((p) => /^chrome-headless-shell/.test(p)).map((p) => Number(p.split(":")[1])));
    let vivos = []; for (let i = 0; i < 30; i++) { const s = shell(); vivos = pidsNav.filter((p) => { try { process.kill(p, 0); } catch (e) { return false; } return process.platform !== "win32" || s.has(Number(p)); }); if (!vivos.length) break; await espera(500); }
    igual(vivos, [], "pids del navegador de la prueba aún vivos");
  });
};
