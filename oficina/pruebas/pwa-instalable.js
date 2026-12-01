// pwa-instalable.js - v637 (Humano, 25/11, con la oficina abierta en Brave Android por Tailscale: «¿podemos hacer que sea app, y que
// sea ampliable hasta arriba donde aparecen las notificaciones?»). La oficina se instala como app de verdad (manifest completo con
// iconos 192/512 y maskable, service worker activo con manejador fetch que responde sin red y sin tocar /api/, criterios de
// instalación de Chromium sin errores) y se abre BORDE A BORDE (display fullscreen, viewport-fit=cover, cielo oscuro del Refugio):
// con una zona insegura simulada (Emulation.setSafeAreaInsetsOverride: barra de estado 44 px arriba, gestos 34 px abajo) ningún
// control queda debajo. «📲 Instalar» solo en el móvil y solo con beforeinstallprompt. En el PC nada cambia.
// Antes: rojo (display standalone, sin maskable, tema naranja, sin service worker en http://127.0.0.1, cabecera bajo la barra de
// estado, sin botón). Después: verde. Edge/Chrome headless por CDP contra una oficina FALSA (navegador-cdp.js); no toca el 4317.
"use strict";
const fs = require("fs"), path = require("path");
const { navegador, oficinaFalsa, abreNavegador, estadoBase, hilo, espera, PUB } = require("./navegador-cdp.js");

