// actualizar-visible.js - v809: el estado de las actualizaciones no se veía. Sin versión
// pendiente, la línea de arriba (#update) se escondía y la casilla «Actualizaciones automáticas» solo salía pegada a «Actualizar
// ahora»: no se veía ni el estado ni la casilla. Ahora la línea está siempre: «✔ Al día · vNNN» o «⬆ Versión nueva lista: …» con
// «Actualizar ahora», y la casilla al lado. Y otro equipo (sin versión preparada) ve la versión nueva de main.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const S = require("../server.js"), U = require("../update.js");

// la página de verdad: pintaLineaUpdate (y lo que use) con un #update de mentira
function pagina() {
  const h = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  const esc = h.match(/^const esc=s=>[^\n]*$/m)[0];
  const ini = h.search(/^function (lineaFija|pintaLineaUpdate)\(/m), fin = h.indexOf("\n}\n", h.indexOf("function pintaLineaUpdate(")) + 3;
  const b = { hidden: true, innerHTML: "", className: "", title: "", dataset: {} };
  const pinta = new Function("document", "J", esc + "\n" + h.slice(ini, fin) + "\nreturn pintaLineaUpdate;")({ getElementById: (id) => (id === "update" ? b : null) }, { envio: { k: "x" } });
  return (l, u) => { pinta(l, u); return b; };
}

// v809b: un DOM mínimo (padres e hijos, before/after) para mover #update de verdad con llevaUpdate de refugio-vivo.js
function nodo(id, clase = "") { return { id, clase, hijos: [], parentNode: null }; }
function mete(p, ...hs) { for (const h of hs) { h.parentNode = p; p.hijos.push(h); } return p; }
function saca(n) { const p = n.parentNode; if (p) p.hijos.splice(p.hijos.indexOf(n), 1); n.parentNode = null; }
function pon(n, ref, d) { saca(n); const p = ref.parentNode; p.hijos.splice(p.hijos.indexOf(ref) + d, 0, n); n.parentNode = p; }
function conMovimiento(n) { n.before = (x) => pon(x, n, 0); n.after = (x) => pon(x, n, 1); return n; }

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v809: el estado de las actualizaciones y la casilla, siempre a la vista");
  await prueba("v809b en el Edificio (body.rv-lleno, la vista por defecto) #update va a la franja de arriba, sin quedar dentro de lo que se esconde; al salir vuelve a su sitio", async () => {
    const rvj = fs.readFileSync(path.join(__dirname, "..", "public", "refugio-vivo.js"), "utf8");
    // lo que esconde el Edificio: main>*:not(#det-torre) (y #update está en main en el HTML)
    casa(rvj, /body\.rv-lleno [^{]*main>\*:not\(#det-torre\)[^{]*\{display:none!important\}/, "(el Edificio esconde lo de main)");
    const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
    casa(html, /<main>[\s\S]{0,400}<div id="update"/, "(#update vive en main)");
    const fn = rvj.match(/\nlet casaUpdate=null;\nfunction llevaUpdate\(si\)\{[\s\S]*?\n\}\n/);
    igual(!!fn, true, "refugio-vivo.js lleva #update a la franja del Edificio (llevaUpdate)");
    casa(rvj, /function ponLleno\([\s\S]{0,1500}classList\.toggle\("rv-lleno",si\)[^\n]*llevaUpdate\(si\|\|document\.body\.classList\.contains\("rv-solo"\)\)/, "al entrar y salir del Edificio (ponLleno), sin sacarla si sigue «solo el Refugio»");
    // v809c (con body.rv-solo #update quedaba 0×0 dentro de main oculta): «solo el Refugio» también la lleva a la franja
    casa(rvj, /function aplicaSolo\([\s\S]{0,1500}classList\.toggle\("rv-solo",si\);\s*llevaUpdate\(si\|\|lleno\)/, "al entrar y salir de «solo el Refugio» (aplicaSolo)");
    // v809d (con body.rv-solo la .rv-barra también es display:none): suelta arriba a la derecha, visible
    casa(rvj, /function llevaUpdate\(si\)\{[\s\S]{0,600}contains\("rv-solo"\)[\s\S]{0,300}if\(solo\) rv\.appendChild\(u\)/, "con «solo el Refugio» la línea va suelta dentro del Refugio (no a la franja escondida)");
    casa(rvj, /body\.rv-solo #rv>#update\{position:fixed;top:10px;right:14px;z-index:16;display:flex/, "y se ve arriba a la derecha, por encima del Edificio (z-index 16 > 15)");
    igual(/body\.rv-solo[^{]*#rv>#update[^{]*\{[^}]*display:none/.test(rvj.replace(/body\.rv-solo #rv>#update\[hidden\]\{display:none\}/, "").replace(/@media \(max-width:760px\)\{[^}]*\}\}/, "")), false, "nada la esconde con «solo el Refugio» salvo [hidden] (y la casilla en ≤760 px)");
    const main = nodo("main"), up = nodo("update"), deti = nodo("deti-tit"), barra = nodo("", "rv-barra"), toca = conMovimiento(nodo("rv-toca")), cuenta = nodo("rv-cuenta");
    mete(main, nodo("reinicio"), conMovimiento(up), deti); mete(barra, toca, nodo("rv-pizarra"), nodo("rv-fb"), cuenta);
    const doc = { getElementById: (id) => (id === "update" ? up : null), createComment: () => conMovimiento(nodo("#comentario")) };
    const rv = { querySelector: (s) => (s === ".rv-barra" ? barra : s === "#rv-toca" ? toca : null) };
    const lleva = new Function("document", "rv", fn[0] + "\nreturn llevaUpdate;")(doc, rv);
    // ¿lo esconde el Edificio? hijo directo de main (y no #det-torre), o dentro de un .rv-barra escondido sin html.mv
    const oculto = (n) => (n.parentNode === main && n.id !== "det-torre") || (n.parentNode && n.parentNode.clase === "rv-barra" && /(^|[,}\n])\s*body\.rv-lleno[^,{]*\.rv-barra[^,{]*[,{][^}]*display:none/.test(rvj));
    igual(oculto(up), true, "(antes: dentro de main, escondida)");
    lleva(true);
    igual([up.parentNode === barra, barra.hijos.indexOf(up), oculto(up)], [true, 1, false], "en el Edificio: en la franja, tras «Te toca», a la vista");
    lleva(true); igual(barra.hijos.filter((x) => x === up).length, 1, "(dos veces: sigue una)");
    casa(rvj, /#rv \.rv-barra>#update\{[^}]*\}/, "con su estilo en la franja (sin márgenes de la vista clásica)");
    lleva(false);
    igual([up.parentNode === main, main.hijos.indexOf(up) === main.hijos.indexOf(deti) - 1], [true, true], "al salir: vuelve a main, antes de «Te toca»");
    lleva(true); igual(up.parentNode === barra, true, "y vuelve a la franja al entrar otra vez");
  });
  await prueba("v809 sin versión pendiente: «✔ Al día · v807» y la casilla «Actualizaciones automáticas», a la vista", async () => {
    const p = pagina(), b = p(null, { modo: "auto", interruptor: "auto", lista: null, cocina: [], actual: { sha: "7cad459", version: "807" } });
    igual(b.hidden, false, "la línea no se esconde");
    casa(b.innerHTML, /Al día · v807/, "dice la versión");
    casa(b.innerHTML, /<input type="checkbox" data-up-auto checked>\s*Actualizaciones automáticas/, "la casilla, encendida");
    const m = p(null, { modo: "manual", interruptor: "manual", lista: null, cocina: [], actual: { version: "807" } });
    igual([m.hidden, /data-up-auto>/.test(m.innerHTML), /data-up-auto checked/.test(m.innerHTML)], [false, true, false], "apagada, también se ve");
  });
  await prueba("v809 versión nueva lista: «Actualizar ahora» y la casilla, también en automático y aunque no pueda ponerse al día solo", async () => {
    const p = pagina(), lista = { sha: "b".repeat(40), n: 2, version: "809", trae: "el botón a la vista" };
    const u = { modo: "auto", interruptor: "auto", lista, cocina: [], pospuesto: 0, estrenando: null, reciente: null, bloqueado: false, actual: { version: "807" } };
    let b = p(U.lineaUpdate(u), u);
    casa(b.innerHTML, /Versión nueva lista: v809/, "auto: lista"); casa(b.innerHTML, /data-up="ahora"/, "auto: con «Actualizar ahora»"); casa(b.innerHTML, /data-up-auto checked/, "auto: con la casilla");
    const ub = { ...u, bloqueado: true };
    igual(U.lineaUpdate(ub), null, "(el servidor no da línea: lo dice su aviso)");
    b = p(U.lineaUpdate(ub), ub);
    igual(b.hidden, false, "bloqueado: la línea sigue"); casa(b.innerHTML, /Versión nueva lista: v809/, "bloqueado: lista"); casa(b.innerHTML, /data-up="ahora"/, "bloqueado: con «Actualizar ahora»");
    const um = { ...u, modo: "manual", interruptor: "manual" };
    b = p(U.lineaUpdate(um), um);
    igual([/data-up="ahora"/.test(b.innerHTML), /data-up="posponer"/.test(b.innerHTML), /data-up-auto>/.test(b.innerHTML)], [true, true, true], "manual: los dos botones y la casilla");
    b = p({ que: "estrenando", texto: "⬆ Actualizando a v809…", botones: [] }, u);
    igual(/data-up="ahora"/.test(b.innerHTML), false, "actualizando: sin «Actualizar ahora»");
  });
  // otro equipo con el mismo repo, que recibe main con git pull y NO tiene la versión preparada del equipo principal
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "v809-"));
  const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=Prueba", "-c", "user.email=t@t", ...a], { windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  try {
    const O = path.join(T, "origin.git"), CA = path.join(T, "principal"), PO = path.join(T, "otro");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", O], { windowsHide: true });
    execFileSync("git", ["clone", "-q", O, CA], { windowsHide: true, stdio: "ignore" });
    fs.mkdirSync(path.join(CA, "oficina")); fs.writeFileSync(path.join(CA, "oficina", "server.js"), "v1\n");
    git(CA, "add", "-A"); git(CA, "commit", "-q", "-m", "COMMIT: v807 inicio"); git(CA, "push", "-q", "origin", "HEAD:main");
    execFileSync("git", ["clone", "-q", "-b", "main", O, PO], { windowsHide: true, stdio: "ignore" });
    await prueba("v809 otro equipo (sin versión preparada) ve «Versión nueva lista» en cuanto el principal sube a main, y sabe en qué versión está", async () => {
      igual(fs.existsSync(path.join(PO, ".evidencia", "version-preparada.json")), false, "(sin la marca del equipo principal)");
      let k = await U.miraCocina({ ejecuta: S.run, repo: PO, cfg: U.COCINA, memo: {} });
      igual([k.lista, k.actual && k.actual.version], [null, "807"], "al día: v807");
      fs.writeFileSync(path.join(CA, "oficina", "server.js"), "v2\n"); git(CA, "commit", "-q", "-am", "COMMIT: v809 el botón a la vista"); git(CA, "push", "-q", "origin", "HEAD:main");
      k = await U.miraCocina({ ejecuta: S.run, repo: PO, cfg: U.COCINA, memo: {} });
      igual([k.lista && k.lista.version, k.lista && k.lista.bajada, k.actual && k.actual.version], ["809", false, "807"], "main por delante: lista la v809 (y sigue en la v807)");
      const antes = { lista: S.upd.lista, cocina: S.upd.cocina, actual: S.upd.actual };
      try { S.upd.lista = k.lista; S.upd.cocina = k.cocina; S.upd.actual = k.actual;
        const e = S.estadoUpdate(); igual([e.actual && e.actual.version, e.lista && e.lista.version], ["807", "809"], "el estado lo lleva a la página");
      } finally { Object.assign(S.upd, antes); }
    });
    await prueba("v809b «✔ Actualizada a …» dice la versión de HEAD (lo que corre), no la de la marca vieja", async () => {
      const k = await U.miraCocina({ ejecuta: S.run, repo: CA, cfg: U.COCINA, memo: {} });
      igual(k.actual && k.actual.version, "809", "(el principal: HEAD en la v809)");
      const antes = { aplicada: S.upd.aplicada, actual: S.upd.actual, lista: S.upd.lista, cocina: S.upd.cocina };
      try {
        S.aplicadaAlArrancar({ autoAplicada: { version: "780", t: Date.now() - 3600e3 } });   // la marca guardada decía v780
        S.upd.actual = k.actual; S.upd.lista = null; S.upd.cocina = [];
        const e = S.estadoUpdate(); casa(e.linea && e.linea.texto, /^✔ Actualizada a v809$/, "el servidor: la de HEAD");
        const b = pagina()(e.linea, e); casa(b.innerHTML, /Actualizada a v809/, "la página pinta la v809"); igual(/v780/.test(b.innerHTML), false, "y no la v780");
        S.upd.actual = null; casa(S.estadoUpdate().linea.texto, /Actualizada a v780/, "(sin saber HEAD todavía: la de la marca)");
      } finally { Object.assign(S.upd, antes); }
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
