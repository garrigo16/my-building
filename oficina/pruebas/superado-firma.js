// superado-firma.js - B5 (28/11): «superado» (mismo autor + etiqueta compartida, canal-bloques.js leerLista) contaba la FIRMA del asiento
// («Claude [OFICINA]», «Cursor [SALESFORCE]») como etiqueta compartida: cualquier «Claude [OFICINA]» posterior, de otro tema, daba por
// superados todos los «Claude [OFICINA]» anteriores y lo que pedían a las IAs dejaba de faltar. Igual que v679 (fa8b8bd) para los temas.
"use strict";
const canal = require("../../herramientas/canal-bloques.js");

module.exports = async ({ prueba, igual }) => {
  console.log("B5: la firma [OFICINA]/[SALESFORCE] no hace «superado» un bloque anterior del mismo autor");
  const A = "<!-- para: Cursor | id: CLAUDE-COB-1 | accion: encargo | estado: lo hace: Cursor — cruce de la cobertura -->\n### Claude [OFICINA] · 28/11 09:59 · [PRJX-COBERTURA] cobertura nocturna\n\nCursor: cruza la cobertura.";
  const B = "<!-- para: Coo | id: CLAUDE-EDI-1 | accion: nota -->\n### Claude [OFICINA] · 28/11 10:30 · [EDIFICIO · v678 subida-rapida] subida lista\n\nRama subida-rapida.";
  const A2 = "<!-- para: Coo | id: CLAUDE-COB-2 | accion: nota -->\n### Claude [OFICINA] · 28/11 11:00 · [PRJX-COBERTURA] cobertura, sigue\n\nYa no hace falta el cruce.";
  const S = A.replace(/OFICINA/, "SALESFORCE"), S2 = B.replace(/OFICINA/, "SALESFORCE");
  await prueba("un «Claude [OFICINA]» de otro tema no supera al anterior; uno del mismo tema, sí", () => {
    const [a] = canal.leer(A + "\n\n" + B);
    igual(a.superado, false, "el de EDIFICIO no supera al de PRJX-COBERTURA");
    igual(a.faltan, ["Cursor"], "sigue faltando Cursor");
    igual(canal.leer(S + "\n\n" + S2)[0].superado, false, "con [SALESFORCE] tampoco");
    igual(canal.leer(A + "\n\n" + B + "\n\n" + A2)[0].superado, true, "el siguiente de PRJX-COBERTURA sí lo supera");
  });
};
