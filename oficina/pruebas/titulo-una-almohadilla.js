// titulo-una-almohadilla.js - v590 (informe 23/11, punto 4): un bloque con título «# » era invisible y su tema salía «Sin pendientes».
// El guardián corre cada minuto con este lector: verlos NO puede convertir los bloques viejos en esperas nuevas. Todo inventado.
"use strict";
const fs = require("fs"), path = require("path");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const canal = require("../../herramientas/canal-bloques.js"), V = require("../../herramientas/canal-pendientes.js");
const S = require("../server.js");

const uno = (n, ia = "Cursor", id = `VIEJO-${n}`) => `<!-- para: Coo, ${ia} | ${id ? `id: ${id} | ` : ""}accion: peticion | estado: lo hace: ${ia} — revisar ${n} -->\n# Claude [PEDIDOX] · 23/11 · análisis ${n}\n\nSiguiente: ${ia} revisa esto.`;

module.exports = async ({ prueba, igual, casa, C, T, setAhora }) => {
  console.log("v590: títulos con una almohadilla");
  await prueba("v590: el título «# » se lee (autor y etiqueta), «#hashtag» no, y la clave del bloque no cambia", () => {
    const b = canal.parse(uno(1));
    igual([b.tit, b.de, b.etiquetas, b.faltan === undefined], ["Claude [PEDIDOX] · 23/11 · análisis 1", "Claude", ["PEDIDOX"], true], "lectura");
    igual(b.clave, "id:VIEJO-1|tit:", "clave de siempre: las marcas del vigía y del guardián siguen valiendo");
    igual(canal.parse("<!-- para: Coo -->\n#hashtag suelto").tit, "", "sin espacio no es título");
    const dos = canal.parse("<!-- para: Coo | id: 7 -->\n# Título uno\n## Título dos");
    igual([dos.tit, dos.clave], ["Título dos", "id:7|tit:Título dos"], "con «##» manda el de siempre");
  });

  await prueba("v590: vigía: 30 bloques viejos «# », ahora visibles, no despiertan a nadie; uno nuevo con id, sí, una vez", () => {
    const viejos = Array.from({ length: 30 }, (_, i) => uno(i)).join("\n\n---\n\n"), ahora = T("18:00");
    const r = V.decide({ tip: viejos, viejos: [viejos], estado: {}, ahora });
    igual(r.acciones.length, 0, "ninguna acción");
    const r2 = V.decide({ tip: viejos + "\n\n---\n\n" + uno(99, "Cursor", "NUEVO-99"), viejos: [viejos], estado: r.estado, ahora });
    igual(r2.acciones.map((x) => [x.tipo, x.ia, x.b.id]), [["LANZO", "Cursor", "NUEVO-99"]], "solo el nuevo");
  });


  const hilo = () => { const r = C.m("09:10:00", "Coo", "_Hilo: PEDIDOX oferta ganada_\nPEDIDOX oferta ganada."); return { ts: r.ts, msgs: [r] }; };
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const ver = (hBloque, corte) => {
    S.setCorteTitulo1(corte); setAhora(T("12:00"));
    const git = [{ canal: "principal", todos: S.bloquesDeTexto(uno(1), () => T(hBloque)) }];
    return S.analizar([hilo()], L0(), null, null, git);
  };
  await prueba("v590: oficina: un tema con un bloque que espera a una IA nunca sale «Sin pendientes»", () => {
    try {
      const a = ver("09:20:00", T("08:00")), h = a.hilos[0];
      igual(h.estado === "cerrado", false, "no cerrado (" + h.motivo + ")");
      igual((h.espera || []).includes("Cursor"), true, "espera a Cursor");
      casa(h.motivo, /Cursor/, "lo dice");
    } finally { S.setCorteTitulo1(null); }
  });
  await prueba("v590: oficina: un bloque «# » de antes del estreno se enseña pero no relanza a nadie", () => {
    try {
      const a = ver("09:20:00", T("11:00")), h = a.hilos[0];
      igual(h.estado === "cerrado", false, "se enseña");
      igual((a.relanzar || []).filter((r) => r.ia === "Cursor").length, 0, "sin relanzar");
    } finally { S.setCorteTitulo1(null); }
  });
};
