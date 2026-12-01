// pwa-una-ventana.js - v646 (26/11, la app «Oficina de las IAs» instalada con Brave en el PC: 19 entradas en Alt+Tab, luego ~45,
// fantasma, con un solo hwnd real y títulos «Oficina de las IAs», «(3) …», «(5) …»). (1) Como app, el título NO cambia nunca: lo
// pendiente va al globo del icono (setAppBadge); antes cada repaso lo ponía dos veces («Oficina…» → «● Oficina…» o «(N) …»).
// (2) Siempre UNA sola ventana con UNA pestaña: sin launch_handler, cada vez que se abre la app (acceso directo del escritorio o de Inicio, chrome_proxy
// --app-id) Brave abre OTRA ventana de la app (client_mode «auto» en el PC = navigate-new). Ahora el manifest pide focus-existing y
// pwa.js recoge el URL del lanzamiento (launchQueue): si trae otra cosa (?fecha…), va a él en la MISMA ventana.
// Antes: rojo (sin launch_handler; abrir la app 3 veces = 3 ventanas más). Después: verde. En el navegador: Brave (o Chrome; v648: nunca Edge) HEADLESS
// con un perfil temporal, por --remote-debugging-pipe (el dominio PWA de CDP solo va por la tubería), contra una oficina FALSA;
// instala de verdad (PWA.install), abre como app (PWA.launch) y desinstala al acabar. Los accesos directos y la entrada de
// «Aplicaciones instaladas» van a una carpeta de usuario temporal (USERPROFILE/APPDATA): nada en el escritorio ni en Inicio.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, spawnSync } = require("child_process");
const { oficinaFalsa, estadoBase, hilo, espera, PUB } = require("./navegador-cdp.js");
const { navegadorCompleto } = require("./navegadores.js");   // v648: nunca Edge; el dominio PWA pide un navegador entero (no el headless-shell)
const BRAVE = "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe";

function tuberia(exe, args, env) {
  const pr = spawn(exe, [...args, "--remote-debugging-pipe"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true, env });
  const sal = pr.stdio[3], ent = pr.stdio[4]; let buf = "", id = 0; const pend = new Map();
  ent.on("data", (d) => { buf += d.toString("utf8"); let i; while ((i = buf.indexOf("\0")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(m.error.message)) : ok(m.result); } } });
  ent.on("error", () => {}); sal.on("error", () => {});
  const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); sal.write(JSON.stringify({ id: i, method, params, sessionId }) + "\0");
    setTimeout(() => { if (pend.has(i)) { pend.delete(i); ko(new Error("sin respuesta: " + method)); } }, 20000); });
  return { pr, manda };
}

