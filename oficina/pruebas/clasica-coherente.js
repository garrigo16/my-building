// clasica-coherente.js - v733 (vista clásica fuera de horario). Arriba decía «Fuera de tu horario:
// 10 cosas esperan a hoy 8:30» y abajo «Esperando · 12 › De otros días» volvía a listar esas mismas cosas, y con el título viejo
// («Marta · te ha escrito por DM»). Ahora: lo aparcado fuera de horario que te toca (v713) no sale en «Esperando» (la regla es
// window.menuUtil.cajaMenu de movil-vistas.js, v724, la misma del menú) y cada fila lleva el título actual del hilo (h.titulo, v715) cuando el servidor lo cambió (tema===tituloOriginal); si no, el tema (v567).
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, T, setAhora }) => {
  const monta = async () => {
    setAhora(T("02:08")); const t = T("02:08"), ayer = t - 30 * 3600e3;
    const P = cargaPagina({ estado: { listo: true, t, hilos: [] } }); P.suelta(); await P.reposa();
    // movil-vistas.js va en <script src>: dom-falso solo corre los <script> de dentro; se carga a mano, como en el navegador
    try { vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "public", "movil-vistas.js"), "utf8"), P.ctx); } catch (e) { /* lo de pintar no hace falta */ }
    const ap = (ts, tema, titulo, x) => ({ ts, tema, titulo, estado: "pausa", caja: "esperando", desde: ayer, tSlack: ayer, motivo: "🌙 Fuera de tu horario: te lo enseño hoy 8:30",
      aparcado: { hasta: "08:30", abreTxt: "hoy 8:30", estado: "humano", caja: "toca", motivo: "te toca" }, ...(x || {}) });
    const j = { t, hilos: [
      ap("900.1", "Luis · revisar la PR", "Luis · revisar la PR de la integración"),
      ap("900.2", "Marta · te ha escrito por DM", "Marta · esperando su respuesta por DM"),
      { ts: "900.3", tema: "Ana · te ha escrito por DM", titulo: "Ana · necesita a Pedro", tituloOriginal: "Ana · te ha escrito por DM", estado: "espera_otro", caja: "esperando", desde: ayer, tSlack: ayer,
        esperaA: { quien: "Pedro", t: ayer, de: "Claude" }, cajaPor: "a Pedro desde ayer a las 20:00" },
    ], horarioLaboral: { fuera: true, n: 2, abreTxt: "hoy 8:30", cola: [] } };
    P.ctx.pintaEsperan(j);
    return { P, html: String(P.el("esperan")._html || ""), n: String(P.el("esperan-n").textContent || "") };
  };

  await prueba("v733: fuera de horario, «Esperando» no repite lo aparcado que te toca (ya lo dice «Fuera de tu horario»)", async () => {
    const { P, html, n } = await monta();
    igual(typeof (P.ctx.menuUtil && P.ctx.menuUtil.cajaMenu), "function", "la regla del menú está a mano");
    igual({ luis: /Luis/.test(html), marta: /Marta/.test(html), ana: /Ana/.test(html), n }, { luis: false, marta: false, ana: true, n: "· 1" }, "solo lo que espera a otra persona");
  });
  await prueba("v733: la fila de «Esperando» lleva el título actual del hilo (h.titulo) cuando el tema era el título viejo (tituloOriginal===tema, v715); v567 intacto", async () => {
    const { html } = await monta();
    igual({ nuevo: /Ana · necesita a Pedro/.test(html), viejo: /te ha escrito por DM/.test(html) }, { nuevo: true, viejo: false }, "h.titulo");
  });
};
