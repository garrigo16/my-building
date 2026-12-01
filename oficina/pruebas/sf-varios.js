// sf-varios.js - rc-lento B (medición 24-26/11: sf 86 llamadas, 777 s, 30 % de herramientas; foreach QA,UAT,PRODOCA en serie 20-25 s).
// sf falso que duerme 1 s y escribe su org: la misma lectura en 3 orgs tarda <2 s (en serie ≥3 s) y la salida es idéntica a la de en serie.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("sf-varios.js (misma lectura en varios orgs, en paralelo)");
  const HELPER = path.join(__dirname, "..", "..", "herramientas", "sf-varios.js");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sf-varios-")), falso = path.join(d, "sf-falso.js");
  fs.writeFileSync(falso, `const a=process.argv.slice(2),o=a[a.indexOf("--target-org")+1];setTimeout(()=>{console.log("org="+o+" args="+a.slice(0,-2).join("|"));process.exit(o==="UAT"&&process.env.FALLA_UAT?3:0)},1000);`);
  const corre = (args, extra) => {
    const t0 = process.hrtime.bigint();
    const r = spawnSync(process.execPath, [HELPER, ...args], { windowsHide: true, encoding: "utf8", env: { ...process.env, SF_BIN: JSON.stringify([process.execPath, falso]), ...extra } });
    return { ...r, ms: Number((process.hrtime.bigint() - t0) / 1000000n) };
  };
  try {
    await prueba("rc-lento B: la misma lectura en QA, UAT y PRODOCA va en paralelo (<2 s con un sf de 1 s) y sale igual que en serie", () => {
      igual(fs.existsSync(HELPER), true, "existe herramientas/sf-varios.js");
      const q = ["data", "query", "-q", "SELECT Id FROM User WHERE Name LIKE 'a&b%' LIMIT 1"];
      const par = corre(q), ser = corre(["--serie", ...q]);
      igual(par.status, 0, "paralelo sale 0 (" + (par.stderr || "").trim().slice(0, 160) + ")");
      igual(par.stdout, ser.stdout, "misma salida que en serie");
      casa(par.stdout, /^=== QA \(exit 0\) ===\norg=QA args=data\|query\|-q\|SELECT Id FROM User WHERE Name LIKE 'a&b%' LIMIT 1\n=== UAT \(exit 0\) ===\norg=UAT[^\n]*\n=== PRODOCA \(exit 0\) ===\norg=PRODOCA[^\n]*\n$/, "un bloque por org, en orden");
      igual([par.ms < 2000, ser.ms >= 3000], [true, true], `tiempos paralelo ${par.ms} ms / serie ${ser.ms} ms`);
    });
    await prueba("rc-lento B: sf-varios solo lee, no admite -o y devuelve 1 si un org falla", () => {
      const w = corre(["project", "deploy", "start", "-d", "force-app"]);
      igual(w.status, 2, "una escritura no se lanza"); casa(w.stderr, /solo lecturas/, "y dice por qué");
      igual(corre(["data", "query", "-q", "SELECT Id FROM User", "-o", "QA"]).status, 2, "con -o no");
      const f = corre(["--orgs", "PROD,UAT", "data", "query", "-q", "SELECT Id FROM User"], { FALLA_UAT: "1" });
      igual(f.status, 1, "un org falla → 1"); casa(f.stdout, /=== PRODOCA \(exit 0\) ===[\s\S]*=== UAT \(exit 3\) ===/, "PROD es PRODOCA y se ve qué org falló");
    });
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
};
