// refugio-sintomas.js - v624: Humano (24/11), con el Refugio en PC y en el móvil: al hacer zoom o mover el edificio 1) las luces siguen
// fallando; 2) los rótulos no escalan a la vez que el zoom; 3) las animaciones se cortan. Se mira cada síntoma fotograma a fotograma, en
// PC (1920×1080, ratón y rueda) y en móvil (375×812, dpr 3, táctil: arrastre y pellizco), justo después de cada fotograma del Refugio.
// Antes: rojo. Después: verde. Edge headless por CDP, perfil temporal y datos inventados; sin Edge ni Chrome, avisa y no cuenta.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn, spawnSync } = require("child_process");
const PUB = process.env.REFUGIO_PUB || path.join(__dirname, "..", "public");   // (REFUGIO_PUB: para sacar el «antes» con otra copia de public)
const NAVS = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const Real = global.FechaReal || Date;
const PROY = ["Salesforce", "Oficina", "Relevo", "Ventas", "Datos"], IAS = ["Claude", "Cursor", "Coo", "Charla", "Gus"], ESTS = ["marcha", "marcha", "humano", "parado", "espera_ia", "pausa"];
function estado() {
  const t = Real.now(), n = 24;
  const hilos = Array.from({ length: n }, (_, i) => { const est = ESTS[(i * 5) % ESTS.length], ia = IAS[i % IAS.length];
    return { ts: "100." + i, titulo: "Tema " + i, tema: "Tema " + i, proyecto: PROY[(i * 3) % PROY.length], url: "", estado: est, caja: est === "humano" ? "tuya" : "trabajando", motivo: "", espera: [], enMarcha: est === "marcha" ? [ia] : [], trabajan: est === "marcha" ? [{ ia, desde: t - 6e4 }] : [], sinSenal: [], terminaron: [], avisados: est === "espera_ia" ? [ia] : [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: [ia], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: ia, texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }; });
  return { listo: true, t, hilos, monis: IAS.map((ia) => ({ id: "m" + ia, nombre: ia, rol: "", ia, estado: "libre", tarea: "", ult: t, url: null })), deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, cursorApagado: false, cursorCuenta: "", grokApagado: false, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 624, update: {}, rendimiento: {} };
}

// Un Edge headless con la oficina servida con datos inventados; movil = 375×812, dpr 3, táctil
async function abre(nav, movil) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "refugio-sintomas-"));
  const web = http.createServer((q, r) => {
    const u = new URL(q.url, "http://127.0.0.1");
    if (u.pathname === "/api/estado") { r.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return r.end(JSON.stringify(estado())); }
    if (u.pathname === "/api/eventos") { r.writeHead(200, { "Content-Type": "text/event-stream" }); return void r.write(": callado\n\n"); }
    if (u.pathname.startsWith("/api/")) { r.writeHead(200, { "Content-Type": "application/json" }); return r.end("{}"); }
    const f = path.join(PUB, u.pathname === "/" ? "index.html" : path.basename(u.pathname));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" }); r.end(b); });
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", ok));
  const W = movil ? 375 : 1920, H = movil ? 812 : 1080;
  const pr = spawn(nav, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", ...(process.env.REFUGIO_SIN_GPU ? ["--disable-gpu"] : []), "--mute-audio", "--window-size=" + W + "," + H, "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws = null;
  const cierra = async () => {
    if (ws) { await Promise.race([manda0("Browser.close").catch(() => {}), espera(2000)]); await espera(500); try { ws.close(); } catch (e) {} }
    web.closeAllConnections(); web.close();
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pr.pid), "/T", "/F"], { stdio: "ignore" }); else { try { pr.kill("SIGKILL"); } catch (e) {} }
    for (let i = 0; i < 12; i++) { await espera(250); try { fs.rmSync(perfil, { recursive: true, force: true }); break; } catch (e) {} }
  };
  let id = 0; const pend = new Map(), errores = [];
  const manda0 = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  try {
    let linea = ""; for (let i = 0; i < 120 && !linea; i++) { await espera(150); try { linea = fs.readFileSync(path.join(perfil, "DevToolsActivePort"), "utf8"); } catch (e) {} }
    if (!linea) throw new Error("el navegador no arranca");
    const [port, ruta] = linea.trim().split("\n"); ws = new WebSocket(`ws://127.0.0.1:${port}${ruta}`); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } else if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errores.push((d.exception && d.exception.description) || d.text); } };
    const { targetId } = await manda0("Target.createTarget", { url: "about:blank" }), { sessionId: S } = await manda0("Target.attachToTarget", { targetId, flatten: true });
    const manda = (m, p = {}) => manda0(m, p, S);
    await manda("Page.enable"); await manda("Runtime.enable"); await manda("Emulation.setFocusEmulationEnabled", { enabled: true });
    await manda("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: movil ? 3 : 1, mobile: movil });
    if (movil) { await manda("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }); await manda("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" }); }
    const ev = async (expression) => { const x = await manda("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (x.exceptionDetails) throw new Error(x.exceptionDetails.exception ? x.exceptionDetails.exception.description : x.exceptionDetails.text); return x.result.value; };
    const hasta = async (expr, q) => { for (let i = 0; i < 100; i++) { if (await ev(expr)) return; await espera(100); } throw new Error("no llega: " + q); };
    await manda("Page.navigate", { url: `http://127.0.0.1:${web.address().port}/` }); await hasta("!!(window.refugioVivo&&typeof J!=='undefined'&&J)", "la página");
    await ev("verTodo(true);document.getElementById('det-torre').open=true;document.getElementById('rv-vista').scrollIntoView({block:'start'})");
    await hasta("refugioVivo.motor().raf&&refugioVivo.salas().length>0", "el motor en marcha"); await espera(600);
    await ev("document.getElementById('rv-vista').scrollIntoView({block:'start'})"); await espera(300);
    const V = await ev("(()=>{const r=document.getElementById('rv-vista').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:Math.min(r.height,innerHeight-r.top)}})()");
    // grabador: justo después de cada fotograma del bucle del Refugio (el que se ve), lo que pintó y dónde quedaron los rótulos
    await ev(`(()=>{ const R=window.__R={on:false,f:[]}, L=document.getElementById("rv-lienzo"), lz=L.getContext("2d"), di=lz.drawImage, vista=document.getElementById("rv-vista");
      let luz=0, ts=new Set(), vivas=0; lz.drawImage=function(){ if(this.globalCompositeOperation==="lighter") luz+=this.globalAlpha; return di.apply(this,arguments); };
      const A=window.RefugioArte; for(const tipo of A.tipos()){ const d=A.de(tipo); if(!d||!d.vivas) continue; for(const k of Object.keys(d.vivas)){ const ds=Object.getOwnPropertyDescriptor(d.vivas,k), env=f=>f&&(f.__s||(f.__s=function(g,c){ vivas++; ts.add(+(+c.t).toFixed(3)); return f.apply(this,arguments); }));
        if(ds.get) Object.defineProperty(d.vivas,k,{enumerable:true,configurable:true,get:()=>env(ds.get())}); else d.vivas[k]=env(ds.value); } }
      const raf0=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=function(cb){ if(!cb||cb.name!=="bucle") return raf0(cb); return raf0(ms=>{ const d0=refugioVivo.motor().dibujos; luz=0; vivas=0; ts=new Set(); cb(ms); if(!R.on) return;
        const C=refugioVivo.camara(), vr=vista.getBoundingClientRect(), salas=refugioVivo.nav().filas.flat().filter(Boolean); let err=0, nom=[];
        for(const el of vista.querySelectorAll(".rv-sala")){ const s=salas.find(x=>x.id===el.dataset.id); if(!s) continue; const r=el.getBoundingClientRect();
          const ex=(s.x-C.cam.x)*C.cam.z+C.vw/2+vr.left, ey=(s.y-C.cam.y)*C.cam.z+C.vh/2+vr.top, ew=s.w*C.cam.z;
          if(ex+ew<vr.left||ex>vr.right||ey>vr.bottom||ey+s.h*C.cam.z<vr.top) continue;
          err=Math.max(err,Math.abs(r.left-ex),Math.abs(r.top-ey),Math.abs(r.width-ew));
          const n=el.querySelector(".rv-nom"); if(n&&!el.classList.contains("lejos")&&n.offsetHeight) nom.push(n.getBoundingClientRect().height); }
        R.f.push({z:C.cam.z,x:C.cam.x,y:C.cam.y,pintado:refugioVivo.motor().dibujos>d0,camara:refugioVivo.motor().camara,luz,vivas,t:[...ts].sort()[0]||0,err,nom:nom.length?Math.max(...nom):0}); }); }; })()`);
    const graba = async (fn, cola = 350) => { await ev("__R.f=[];__R.on=true"); await fn(); await espera(cola); return ev("__R.on=false,__R.f"); };
    const raton = (type, x, y, extra = {}) => manda("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" || type === "mouseWheel" ? 0 : 1, clickCount: 1, ...extra });
    const toque = (type, pts) => manda("Input.dispatchTouchEvent", { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i, radiusX: 4, radiusY: 4, force: 1 })) });
    const x0 = V.l + V.w / 2, y0 = V.t + V.h / 2;
    const arrastre = movil
      ? async () => { await toque("touchStart", [[x0, y0]]); for (let i = 1; i <= 50; i++) { await toque("touchMove", [[x0 + Math.sin(i / 50 * Math.PI * 2) * 120, y0]]); await espera(16); } await toque("touchEnd", []); }
      : async () => { await raton("mousePressed", x0, y0); for (let i = 1; i <= 50; i++) { await raton("mouseMoved", x0 + Math.sin(i / 50 * Math.PI * 2) * 260, y0); await espera(16); } await raton("mouseReleased", x0, y0); };
    // acerca (f>1) o aleja: pellizco en el móvil, rueda en el PC
    const zoom = movil
      ? async (f) => { const a = f > 1 ? 40 : 150, b = f > 1 ? 150 : 40; await toque("touchStart", [[x0 - a, y0], [x0 + a, y0]]); for (let i = 1; i <= 30; i++) { const d = a + (b - a) * i / 30; await toque("touchMove", [[x0 - d, y0], [x0 + d, y0]]); await espera(16); } await toque("touchEnd", []); }
      : async (f) => { for (let i = 0; i < 4; i++) { await raton("mouseWheel", x0, y0, { deltaX: 0, deltaY: f > 1 ? -200 : 200 }); await espera(50); } };
    return { ev, manda, V, errores, graba, arrastre, zoom, cierra };
  } catch (e) { await cierra(); throw e; }
}

