// espera-falsa.js - v710: «Encargo a Claude: sin novedad» o «rebase tras OK de Humano» sin
// ese OK contaban como espera a Claude. Un encargo «sin novedad» / «[espera: Humano]» o «tras OK de X» sin el OK de X espera a la persona,
// no a la IA: encargoAbierto no lo da por abierto. Con el OK de X en el hilo, o un encargo corriente, sigue abierto como siempre. Puro.
"use strict";
const path = require("path");
const ENC = require(path.join(__dirname, "..", "..", "herramientas", "encargo-abierto.js"));
const MIN = 60e3, T0 = Date.UTC(2026, 10, 30, 17, 30, 0);
const m = (min, quien, texto) => ({ quien, t: T0 + min * MIN, texto });
const ia = (e) => (e ? e.ia : null);
module.exports = async ({ prueba, igual }) => {
  await prueba("v710 (1) «Encargo a Claude: sin novedad [espera: Humano]» no abre espera a Claude", () => {
    igual(ia(ENC.encargoAbierto([m(0, "Coo", "Encargo a Claude: sin novedad [espera: Humano — decidir]")])), null, "sin encargo abierto");
    igual(ENC.esperaPersona("Encargo a Claude: sin novedad"), "Humano", "espera a Humano");
  });
  await prueba("v710 (2) «rebase tras OK de Humano» sin ese OK no abre espera a Claude", () => {
    const ms = [m(0, "Coo", "[lo hace: Claude — rebase tras OK de Humano]"), m(3, "Cursor", "Revisado, sin cambios.")];
    igual(ia(ENC.encargoAbierto(ms)), null, "sin encargo abierto");
    igual(ENC.esperaPersona(ms[0].texto, ms.slice(1)), "Humano", "espera al OK de Humano");
  });
  await prueba("v710 (3) con el OK de Humano en el hilo, el encargo vuelve a esperar a Claude", () => {
    const ms = [m(0, "Coo", "[lo hace: Claude — rebase tras OK de Humano]"), m(5, "Humano", "OK, adelante con el rebase")];
    igual(ia(ENC.encargoAbierto(ms)), "Claude", "encargo abierto a Claude");
    // un «OK» de la oficina (cuenta de Humano con prefijo) no vale
    igual(ia(ENC.encargoAbierto([ms[0], m(5, "Humano", "🤖 Oficina: OK pendiente de Humano")])), null, "el OK de la oficina no cuenta");
  });
  await prueba("v710 (4) un encargo corriente sigue esperando a la IA", () => {
    igual(ia(ENC.encargoAbierto([m(0, "Coo", "[lo hace: Claude — validar el despliegue]")])), "Claude", "encargo abierto a Claude");
    igual(ENC.esperaPersona("Encargo a Cursor: cruce [espera: Claude — después]"), null, "[espera: <IA>] no es persona");
  });
};
