// pwa.js - v637 (Humano, 25/11: «¿podemos hacer que sea app, y que sea ampliable hasta arriba donde aparecen las notificaciones?»).
// La oficina como app instalada, BORDE A BORDE: el manifest pide pantalla completa (display fullscreen) y la página usa toda la
// pantalla (viewport-fit=cover); aquí, lo que respeta la zona insegura (barra de estado, muesca, barra de gestos): la cabecera, el
// panel del tema y el Refugio a pantalla completa se apartan de env(safe-area-inset-*), con el cielo del Refugio debajo. En el PC
// los insets valen 0: nada cambia. Y el botón «📲 Instalar», solo en el móvil y solo cuando el navegador ofrece instalar
// (beforeinstallprompt); si ya se abre como app (standalone o fullscreen), no sale. Va aparte para no pisar movil-vistas.js.
"use strict";
(function () {
  const CIELO = "#0b1026";   // el de arriba del cielo de noche del Refugio (coloresCielo en index.html)
  document.head.insertAdjacentHTML("beforeend", `<style id="pwa-css">
:root{--sa-t:env(safe-area-inset-top,0px);--sa-b:env(safe-area-inset-bottom,0px);--sa-l:env(safe-area-inset-left,0px);--sa-r:env(safe-area-inset-right,0px)}
body{padding-left:var(--sa-l);padding-right:var(--sa-r)}
body>header{border-top:var(--sa-t) solid transparent}
#panel{padding-top:var(--sa-t);padding-right:var(--sa-r)}
body.rv-lleno .torre-caja.rv-on{padding:var(--sa-t) var(--sa-r) 0 var(--sa-l);background:${CIELO}}
body.rv-lleno .rv-mandos{bottom:calc(10px + var(--sa-b))}
#pwa-instalar{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border:1px solid var(--line,#ccc);border-radius:99px;background:var(--panel,#fff);color:var(--ink,#111);font:600 13px var(--fuente,system-ui);cursor:pointer;white-space:nowrap}
#pwa-instalar[hidden]{display:none!important}
#pwa-instalar.flota{position:fixed;z-index:40;top:calc(var(--sa-t) + 10px);left:50%;transform:translateX(-50%);box-shadow:0 4px 14px rgba(0,0,0,.35);background:#211b19;color:#eadfcb;border-color:#6a5a4c}
#pwa-instalar:focus-visible{outline:3px solid var(--humano,#c2410c);outline-offset:2px}
</style>`);

  const esApp = () => matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  const esMovil = () => !!((window.oficinaMovil && window.oficinaMovil.esMovil) || matchMedia("(pointer: coarse)").matches);
  let aviso = null, boton = null;

  // dónde va el botón: en la cabecera si se ve (vista clásica); si no (Refugio a pantalla completa o vistas del móvil), flotando arriba
  function coloca() {
    if (!boton || boton.hidden) return;
    const cab = document.querySelector("body>header .cab-der"), h = cab && cab.closest("header");
    const enCab = !!(h && getComputedStyle(h).display !== "none" && !document.body.classList.contains("rv-lleno"));
    if (enCab && boton.parentNode !== cab) { boton.classList.remove("flota"); cab.prepend(boton); }
    else if (!enCab && boton.parentNode !== document.body) { boton.classList.add("flota"); document.body.append(boton); }
  }
  function muestra() {
    if (!aviso || esApp() || !esMovil()) return;
    if (!boton) {
      boton = document.createElement("button"); boton.type = "button"; boton.id = "pwa-instalar"; boton.textContent = "📲 Instalar";
      boton.title = "Instalar la oficina como app (a pantalla completa)"; boton.setAttribute("aria-label", "Instalar la oficina como app");
      boton.addEventListener("click", async () => {
        const e = aviso; if (!e) return; aviso = null; boton.hidden = true;
        try { await e.prompt(); await e.userChoice; } catch (x) {}
      });
      new MutationObserver(coloca).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      new MutationObserver(coloca).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    }
    boton.hidden = false; coloca();
  }
  addEventListener("beforeinstallprompt", (e) => {
    if (esApp() || !esMovil()) return;   // en el PC, lo de siempre del navegador
    e.preventDefault(); aviso = e;
    if (document.body) muestra(); else addEventListener("DOMContentLoaded", muestra, { once: true });
  });
  addEventListener("appinstalled", () => { aviso = null; if (boton) boton.hidden = true; });
  // v646 (26/11: la app de Brave en el PC acabó con 19 entradas en Alt+Tab): una sola ventana. El manifest pide
  // launch_handler focus-existing: abrir la app otra vez (acceso directo, menú Inicio, --app-id) ENFOCA la que ya está en vez de
  // abrir otra. Aquí llega el URL con el que se lanzó: si trae otra cosa (?fecha, ?franja, ?llegada, ?tv…), se va a él en ESTA
  // misma ventana; si es el mismo (o la portada), no se toca nada (ni se recarga).
  const destino = (u) => { try { const a = new URL(u, location.href), b = new URL(location.href);
    return a.origin === b.origin && a.search && (a.pathname + a.search) !== (b.pathname + b.search) ? a.href : ""; } catch (x) { return ""; } };
  if ("launchQueue" in window && window.launchQueue && typeof launchQueue.setConsumer === "function")
    launchQueue.setConsumer((p) => { const d = p && p.targetURL && destino(p.targetURL); if (d) location.assign(d); });
  window.oficinaPWA = { esApp, esMovil, boton: () => boton, destino };
})();
