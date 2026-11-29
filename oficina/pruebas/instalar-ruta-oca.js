// instalar-ruta-oca.js - instalar.ps1 avisaba «falta el clon de oca-salesforce» si no estaba en
// Documents\Oca Global Repository\oca-salesforce, aunque el clon estuviera en otra ruta. Ahora mira la ruta configurada
// (OFICINA_REPO / CANAL_REPO, entorno o canal-slack.env), la de siempre y el repo del que cuelgan los worktrees; avisa solo si no hay ninguna.
"use strict";
const fs = require("fs"), path = require("path");
const REPO = path.join(__dirname, "..", "..");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("instalar.ps1: aviso de la ruta de oca-salesforce");
  await prueba("instalar.ps1 busca el clon en la ruta configurada, la de siempre y la del worktree; solo avisa si no existe ninguna", () => {
    const ps = fs.readFileSync(path.join(REPO, "instalar.ps1"), "utf8");
    const cod = ps.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join("\n");
    casa(cod, /\$env:OFICINA_REPO/, "mira OFICINA_REPO");
    casa(cod, /\$env:CANAL_REPO/, "mira CANAL_REPO");
    casa(cod, /OFICINA_REPO\|CANAL_REPO/, "mira las claves de canal-slack.env");
    casa(cod, /git-common-dir/, "deduce el repo desde los worktrees");
    casa(cod, /Where-Object \{ \$_ -and \(Test-Path \$_\) \}/, "se queda con el primer candidato que existe");
    // el aviso depende del resultado de la búsqueda, no de la ruta fija
    igual(/Test-Path \$repo\)\)\s*\{\s*\$falta/.test(cod) && !/\$candRepo/.test(cod), false, "aviso atado solo a la ruta fija");
    igual(/\$repo = Join-Path \$env:USERPROFILE 'Documents/.test(cod), false, "$repo ya no es la ruta fija");
    casa(cod, /if \(-not \$repo\) \{ \$falta \+=/, "avisa solo si no hay ninguno");
  });
};
