// freno-cerrojo.js - rc98: con el cerrojo de freno.sh cogido y sin soltar, el freno esperaba 300 vueltas de sleep 0.2
// (más de 60 s en Git Bash cargado) y quien lanza lanzar-claude.sh con un tope de 60 s lo mataba → rc 98.
// Aquí: freno.sh REAL con una carpeta de usuario temporal; tope fijo de 60 s.
"use strict";
// Ojo: el reloj de las pruebas (Date.now) puede estar fijo; el tiempo se mide con hrtime. Y la edad del cerrojo, contra la hora real del sistema.
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

const corre = (HOME, alCabo) => new Promise((res) => {
  const t0 = process.hrtime.bigint(); let err = "";
  const c = spawn("bash", [path.join(HERR, "freno.sh"), "claude", "h1"], { env: { ...process.env, HOME }, windowsHide: true });
  c.stderr.on("data", (d) => { err += d; });
  const k = setTimeout(() => { try { c.kill("SIGKILL"); } catch (e) {} }, 180e3);
  if (alCabo) setTimeout(alCabo, 1500);
  c.on("exit", (code) => { clearTimeout(k); res({ code, ms: Number((process.hrtime.bigint() - t0) / 1000000n), err }); });
});

module.exports = async ({ prueba, igual }) => {
  console.log("rc98: freno.sh con el cerrojo cogido no pasa del tope del guardián");
  const TOPE = 60e3;
  await prueba("rc98: cerrojo nuevo que nadie suelta → el freno deja pasar bien antes del tope de lanzar-claude.sh; uno que se hace viejo mientras espera, se quita", async () => {
    const H1 = fs.mkdtempSync(path.join(os.tmpdir(), "freno-c1-")), H2 = fs.mkdtempSync(path.join(os.tmpdir(), "freno-c2-"));
    const C1 = path.join(H1, ".canal-lanzamientos.log.cerrojo"), C2 = path.join(H2, ".canal-lanzamientos.log.cerrojo");
    try {
      fs.mkdirSync(C1); fs.mkdirSync(C2);
      const [a, b] = await Promise.all([
        corre(H1),
        // a los 1,5 s, el cerrojo de H2 pasa a tener 5 min (un freno que murió con él puesto mientras este esperaba)
        corre(H2, () => { const t = fs.statSync(C1).mtimeMs / 1000 - 300; try { fs.utimesSync(C2, t, t); } catch (e) {} }),
      ]);
      igual(a.code, 0, "con el cerrojo ocupado, deja pasar (0)");
      igual(a.ms + 20e3 < TOPE, true, `acaba con margen (20 s, lo que tarda el resto de lanzar-claude.sh) antes del tope: ${a.ms} ms vs tope ${TOPE} ms`);
      igual(a.ms < 45e3, true, `espera unos 30 s por reloj, no 300 vueltas: ${a.ms} ms`);
      igual(b.code, 0, "el del cerrojo que se hizo viejo, pasa");
      igual(b.ms < 15e3, true, `y sin agotar la espera: lo ve viejo dentro del bucle y lo quita (${b.ms} ms)`);
      igual(/sin cerrojo/.test(b.err), false, "coge el cerrojo de verdad (no «sin cerrojo»)");
      igual(fs.existsSync(C2), false, "y lo suelta al acabar");
    } finally { for (const h of [H1, H2]) fs.rmSync(h, { recursive: true, force: true }); }
  });
};