module.exports = async ({ prueba, igual }) => {
  console.log("🪟 La app instalada: una sola ventana y una sola pestaña (launch_handler focus-existing)");
  const man = JSON.parse(fs.readFileSync(path.join(PUB, "manifest.webmanifest"), "utf8"));
  const pwa = fs.readFileSync(path.join(PUB, "pwa.js"), "utf8");
  await prueba("v646 PWA: el manifest pide focus-existing (abrir la app otra vez enfoca la ventana que ya hay) y pwa.js recoge el lanzamiento", async () => {
    igual(man.launch_handler, { client_mode: ["focus-existing", "auto"] }, "launch_handler");
    igual([/launchQueue\.setConsumer\(/.test(pwa), /location\.assign\(d\)/.test(pwa)], [true, true], "launchQueue en pwa.js");
  });
  // v649: la ventana de app de un navegador entero (aunque sea headless) es una ventana «Oficina de las IAs» en el escritorio y
  // llenaba el Alt+Tab de Humano con las suites. Solo con OFICINA_PRUEBAS_APP=1 (lo comprueba sin-ventanas-app.js).
  if (process.env.OFICINA_PRUEBAS_APP !== "1") { console.log("  ⚠ v649: sin OFICINA_PRUEBAS_APP=1 no se abre la app en el navegador (Alt+Tab de Humano)"); return; }
  const nav = fs.existsSync(BRAVE) ? BRAVE : navegadorCompleto();
  if (!nav || process.platform !== "win32") { console.log("  ⚠ sin Brave ni Chrome: no se comprueba en el navegador"); return; }
  const of = await oficinaFalsa(() => estadoBase({ hilos: [hilo("646.1", "Tema de prueba")] }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pwa-una-")), perfil = path.join(dir, "perfil"), casa = path.join(dir, "casa");
  fs.mkdirSync(path.join(casa, "AppData", "Roaming"), { recursive: true });
  const B = tuberia(nav, ["--headless=new", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-sync", "--disable-extensions", "--mute-audio", "--window-size=1400,900", "about:blank"],
    { ...process.env, USERPROFILE: casa, APPDATA: path.join(casa, "AppData", "Roaming") });
  const { manda } = B, MID = of.url; let instalada = false;
  // las pestañas de la oficina por ventana (Browser.getWindowForTarget): la de la app es la del primer PWA.launch
  const paginas = async () => { const t = (await manda("Target.getTargets")).targetInfos.filter((x) => x.type === "page"), por = {};
    for (const x of t) { const w = await manda("Browser.getWindowForTarget", { targetId: x.targetId }).then((r) => r.windowId, () => "?"); (por[w] = por[w] || []).push(x); } return por; };
  try {
    await espera(2000);
    const t0 = (await manda("Target.getTargets")).targetInfos.find((x) => x.type === "page").targetId;
    const { sessionId: S0 } = await manda("Target.attachToTarget", { targetId: t0, flatten: true });
    await manda("Page.enable", {}, S0); await manda("Page.navigate", { url: of.url }, S0); await espera(2500);
    const t0titulo = (await manda("Runtime.evaluate", { expression: "document.title", returnByValue: true }, S0)).result.value;
    await manda("PWA.install", { manifestId: MID, installUrlOrBundleUrl: of.url }); instalada = true;
    await manda("PWA.changeAppUserSettings", { manifestId: MID, displayMode: "standalone" });   // como la de Humano: en su ventana
    await manda("Target.closeTarget", { targetId: t0 }).catch(() => {});
    await manda("PWA.launch", { manifestId: MID }); await espera(2500);
    let por = await paginas();
    const app = Object.keys(por).find((w) => por[w].some((x) => x.url.startsWith(of.url)));
    const { sessionId: SA } = await manda("Target.attachToTarget", { targetId: por[app][0].targetId, flatten: true });
    const ev = async (expression) => (await manda("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true }, SA)).result.value;
    igual(await ev("matchMedia('(display-mode: standalone)').matches"), true, "abierta como app (standalone)");
    await prueba("v646 PWA: en una pestaña del navegador el título sigue contando «(1) …»; como app NO cambia nunca (10 repasos) y lo pendiente va al globo del icono", async () => {
      igual(t0titulo, "(1) Oficina de las IAs", "pestaña normal del navegador, como siempre");
      await ev(`(()=>{window.__titulos=[];new MutationObserver(()=>__titulos.push(document.title)).observe(document.querySelector('title')||document.head,{subtree:true,childList:true,characterData:true});
        window.__globo=[];const s=navigator.setAppBadge&&navigator.setAppBadge.bind(navigator),c=navigator.clearAppBadge&&navigator.clearAppBadge.bind(navigator);
        navigator.setAppBadge=(n)=>{__globo.push(n===undefined?'punto':n);return s?s(n):Promise.resolve();};navigator.clearAppBadge=()=>{__globo.push('nada');return c?c():Promise.resolve();};return true})()`);
      await espera(4000);   // los repasos solos de la página (cada pocos segundos)
      await ev(`(()=>{for(let i=0;i<10;i++){const k=JSON.parse(JSON.stringify(J));if(i%2)k.hilos.forEach(h=>h.estado='trabajando');revisaAvisos(k);}revisaAvisos(J);return true})()`);
      const r = await ev("({titulo:document.title,cambios:__titulos.length,globo:__globo})");
      igual([r.titulo, r.cambios], ["Oficina de las IAs", 0], "como app, el título no se toca");
      igual([r.globo.length > 0, r.globo[r.globo.length - 1]], [true, 1], "el globo del icono lleva lo pendiente (1)");
    });
    await prueba("v646 PWA (Brave headless): abrir la app 3 veces más (como el acceso directo) no abre ventanas ni pestañas: enfoca la que hay", async () => {
      for (let i = 0; i < 3; i++) { await manda("PWA.launch", { manifestId: MID }); await espera(1200); }
      por = await paginas();
      const deLaOficina = Object.values(por).flat().filter((x) => x.url.startsWith(of.url)).length;
      igual([por[app].length, deLaOficina], [1, 1], "una sola pestaña de la oficina, en la ventana de la app");
      igual(await ev("window.__sigo=1"), 1, "marca en la página");
    });
    await prueba("v646 PWA (Brave headless): abrir la app con otro URL (?fecha=…) va a él en la MISMA ventana", async () => {
      await manda("PWA.launch", { manifestId: MID, url: of.url + "?fecha=2026-11-26" }); await espera(2500);
      por = await paginas();
      igual([por[app].length, Object.values(por).flat().filter((x) => x.url.startsWith(of.url)).length, por[app][0].url], [1, 1, of.url + "?fecha=2026-11-26"], "misma ventana, nuevo URL");
      await manda("PWA.launch", { manifestId: MID, url: of.url + "?fecha=2026-11-26" }); await espera(1500);
      igual(await ev("window.__sigo2=1"), 1, "marca"); await manda("PWA.launch", { manifestId: MID, url: of.url + "?fecha=2026-11-26" }); await espera(1200);
      igual(await ev("window.__sigo2"), 1, "el mismo URL otra vez no recarga");
    });
    await prueba("v646 PWA (Brave headless): un enlace _blank (Slack, Meet, TempsCat) y window.open se abren FUERA de la ventana de la app", async () => {
      await ev(`(()=>{const a=document.createElement('a');a.id='x646';a.href='https://ejemplo-v646.invalid/slack';a.target='_blank';a.rel='noopener';a.textContent='Slack';a.style.cssText='position:fixed;left:20px;top:300px;z-index:99999;font-size:40px;background:#fff';document.body.append(a);return true})()`);
      const r = await ev("(()=>{const b=document.getElementById('x646').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()");
      for (const type of ["mousePressed", "mouseReleased"]) await manda("Input.dispatchMouseEvent", { type, x: r[0], y: r[1], button: "left", clickCount: 1 }, SA);
      await ev("window.open('https://ejemplo-v646.invalid/hilo','_blank','noopener'),true"); await espera(1500);
      por = await paginas();
      igual([por[app].length, Object.values(por).flat().filter((x) => x.url.startsWith("https://ejemplo-v646.invalid/")).length], [1, 2], "la app sigue con una pestaña; los enlaces, en el navegador");
    });
  } finally {
    if (instalada) await manda("PWA.uninstall", { manifestId: MID }).catch(() => {});
    await espera(1500); await Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]); await espera(500);
    spawnSync("taskkill", ["/PID", String(B.pr.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); of.cierra();
    // red de seguridad: ninguna entrada de «Aplicaciones instaladas» que apunte a este perfil temporal
    const q = spawnSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "/s", "/f", perfil, "/d"], { windowsHide: true, encoding: "utf8" }).stdout || "";
    for (const k of q.split(/\r?\n/).filter((l) => /^HKEY_CURRENT_USER\\.*\\Uninstall\\[0-9a-f]{32}$/i.test(l.trim()))) spawnSync("reg", ["delete", k.trim(), "/f"], { windowsHide: true, stdio: "ignore" });
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch (e) {} }
  }
};
