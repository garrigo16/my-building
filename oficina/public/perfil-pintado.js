// perfil-pintado.js - v745: en un portátil, sin HDR y a 1080p como mucho.
// Decide cómo pinta el Refugio en este equipo. Señal principal: el servidor (/api/estado.perfilPintado, que sale de
// OFICINA_PINTADO, ~/.config/oficina-pintado.txt o, si no, del nombre de equipo de ~/.config/oficina-equipo.txt): una
// pantalla no dice en qué equipo está. Hasta que llega el primer estado se usa la última recordada en este navegador
// (localStorage). Override manual: ?pintado=portatil|normal en la URL (se recuerda; ?pintado=auto lo quita).
// Perfil «portatil»: lienzo como mucho 1920x1080 píxeles de dispositivo y sin HDR. Perfil «normal»: todo como antes.
(function (raiz) {
  "use strict";
  const MAX = { w: 1920, h: 1080 };
  const PERFILES = { portatil: { perfil: "portatil", maxW: MAX.w, maxH: MAX.h, hdr: false }, normal: { perfil: "normal", maxW: 0, maxH: 0, hdr: true } };
  // lo que manda el servidor según el nombre del equipo
  const deEquipo = (equipo) => (String(equipo || "").trim().toLowerCase() === "portatil" ? PERFILES.portatil : PERFILES.normal);
  // override > servidor > recordado > normal
  const decide = ({ override, servidor, recordado } = {}) => {
    const n = (x) => (x && PERFILES[x.perfil || x] ? PERFILES[x.perfil || x] : null);
    return n(override) || n(servidor) || n(recordado) || PERFILES.normal;
  };
  // dpr efectivo: en un portátil el lienzo no pasa de maxW x maxH píxeles de dispositivo (en reposo y en movimiento)
  const dprEfectivo = (dpr, vw, vh, p) => {
    dpr = dpr || 1;
    if (!p || !p.maxW || !vw || !vh) return dpr;
    return Math.min(dpr, p.maxW / vw, p.maxH / vh);
  };
  const leeOverride = (search) => { const m = /[?&]pintado=([a-z]+)/i.exec(search || ""); return m ? m[1].toLowerCase() : null; };
  // estado del navegador: lee/escribe localStorage con cuidado (puede no haber)
  function crea(win) {
    win = win || (typeof window !== "undefined" ? window : {});
    const ls = (k, v) => { try { const s = win.localStorage; if (!s) return null; if (v === undefined) return s.getItem(k); if (v === null) s.removeItem(k); else s.setItem(k, v); } catch (e) {} return null; };
    let ov = leeOverride(win.location && win.location.search);
    if (ov === "auto") { ls("oficina.pintado.override", null); ov = null; } else if (ov && PERFILES[ov]) ls("oficina.pintado.override", ov); else ov = ls("oficina.pintado.override");
    let servidor = null, actual = decide({ override: ov, recordado: ls("oficina.pintado.perfil") });
    return {
      actual: () => actual,
      // con cada /api/estado: devuelve true si el perfil cambió (hay que volver a medir el lienzo)
      recibe(j) {
        const s = j && (j.perfilPintado || (j.turno && j.turno.equipo !== undefined ? deEquipo(j.turno.equipo) : null)); if (!s) return false;
        servidor = s; ls("oficina.pintado.perfil", s.perfil || "normal");
        const n = decide({ override: ov, servidor }); if (n === actual) return false; actual = n; return true;
      },
    };
  }
  const api = { MAX, PERFILES, deEquipo, decide, dprEfectivo, leeOverride, crea };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.PerfilPintado = api;
})(typeof window !== "undefined" ? window : this);