// cada cono de luz de la sala, buscado en su propio dibujo (sin cámara), con la capa de delante que tiene algo pintado justo encima de su punta
const CONOS = `(s)=>{ const A=window.RefugioArte, Cp=window.RefugioCapas, def=A.de(s.tipo), luz=def&&def.capas.find(b=>b.luz); if(!luz) return [];
  const W=Math.round(s.w), H=Math.round(s.h), c={s,w:s.w,h:s.h,H:s.h-5,lod:3,on:true,est:"trabaja"};
  const lienzo=b=>{ const k=document.createElement("canvas"); k.width=W; k.height=H; b.pinta(k.getContext("2d"),c); return k.getContext("2d").getImageData(0,0,W,H).data; };
  const ld=lienzo(luz), otras=def.capas.filter(b=>!b.luz&&b.id!=="fondo").map(b=>({p:b.p,d:lienzo(b)})).sort((a,b)=>a.p-b.p);
  const alto=x=>{ for(let y=0;y<H;y++) if(ld[(y*W+x)*4+3]>6) return y; return H; };
  const col=[]; for(let x=0;x<W;x++) col.push(alto(x)); const out=[];
  /* las puntas: tramos de columnas cuya primera fila pintada es un mínimo local (la boca estrecha de cada cono) */
  for(let x=1;x<W-1;x++){ if(col[x]>=H) continue; let a=x; while(a>0&&col[a-1]===col[x]) a--; let b=x; while(b<W-1&&col[b+1]===col[x]) b++;
    if((a===0||col[a-1]>col[x])&&(b===W-1||col[b+1]>col[x])){ const xc=(a+b)>>1, top=col[x];
      let p=null; for(const o of otras){ let n=0; for(let y=Math.max(0,top-6);y<=Math.min(H-1,top+2);y++) for(let u=Math.max(0,xc-5);u<=Math.min(W-1,xc+5);u++) if(o.d[(y*W+u)*4+3]>200) n++; if(n>=4){ p=o.p; break; } }
      out.push({xc,top,p}); } x=b; }
  return out; }`;

