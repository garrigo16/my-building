// nombre-coordinador-2.js - v706 (fase 2): con el coordinador llamado «Nexo» (config.local.json → coordinador.nombre)
// la oficina también lo reconoce en el canal git y en quién lleva el hilo, y lo que enseña dice «Nexo»: un bloque «para: Nexo» es
// para Coo, «[lo hace: Nexo — …]» hace que el hilo lo lleve Coo, visible() y el aviso de permiso dicen «Nexo», la línea conjunta sale
// con «[lo hace: Nexo — …]». Sin config, todo como hoy. Sin Slack ni red; el config va en una carpeta temporal (EDIFICIO_CONFIG).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const req = (f) => { try { return require(path.join(HERR, f)); } catch (e) { return {}; } };
const CO = req("coordinador.js"), CB = req("canal-bloques.js"), LH = req("lleva-hilo.js"), ENC = req("encargo-abierto.js"), CJ = req("conjunta.js");

function conConfig(cfg, f) {
  const ant = process.env.EDIFICIO_CONFIG;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nombre-coord2-")), fi = path.join(dir, "config.local.json");
  if (cfg) fs.writeFileSync(fi, JSON.stringify(cfg));
  process.env.EDIFICIO_CONFIG = cfg ? fi : "ninguno";
  if (CO.reset) CO.reset();
  try { return f(); } finally {
    if (ant === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = ant;
    if (CO.reset) CO.reset();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
}
const NEXO = { coordinador: { nombre: "Nexo" } };
const bloque = (para, tit) => `<!-- para: ${para} | id: ${tit.split(" ·")[0]} -->\n## ${tit}\nTexto del bloque.`;
const T0 = Date.UTC(2026, 10, 30, 17, 0, 0), MIN = 60e3;
const permiso = () => ENC.esperaPermiso ? ENC.esperaPermiso({ cooAvisado: { t: T0 }, msgs: [] }, T0 + 5 * MIN) : null;
const linea = () => (CJ.textoLinea ? CJ.textoLinea({ ias: ["Claude", "Cursor"], hora: "17:30" }) : "");

module.exports = async ({ prueba, igual }) => {
  console.log("v706: nombre del coordinador configurable (fase 2: canal git, quién lleva el hilo, textos)");

  await prueba("a) un bloque «para: Nexo» va a Coo; «Nexo -12 · …» es de Coo; «Cursor/Nexo» vale también por Cursor", () => conConfig(NEXO, () => {
    const b = CB.parse ? CB.parse(bloque("Nexo", "Claude -3 · cruce")) : {};
    igual((b.para || []).includes("Coo"), true, "para Coo");
    const c = CB.parse ? CB.parse(bloque("Claude", "Nexo -12 · Cursor/Nexo · respuesta")) : {};
    igual([c.de, c.tambien], ["Coo", ["Cursor"]], "de Coo, también Cursor");
  }));
  await prueba("b) «[lo hace: Nexo — …]» en el último mensaje de IA: el hilo lo lleva Coo", () => conConfig(NEXO, () => {
    igual(LH.llevaHilo ? LH.llevaHilo([{ quien: "Claude", texto: "Mi parte. [lo hace: Nexo — juntar la respuesta]" }]) : null, "Coo", "lo lleva Coo");
    igual(LH.haceDe ? LH.haceDe("[lo hace: Nexo y Claude — cruce]") : null, ["Claude", "Coo"], "Nexo y Claude");
  }));
  await prueba("c) visible(), el aviso de permiso y la línea conjunta dicen «Nexo» y no «Coo»", () => conConfig(NEXO, () => {
    igual(CO.visible ? CO.visible("⚠ Coo parado en «tema» · Coordinador · coo-bot · Cursor/Coo") : "", "⚠ Nexo parado en «tema» · Coordinador · coo-bot · Cursor/Coo", "visible (la firma «Cursor/Coo» se deja)");
    const p = permiso();
    igual([/\bNexo\b/.test((p && p.texto) || ""), /\bCoo\b/.test((p && p.texto) || ""), p && p.ia], [true, false, "Coo"], "permiso");
    igual([/\[lo hace: Nexo — juntar la respuesta\]/.test(linea()), (CJ.RE_LINEA || /x^/).test(linea())], [true, true], "línea conjunta");
  }));
  await prueba("d) sin config: todo como hoy («Coo»)", () => conConfig(null, () => {
    const b = CB.parse ? CB.parse(bloque("Coo", "Coo -12 · Cursor/Coo · respuesta")) : {};
    igual([(b.para || []).includes("Coo"), b.de, b.tambien], [true, "Coo", ["Cursor"]], "bloque");
    igual(LH.llevaHilo([{ quien: "Claude", texto: "[lo hace: Coo — juntar]" }]), "Coo", "lleva Coo");
    igual(CO.visible ? CO.visible("⚠ Coo parado") : "⚠ Coo parado", "⚠ Coo parado", "visible igual");
    igual(/\[lo hace: Coo — juntar la respuesta\]/.test(linea()), true, "línea conjunta");
    igual(/^Coo puede estar esperando/.test((permiso() || {}).texto || ""), true, "permiso");
  }));
};
