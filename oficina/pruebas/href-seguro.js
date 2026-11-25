// href-seguro.js - v612: un enlace que llega de Slack o de la API de Cursor solo se pinta con https:, http: o slack:. Un javascript: o data: no puede acabar en un href.
// Pinta la página real en Edge headless (perfil temporal, servidor falso en 127.0.0.1, sin salida a la red) con URL peligrosas en cada campo que se pinta como enlace.
// Sin Edge ni Chrome, avisa y no cuenta. Además comprueba que los enlaces buenos (https, http, slack) siguen igual y que ningún href del código se pinta sin pasar por urlSegura.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");
const PUB = path.join(__dirname, "..", "public");
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const MAL = ["javascript:window.__xssUrl=1", "data:text/html,<script>1</script>", " JaVa	ScRiPt:alert(1)", "vbscript:x", "//evil.invalid/x", "file:///C:/x"];
const BUENAS = ["https://ejemplo.slack.com/archives/C1/p1", "http://127.0.0.1/ok", "slack://channel?id=C1"];
const CARGA = `A&B «z» "q' <img src=x data-xss=1 onerror="window.__xss=(window.__xss||0)+1">`;

function estado() {
  const t = FechaReal.now(), M = CARGA;
  const hilo = (n, x) => ({ ts: "100." + n, titulo: M + n, tema: M + n, proyecto: M, url: MAL[n % MAL.length], estado: "marcha", caja: "trabajando", cajaPor: M, motivo: M, objetivo: M, desde: t - 36e5, n: 2, participan: ["Claude", "Coo"],
    ult: { quien: "Claude", texto: M, t: t - 6e4 }, msgs: [{ quien: "Claude", texto: M + " [espera: " + M + "] [lo hace: Coo — " + M + "]", t: t - 6e4 }, { quien: "Coo", texto: M, t: t - 3e4 }], espera: [], enMarcha: [], trabajan: [], ...x });
  const hilos = [
    hilo(1, { estado: "espera_otro", caja: "esperando", esperaA: { quien: M, que: M, t: t - 6e4, de: "Claude" } }),
    hilo(2, { estado: "espera_otro", caja: "esperando", esperaA: { quien: M, proceso: true, t: t - 6e4 } }),
    hilo(3, { estado: "humano", caja: "tuya", dueno: { tipo: "humano", etiqueta: M }, pideOk: { de: "Claude", pregunta: M, detalle: M, url: "javascript:window.__xssUrl=3", opciones: [{ l: "A", texto: M, a: M, escritura: true }] } }),
    hilo(4, { delegado: { quien: M, nota: M, por: [M], auto: true, antes: M, t: t - 6e4 }, sf: { modo: "no", por: [M] } }),
    hilo(5, { trabajan: [{ ia: M, desde: t - 6e4 }], enMarcha: [{ quien: M, desde: t - 6e4 }] }),
    hilo(6, { estado: "pausa", trabajan: [{ ia: M, desde: t - 6e4 }], terminaron: [{ ia: M, por: M, que: M, rc: 1, fin: t - 6e4 }], sinSenal: [{ ia: M, t: t - 6e4 }] }),
    hilo(7, { estado: "cerrado", caja: "cerrado" }),
    hilo(8, { estado: "espera_ia", caja: "trabajando", espera: ["Claude"], ahora: { pregunta: M, opciones: [{ l: "A", texto: M }], voto: "A", falta: M } }),
  ];
  const deTi = [{ tipo: "timbre", titulo: M, quien: M, texto: M, t: t - 6e4, cruzado: [], opciones: [], url: "javascript:window.__xssUrl=4" }, { tipo: "timbre", titulo: M + "b", quien: M, texto: M, t: t - 6e4, cruzado: [], opciones: [], url: BUENAS[1] }, { tipo: "hilo", hilo: "100.3", titulo: M, quien: M, texto: M, t: t - 6e4, cruzado: [M, M], motivo: M }];
  return { listo: true, t, version: 612, hilos, deTi, escucha: { ok: true }, errores: { [M]: M }, turno: { activo: true }, ok: true,
    monis: [{ id: "mesa-1", ia: "Claude", rol: M, estado: "trabaja", tarea: M, url: "javascript:window.__xssUrl=2", desde: t - 6e4 }, { id: "mesa-2", ia: "Coo", rol: M, estado: "frenado", tarea: M, url: BUENAS[0], desde: t - 6e4 }],
    git: [{ canal: M, rama: M, sha: M, t: t - 6e4, quien: M, texto: M }], reuniones: [{ titulo: M, lugar: M, t: t + 36e5, fin: t + 72e5 }], recordatorios: [{ titulo: M, texto: M, t: t + 36e5 }],
    detiPausados: { [M]: { motivo: M, hasta: t + 36e5 } }, entreIAs: { matriz: [{ de: M, a: M, ok: 1, n: 2, mediana: 3 }], pendientes: [{ de: M, a: M, tit: M, t: t - 6e4 }] },
    coordinacion: { estado: "ok", temas: [{ titulo: M, ts: "100.1", estado: M, por: M }], chats: [{ nombre: M, estado: "trabajando", modelo: M, ult: t - 6e4 }], secciones: [{ titulo: M, lineas: [M] }] },
    historial: {}, consumo: {}, gastoSes: { total: 1, top: [{ tipo: "canal", nombre: M, equiv: 1, ctx: 1 }] }, ajustes: {}, envio: { directo: true } };
}

