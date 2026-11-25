// entre-vivas-ventana.js - v597 (captura del 23/11 a las 19:30): «2 peticiones entre IAs sin contestar» de las 17:12 y las 17:18. La
// ventana de 2 h solo se aplicaba al recalcular (cuando cambia un canal); en cada vuelta, vivasEntre ya no la miraba. Lo carga correr.js.
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual, T, setAhora }) => {
  console.log("v597: las peticiones entre IAs de más de 2 h dejan de estar «sin contestar»");
  const p = (id, hm) => ({ de: "Cursor", a: "Claude", tit: `Cursor · ${id}`, t: T(hm), canal: "principal", id });
  const git = (...ids) => [{ canal: "principal", todos: ids.map((id) => ({ id, tit: `Cursor · ${id}`, faltan: ["Claude"] })) }];
  await prueba("v597: a las 19:30, las de las 17:12 y 17:18 (siguen con «faltan») salen; la de las 18:00 sigue", () => {
    setAhora(T("19:30"));
    const r = S.vivasEntre({ matriz: [], t: T("17:20"), pendientes: [p("VIEJA-1", "17:12"), p("VIEJA-2", "17:18"), p("VIVA-1", "18:00")] }, git("VIEJA-1", "VIEJA-2", "VIVA-1"));
    igual(r.pendientes.map((x) => x.id), ["VIVA-1"], "solo la de menos de 2 h");
  });
  await prueba("v597: justo por debajo de 2 h sigue; a las 2 h justas, fuera", () => {
    setAhora(T("19:30"));
    const r = S.vivasEntre({ matriz: [], t: T("18:00"), pendientes: [p("LIMITE", "17:30"), p("CASI", "17:31")] }, git("LIMITE", "CASI"));
    igual(r.pendientes.map((x) => x.id), ["CASI"], "ventana de 2 h");
  });
};
