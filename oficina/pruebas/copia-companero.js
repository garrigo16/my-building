// copia-companero.js - v792 (#328 parte a, propuesta de la copia de un compañero): su copia de la oficina no debe necesitar la sandbox escrita a mano y el
// interruptor «Actualizaciones automáticas» no debe pisar su config.local.json.
//  1. Sin clave «sandbox», la sandbox propia sale sola de la org por defecto de sf de ESE usuario (si es una sandbox de verdad y no es
//     producción, QA ni UAT). Tres casos: la copia de un compañero (la encuentra), la de Humano y la de Persona2 (todo como antes: ninguna).
//  2. El interruptor solo cambia «actualizar»: el resto del fichero, igual (orden, valores y hasta el formato).
//  3. Con un config.local.json ilegible, el interruptor no escribe: avisa corto y el fichero queda igual byte a byte.
// Todo con carpetas temporales: ni el sf real ni el ~/.sf de este equipo se tocan.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");
const U = require("../update.js");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v792: copia de un compañero (sandbox sola, interruptor sin pisar la config)");
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "copia-companero-"));
  const escribe = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof x === "string" ? x : JSON.stringify(x, null, 2)); return f; };
  // un equipo: su config.local.json y su carpeta personal con lo que deja sf (config, alias y la sesión de cada usuario)
  const equipo = (nombre, { cfg, sf, sfdx, alias, sesiones = {} }) => {
    const d = path.join(T, nombre), home = path.join(d, "home");
    fs.mkdirSync(home, { recursive: true });
    if (sf) escribe(path.join(home, ".sf", "config.json"), sf);
    if (sfdx) escribe(path.join(home, ".sfdx", "sfdx-config.json"), sfdx);
    if (alias) escribe(path.join(home, ".sfdx", "alias.json"), { orgs: alias });
    for (const [u, s] of Object.entries(sesiones)) escribe(path.join(home, ".sfdx", u + ".json"), { username: u, accessToken: "x", ...s });
    return { config: cfg === undefined ? "ninguno" : escribe(path.join(d, "config.local.json"), cfg), home };
  };
  const envDe = (e) => ({ ...process.env, EDIFICIO_CONFIG: e.config, OFICINA_SF_HOME: e.home, HOME: e.home, USERPROFILE: e.home });
  const nombre = (e) => { const r = spawnSync(process.execPath, [path.join(HERR, "sandbox-dev.js"), "--nombre"], { windowsHide: true, env: envDe(e), encoding: "utf8" }); return r.stdout; };
  const alcance = (e, t) => { const r = spawnSync(process.execPath, ["-e", `process.stdout.write(JSON.stringify(require(${JSON.stringify(path.join(HERR, "regla-ok.js"))}).alcanceDe(${JSON.stringify(t)})))`], { windowsHide: true, env: envDe(e), encoding: "utf8", cwd: HERR }); try { return JSON.parse(r.stdout); } catch (x) { return "ERROR " + r.stderr; } };

  // usuarios de mentira: el de producción y sus sandboxes (como los guarda sf: «usuario@dominio.sandbox»)
  const M = "dev1@empresa.test", J = "dev2@empresa.test", D = "dev3@empresa.test";
  const COMPA = equipo("compa", {
    cfg: { nombre: "Persona1", slack: { humanoId: "U000PRUEBA1" }, actualizar: "manual" },
    sf: { "target-org": "COMPDEV" },
    alias: { COMPDEV: M + ".compdev", PROD: M, QA: M + ".qa", UAT: M + ".uat" },
    sesiones: { [M + ".compdev"]: { isSandbox: true }, [M]: { isSandbox: false }, [M + ".qa"]: { isSandbox: true } } });
  // la de Humano, como está: config sin «sandbox», ~/.sf vacío y, en lo viejo de sfdx, ORGQA por defecto (= el mismo usuario que QA);
  // también tiene una sandbox propia con alias, pero NO es su org por defecto
  const HUMANO = equipo("humano", {
    cfg: { actualizar: "auto", horarioLaboral: { lunes: "08:30-18:00" }, slack: { humanoId: "U000PRUEBA2" } },
    sf: {}, sfdx: { defaultusername: "ORGQA", defaultdevhubusername: "" },
    alias: { ORGPROD: J, ORGQA: J + ".qa", UAT: J + ".uat", HumanoDev: J + ".humanodev", PROD: J, QA: J + ".qa" },
    sesiones: { [J]: { isSandbox: false }, [J + ".qa"]: { isSandbox: true }, [J + ".humanodev"]: { isSandbox: true }, [J + ".uat"]: { isSandbox: true } } });
  const OTRA = equipo("otra", { cfg: { nombre: "Persona2", slack: { humanoId: "U000PRUEBA3" } } });   // sin sf configurado
  const OTRA_PROD = equipo("otra-prod", { cfg: { nombre: "Persona2" }, sf: { "target-org": "PROD" }, alias: { PROD: D }, sesiones: { [D]: { isSandbox: false } } });

  try {
    await prueba("v792 copia de un compañero: sin «sandbox» en config.local.json, la sandbox sale sola de su org por defecto de sf", () => {
      igual(nombre(COMPA), "COMPDEV", "sandbox-dev.js la encuentra");
      igual(alcance(COMPA, "ok, despliega en COMPDEV"), ["COMPDEV"], "regla-ok: el OK que la nombra vale");
      igual(alcance(COMPA, "ok en QA"), ["QA"], "regla-ok: QA sigue igual");
      // lo que diga config.local.json manda: otra sandbox, o «"sandbox": ""» para no tener ninguna
      igual(nombre({ ...COMPA, config: escribe(path.join(T, "compa", "otra.json"), { sandbox: "OTRADEV" }) }), "OTRADEV", "la clave manda");
      igual(nombre({ ...COMPA, config: escribe(path.join(T, "compa", "vacia.json"), { sandbox: "" }) }), "", "«sandbox»: \"\" = ninguna");
      // su org por defecto no es sandbox (sesión de producción) o es un usuario sin alias: nada
      const p = equipo("compa-prod", { cfg: {}, sf: { "target-org": "MIDEV" }, alias: { MIDEV: M + ".midev" }, sesiones: { [M + ".midev"]: { isSandbox: false } } });
      igual(nombre(p), "", "si sf no dice que es sandbox, nada");
    });

    await prueba("v792 copias de Humano y de Persona2: todo como antes (ninguna sandbox propia)", () => {
      igual(nombre(HUMANO), "", "Humano: su org por defecto (ORGQA) es QA");
      igual(alcance(HUMANO, "ok, despliega en HumanoDev"), [], "Humano: HumanoDev no se abre sola");
      igual(alcance(HUMANO, "ok en ORGQA"), [], "Humano: ORGQA no pasa a ser sandbox");
      igual(nombre(OTRA), "", "Persona2 sin sf configurado");
      igual(nombre(OTRA_PROD), "", "Persona2 con producción por defecto");
      igual(alcance(OTRA_PROD, "ok en PROD"), ["PROD"], "Persona2: PROD sigue siendo producción");
      // sin config.local.json, nunca (lo de siempre)
      igual(nombre({ ...COMPA, config: "ninguno" }), "", "sin fichero de config, nada");
    });

    await prueba("v792 el interruptor solo cambia «actualizar»: orden, valores y formato del resto, iguales", () => {
      const f = path.join(T, "interruptor", "config.local.json");
      const obj = { nombre: "Persona1", slack: { humanoId: "U000PRUEBA1", claudeId: "U000PRUEBA4" }, actualizar: "manual",
        cocina: { ignora: ["canal/*", "x"], minutos: 30 }, horarioLaboral: { lunes: "08:30-18:00", sabado: "" }, feedback: { enviar: "auto" }, n: 1.5, si: true, nada: null };
      escribe(f, obj);
      const w = U.escribeInterruptor({ env: { EDIFICIO_CONFIG: f }, valor: "auto" });
      igual([w.ok, w.valor], [true, "auto"], "escribe");
      const x = JSON.parse(fs.readFileSync(f, "utf8"));
      igual(Object.keys(x), Object.keys(obj), "mismo orden de claves");
      igual(x, { ...obj, actualizar: "auto" }, "mismos valores; solo cambia «actualizar»");
      // hecho a mano en Windows (BOM, 4 espacios y fin de línea \r\n): solo cambia el valor
      const g = path.join(T, "interruptor", "a-mano.json");
      const txt = "﻿{\r\n    \"nombre\": \"Persona1\",\r\n    \"actualizar\": \"manual\",\r\n    \"cocina\": {\"minutos\": 30, \"actualizar\": \"no-es-este\"},\r\n    \"sandbox\": \"COMPDEV\"\r\n}\r\n";
      fs.writeFileSync(g, txt);
      igual(U.escribeInterruptor({ env: { EDIFICIO_CONFIG: g }, valor: "auto" }).ok, true, "escribe (a mano)");
      igual(fs.readFileSync(g, "utf8"), txt.replace("\"actualizar\": \"manual\"", "\"actualizar\": \"auto\""), "el resto, letra a letra");
      // sin la clave: se añade al final y lo demás no se mueve
      const h = path.join(T, "interruptor", "sin-clave.json");
      escribe(h, { nombre: "Persona1", sandbox: "COMPDEV", slack: { humanoId: "U000PRUEBA1" } });
      igual(U.escribeInterruptor({ env: { EDIFICIO_CONFIG: h }, valor: "manual" }).ok, true, "escribe (sin clave)");
      const y = JSON.parse(fs.readFileSync(h, "utf8"));
      igual([Object.keys(y), y], [["nombre", "sandbox", "slack", "actualizar"], { nombre: "Persona1", sandbox: "COMPDEV", slack: { humanoId: "U000PRUEBA1" }, actualizar: "manual" }], "añadida al final");
      igual(U.leeConfig({ env: { EDIFICIO_CONFIG: h } }).interruptor, "manual", "se lee");
    });

    await prueba("v792 config.local.json ilegible: el interruptor no lo toca (byte a byte) y avisa corto y sin jerga", () => {
      const d = path.join(T, "roto", "repo"), of = path.join(d, "oficina"); fs.mkdirSync(of, { recursive: true });
      const f = path.join(d, "config.local.json");
      const roto = Buffer.from("﻿{\r\n  \"nombre\": \"Persona1\",\r\n  \"sandbox\": \"COMPDEV\",\r\n  \"slack\": { \"humanoId\": \"U000PRUEBA1\" \r\n  \"actualizar\": \"manual\"\r\n", "utf8");
      fs.writeFileSync(f, roto);
      for (const [q, opc] of [["por EDIFICIO_CONFIG", { env: { EDIFICIO_CONFIG: f } }], ["el de la raíz del repo", { dir: of, env: {} }]]) {
        const w = U.escribeInterruptor({ ...opc, valor: "auto" });
        igual(w.ok, false, `${q}: no escribe`);
        igual(Buffer.compare(fs.readFileSync(f), roto), 0, `${q}: el fichero, igual byte a byte`);
        igual(fs.existsSync(f + ".tmp"), false, `${q}: sin restos`);
        casa(w.error || "", /config\.local\.json/, `${q}: dice qué fichero`);
        igual(/JSON|parse|Unexpected|token|position|escribeInterruptor|\bSyntaxError\b/i.test((w.error || "").replace(/config\.local\.json/g, "")), false, `${q}: sin jerga («${w.error}»)`);
        igual((w.error || "").length <= 140, true, `${q}: corto`);
      }
      // JSON válido pero que no es un objeto de ajustes (una lista): tampoco se pisa
      const l = path.join(T, "roto", "lista.json"); fs.writeFileSync(l, "[1, 2]\n");
      igual(U.escribeInterruptor({ env: { EDIFICIO_CONFIG: l }, valor: "auto" }).ok, false, "lista: no escribe");
      igual(fs.readFileSync(l, "utf8"), "[1, 2]\n", "lista: igual");
      // sin fichero, se crea con la clave (como antes)
      const n = path.join(T, "roto", "nuevo", "config.local.json"); fs.mkdirSync(path.dirname(n), { recursive: true });
      igual(U.escribeInterruptor({ env: { EDIFICIO_CONFIG: n }, valor: "manual" }).ok, true, "sin fichero: lo crea");
      igual(JSON.parse(fs.readFileSync(n, "utf8")), { actualizar: "manual" }, "con la clave");
    });
  } finally { fs.rmSync(T, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
};
