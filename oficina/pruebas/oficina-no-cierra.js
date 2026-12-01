// oficina-no-cierra.js - v764: un tema salió «✔ cerrado en el hilo (hecho)» sin que nadie
// lo cerrara: el aviso de la oficina (bot) citaba «un [espera]/[hecho] posterior…» y etiquetaDe lo leyó como
// [hecho] (v563 deja pasar un [hecho] vacío en mitad de frase). Regla del jefe: los mensajes de la propia oficina («🤖 Oficina…»)
// NUNCA se leen como etiquetas [hecho]/[espera]/[lo hace]/[te toca]: ni cierre, ni luces, ni «te toca».
"use strict";
const S = require("../server.js");

module.exports = async ({ prueba, igual }) => {
  console.log("v764: los mensajes de la oficina no cierran ni encargan");
  const t1415 = "🤖 Oficina: arreglado en v763 (ya en marcha): un [espera]/[hecho] posterior apaga la luz del encargo y un mensaje solo con imagen ya no la enciende. Ahora mismo este hilo sale sin nadie trabajando.";
  await prueba("el aviso de la oficina no es etiqueta", () => igual(S.etiquetaDe({ quien: "Claude", texto: t1415 }), null));
  await prueba("ni con el emoji como lo da Slack (:robot_face:)", () => igual(S.etiquetaDe({ quien: "Claude", texto: t1415.replace("🤖", ":robot_face:") }), null));
  await prueba("ni un aviso de la oficina con [lo hace]/[te toca]", () => {
    igual(S.etiquetaDe({ quien: "Claude", texto: "🤖 Oficina: Claude y Cursor están en ello [lo hace: Coo — juntar la respuesta]" }), null);
    igual(S.etiquetaDe({ quien: "Claude", texto: "🤖 *Oficina*: Persona1 te ha escrito. [te toca: leer lo de Persona1]" }), null);
  });
  await prueba("una IA con [hecho] sigue cerrando", () => igual(!!(S.etiquetaDe({ quien: "Coo", texto: "Coo: enviado. [hecho]" }) || {}).hecho, true));
  await prueba("una IA con [espera] sigue esperando", () => igual(((S.etiquetaDe({ quien: "Coo", texto: "Coo: enviado a Persona1. [espera: Persona1 — si lo necesita]" }) || {}).espera || {}).quien, "Persona1"));
};
