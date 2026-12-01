// cursor-dos-cuentas.js - v768: salía «no disponible» con la Team agotada aunque la personal funciona.
// herramientas/cursor-apagado = «Team agotada → usa la personal». Cursor solo NO está disponible con las DOS cuentas agotadas:
// cursor-apagado + (sin clave personal | herramientas/cursor-personal-apagado). Claves y marcas de mentira, HOME falso, sin ventanas.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const S = require("../server.js");
module.exports = async ({ prueba, igual }) => {
  console.log("v768: Cursor con dos cuentas (Team agotada → personal)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "cursor-dos-")), H = path.join(T, "h"), home = path.join(T, "home");
  const sl = (p) => p.split(String.fromCharCode(92)).join("/");
  fs.mkdirSync(H); fs.mkdirSync(path.join(home, ".config"), { recursive: true });
  fs.copyFileSync(path.join(HERR, "cursor-cuenta.sh"), path.join(H, "cursor-cuenta.sh"));
  const cf = path.join(home, ".config", "canal-slack.env"), team = path.join(H, "cursor-apagado"), pers = path.join(H, "cursor-personal-apagado");
  const env = { ...process.env, HOME: home, USERPROFILE: home, CANAL_PRUEBAS: "1", CURSOR_APAGADO_PRUEBA: "1" };
  delete env.CURSOR_API_KEY_PERSONAL;
  // 0 = se desvía a Claude (Cursor no disponible); 1 = Cursor trabaja
  const desviado = () => cp.spawnSync(process.env.CANAL_BASH || "bash", ["-c", '. "$1/cursor-cuenta.sh"; cursor_desviado "$1"', "x", sl(H)], { windowsHide: true, env, encoding: "utf8", timeout: 30000 }).status;
  const pon = (f, si) => (si ? fs.writeFileSync(f, "x\n") : fs.rmSync(f, { force: true }));
  try {
    await prueba("v768: cursor-cuenta.sh: Team agotada + clave personal → NO se desvía; con la personal agotada o sin clave → se desvía", () => {
      fs.writeFileSync(cf, "CURSOR_API_KEY=team-de-mentira\nCURSOR_API_KEY_PERSONAL=personal-de-mentira\n");
      pon(team, false); pon(pers, false); igual(desviado(), 1, "sin marcas: Team");
      pon(team, true); igual(desviado(), 1, "Team agotada: va con la personal");
      pon(pers, true); igual(desviado(), 0, "las dos agotadas: a Claude");
      pon(pers, false); fs.writeFileSync(cf, "CURSOR_API_KEY=team-de-mentira\n"); igual(desviado(), 0, "Team agotada y sin clave personal: a Claude");
    });
    await prueba("v768: la oficina: cursorApagado solo con las DOS cuentas agotadas; Team agotada sola = personal", () => {
      const e0 = process.env.OFICINA_CURSOR_APAGADO, p0 = process.env.OFICINA_CURSOR_PERSONAL_APAGADO;
      process.env.OFICINA_CURSOR_APAGADO = team; process.env.OFICINA_CURSOR_PERSONAL_APAGADO = pers;
      try {
        const conP = { CURSOR_API_KEY_PERSONAL: "personal-de-mentira" }, sinP = {};
        pon(team, false); pon(pers, false);
        igual([S.cursorApagado(conP), S.cursorTeamAgotada()], [false, false], "sin marcas");
        pon(team, true);
        igual([S.cursorApagado(conP), S.cursorTeamAgotada(), S.cursorPersonalAgotada(conP)], [false, true, false], "Team agotada con personal: disponible");
        igual(S.cursorApagado(sinP), true, "Team agotada sin clave personal: no disponible");
        pon(pers, true);
        igual([S.cursorApagado(conP), S.cursorPersonalAgotada(conP)], [true, true], "las dos agotadas: no disponible");
      } finally {
        if (e0 === undefined) delete process.env.OFICINA_CURSOR_APAGADO; else process.env.OFICINA_CURSOR_APAGADO = e0;
        if (p0 === undefined) delete process.env.OFICINA_CURSOR_PERSONAL_APAGADO; else process.env.OFICINA_CURSOR_PERSONAL_APAGADO = p0;
      }
    });
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
};
