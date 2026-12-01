// pintado-portatil.js - v745: en un portátil la oficina va sin HDR y el lienzo del Refugio como mucho a 1920x1080
// píxeles de dispositivo; en otro equipo (4K al 150 %, lienzo 2551x1350 CSS, dpr 1,5) NADA cambia.
// El perfil lo dice el servidor (OFICINA_PINTADO / oficina-pintado.txt / nombre de equipo -> /api/estado.perfilPintado). Lo carga correr.js.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual, casa }) => {
  const pub = path.join(__dirname, "..", "public"), fich = path.join(pub, "perfil-pintado.js");
  const P = fs.existsSync(fich) ? require(fich) : {};
  const ls = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };

  await prueba("v745: otro equipo (2551x1350 CSS, dpr 1,5) pinta igual que antes; el portátil queda en ≤1920x1080 px", () => {
    igual(typeof P.dprEfectivo, "function", "hay dprEfectivo()");
    const casaP = P.deEquipo("casa"), port = P.deEquipo("portatil");
    igual(P.dprEfectivo(1.5, 2551, 1350, casaP), 1.5, "casa: dpr 1,5 intacto");
    igual(P.dprEfectivo(1.5, 2551, 1350, P.deEquipo("")), 1.5, "sin nombre de equipo: como hoy");
    const d = P.dprEfectivo(1.5, 2551, 1350, port);
    igual(Math.round(2551 * d) <= 1920 && Math.round(1350 * d) <= 1080, true, "portátil a 4K: " + Math.round(2551 * d) + "x" + Math.round(1350 * d));
    const d2 = P.dprEfectivo(1.25, 1536, 780, port);
    igual(Math.round(1536 * d2) <= 1920 && Math.round(780 * d2) <= 1080, true, "portátil 1920x1080 al 125 %: no pasa de 1080p");
    igual(P.dprEfectivo(1, 1280, 700, port), 1, "pantalla pequeña: no se sube el dpr");
  });
  await prueba("v745: perfil: HDR solo fuera del portátil; override ?pintado= manda sobre el servidor", () => {
    igual(typeof P.decide, "function", "hay decide()");
    igual(P.deEquipo("portatil").hdr, false, "portátil sin HDR");
    igual(P.deEquipo("casa").hdr, true, "casa con HDR (si la pantalla lo es)");
    igual(P.decide({ servidor: P.deEquipo("portatil") }).perfil, "portatil", "servidor dice portátil");
    igual(P.decide({ override: "normal", servidor: P.deEquipo("portatil") }).perfil, "normal", "override gana");
    igual(P.decide({ recordado: "portatil" }).perfil, "portatil", "sin servidor aún: lo recordado");
    igual(P.leeOverride("?x=1&pintado=portatil"), "portatil", "lee ?pintado=");
  });
  await prueba("v745: crea().recibe(estado) cambia de perfil con /api/estado y lo recuerda para el próximo arranque", () => {
    igual(typeof P.crea, "function", "hay crea()");
    const st = ls(), w = { localStorage: st, location: { search: "" } };
    const a = P.crea(w);
    igual(a.actual().perfil, "normal", "arranca normal");
    igual(a.recibe({ perfilPintado: P.deEquipo("portatil") }), true, "cambia al portátil");
    igual(a.actual().perfil, "portatil", "ya portátil");
    igual(a.recibe({ perfilPintado: P.deEquipo("portatil") }), false, "sin cambio no re-mide");
    igual(P.crea(w).actual().perfil, "portatil", "recordado al recargar");
    const b = P.crea({ localStorage: ls(), location: { search: "" } });
    igual(b.recibe({ turno: { equipo: "casa" } }), false, "casa por turno.equipo: sigue normal");
  });
  await prueba("v745: el servidor manda perfilPintado y la página lo usa (dpr del lienzo y capa HDR)", () => {
    const sv = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
    casa(sv, /perfilPintado:/, "/api/estado lleva perfilPintado");
    const html = fs.readFileSync(path.join(pub, "index.html"), "utf8");
    const a = html.indexOf('<script src="perfil-pintado.js"></script>'), b = html.indexOf('<script src="refugio-vivo.js"></script>');
    igual(a >= 0 && a < b, true, "perfil-pintado.js cargado antes de refugio-vivo.js");
    const rv = fs.readFileSync(path.join(pub, "refugio-vivo.js"), "utf8");
    casa(rv, /dprEfectivo\(/, "mide() limita el dpr con el perfil");
    casa(rv, /perfilP\.recibe\(/, "cada estado puede cambiar el perfil");
    casa(rv, /permitido:/, "la capa HDR pregunta al perfil");
  });
  await prueba("v745: luces-hdr no arranca si el perfil no lo permite", async () => {
    const L = require(path.join(pub, "luces-hdr.js"));
    let pedido = 0;
    const win = { navigator: { gpu: { requestAdapter: async () => { pedido++; return null; } } }, matchMedia: () => ({ matches: true, addEventListener() {} }), document: {} };
    const capa = L.instala({ lienzo: {}, win, permitido: () => false });
    capa.pinta([{ x: 1, y: 1, r: 1, est: "trabaja" }], { a: 1, ox: 0, oy: 0, W: 10, H: 10 });
    await new Promise((r) => setTimeout(r, 5));
    igual(pedido, 0, "portátil: ni se pide la GPU");
    igual(capa.activa(), false, "inactiva");
  });
};