const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const png = (f) => { const b = fs.readFileSync(f); return b.slice(1, 4).toString() === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
// los controles visibles de sels que asoman en la zona insegura (la mide un elemento fijo con env(safe-area-inset-*))
const FUERA = (sels) => `(()=>{const p=document.createElement('div');p.style.cssText='position:fixed;top:env(safe-area-inset-top,0px);bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);visibility:hidden;pointer-events:none';document.body.append(p);const z=p.getBoundingClientRect();p.remove();
  const malos=[];let n=0;for(const e of document.querySelectorAll(${JSON.stringify(sels)})){const b=e.getBoundingClientRect();if(!b.width||!b.height||getComputedStyle(e).visibility==='hidden')continue;if(b.bottom<=0||b.top>=innerHeight||b.right<=0||b.left>=innerWidth)continue;n++;
  if(b.top<z.top-.5||b.bottom>z.bottom+.5||(z.left>0&&b.left<z.left-.5)||(z.right<innerWidth&&b.right>z.right+.5))malos.push((e.id||e.className||e.tagName)+' '+Math.round(b.top)+'..'+Math.round(b.bottom));}return {hay:n>0,malos:malos.slice(0,4),zona:[Math.round(z.top),Math.round(innerHeight-z.bottom)]};})()`;
// (los lados solo cuentan si hay inset a ese lado: lo que se sale por el lado en una fila con scroll no es la zona insegura)
const FALSO_BIP = "(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});dispatchEvent(e);return e.defaultPrevented;})()";
// antes de cada página: el beforeinstallprompt (el de verdad, que Edge headless manda al ver la página instalable, o el falso) no abre
// nada: prompt() solo se cuenta; y display-mode se puede fingir (window.__modo), que Emulation.setEmulatedMedia no lo emula
const ANTES = `window.__prompt=0;window.__bip=0;addEventListener('beforeinstallprompt',e=>{window.__bip++;e.prompt=()=>{window.__prompt++;return Promise.resolve();};
  Object.defineProperty(e,'userChoice',{value:Promise.resolve({outcome:'accepted'})});},true);
  (()=>{const mm=window.matchMedia.bind(window);window.matchMedia=q=>{const m=/display-mode:\\s*(\\w[\\w-]*)/g;if(window.__modo&&m.test(q)){const si=[...q.matchAll(/display-mode:\\s*([\\w-]+)/g)].some(x=>x[1]===window.__modo);return {matches:si,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}};}return mm(q);};})();
  try{window.__modo=sessionStorage.getItem('__modo')||'';}catch(e){}`;

module.exports = async ({ prueba, igual }) => {
  console.log("📲 La oficina como app: instalable (manifest, service worker, Chromium) y borde a borde (safe-area)");
  const man = JSON.parse(fs.readFileSync(path.join(PUB, "manifest.webmanifest"), "utf8"));
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8"), sw = fs.readFileSync(path.join(PUB, "sw.js"), "utf8");
  await prueba("v637 PWA: manifest completo (nombre, id, scope, pantalla completa, cielo oscuro, iconos 192/512 PNG + maskable)", async () => {
    igual([man.name, man.short_name, man.start_url, man.scope, man.id], ["Oficina de las IAs", "Oficina", "/", "/", "/"], "nombre, inicio, ámbito e id");
    igual([man.display, man.display_override], ["fullscreen", ["fullscreen", "standalone"]], "borde a borde");
    igual([man.theme_color === man.background_color, lum(man.theme_color || "#ffffff") < 0.1], [true, true], "tema y fondo oscuros (el cielo del Refugio)");
    const ic = man.icons || [], de = (p, s) => ic.find((i) => (i.purpose || "any").split(" ").includes(p) && i.sizes === s);
    igual([!!de("any", "192x192"), !!de("any", "512x512"), !!(de("maskable", "512x512") || de("maskable", "192x192"))], [true, true, true], "iconos any 192/512 y maskable");
    igual(ic.map((i) => [i.type, (png(path.join(PUB, path.basename(i.src))) || []).join("x")]), ic.map((i) => ["image/png", i.sizes]), "PNG de verdad, del tamaño que dicen");
  });
  await prueba("v637 PWA: index.html (viewport-fit=cover, theme-color del manifest, pwa.js) y sw.js (fetch que responde sin red, sin /api/)", async () => {
    const vp = (html.match(/<meta name="viewport" content="([^"]*)"/) || [])[1] || "";
    igual([/viewport-fit=cover/.test(vp), (html.match(/<meta name="theme-color" content="([^"]*)"/) || [])[1], /<script src="\/pwa\.js"><\/script>/.test(html)], [true, man.theme_color, true], "cabecera");
    igual([/addEventListener\("fetch"/.test(sw), /respondWith/.test(sw), /startsWith\("\/api\/"\)\) return/.test(sw), /caches\.|cache\.put/.test(sw)], [true, true, true, false], "service worker");
  });
  if (!navegador()) { console.log("  ⚠ sin Edge ni Chrome: no se comprueba en el navegador"); return; }
  const of = await oficinaFalsa(() => estadoBase({ hilos: [hilo("637.1", "Tema de prueba")] }));
  let N = null, cerrada = false;
  try {
    N = await abreNavegador({ ancho: 375, alto: 812, movil: true });
    const { ev, hasta, va, manda, S } = N;
    const zona = (t, b, l = 0, r = 0) => manda("Emulation.setSafeAreaInsetsOverride", { insets: { top: t, bottom: b, left: l, right: r } }, S);
    await zona(44, 34);
    await manda("Page.addScriptToEvaluateOnNewDocument", { source: ANTES }, S);
    await va(of.url);
    await prueba("v637 PWA (CDP): Page.getAppManifest sin errores y con lo que hace falta", async () => {
      const m = await manda("Page.getAppManifest", {}, S);
      igual([m.errors, /\/manifest\.webmanifest$/.test(m.url)], [[], true], "manifest válido");
      const d = JSON.parse(m.data || "{}"); igual([d.display, d.theme_color], ["fullscreen", man.theme_color], "lo que lee el navegador");
    });
    await prueba("v637 PWA (CDP): el service worker está activo y controla la página (también en http://127.0.0.1)", async () => {
      await hasta("!!(navigator.serviceWorker&&navigator.serviceWorker.controller)", "el service worker controlando", 100);
      igual(await ev("navigator.serviceWorker.getRegistration().then(r=>({estado:r&&r.active&&r.active.state,js:r&&r.active&&new URL(r.active.scriptURL).pathname,ambito:r&&new URL(r.scope).pathname}))"),
        { estado: "activated", js: "/sw.js", ambito: "/" }, "activo");
      igual(await ev("fetch('/api/estado').then(r=>r.ok)"), true, "/api/ sigue yendo a la red");
    });
    await prueba("v637 PWA (CDP): Page.getInstallabilityErrors sin errores", async () => {
      igual((await manda("Page.getInstallabilityErrors", {}, S)).installabilityErrors, [], "instalable");
    });
    await prueba("v637 PWA (móvil): viewport-fit=cover en la página y la cabecera, el panel y la caja de escribir fuera de la barra de estado y de la de gestos", async () => {
      igual(await ev("document.querySelector('meta[name=viewport]').content.includes('viewport-fit=cover')"), true, "viewport-fit=cover");
      // (v633: el móvil sale en la A; esta es la portada clásica, con su cabecera y su barra de abajo: la A se mira aparte, abajo)
      await va(of.url + "?movil=clasico"); await espera(500);
      await ev("document.body.classList.contains('rv-solo')&&document.getElementById('rv-ver').click()"); await espera(200);   // v659 (e3cc5b8): por defecto solo el Refugio; la cabecera sale al desplegar
      const a = await ev(FUERA("body>header>*,body>header .cab-der>*,#movil-nav button"));
      igual([a.zona, a.hay, a.malos], [[44, 34], true, []], "portada: cabecera y barra de abajo");
      await ev("abrir('637.1')"); await hasta("document.body.classList.contains('abierto')", "el panel del tema"); await espera(400);
      const p = await ev(FUERA("#panel .p-cab>*,#panel .p-resp textarea,#panel .p-resp button"));
      igual([p.hay, p.malos], [true, []], "panel del tema: cabecera arriba y caja de escribir abajo");
    });
    await prueba("v637 PWA (móvil): el Refugio a pantalla completa con el cielo hasta arriba y sus mandos fuera de la zona insegura", async () => {
      await va(of.url);
      await ev("document.body.classList.add('ver-todo-on');const d=document.getElementById('det-torre');if(d)d.open=true;true");
      await hasta("!!window.refugioVivo&&!!window.refugioVivo.lleno&&!!document.querySelector('.rv-vista')&&document.querySelector('.rv-vista').getClientRects().length>0", "el Refugio", 100);
      await ev("window.refugioVivo.lleno(true)"); /* v726: ya no hay botón de pantalla completa (queda F) */ await hasta("document.body.classList.contains('rv-lleno')", "pantalla completa"); await espera(500);
      const r = await ev(FUERA(".rv-barra button"));
      igual([r.hay, r.malos], [true, []], "barra y mandos del Refugio");
      igual(await ev("(()=>{const c=document.querySelector('.torre-caja.rv-on'),b=c.getBoundingClientRect(),v=document.querySelector('.rv-vista').getBoundingClientRect();return {arriba:Math.round(b.top),fondo:getComputedStyle(c).backgroundColor,vistaAbajo:Math.round(v.bottom)===innerHeight}})()"),
        { arriba: 0, fondo: "rgb(11, 16, 38)", vistaAbajo: true }, "el cielo llega arriba del todo y la vista hasta abajo");
    });
    await prueba("v637 PWA (móvil, vista A): los botones de la vista del móvil tampoco quedan debajo", async () => {
      await va(of.url + "?movil=a"); await espera(500);
      const r = await ev(FUERA("#mv button:not(.mv-hoja button)"));
      igual([r.hay, r.malos], [true, []], "vista A");
      // el chat de la A (v633, cabecera propia de una línea): fuera de la zona insegura y sin la franja de la barra de estado dos veces
      await ev("abrir('637.1')"); await hasta("document.body.classList.contains('abierto')", "el chat del tema en la A"); await espera(400);
      // (v665: el ⋯ de la cabecera es #p-mas-btn; el summary de #p-mas va oculto y la gestión se abre desde el botón)
      const c = await ev(FUERA("#panel .p-cab>*,#panel #p-mas-btn,#panel .p-resp textarea,#panel .p-resp button"));
      igual([c.hay, c.malos], [true, []], "chat de la A: cabecera arriba y caja de escribir abajo");
      igual(await ev("(()=>{const t=e=>Math.round(document.querySelector(e).getBoundingClientRect().top);return {cab:t('#panel .p-cab .cerrar')<=44+8,mas:t('#panel #p-mas-btn')===t('#panel .p-cab .cerrar')}})()"),
        { cab: true, mas: true }, "chat de la A: la cabecera justo debajo de la barra de estado (una vez) y ⋯ en su fila");
      await va(of.url + "?movil=clasico");
    });
    await prueba("v637 PWA (móvil): «📲 Instalar» solo cuando el navegador ofrece instalar, llama a prompt() y se va", async () => {
      await va(of.url); await espera(1200);
      const deVerdad = await ev("window.__bip");   // Edge headless lo manda solo si la página es instalable
      console.log("      (beforeinstallprompt " + (deVerdad ? "de verdad, del navegador" : "falso: el navegador no lo mandó") + ")");
      if (!deVerdad) igual(await ev(FALSO_BIP), true, "se queda el aviso (preventDefault)");
      await hasta("!!document.getElementById('pwa-instalar')&&!document.getElementById('pwa-instalar').hidden", "el botón");
      const f = await ev(FUERA("#pwa-instalar")); igual([f.hay, f.malos], [true, []], "visible y fuera de la zona insegura");
      await N.toca("#pwa-instalar"); await espera(200);
      igual(await ev("({prompt:window.__prompt,oculto:document.getElementById('pwa-instalar').hidden})"), { prompt: 1, oculto: true }, "prompt() una vez y el botón se va");
    });
    await prueba("v637 PWA: ya instalada (display-mode standalone/fullscreen), no sale «Instalar»", async () => {
      for (const modo of ["standalone", "fullscreen"]) {
        await ev("sessionStorage.setItem('__modo'," + JSON.stringify(modo) + ")"); await va(of.url); await espera(800);
        igual(await ev("(()=>{const p=" + FALSO_BIP + ";const b=document.getElementById('pwa-instalar');return {app:oficinaPWA.esApp(),boton:!!(b&&!b.hidden)}})()"), { app: true, boton: false }, modo);
      }
      await ev("sessionStorage.removeItem('__modo')");
    });
    await prueba("v637 PWA (PC 1400×900): nada cambia (sin márgenes de safe-area, sin botón, sin service worker)", async () => {
      await zona(0, 0); await N.pantalla(1400, 900, false); await va(of.url);
      igual(await ev("(()=>{const p=" + FALSO_BIP + ";const h=getComputedStyle(document.querySelector('body>header'));return {borde:h.borderTopWidth,izq:getComputedStyle(document.body).paddingLeft,prevenido:p,boton:!!document.getElementById('pwa-instalar'),movil:oficinaMovil.esMovil}})()"),
        { borde: "0px", izq: "0px", prevenido: false, boton: false, movil: false }, "PC");
    });
    await prueba("v637 PWA: sin errores en la página", async () => { igual(N.errores.filter((e) => !/ResizeObserver/.test(e)).slice(0, 2), [], "errores"); });
    await prueba("v637 PWA: sin red, el service worker responde con una página que lo dice (no el error del navegador)", async () => {
      await N.pantalla(375, 812, true); of.cierra(); cerrada = true;
      await manda("Page.navigate", { url: of.url }, S);
      await hasta("/No llego al PC/.test(document.body&&document.body.textContent||'')", "la página sin red", 100);
      igual(await ev("document.querySelector('meta[name=viewport]').content.includes('viewport-fit=cover')"), true, "también borde a borde");
    });
  } finally { if (N) await N.cierra(); if (!cerrada) of.cierra(); }
};
