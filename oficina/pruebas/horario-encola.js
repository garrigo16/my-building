// horario-encola.js - v713: el aparcado fuera de horario de los temas de Humano
// iba en «enCola», que es la cola REAL de Claude (server.js, tope de Claudes a la vez): 8 salas «En cola: Claude» con Claude libre.
// Ahora va en «aparcado» ({hasta,...}, hora de horario-laboral.js) y «En cola: Claude» sale solo con la cola real.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const HL = require("../horario-laboral.js");
const M = (iso) => Date.parse(iso + "+01:00");
const LUN_2340 = M("2026-11-30T23:40:00");   // lunes noche: abre mañana 8:30
const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
function saca(nombre) { const i = HTML.indexOf("function " + nombre + "("); if (i < 0) throw new Error("no encuentro " + nombre); return HTML.slice(i, HTML.indexOf("\nfunction ", i + 10)); }
const ctx = vm.createContext({});
vm.runInContext(["var estadoOficina={coordinador:null}; var EST={};", saca("nombreVisible"), saca("estDe"), saca("aplicaHorario"), "this.estDe=estDe; this.aplicaHorario=aplicaHorario;"].join("\n"), ctx);
const hilo = (ts, titulo, extra = {}) => ({ ts, titulo, estado: "humano", caja: "toca", motivo: "🙋 te toca", teToca: "¿qué necesita?", ult: { quien: "Coo", texto: "x", t: LUN_2340 - 3600e3 }, ...extra });
const ver = (...hs) => HL.aplica({ listo: true, hilos: hs, deTi: [] }, LUN_2340, HL.POR_DEFECTO);
const no = (c, q) => { if (c) throw new Error(q); };

module.exports = async ({ prueba, igual }) => {
  await prueba("horario-encola: aplica() fuera de horario no deja enCola en un tema de Humano (lo aparca con la hora de abrir)", async () => {
    const h = ver(hilo("8.1", "Alta · necesita a Marta", { pendExterno: true })).hilos[0];
    no(h.enCola, "enCola no debe estar: " + JSON.stringify(h.enCola));
    igual(h.estado, "pausa", "estado"); igual(!!h.aparcado, true, "aparcado"); igual(h.aparcado.hasta, "08:30", "hora de horario-laboral.js");
    igual(h.aparcado.estado, "humano", "guarda el estado de antes");
  });
  await prueba("horario-encola: estDe de un tema aparcado no dice Claude: «Te toca a las 08:30»", async () => {
    const h = ver(hilo("2.1", "UAT del proyecto")).hilos[0], e = ctx.estDe(h);
    no(/Claude/.test(e), "dice Claude: " + e); igual(e, "Te toca a las 08:30", "etiqueta");
  });
  await prueba("horario-encola: aparcado que espera a una persona -> «Esperando a Marta»", async () => {
    const h = ver(hilo("8.2", "Alta", { esperaA: { quien: "Marta", que: "metadata" } })).hilos[0];
    igual(ctx.estDe(h), "Esperando a Marta", "etiqueta");
  });
  await prueba("horario-encola: aplicaHorario (página) también aparca sin enCola, con la hora de horarioLaboral", async () => {
    const j = { horarioLaboral: { fuera: true, abreTxt: "mañana 8:30", cola: [] }, hilos: [hilo("9.1", "Marta · RecordType")], deTi: [] };
    ctx.aplicaHorario(j); const h = j.hilos[0];
    no(h.enCola, "enCola no debe estar"); igual(h.aparcado && h.aparcado.hasta, "08:30", "hora"); igual(ctx.estDe(h), "Te toca a las 08:30", "etiqueta");
  });
  await prueba("horario-encola: la cola real de Claude sigue diciendo «En cola: Claude» (compatibilidad)", async () => {
    igual(ctx.estDe({ estado: "espera_ia", enCola: { t: 1, por: "hueco", ocupados: [] } }), "En cola: Claude", "cola real");
  });
};
