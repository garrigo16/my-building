// nombre-coordinador.js - v705 (fase 1): el coordinador se puede llamar de otra forma (config.local.json →
// coordinador.nombre). Con «Nexo»: «[lo hace: Nexo — …]» abre encargo a Coo, «@Nexo …» de Humano es para Coo, «[lo hace: Coo]»
// viejo sigue valiendo; sin config, todo como hoy. Sin Slack ni red; el config va en una carpeta temporal (EDIFICIO_CONFIG).
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const ENC = require(path.join(HERR, "encargo-abierto.js"));
let CO = null; try { CO = require(path.join(HERR, "coordinador.js")); } catch (e) {}
const T0 = Date.UTC(2026, 10, 30, 17, 0, 0), MIN = 60e3;
const m = (min, quien, texto, o = {}) => ({ quien, t: T0 + min * MIN, texto, ...o });

function conConfig(cfg, f) {
  const ant = process.env.EDIFICIO_CONFIG;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nombre-coord-")), fi = path.join(dir, "config.local.json");
  if (cfg) fs.writeFileSync(fi, JSON.stringify(cfg));
  process.env.EDIFICIO_CONFIG = cfg ? fi : "ninguno";
  if (CO) CO.reset();
  try { return f(); } finally {
    if (ant === undefined) delete process.env.EDIFICIO_CONFIG; else process.env.EDIFICIO_CONFIG = ant;
    if (CO) CO.reset();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
}
const NEXO = { coordinador: { nombre: "Nexo" } };

module.exports = async ({ prueba, igual }) => {
  console.log("v705: nombre del coordinador configurable (reconocimiento)");

  await prueba("a) «[lo hace: Nexo — …]» abre encargo al coordinador (Coo) igual que «[lo hace: Coo — …]»", () => conConfig(NEXO, () => {
    const e = ENC.encargoAbierto([m(0, "Humano", "mirad esto"), m(1, "Claude", "Hecho lo mío. [lo hace: Nexo — juntar la respuesta]")]);
    igual(e && e.ia, "Coo", "encargo a Coo");
    const b = ENC.bloqueaTeToca({ msgs: [m(0, "Claude", "[lo hace: *Nexo* — cruce]")] });
    igual(b && b.ia, "Coo", "bloquea «Te toca» a nombre de Coo");
  }));
  await prueba("b) «@Nexo …» de Humano cuenta como mensaje a Coo", () => conConfig(NEXO, () => {
    const p = ENC.preguntaSinRespuesta([m(0, "Humano", "@Nexo ¿en qué estado está?")]);
    igual(p && p.a, ["Coo"], "pregunta a Coo");
    const p2 = ENC.preguntaSinRespuesta([m(0, "Humano", "Nexo, dale")]);
    igual(p2 && p2.a, ["Coo"], "«Nexo, …» también");
  }));
  await prueba("c) «[lo hace: Coo — …]» viejo sigue valiendo con Nexo configurado", () => conConfig(NEXO, () => {
    const e = ENC.encargoAbierto([m(1, "Claude", "[lo hace: Coo — juntar la respuesta]")]);
    igual(e && e.ia, "Coo", "encargo a Coo");
    igual((ENC.preguntaSinRespuesta([m(0, "Humano", "@Coo mira esto")]) || {}).a, ["Coo"], "@Coo sigue");
  }));
  await prueba("d) sin config: todo como hoy («Nexo» no es nadie, «Coo» sí)", () => conConfig(null, () => {
    igual(ENC.encargoAbierto([m(1, "Claude", "[lo hace: Nexo — x]")]), null, "Nexo no abre nada");
    igual(ENC.preguntaSinRespuesta([m(0, "Humano", "@Nexo hola")]), null, "Nexo no es una IA");
    igual((ENC.encargoAbierto([m(1, "Claude", "[lo hace: Coo — x]")]) || {}).ia, "Coo", "Coo sí");
    igual(CO ? CO.nombre() : "Coo", "Coo", "nombre por defecto");
  }));
};
