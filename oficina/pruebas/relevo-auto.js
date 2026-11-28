// relevo-auto.js - v639 (26/11, Humano): «relevo automático de hilos enormes. Hoy la oficina avisa de que un hilo se hace enorme (v64:
// «🧵 Este hilo ya tiene N mensajes… Toca relevo», más de 60). Cuando pase ese umbral, la IA que lleva el hilo escribe su relevo y se abre
// un hilo nuevo enlazado al viejo, sin preguntarle a Humano. A él le llega solo una línea: «relevado → enlace». Si eso exige publicar en
// Slack con la cuenta de Humano, NO automático: preparado detrás de un ajuste apagado».
// Sin red, sin Slack y sin lanzar nada: despertar y publicar son funciones falsas que apuntan lo que se les pide.
//   · el módulo: umbral, quién lo escribe (la IA que lleva el hilo; Coo/nadie → Claude), una sola vez, uno por vuelta, nada en hilos
//     cerrados o juntados; el relevo escrito se reconoce; con el ajuste apagado (por defecto) NO se publica (preparado); encendido, se
//     publica el hilo nuevo «Tema · parte 2» con «Viene de: <viejo>» y queda «relevado → enlace»; sin relevo en 45 min, no insiste;
//   · la configuración: publicarComoHumano solo con un true explícito; OFICINA_RELEVO_AUTO=0 lo apaga;
//   · el servidor: relevoAutoTic (sin turno no hace nada) y /api/estado lleva relevosAuto;
//   · la página: UNA línea «🧵 «Tema» relevado → <hilo nuevo>» (o «relevo escrito → abrir»).
// Antes: no existe (rojo). Después: verde.
"use strict";
const path = require("path");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v639: relevo automático de hilos enormes (la IA escribe el relevo; publicar como Humano, solo con el ajuste encendido)");
  let R = null; try { R = require("../relevo-auto.js"); } catch (e) { R = null; }
  const hace = (q) => { if (!R) throw new Error("no existe oficina/relevo-auto.js: la oficina solo avisa «Toca relevo»"); return q(); };
  const T0 = Date.UTC(2026, 10, 26, 10, 0, 0), MIN = 60e3;
  const hilo = (ts, n, msgs, extra) => ({ ts, titulo: "Ofertas SGAG", tema: "Ofertas SGAG", url: "https://x.slack.com/archives/C/p" + ts.replace(".", ""), estado: "marcha", caja: "trabajando", n, msgs, ...(extra || {}) });
  const deCursor = [{ quien: "Humano", texto: "mira esto", t: T0 - 9 * MIN }, { quien: "Cursor", texto: "Lo miro. [lo hace: Cursor — revisar ofertas]", t: T0 - 8 * MIN }];
  const falsos = () => { const d = { despiertos: [], publicados: [], notas: [] };
    d.deps = { despierta: (ia, texto, h) => { d.despiertos.push({ ia, texto, ts: h.ts }); return true; }, publica: async (o) => { d.publicados.push(o); return { ok: true, ts: "900.1", url: "https://x.slack.com/archives/C/p9001" }; }, anota: (t) => d.notas.push(t) };
    return d; };
  const RELEVO = "Relevo de Ofertas SGAG: 1) revisadas 14 ofertas y corregido el cálculo del descuento; 2) se decide usar la tarifa B; 3) queda validar con Marta (lo lleva Cursor); 4) PR #412 y BDI-301.";

  await prueba("v639: un hilo de más de 60 mensajes: la IA que lo lleva (Cursor) recibe el encargo de escribir el relevo, una sola vez", () => hace(async () => {
    const d = falsos(), reg = {};
    await R.vuelta({ hilos: [hilo("500.1", 61, deCursor), hilo("500.2", 60, deCursor)], reg, ahora: T0, deps: d.deps });
    igual(d.despiertos.map((x) => [x.ia, x.ts]), [["Cursor", "500.1"]], "a quién se despierta");
    casa(d.despiertos[0].texto, /Relevo de este hilo[\s\S]*Empieza tu mensaje por «Relevo»[\s\S]*«Ofertas SGAG · parte 2»/, "el encargo");
    igual(d.publicados.length, 0, "no se publica nada al pedirlo");
    await R.vuelta({ hilos: [hilo("500.1", 64, deCursor)], reg, ahora: T0 + MIN, deps: d.deps });
    igual(d.despiertos.length, 1, "no se pide dos veces");
  }));
  await prueba("v639: si lo lleva Coo (o nadie), escribe el relevo Claude; cerrados, juntados o delegados, nada; uno por vuelta", () => hace(async () => {
    const d = falsos(), reg = {}, deCoo = [{ quien: "Coo", texto: "Os paso esto", t: T0 - MIN }];
    await R.vuelta({ hilos: [hilo("501.1", 80, deCoo), hilo("501.2", 80, [])], reg, ahora: T0, deps: d.deps });
    igual(d.despiertos.map((x) => [x.ia, x.ts]), [["Claude", "501.1"]], "uno por vuelta, Claude");
    await R.vuelta({ hilos: [hilo("501.2", 80, [])], reg, ahora: T0 + MIN, deps: d.deps });
    igual(d.despiertos.map((x) => x.ia), ["Claude", "Claude"], "sin IA en el hilo: Claude");
    const d2 = falsos();
    await R.vuelta({ hilos: [hilo("502.1", 90, deCursor, { estado: "cerrado", caja: "cerrado" }), hilo("502.2", 90, deCursor, { juntado: true }), hilo("502.3", 90, deCursor, { delegado: "coord-salesforce" })], reg: {}, ahora: T0, deps: d2.deps });
    igual(d2.despiertos.length, 0, "cerrados, juntados y delegados no");
  }));
  await prueba("v639: llega el relevo y el ajuste está APAGADO (por defecto): no se publica nada con la cuenta de Humano; queda preparado", () => hace(async () => {
    const d = falsos(), reg = {};
    await R.vuelta({ hilos: [hilo("503.1", 61, deCursor)], reg, ahora: T0, deps: d.deps });
    const con = [...deCursor, { quien: "Cursor", texto: RELEVO, t: T0 + 3 * MIN }];
    await R.vuelta({ hilos: [hilo("503.1", 62, con)], reg, ahora: T0 + 4 * MIN, deps: d.deps });
    igual(d.publicados.length, 0, "publicado como Humano con el ajuste apagado");
    igual(reg["503.1"].fase, "preparado", "fase");
    const pg = R.paraPagina(reg, T0 + 5 * MIN); igual(pg.length, 1, "sale en la página"); igual(R.linea(pg[0]), "🧵 «Ofertas SGAG»: relevo escrito → abrir", "la línea");
  }));
  await prueba("v639: con publicarComoHumano ENCENDIDO: hilo nuevo «Tema · parte 2» enlazado al viejo y la línea «relevado → enlace»", () => hace(async () => {
    const d = falsos(), reg = {}, cfg = { ...R.POR_DEFECTO, publicarComoHumano: true };
    await R.vuelta({ hilos: [hilo("504.1", 61, deCursor)], reg, cfg, ahora: T0, deps: d.deps });
    // un mensaje de Humano o uno corto no cuentan como relevo
    await R.vuelta({ hilos: [hilo("504.1", 62, [...deCursor, { quien: "Cursor", texto: "Relevo: luego", t: T0 + MIN }])], reg, cfg, ahora: T0 + 2 * MIN, deps: d.deps });
    igual(d.publicados.length, 0, "un «Relevo» corto no vale");
    await R.vuelta({ hilos: [hilo("504.1", 63, [...deCursor, { quien: "Cursor", texto: "*" + RELEVO + "*", t: T0 + 3 * MIN }])], reg, cfg, ahora: T0 + 4 * MIN, deps: d.deps });
    igual(d.publicados.length, 1, "se publica una vez"); igual(d.publicados[0].titulo, "Ofertas SGAG · parte 2", "título");
    casa(d.publicados[0].detalle, /^Viene de: https:\/\/x\.slack\.com\/archives\/C\/p5041\n\n\*Relevo de Ofertas SGAG/, "enlazado al viejo y con el relevo");
    igual(d.publicados[0].viejo, "504.1", "el viejo (para «Sigue en»)");
    igual(R.linea(R.paraPagina(reg, T0 + 5 * MIN)[0]), "🧵 «Ofertas SGAG» relevado → https://x.slack.com/archives/C/p9001", "la línea para Humano");
    await R.vuelta({ hilos: [hilo("504.1", 64, [...deCursor, { quien: "Cursor", texto: RELEVO, t: T0 + 3 * MIN }])], reg, cfg, ahora: T0 + 6 * MIN, deps: d.deps });
    igual(d.publicados.length, 1, "no se publica dos veces");
  }));
  await prueba("v639: sin relevo en 45 min no se insiste; un relevo de ANTES del encargo no cuenta; la parte 3 sale de «parte 2»", () => hace(async () => {
    const d = falsos(), reg = {};
    await R.vuelta({ hilos: [hilo("505.1", 70, [...deCursor, { quien: "Cursor", texto: RELEVO, t: T0 - 60 * MIN }])], reg, ahora: T0, deps: d.deps });
    igual(reg["505.1"].fase, "pedido", "un relevo viejo no cuenta");
    await R.vuelta({ hilos: [hilo("505.1", 70, deCursor)], reg, ahora: T0 + 46 * MIN, deps: d.deps });
    igual(reg["505.1"].fase, "sin relevo", "a los 45 min"); igual(d.despiertos.length, 1, "no se vuelve a pedir");
    const d2 = falsos();
    await R.vuelta({ hilos: [hilo("506.1", 70, deCursor, { titulo: "Ofertas SGAG · parte 2" })], reg: {}, ahora: T0, deps: d2.deps });
    casa(d2.despiertos[0].texto, /«Ofertas SGAG · parte 3»/, "parte 3");
  }));
  await prueba("v639: ajustes: publicarComoHumano apagado salvo un true explícito; OFICINA_RELEVO_AUTO=0 lo apaga; apagado no hace nada", () => hace(async () => {
    const lee = (obj, env = {}) => R.leeConfig({ dir: "/x/oficina", env, leer: () => JSON.stringify(obj) });
    igual(lee({}).publicarComoHumano, false, "sin nada"); igual(lee({ relevoAuto: { publicarComoHumano: "sí" } }).publicarComoHumano, false, "un texto no vale");
    igual(lee({ relevoAuto: { publicarComoHumano: true, umbral: 80 } }), { activo: true, umbral: 80, publicarComoHumano: true }, "encendido");
    igual(lee({}, { OFICINA_RELEVO_AUTO: "0" }).activo, false, "OFICINA_RELEVO_AUTO=0");
    const d = falsos(); await R.vuelta({ hilos: [hilo("507.1", 99, deCursor)], reg: {}, cfg: { ...R.POR_DEFECTO, activo: false }, ahora: T0, deps: d.deps });
    igual(d.despiertos.length, 0, "apagado");
  }));
  await prueba("v639: servidor: relevoAutoTic solo con el turno, y /api/estado lleva relevosAuto", () => hace(async () => {
    const S = require("../server.js");
    if (typeof S.relevoAutoTic !== "function") throw new Error("server.js no tiene relevoAutoTic");
    const d = falsos(), reg = S.verRelevoReg();
    igual((await S.relevoAutoTic({ hilos: [hilo("508.1", 61, deCursor)], reg, deps: d.deps, mio: false, ahora: T0, guarda: () => {} })).length, 0, "sin turno");
    await S.relevoAutoTic({ hilos: [hilo("508.1", 61, deCursor)], reg, deps: d.deps, mio: true, ahora: T0, guarda: () => {} });
    await S.relevoAutoTic({ hilos: [hilo("508.1", 62, [...deCursor, { quien: "Cursor", texto: RELEVO, t: T0 + MIN }])], reg, deps: d.deps, mio: true, ahora: T0 + 2 * MIN, guarda: () => {} });
    igual(d.publicados.length, 0, "el servidor, por defecto, no publica como Humano");
    const body = JSON.parse(S.cuerpoEstado({ listo: true, hilos: [], deTi: [] }, 639, "", undefined, T0 + 3 * MIN).buf.toString());
    igual((body.relevosAuto || []).map((x) => [x.viejo, x.fase]), [["508.1", "preparado"]], "relevosAuto en /api/estado");
    delete reg["508.1"];
  }));
  await prueba("v639: la página: una línea «🧵 «Tema» relevado → <hilo nuevo>» (y «relevo escrito → abrir»)", () => hace(async () => {
    const { cargaPagina } = require("./dom-falso.js");
    const P = cargaPagina({ estado: { listo: false } });
    try {
      const est = { listo: true, t: Date.now(), monis: [], hilos: [], deTi: [], errores: {}, git: [], escucha: { viva: true }, freno: { ultimaHora: 0, max: 40 }, horarioLaboral: { fuera: false },
        relevosAuto: [{ viejo: "509.1", tema: "Ofertas SGAG", titulo: "Ofertas SGAG", fase: "relevado", url: "https://x.slack.com/archives/C/p5091", nuevo: { ts: "900.1", url: "https://x.slack.com/archives/C/p9001", titulo: "Ofertas SGAG · parte 2" }, t: Date.now() },
          { viejo: "509.2", tema: "Credenciales SAP", titulo: "Credenciales SAP", fase: "preparado", url: "", t: Date.now() }] };
      P.ctx.pinta(JSON.parse(JSON.stringify(est)));
      const h = P.el("relevos-auto").innerHTML.replace(/\s+/g, " ");
      casa(h, /🧵 «Ofertas SGAG» relevado → <a href="https:\/\/x\.slack\.com\/archives\/C\/p9001"[^>]*>Ofertas SGAG · parte 2<\/a>/, "relevado → enlace");
      casa(h, /🧵 «Credenciales SAP»: relevo escrito → <a href="#" data-ra-abrir="509\.2">abrir<\/a>/, "preparado → abrir");
      igual((h.match(/ra-linea/g) || []).length, 2, "una línea por hilo");
    } finally { P.suelta(); }
  }));
};