// Antes de cargar: anota cada HTML que llega con la carga viva y desde qué línea, además de lo que acabe en el DOM
const VIGIA = `(()=>{ window.__sitios=[]; window.__hrefs=new Set(); window.__abiertas=[]; const rec=(n)=>{ if(n.nodeType!==1) return; for(const a of (n.matches("a[href]")?[n]:[]).concat([...n.querySelectorAll("a[href]")])) window.__hrefs.add(a.getAttribute("href")); }; new MutationObserver(ms=>ms.forEach(m=>{ m.addedNodes.forEach(rec); if(m.type==="attributes") rec(m.target); })).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["href"]}); window.open=function(u){ window.__abiertas.push(String(u)); return null; }; const nota=(v)=>{ if(typeof v==="string"&&v.includes("<img src=x data-xss")){ const l=(new Error().stack||"").split("\\n").slice(2).find(x=>/127\\.0\\.0\\.1/.test(x))||"?"; window.__sitios.push(l.replace(/^.*127\\.0\\.0\\.1:\\d+\\/([^:]*):(\\d+):\\d+\\)?$/,(m,f,n)=>(f||"index.html")+":"+n)); } };
  for(const P of [Element.prototype,ShadowRoot.prototype]){ const d=Object.getOwnPropertyDescriptor(P,"innerHTML"); if(d) Object.defineProperty(P,"innerHTML",{...d,set(v){ nota(v); d.set.call(this,v); }}); }
  const ia=Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML=function(p,v){ nota(v); return ia.call(this,p,v); };
  new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.nodeType===1&&(n.matches("[data-xss]")||n.querySelector("[data-xss]"))) window.__xssDom=(window.__xssDom||0)+1; }))).observe(document,{childList:true,subtree:true}); })();`;

// Recorre las vistas con las funciones de la propia página; una vista que no exista con estos datos no para el recorrido
const RECORRE = `(async()=>{ const paso=(f)=>{ try{ f(); }catch(e){ (window.__fallos=window.__fallos||[]).push(String(e&&e.message||e).slice(0,100)); } }, pausa=(ms)=>new Promise(r=>setTimeout(r,ms));
  paso(()=>verTodo(true)); await pausa(150);
  for(const h of J.hilos){ paso(()=>abrir(h.ts)); await pausa(60); }
  paso(()=>document.querySelector("#panel .cerrar, #panel [data-cerrar]")?.click());
  for(const ia of ["Claude","Coo","Cursor","Humano"]){ paso(()=>abrirFicha(ia,100,100)); await pausa(30); }
  paso(()=>abreBuscador()); const q=document.querySelector("#bu-q, #buscador input"); if(q){ q.value="A&B"; q.dispatchEvent(new Event("input",{bubbles:true})); } paso(()=>pintaBu()); await pausa(80);
  paso(()=>abreKanban()); await pausa(80); paso(()=>pintaKanbanGrande()); paso(()=>pintaTV()); paso(()=>pintaEquipo(J)); paso(()=>pintaHoy(J)); paso(()=>pintaEsperan(J)); paso(()=>pintaEntreIAs(J)); paso(()=>pintaCoord(J)); paso(()=>pintaPausas()); paso(()=>pintaConsumo(J));
  document.querySelectorAll("#rv .rv-sala").forEach(b=>paso(()=>b.click())); await pausa(250); return true; })()`;

