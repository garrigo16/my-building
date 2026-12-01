// plantas-importantes.js - v746: los temas importantes ocupan una planta entera ellos solos; los sencillos
// se reparten en plantas compartidas, como mucho 3 por planta. No hay campo de prioridad en los temas: importante =
// el tema te espera o está bloqueado (estado humano, parado o frenado: lo más alto de PRIO). repartePlantas() (index.html)
// recibe los temas de un nivel ya ordenados y devuelve las plantas (filas): cada importante solo, el resto de 3 en 3.
"use strict";
const fs = require("fs"), path = require("path");
module.exports = async ({ prueba, igual }) => {
  const src = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const i = src.indexOf("function repartePlantas(");
  const reparte = i < 0 ? null : new Function(src.slice(i, src.indexOf("\n", i)) + "\nreturn repartePlantas;")();
  const t = (titulo, estado) => ({ titulo, estado, ts: titulo });

  await prueba("v746: un tema importante ocupa una planta él solo", () => {
    igual(typeof reparte, "function", "hay repartePlantas en index.html");
    const fs_ = reparte([t("A", "humano"), t("B", "marcha"), t("C", "marcha")]);
    igual(fs_.map(f => f.map(x => x.titulo).join("")).join("|"), "A|BC");
  });
  await prueba("v746: los sencillos, como mucho 3 por planta", () => {
    const fs_ = reparte(["a", "b", "c", "d", "e", "f", "g"].map(x => t(x, "marcha")));
    igual(fs_.map(f => f.length).join(","), "3,3,1");
  });
  await prueba("v746: parado y frenado también son importantes; pausa o espera no", () => {
    const fs_ = reparte([t("P", "parado"), t("F", "frenado"), t("x", "pausa"), t("y", "espera_ia")]);
    igual(fs_.map(f => f.map(x => x.titulo).join("")).join("|"), "P|F|xy");
  });
};
