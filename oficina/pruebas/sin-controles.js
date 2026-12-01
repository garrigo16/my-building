// sin-controles.js - v726: fuera los controles de zoom de abajo a la derecha del Refugio (+, -, pantalla completa, encajar).
// El zoom sigue con la rueda y el pellizco; encajar, con doble clic en el fondo y con «0»; la pantalla completa, con F. Prueba sobre el código.
// Antes (main): rojo. Después: verde.
"use strict";
const fs = require("fs"), path = require("path");
const PUB = process.env.SIN_CONTROLES_PUB || path.join(__dirname, "..", "public"), L = (f) => fs.readFileSync(path.join(PUB, f), "utf8");
module.exports = async ({ prueba, igual }) => {
  console.log("v726: el Refugio sin controles de zoom abajo a la derecha");
  const rv = L("refugio-vivo.js"), mv = L("movil-vistas.js"), pw = L("pwa.js");
  await prueba("v726 sin botones: ni mandos, ni data-z, ni #rv-lleno, ni Acercar/Alejar", async () => {
    for (const [n, t] of [["refugio-vivo.js", rv], ["movil-vistas.js", mv], ["pwa.js", pw]])
      igual([n, /rv-mandos|data-z|id="rv-lleno"|#rv-lleno|getElementById\("rv-lleno"\)|aria-label="(Acercar|Alejar)"/.test(t)], [n, false], "restos de los controles");
  });
  await prueba("v726 encajar: doble clic en el fondo (no en una sala) y la tecla «0» llaman a verTodo; F sigue en pantalla completa", async () => {
    igual(/vista\.addEventListener\("dblclick",e=>\{[^}]*closest\("\.rv-sala"\)[^}]*verTodo\(\)/.test(rv), true, "dblclick -> verTodo");
    igual(/e\.key==="0"\)\{[^}]*verTodo\(\)/.test(rv), true, "tecla 0 -> verTodo");
    igual(/e\.key\.toLowerCase\(\)!=="f"/.test(rv), true, "F sigue");
    igual(/lleno:si=>ponLleno\(si\)/.test(rv) && /refugioVivo\.lleno\(true\)/.test(mv), true, "el móvil entra en pantalla completa sin botón");
  });
};