module.exports = async ({ prueba, igual }) => {
  console.log("v612: los enlaces de Slack y de Cursor solo pueden ser https, http o slack");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba el pintado"); return; }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "pintado-seguro-")); let posts = 0;
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (q.method !== "GET") { posts++; r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "about:blank"], { stdio: "ignore" });
  let ws = null, cierraNav = async () => {};
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let id = 0; const pend = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(m.error.message)) : ok(m.result); } };
    const manda = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
    cierraNav = () => Promise.race([manda("Browser.close").catch(() => {}), espera(2000)]);
    const { targetId } = await manda("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda("Target.attachToTarget", { targetId, flatten: true });
    await manda("Page.enable", {}, S); await manda("Runtime.enable", {}, S); await manda("Page.addScriptToEvaluateOnNewDocument", { source: VIGIA }, S);
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, S); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception?.description || x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 100; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }, S);
    await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J&&J.hilos)", "la página");
    await espera(600); await ev(RECORRE);
    // el corte clásico pinta otra vez salas y chips
    await ev(`(()=>{const b=document.getElementById('rv-ajustes-btn'); if(b){b.click();document.querySelector('#rv-ajustes input[value=clasico]').click();document.querySelector('#rv-ajustes [data-cerrar]').click();}})()`);
    await espera(500); await ev(RECORRE); await espera(300);
    const SC = ["http:", "https:", "slack:"];
    const r = await ev(`(()=>{ const SC=${JSON.stringify(SC)}; const todos=[...new Set([...document.querySelectorAll("a[href]")].map(a=>a.getAttribute("href")).concat([...window.__hrefs]))]; const malos=todos.filter(h=>{ try{ return !SC.includes(new URL(h,location.href).protocol); }catch(e){ return true; } });
      const ps=document.getElementById("p-slack"); return {total:todos.length,malos:[...new Set(malos)],pslack:ps?ps.getAttribute("href"):null,abiertas:window.__abiertas,xss:window.__xssUrl||0,
      buenos:[...new Set(todos.filter(h=>h.indexOf("ejemplo.slack.com")>=0||h==="http://127.0.0.1/ok"))],
      helper:typeof urlSegura==="function"?[urlSegura("https://a.b/c?d=1&e=2"),urlSegura("http://a.b"),urlSegura("slack://channel?id=C1"),urlSegura("javascript:1"),urlSegura(" jaVa\tscript:1"),urlSegura("data:text/html,x"),urlSegura(""),urlSegura(null),urlSegura("//e.x/y"),urlSegura(42)]:null}; })()`);
    await prueba("v612: ningún enlace de la página usa un esquema peligroso (javascript:, data:, vbscript:, file:, // )", async () => {
      igual(r.malos, [], "href peligrosos");
      igual(r.xss, 0, "scripts ejecutados");
      igual(r.abiertas.filter((u) => !SC.some((e) => u.toLowerCase().startsWith(e))), [], "window.open peligrosos");
      if (r.pslack && !SC.some((e) => r.pslack.startsWith(e))) throw new Error("p-slack: " + r.pslack);
      igual(posts, 0, "POST salidos de la página");
    });
    await prueba("v612: los enlaces buenos (https, http, slack) siguen pintándose tal cual", async () => {
      if (!r.total) throw new Error("no hay enlaces en la página");
      if (!r.buenos.some((h) => h === BUENAS[0])) throw new Error("faltan enlaces buenos: " + JSON.stringify(r.buenos));
      if (!r.helper) throw new Error("no existe urlSegura");
      igual(r.helper, ["https://a.b/c?d=1&amp;e=2", "http://a.b", "slack://channel?id=C1", "", "", "", "", "", "", ""], "urlSegura");
    });
    await prueba("v612: ningún href=\"${...}\" del código se pinta sin urlSegura", async () => {
      const src = fs.readFileSync(path.join(PUB, "index.html"), "utf8"), mal = [];
      for (const m of src.matchAll(/href=\\?"\$\{([^}]*)\}/g)) if (!/urlSegura\(/.test(m[1])) mal.push(m[1].slice(0, 40));
      igual(mal, [], "href sin helper");
      if (/\.href=h\.url|window\.open\(h\.url,/.test(src)) throw new Error("p-slack o window.open sin helper");
    });
  } finally {
    try { await cierraNav(); } catch (e) {} try { ws && ws.close(); } catch (e) {} await espera(300); try { if (pr.exitCode === null) pr.kill(); } catch (e) {}
    await new Promise((ok) => web.close(ok)); web.closeAllConnections && web.closeAllConnections();
    for (let i = 0; i < 5; i++) { try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) { await espera(300); } }
  }
};
