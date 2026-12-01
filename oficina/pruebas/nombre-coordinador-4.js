// nombre-coordinador-4.js - v708: los textos que ve la persona dicen el nombre configurado:
// avisar-coo.sh y atender-cursor-slack.sh publican con ${COORDINADOR_NOMBRE:-Coo}; index.html tiene nombreVisible (lee
// estadoOficina.coordinador, que llega de /api/estado) y lo usa en la ayuda, «Le toca a», los chips y la mención @. Sin Slack ni red.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const HERR = path.join(__dirname, "..", "..", "herramientas"), PAG = path.join(__dirname, "..", "public", "index.html");
const lee = (f) => fs.readFileSync(f, "utf8");

// saca nombreVisible y estDe de la página y las evalúa con un estadoOficina dado
function funciones(coord) {
  const src = lee(PAG);
  const nv = src.match(/function nombreVisible\(k\)\{[^\n]*\}/);
  const i = src.indexOf("function estDe(h)"), f = i < 0 ? -1 : src.indexOf("\nfunction ", i + 10);
  if (!nv || i < 0) return null;
  const ctx = { estadoOficina: { coordinador: coord } };
  vm.createContext(ctx);
  vm.runInContext(nv[0] + "\n" + src.slice(i, f) + "\nthis.nombreVisible=nombreVisible; this.estDe=estDe;", ctx);
  return ctx;
}

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v708: nombre del coordinador configurable (fase 3b: .sh e index.html)");

  await prueba("a) avisar-coo.sh publica el aviso con ${COORDINADOR_NOMBRE:-Coo}", () => {
    const s = lee(path.join(HERR, "avisar-coo.sh"));
    casa(s, /le ha pedido algo a %s/, "el nombre va por %s");
    casa(s, /"\$\{COORDINADOR_NOMBRE:-Coo\}"/, "con COORDINADOR_NOMBRE");
  });
  await prueba("b) atender-cursor-slack.sh: la etiqueta [lo hace: …] lleva el nombre configurado", () => {
    const s = lee(path.join(HERR, "atender-cursor-slack.sh"));
    casa(s, /COORD="\$\{COORDINADOR_NOMBRE:-Coo\}"/, "pasa COORD al node");
    casa(s, /\[lo hace: Claude\|Cursor\|\$\{e\.COORD\|\|"Coo"\}/, "etiqueta con el nombre");
  });
  await prueba("c) index.html: nombreVisible lee estadoOficina.coordinador y se usa en los textos visibles", () => {
    const s = lee(PAG);
    casa(s, /function nombreVisible\(k\)\{[^\n]*estadoOficina\.coordinador/, "helper");
    casa(s, /estadoOficina\.coordinador=j\.coordinador/, "lo toma de /api/estado");
    casa(s, /despertar a <span class="nombre-coo">Coo<\/span>/, "ayuda «despertar a»");
    casa(s, /<i><\/i>\$\{esc\(nombreVisible\(ia\)\)\}<\/button>/, "chips de a quién despiertas");
    casa(s, /"@"\+nombreVisible\(P\.de\|\|"Coo"\)/, "Cámbialo… con el nombre");
    casa(s, /`@\$\{nombreVisible\(P\.de\|\|"Coo"\)\} `/, "mención @ con el nombre");
    casa(s, /data-para="\$\{ia\}"/, "la clave (data-para) sigue igual");
  });
  await prueba("d) nombreVisible y «Le toca a»: con «Nexo» lo dicen; sin config, «Coo»; otras claves igual", () => {
    const N = funciones("Nexo"), S = funciones(null);
    igual(!!N && !!S, true, "funciones sacadas de la página");
    if (!N || !S) return;
    igual([N.nombreVisible("Coo"), N.nombreVisible("Claude"), N.nombreVisible("Cursor")], ["Nexo", "Claude", "Cursor"], "con Nexo");
    igual(S.nombreVisible("Coo"), "Coo", "sin config: Coo");
    igual(N.estDe({ estado: "espera_ia", espera: ["Coo"] }), "Le toca a Nexo", "espera Coo -> Nexo");
    igual(N.estDe({ estado: "espera_ia", espera: [], motivo: "🔁 en el canal git: … · ahora le toca a Coo: 3/3" }), "Le toca a Nexo", "por el motivo");
    igual(S.estDe({ estado: "espera_ia", espera: ["Coo"] }), "Le toca a Coo", "sin config: Coo");
  });
};
