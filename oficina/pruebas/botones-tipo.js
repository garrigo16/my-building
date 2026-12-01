// v716: un caso por tipo de botones (botones.js botonesPara), con preguntas inventadas
const assert = require("assert");
const path = require("path");
const { botonesPara } = require(path.join(__dirname, "..", "botones.js"));
const et = (r) => r.botones.map((b) => b.etiqueta);
const casos = [
  ["seguridad", () => { const r = botonesPara({ pregunta: "¿Descongelo al usuario en PROD?", de: "Claude", seguridad: true });
    assert.strictEqual(r.tipo, "seguridad"); assert.deepStrictEqual(et(r), ["No"]); assert.ok(!r.botones[0].primario); }],
  ["elegir A/B del bloque", () => { const r = botonesPara({ pregunta: "¿A o B?", de: "Coo", ops: [{ l: "A", t: "subir hoy", texto: "@Coo opción A: subir hoy" }, { l: "B", t: "esperar al lunes", recomendada: true, texto: "@Coo opción B: esperar al lunes" }] });
    assert.strictEqual(r.tipo, "elegir"); assert.deepStrictEqual(et(r), ["B: esperar al lunes", "A: subir hoy"]); assert.ok(r.botones[0].primario); assert.strictEqual(r.botones[1].texto, "@Coo opción A: subir hoy"); }],
  ["etiqueta [opciones]", () => { const r = botonesPara({ pregunta: "Borrador listo. ¿envío tal cual? [opciones: Enviar tal cual | No enviar | Cambiar texto:]", de: "Coo" });
    assert.strictEqual(r.tipo, "etiqueta"); assert.deepStrictEqual(et(r), ["Enviar tal cual", "No enviar", "Cambiar texto:"]); assert.ok(r.botones[2].campo); }],
  ["¿X o Y?", () => { const r = botonesPara({ pregunta: "Ya está validado. ¿subo a QA o a UAT?", de: "Claude" });
    assert.strictEqual(r.tipo, "elegir"); assert.deepStrictEqual(et(r), ["Subo a QA", "A UAT"]); }],
  ["pide un dato: sin sí/no", () => { const r = botonesPara({ pregunta: "Para la PR: ¿Qué número de ticket PRJX-NN va en la PR?", de: "Claude" });
    assert.strictEqual(r.tipo, "dato"); assert.deepStrictEqual(r.botones, []); assert.ok(r.libre.principal); }],
  ["sí + dato", () => { const r = botonesPara({ pregunta: "¿Pulsaste Create en el Refresh de UAT? Si sí, dime qué mensaje sale", de: "Claude" });
    assert.strictEqual(r.tipo, "si-dato"); assert.deepStrictEqual(et(r), ["Sí (escribe qué sale)", "Aún no"]); }],
  ["sí/no con el verbo", () => { const r = botonesPara({ pregunta: "La #5130 está aprobada. ¿La mergeo?", de: "Claude" });
    assert.deepStrictEqual(et(r), ["Sí, mergea", "No, espera"]); assert.strictEqual(r.botones[0].texto, "@Claude ok"); }],
  ["envío", () => assert.deepStrictEqual(et(botonesPara({ pregunta: "Cierre de coordinación: ¿envío tal cual?" })), ["Sí, envíalo", "No lo envíes"])],
  ["OK a X para seguir", () => assert.deepStrictEqual(et(botonesPara({ pregunta: "La #5123 ya está en QA. ¿OK a Claude para seguir?", de: "Coo" })), ["Sí, que Claude siga", "Espera"])],
  ["tarea sin pregunta: nunca solo «No, espera»", () => { const r = botonesPara({ pregunta: "Te toca mergear la #5130 cuando la revises", de: "Claude" });
    assert.strictEqual(r.tipo, "tarea"); assert.deepStrictEqual(et(r), ["Ya lo he hecho", "Recuérdamelo luego"]); }],
  ["por defecto", () => { const r = botonesPara({ pregunta: "¿Te parece bien así?", de: "Cursor" }); assert.deepStrictEqual(et(r), ["Sí, adelante", "No, espera"]); assert.ok(r.botones[0].primario && !r.botones[1].primario); }],
  ["siempre hay campo libre con @quien", () => { for (const q of ["¿La mergeo?", "¿Qué número?", "hola"]) assert.strictEqual(botonesPara({ pregunta: q, de: "Coo" }).libre.texto, "@Coo "); }],
];
let ok = 0, ko = 0;
for (const [n, f] of casos) { try { f(); ok++; } catch (e) { ko++; console.log("✖", n, "—", e.message.split("\n")[0]); } }
console.log(`botones-tipo: ${ok}/${ko}`);
if (ko) process.exitCode = 1;
