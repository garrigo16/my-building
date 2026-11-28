// abajo-hilo.js - v658 (Humano: «cuando entre en un chat, que vaya directamente abajo del todo; siempre tengo que bajar»).
// Al abrir un hilo, #p-msgs arranca abajo del todo; si has subido a leer, un mensaje nuevo no te mueve y sale «↓ nuevos»;
// si estás abajo, sigues abajo. (DOM de mentira: scrollHeight/clientHeight se ponen a mano.)
"use strict";
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, C, T, setAhora }) => {
  const S = require("../server.js"), { m } = C;
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], sfAuto: { no: {}, apagado: false } });
  const hilo = (n) => { const ms = [m("10:00:00", "Coo", "_Hilo: prueba abajo_\nObjetivo: probar")]; for (let i = 1; i < n; i++) ms.push(m("10:" + String(i % 59).padStart(2, "0") + ":30", i % 2 ? "Coo" : "Claude", "mensaje " + i)); return ms; };
  const monta = async (n) => {
    setAhora(T("17:30")); const ms = hilo(n), a = S.analizar([{ ts: ms[0].ts, msgs: ms }], L0(), null, null, []);
    const P = cargaPagina({ estado: { listo: true, t: T("17:30"), ...a } }); P.suelta(); await P.reposa();
    const box = P.el("p-msgs"); box.scrollHeight = 5000; box.clientHeight = 500; box.scrollTop = 0;
    return { P, box, h: a.hilos[0] };
  };
  const abajo = (b) => b.scrollHeight - b.clientHeight - b.scrollTop <= 2 || b.scrollTop >= b.scrollHeight - 2;
  const sube = (b, y) => { (b._oyentes.wheel || []).forEach((f) => f()); b.scrollTop = y; (b._oyentes.scroll || []).forEach((f) => f()); };   // v658b: subes TÚ (rueda)

  await prueba("v658: al abrir un hilo largo, la conversación está abajo del todo", async () => {
    const { P, box, h } = await monta(60);
    P.ctx.panelMsgsSiCambia(h);
    if (!abajo(box)) throw new Error("scrollTop=" + box.scrollTop + " de " + box.scrollHeight);
    igual(P.el("p-nuevos").hidden, true, "sin botón al abrir");
  });
  await prueba("v658: con el usuario arriba, un mensaje nuevo no mueve nada y sale «↓ nuevos»; al pulsarlo baja y se va", async () => {
    const { P, box, h } = await monta(60);
    P.ctx.panelMsgsSiCambia(h); sube(box, 300);
    const h2 = { ...h, msgs: [...h.msgs, m("18:00:00", "Coo", "uno nuevo")] };
    P.ctx.panelMsgsSiCambia(h2);
    igual(box.scrollTop, 300, "no se mueve"); igual(P.el("p-nuevos").hidden, false, "sale «↓ nuevos»");
    (P.el("p-nuevos")._oyentes.click || []).forEach((f) => f());
    if (!abajo(box)) throw new Error("no bajó al pulsar"); igual(P.el("p-nuevos").hidden, true, "se va al llegar abajo");
  });
  await prueba("v658b: un scroll que no es tuyo (foco, navegador) no suelta el ancla: vuelve abajo", async () => {
    const { P, box, h } = await monta(60);
    P.ctx.panelMsgsSiCambia(h); box.scrollTop = 0; (box._oyentes.scroll || []).forEach((f) => f());
    if (!abajo(box)) throw new Error("se quedó en scrollTop=" + box.scrollTop);
  });
  await prueba("v658: abajo del todo, un mensaje nuevo sigue abajo y sin botón", async () => {
    const { P, box, h } = await monta(60);
    P.ctx.panelMsgsSiCambia(h);
    P.ctx.panelMsgsSiCambia({ ...h, msgs: [...h.msgs, m("18:00:00", "Coo", "uno nuevo")] });
    if (!abajo(box)) throw new Error("se quedó arriba"); igual(P.el("p-nuevos").hidden, true, "sin botón");
  });
};
