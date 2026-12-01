// interruptor-actualizar.js - v780b (#309): interruptor «Actualizaciones automáticas» junto a «Actualizar ahora». Encendido, la
// versión preparada por sube.sh se aplica sola (actualizar-ahora.sh) si no hay una IA a mitad de turno ni otra subida viva; apagado,
// solo con el clic. Sin procesos reales: la lista de IAs y el lanzamiento van inyectados; la config, en una carpeta temporal.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../server.js"), U = require("../update.js");
const LIBRE = { ok: true, n: 0, dudosas: 0, pids: [] }, VIVA = { ok: true, n: 1, dudosas: 0, pids: [4242] };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v780b: interruptor «Actualizaciones automáticas»");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "v780b-")), marca = path.join(d, "version-preparada.json");
  fs.writeFileSync(marca, JSON.stringify({ version: "780" }));
  const G = S.ganchosEstreno, listaAntes = G.listaIAs, cfgAntes = S.upd.cfg, memAntes = S.upd.mem;
  const pasa = async (cfg, ias) => { const lanzados = []; S.upd.cfg = { ...cfgAntes, ...cfg }; S.upd.mem = {}; delete S.upd.lanzado; delete S.upd.aplicada;
    G.listaIAs = async () => ias; const r = S.autoActualiza ? await S.autoActualiza({ marca, lanza: (m) => lanzados.push(m) }) : { aplica: "sin autoActualiza" }; return { r, lanzados }; };
  try {
    await prueba("v780b apagado + versión preparada → no se aplica (solo con el clic)", async () => {
      const { r, lanzados } = await pasa({ actualizar: "manual", interruptor: "manual", preparada: true }, LIBRE);
      igual([r.aplica, lanzados.length], [false, 0], "apagado no lanza nada");
    });
    await prueba("v780b encendido + IA a mitad de turno → espera (y otra subida viva, también)", async () => {
      let { r, lanzados } = await pasa({ actualizar: "manual", interruptor: "auto", preparada: true }, VIVA);
      igual([r.aplica, lanzados.length], [false, 0], "con IA no lanza"); casa(r.espera, /claude -p.*4242/, "dice la causa");
      ({ r, lanzados } = await pasa({ actualizar: "manual", interruptor: "auto", preparada: true }, { ...LIBRE, subidas: 1 }));
      igual([r.aplica, lanzados.length], [false, 0], "con sube.sh vivo no lanza");
      igual(S.cuentaIAs([{ ProcessId: 5, Name: "bash.exe", CommandLine: "bash herramientas/sube.sh v780" }]).subidas, 1, "cuenta sube.sh");
    });
    await prueba("v780b encendido + libre → lanza actualizar-ahora.sh y, al volver, «✔ Actualizada a v780»", async () => {
      const { r, lanzados } = await pasa({ actualizar: "manual", interruptor: "auto", preparada: true }, LIBRE);
      igual([r.aplica, r.version, lanzados.length], [true, "780", 1], "lanza una vez"); casa(lanzados[0], /automática/, "motivo");
      igual(S.upd.mem.autoAplicada && S.upd.mem.autoAplicada.version, "780", "se acuerda de la versión");
      const t = Date.now(); S.upd.cfg = { ...cfgAntes, preparada: false }; S.aplicadaAlArrancar(S.upd.mem, t);
      igual(S.estadoUpdate(t).linea && S.estadoUpdate(t).linea.texto, "✔ Actualizada a v780", "aviso");
      igual(S.upd.mem.autoAplicada, undefined, "una sola vez");
    });
    await prueba("v780b el interruptor escribe la config (sin tocar lo demás) y leeConfig lo lee aunque haya marca", async () => {
      const of = path.join(d, "repo", "oficina"); fs.mkdirSync(of, { recursive: true });
      const cfg = path.join(d, "repo", "config.local.json"); fs.writeFileSync(cfg, JSON.stringify({ actualizar: "auto", otro: 1 }));
      igual(U.escribeInterruptor && U.escribeInterruptor({ dir: of, env: {}, valor: "manual" }).ok, true, "escribe");
      igual(JSON.parse(fs.readFileSync(cfg, "utf8")), { actualizar: "manual", otro: 1 }, "fichero");
      igual(U.leeConfig({ dir: of, env: {} }).interruptor, "manual", "lee manual");
      U.escribeInterruptor({ dir: of, env: {}, valor: "auto" });
      fs.mkdirSync(path.join(d, "repo", ".evidencia")); fs.writeFileSync(path.join(d, "repo", ".evidencia", "version-preparada.json"), "{}");
      const c = U.leeConfig({ dir: of, env: {} }); igual([c.actualizar, c.interruptor, c.preparada], ["manual", "auto", true], "con marca");
      igual(U.escribeInterruptor({ dir: of, env: {}, valor: "x" }).ok, false, "valor raro");
      casa(fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8"), /que === "interruptor"[\s\S]{0,200}escribeInterruptor/, "la ruta POST");
    });
    await prueba("v780b la página pinta el interruptor junto a «Actualizar ahora» y lo envía con que:interruptor", async () => {
      const h = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
      casa(h, /data-up-auto[\s\S]{0,120}Actualizaciones automáticas/, "el interruptor"); casa(h, /u\.interruptor==="auto"\?" checked"/, "lee estado.update.interruptor");
      casa(h, /pideUpdate\("interruptor",\{valor:/, "el POST (el mismo envío que «Actualizar ahora»)");
    });
  } finally { G.listaIAs = listaAntes; S.upd.cfg = cfgAntes; S.upd.mem = memAntes; delete S.upd.lanzado; delete S.upd.aplicada; fs.rmSync(d, { recursive: true, force: true }); }
};
