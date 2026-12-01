// botones-pagina.js - v731: los botones de un chat que te pregunta, EN LA PÁGINA (public/index.html entera, en dom-falso.js).
// v716 puso pintaBotones(h, attr): pinta h.botones (botones.js del servidor) con el principal primero y, debajo, siempre,
// «Contestar con mis palabras…», que envía por contestaDesdeBandeja. Tipo «dato»: solo el campo.
"use strict";
const S = require("../server.js");
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  const { m } = C;
  const L0 = (o) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], ...(o || {}) });
  const SINO = [m("16:45:00", "Coo", "_Hilo: regla de la Biblia_\nObjetivo: cerrarla"), m("16:46:00", "Coo", "Coo: Una confirmación tuya. [te toca: ¿Confirmas esa regla para la Biblia, sí o no?]")];
  const DATO = [m("15:38:00", "Coo", "_Hilo: usuarios de GitHub_\nObjetivo: invitar"), m("15:44:00", "Coo", "Coo: falta un dato. [te toca: ¿Cuáles son los usuarios de GitHub de Marta y de Pedro?]")];
  setAhora(T("17:30"));
  const a = S.analizar([{ ts: SINO[0].ts, msgs: SINO }, { ts: DATO[0].ts, msgs: DATO }], L0({ sfAuto: { no: {}, apagado: false } }), null, null, []);
  const E = { listo: true, t: T("17:30"), ...a, envio: { directo: true, k: "clave-de-prueba" }, coordinadores: ["coord-salesforce"], version: 1, relanzar: a.relanzar || [] };
  const hS = E.hilos.find((h) => h.ts === SINO[0].ts), hD = E.hilos.find((h) => h.ts === DATO[0].ts);
  const P = cargaPagina({ estado: E }); await P.reposa();
  const f = P.ctx;

  console.log("v731: los botones de los chats, pintados por la página (pintaBotones)");
  await prueba("v731: el servidor manda h.botones (sí/no y dato) y la página tiene pintaBotones", () => {
    igual([hS && hS.botones && hS.botones.tipo !== "dato", hD && hD.botones && hD.botones.tipo], [true, "dato"], "tipos de h.botones");
    igual(typeof f.pintaBotones, "function", "pintaBotones en la página");
  });
  await prueba("v731: tipo sí/no: el principal primero (relleno) y el campo «Contestar con mis palabras» con su Enviar", () => {
    for (const attr of ["o", "okb"]) {
      const html = f.pintaBotones(hS, attr);
      const i1 = html.indexOf("pb-b "), ip = html.indexOf("pb-pri");
      if (ip < 0 || html.indexOf("pb-sec") >= 0 && html.indexOf("pb-sec") < ip) throw new Error(`(${attr}) el principal no va primero: ${html}`);
      if (i1 < 0 || html.slice(i1, ip).includes("</button>")) throw new Error(`(${attr}) el primer botón no es el principal`);
      casa(html, /class="pb-in"/, `(${attr}) campo libre`); casa(html, /data-pb-enviar="/, `(${attr}) botón Enviar`);
      casa(html, /Contestar con mis palabras/, `(${attr}) su texto`);
    }
  });
  await prueba("v731: tipo «dato»: solo el campo (sin botones sí/no), con la pregunta en el placeholder", () => {
    const html = f.pintaBotones(hD, "okb");
    if (/pb-b /.test(html) || /OK, adelante/.test(html)) throw new Error("tipo dato con botones: " + html);
    casa(html, /class="pb-in"/, "campo"); casa(html, /placeholder="Escribe el dato: ¿Cuáles son los usuarios/, "placeholder con la pregunta");
  });
  await prueba("v731: el campo libre envía por contestaDesdeBandeja (hilo, prefijo + texto)", () => {
    const llamadas = []; const viejo = f.contestaDesdeBandeja;
    f.contestaDesdeBandeja = (h, texto) => { llamadas.push([h && h.ts, texto]); };
    try {
      const inp = { dataset: { pbHilo: hS.ts, pbPre: "@Coo " }, value: " sí, confírmala " };
      f.enviaLibre(inp, { disabled: false });
      igual(llamadas, [[hS.ts, "@Coo sí, confírmala"]], "una llamada con el texto");
      igual(inp.value, "", "y vacía el campo");
    } finally { f.contestaDesdeBandeja = viejo; }
  });
  P.suelta();
};
