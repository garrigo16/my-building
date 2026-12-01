// ok-una-vez.js - v758: un OK es un OK. Caso: Humano escribe «… darle cañita con los pasos
// manuales en qa y prod», la IA pregunta «¿Doy el OK a asignar X en QA? (PROD lo autorizas tú)», Humano contesta «@Claude ok» y el bot le
// volvió a pedir «ok QA». Ese «ok» abre QA y PROD (PROD porque lo escribió Humano). Negativos: «ok» a una pregunta sin entorno no abre
// nada (ni PROD); un entorno que nadie ha nombrado no se abre; PROD que solo nombra la IA no se abre. Todo inventado.
// OFICINA_REGLA_OK=<ruta> prueba otra regla-ok.js (para el rojo contra la de antes).
"use strict";
const path = require("path");

module.exports = async ({ prueba, igual }) => {
  console.log("v758: un OK es un OK");
  const R = require(process.env.OFICINA_REGLA_OK || path.join(__dirname, "..", "..", "herramientas", "regla-ok.js"));
  const J = "UHUMANO", IA = "UCLAUDE";
  const humano = (ts, text) => ({ ts, user: J, bot_id: "BOFI", app_id: "AOFI", bot_profile: { name: "Oficina Humano" }, text });
  const ia = (ts, text) => ({ ts, user: IA, bot_id: "BIA", app_id: "AIA", bot_profile: { name: "Claude Bot" }, text });
  const coo = (ts, text) => ({ ts, user: J, app_id: "ACOO", text: "Coo: " + text });
  const caso = (nombre, mensajes, okTexto, espera) => prueba(`v758 ${nombre}`, () => {
    const preg = R.alcanceDePregunta({ mensajes, ts: "100.0", humanoId: J, idsIA: [IA] }).join(",");
    const r = R.decideEscritura({ texto: okTexto, quien: "Humano", autorId: J, humanoId: J, base: R.esOk(okTexto), alcancePregunta: preg });
    igual(r.ok ? r.alcance.slice().sort().join(",") : "", espera, `${nombre} (${r.causa || "ok"}; pregunta «${preg}»)`);
  });
  const real = [
    humano("10.0", "<@UCOO> ya subió a prod, darle cañita con los pasos manuales en qa y prod"),
    coo("11.0", "<@UCLAUDE> tienes el OK de Humano: asignar el permiso al usuario de integración, primero en QA y luego en PROD."),
    ia("12.0", "*¿Doy el OK a asignar el permiso al usuario de integración en QA? (PROD lo tienes que autorizar tú con frase explícita)*"),
  ];
  await caso("caso: «en qa y prod» + «@Claude ok» abre QA y PROD", real, "@Claude ok", "PROD,QA");
  await caso("botón «OK, adelante» al «te toca» con entornos de Humano", real, "OK, adelante", "PROD,QA");
  await caso("«ok» a un «te toca» que nombra QA y UAT abre los dos (sin PROD)", [ia("12.0", "[te toca: ¿OK a asignar el permiso en QA y en UAT?]")], "ok", "QA,UAT");
  await caso("negativo: «ok» a una pregunta sin entorno no abre nada (ni PROD)", [ia("12.0", "¿Lo hago?")], "ok", "");
  await caso("negativo: PROD que solo nombra la IA no se abre", [ia("12.0", "¿OK a asignarlo en PROD?")], "ok", "");
  await caso("negativo: Humano dijo «en qa»; UAT/PROD no nombrados siguen cerrados", [humano("10.0", "hazlo en qa"), ia("12.0", "¿Lo asigno?")], "ok", "QA");
  await caso("negativo: Humano dijo «no en prod» antes: no abre PROD", [humano("10.0", "en qa sí pero no en prod"), ia("12.0", "¿Lo asigno?")], "ok", "");
  await caso("negativo: lo que publica Coo con la cuenta de Humano no cuenta", [coo("10.0", "hazlo en qa y prod"), ia("12.0", "¿Lo asigno?")], "ok", "");
};