module.exports = async ({ prueba, igual }) => {
  console.log("v624: el Refugio al hacer zoom y moverlo, en PC y en el móvil (luces, rótulos, animaciones)");
  const nav = NAVS.find((f) => fs.existsSync(f));
  if (!nav) { console.log("  ⚠ sin Edge ni Chrome: no se comprueban los síntomas del Refugio"); return; }
  for (const movil of [false, true]) {
    const q = movil ? "móvil" : "PC", b = await abre(nav, movil);
    try {
      const { ev, graba, arrastre, zoom, errores } = b;
      await prueba(`v624 (${q}): cada cono de luz nace en SU lámpara (de techo, flexo de mesa o ventana), de cerca y con el ojo a un lado`, async () => {
        // todas las salas con luz (cada tipo tiene variantes con otras lámparas, ventana o flexos)
        const tipos = await ev(`refugioVivo.nav().filas.flat().filter(Boolean).filter(s=>{ const d=window.RefugioArte.de(s.tipo); return d&&d.capas&&d.capas.some(b=>b.luz); }).map(s=>s.id)`);
        const mal = []; let vistos = 0;
        for (const id of tipos) {
          const r = await ev(`(async()=>{ const s=refugioVivo.nav().filas.flat().find(x=>x&&x.id===${JSON.stringify(id)}), conos=(${CONOS})(s); if(!conos.length) return {conos:0};
            refugioVivo.enfoca(s.id); for(let i=0;i<60;i++){ const c=refugioVivo.camara(); if(Math.abs(c.cam.z-c.obj.z)<.002) break; await new Promise(o=>setTimeout(o,100)); }
            const c0=refugioVivo.camara(); refugioVivo.mira(s.x+s.w*.82,s.y+s.h*.5,c0.zMax*.8); await new Promise(o=>setTimeout(o,1500));
            const L=document.getElementById("rv-lienzo"), lz=L.getContext("2d"), di=lz.drawImage, Cp=window.RefugioCapas, pi=Cp.planoInclinado, o=[]; let cur=null;
            Cp.planoInclinado=function(g,ss,v){ cur=ss.id===s.id?v:null; try{ return pi.apply(this,arguments); } finally { cur=null; } };
            lz.drawImage=function(img,sx,sy,sw,sh,dx,dy,dw,dh){ if(cur&&this.globalCompositeOperation==="lighter"&&arguments.length===9) o.push({dx,dw,M:this.getTransform()}); return di.apply(this,arguments); };
            refugioVivo.mueve(.5,0); await new Promise(o=>setTimeout(o,300)); lz.drawImage=di; Cp.planoInclinado=pi;
            const C=refugioVivo.camara(), dpr=L.width/C.vw, cam=C.cam, v={x:cam.x,y:cam.y}, mal=[];
            for(const k of conos){ if(k.p==null){ mal.push(s.tipo+": un cono en x="+k.xc+",y="+k.top+" sin lámpara encima"); continue; }
              const d=o.filter(e=>k.xc>=e.dx-1&&k.xc<=e.dx+e.dw+1).pop(); if(!d){ mal.push(s.tipo+": el cono de x="+k.xc+" no se pinta"); continue; }
              const X=d.M.a*k.xc+d.M.c*k.top+d.M.e, Y=d.M.b*k.xc+d.M.d*k.top+d.M.f, wx=(X/dpr-C.vw/2)/cam.z+cam.x, wy=(Y/dpr-C.vh/2)/cam.z+cam.y;
              const kk=Cp.K(k.p), ex=v.x+(s.x+k.xc-v.x)*kk, ey=v.y+(s.y+k.top-v.y)*kk, px=Math.hypot(wx-ex,wy-ey)*cam.z;
              if(px>4) mal.push(s.tipo+": el cono de x="+k.xc+" nace a "+Math.round(px)+" px de su lámpara (profundidad "+k.p+")"); }
            return {conos:conos.length,mal}; })()`);
          vistos += r.conos; if (r.mal) mal.push(...r.mal);
        }
        if (vistos < 10) throw new Error(`solo ${vistos} conos a la vista`);
        igual(mal.slice(0, 8), [], `conos lejos de su lámpara (de ${vistos})`);
      });
      await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(600,c.cam.y,.9)})()"); await espera(2500);
      await prueba(`v624 (${q}): los rótulos crecen y menguan con el edificio en el mismo fotograma, y acaban justo sobre su sala`, async () => {
        const f = [...await graba(() => zoom(2.2)), ...await graba(() => zoom(1 / 2.2))], mov = f.filter((x, i) => i && x.z !== f[i - 1].z);
        if (mov.length < 10) throw new Error(`el zoom apenas se mueve (${mov.length} fotogramas)`);
        const err = Math.max(...f.map((x) => x.err));
        // en el tramo de zoom en el que el rótulo acompaña al edificio, su alto en el mundo (alto en pantalla / zoom) no cambia
        const r = f.filter((x) => x.nom && x.z >= .8 && x.z <= 1.75).map((x) => x.nom / x.z), dif = r.length ? (Math.max(...r) - Math.min(...r)) / Math.min(...r) : 1;
        const mal = []; if (err > .75) mal.push(`un rótulo se separa ${err.toFixed(1)} px de su sala`); if (dif > .04) mal.push(`el nombre cambia de tamaño respecto al edificio un ${Math.round(dif * 100)} % (${Math.min(...r).toFixed(1)}–${Math.max(...r).toFixed(1)} de mundo) al hacer zoom`);
        igual(mal, [], "rótulos durante el zoom");
      });
      await prueba(`v624 (${q}): las luces no se apagan ni se encienden de golpe al parar un zoom (se funden con el zoom)`, async () => {
        await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(600,c.cam.y,.72)})()"); await espera(2200);
        // dos gestos seguidos hasta muy lejos (pasa el umbral en el que la luz se iba: z 0,62) y luego parado
        // (solo los fotogramas pintados: con el equipo cargado, parado se pinta uno de cada dos y el otro no lleva luz porque no pinta nada)
        const f = (await graba(async () => { await zoom(1 / 2.2); await zoom(1 / 2.2); }, 700)).filter((x) => x.pintado);
        if (Math.min(...f.map((x) => x.z)) > .5) throw new Error(`el zoom no llega lejos (z ${Math.min(...f.map((x) => x.z)).toFixed(2)})`);
        // el salto, respecto a la luz más alta del gesto (la suma de la opacidad de los conos pintados en el fotograma)
        const tope = Math.max(...f.map((x) => x.luz)); if (!(tope > 1)) throw new Error("no se ha pintado luz durante el zoom");
        // (un fundido reparte el cambio en varios fotogramas; encender o apagar de golpe lo da en uno)
        let salto = 0, donde = ""; for (let i = 1; i < f.length; i++) { const a = f[i - 1].luz, c = f[i].luz, d = Math.abs(a - c) / tope; if (d > salto) { salto = d; donde = `z ${f[i - 1].z.toFixed(2)}→${f[i].z.toFixed(2)} (${a.toFixed(1)}→${c.toFixed(1)}${f[i - 1].camara && !f[i].camara ? ", al parar" : ""})`; } }
        if (salto > .3) throw new Error(`la luz da un salto del ${Math.round(salto * 100)} % (de la más alta del gesto) en un fotograma: ${donde}`);
      });
      await prueba(`v624 (${q}): al arrastrar y al hacer zoom${movil ? " con los dedos" : ""} las animaciones siguen y el lienzo se pinta en cada fotograma`, async () => {
        await ev("(()=>{const c=refugioVivo.camara();refugioVivo.mira(600,c.cam.y,1.1)})()"); await espera(2000);
        const f = [...await graba(arrastre), ...await graba(() => zoom(1.8))], mov = f.filter((x, i) => i && (x.z !== f[i - 1].z || x.x !== f[i - 1].x || x.y !== f[i - 1].y));
        const sin = mov.filter((x) => !x.pintado).length, quietas = mov.filter((x, i) => i && x.vivas && mov[i - 1].vivas && x.t === mov[i - 1].t).length, nada = mov.filter((x) => !x.vivas).length;
        if (mov.length < 20) throw new Error(`la cámara apenas se mueve (${mov.length} fotogramas)`);
        igual({ sinPintar: sin, relojParado: quietas, sinAnimar: nada }, { sinPintar: 0, relojParado: 0, sinAnimar: 0 }, `fotogramas en marcha (${mov.length})`);
      });
      await prueba(`v624 (${q}): el Refugio pinta sin errores`, async () => { igual(errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
    } finally { await b.cierra(); }
  }
};
