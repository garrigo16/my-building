// lectura-entrega.js - v618 (24/11, dos casos reales el mismo día: «usuario congelado en PROD» y «MuleSoft CH2»). Coo encargó a
// Claude una lectura (en PROD y en QA); Claude, despertado por una IA, no podía escribir en Slack: dejó la lectura en el canal git y
// acabó en NADA. Como el encargo decía «OK» («sin OK de escritura», «cambio que necesitará tu OK»), atender-slack.sh pegó en el hilo
// «⚠️ No he hecho el cambio: he trabajado sin permiso de escritura… ¿Das el OK aquí?» y el hilo no recibió nada más.
//  2. Una lectura no pide OK de escritura (y la guardia de escritura no cambia).
//  3. La lectura se entrega en el hilo en el mismo turno (responder-slack.sh, la vía de siempre); si acaba sin entregarla, se dice.
// atender-slack.sh de verdad, copiado a una carpeta temporal, con Claude y responder-slack.sh falsos. Todo inventado; nada sale a Slack.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("child_process");
const HERR = path.join(__dirname, "..", "..", "herramientas");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v618: un encargo de solo lectura no pide OK de escritura y se entrega en el hilo");
  const montar = () => {
    const D = fs.mkdtempSync(path.join(os.tmpdir(), "lect-ent-")), H = path.join(D, "herr"), HOME = path.join(D, "home");
    for (const d of [H, path.join(HOME, ".canal-logs"), path.join(HOME, ".config"), path.join(D, "repo")]) fs.mkdirSync(d, { recursive: true });
    for (const f of ["atender-slack.sh", "formato-para-humano.txt", "regla-ok.js", "guardia-sf.js", "solo-lectura.js", "conjunta.js", "coordinador.js"]) if (fs.existsSync(path.join(HERR, f))) fs.copyFileSync(path.join(HERR, f), path.join(H, f));
    fs.writeFileSync(path.join(H, "responder-slack.sh"), '#!/usr/bin/env bash\n[ "$1" = "--reaccion" ] && exit 0\ncat "$3" >> "$HOME/slack.txt"\nprintf "\\n" >> "$HOME/slack.txt"\n');
    fs.writeFileSync(path.join(H, "freno.sh"), "#!/usr/bin/env bash\nexit 0\n");
    // (publicar-canal.sh falso: apunta el bloque y la nota que le llegan)
    fs.writeFileSync(path.join(H, "publicar-canal.sh"), '#!/usr/bin/env bash\n{ echo "CANAL $1"; cat "$2"; echo "NOTA:"; cat "${NOTA:-/dev/null}"; } >> "$HOME/canal.txt"\necho "PUBLICADO abc en canal/x"\n');
    fs.writeFileSync(path.join(HOME, ".config", "canal-slack.env"), "SLACK_HUMANO_ID=UHUMANOFALSO\n");
    const cli = path.join(D, "claude-falso.sh");
    fs.writeFileSync(cli, '#!/usr/bin/env bash\ncat > "$HOME/prompt.txt"\nprintf "%s\\n" "$@" > "$HOME/args.txt"\nif [ -n "${FALSO_SF:-}" ]; then sf $FALSO_SF > /dev/null 2>&1; fi\nif [ -n "${FALSO_PUBLICA:-}" ]; then echo "principal abc1234" >> "$CANAL_PUB_MARCA"; fi\nprintf "%s" "${FALSO_RESP:-NADA}" > "$HOME/.canal-logs/slack-respuesta-$FALSO_TS.txt"\n');
    return { D, H, HOME, cli };
  };
  const lanza = (k, datos, resp = "NADA", sf = "", publica = "") => {
    const ts = "1794950001.000200", j = path.join(k.D, "m.json");
    for (const f of ["slack.txt", "args.txt", "prompt.txt", "canal.txt"]) fs.rmSync(path.join(k.HOME, f), { force: true });
    fs.rmSync(path.join(k.HOME, ".canal-logs", `slack-respuesta-${ts}.txt`), { force: true });
    fs.rmSync(path.join(k.HOME, ".canal-logs", "sesiones-slack"), { recursive: true, force: true });
    fs.rmSync(path.join(k.HOME, ".canal-logs", "sesiones-slack.log"), { force: true });
    fs.writeFileSync(j, JSON.stringify({ channel: "C0PRUEBA", ts, thread_ts: "1794950000.000100", quien: "Coo", autor_id: "UCOOFALSO", ...datos }));
    spawnSync("bash", [path.join(k.H, "atender-slack.sh"), j], { windowsHide: true, encoding: "utf8", timeout: 60e3,
      env: { ...process.env, HOME: k.HOME, CLAUDE_CLI: k.cli, CANAL_REPO: path.join(k.D, "repo"), FALSO_RESP: resp, FALSO_TS: ts, FALSO_SF: sf, FALSO_PUBLICA: publica, CLAUDES_A_LA_VEZ: "4" } });
    const lee = (f) => { try { return fs.readFileSync(path.join(k.HOME, f), "utf8"); } catch (e) { return ""; } };
    return { esc: /escritura=1/.test(lee(".canal-logs/sesiones-slack.log")), args: lee("args.txt"), slack: lee("slack.txt"), prompt: lee("prompt.txt"), canal: lee("canal.txt"), ses: lee(".canal-logs/sesiones-slack.log") };
  };
  const conMontaje = async (fn) => { const k = montar(); try { await fn(k); } finally { try { fs.rmSync(k.D, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) {} } };

  // los dos encargos, inventados con la forma de los reales
  const CONGELADO = "@Claude SOLO LECTURA, lo pide Humano: consulta en PROD quién es el usuario congelado y por qué. Sin OK de escritura: no cambies nada.";
  const MULE = "Las colas ya no son el problema: Claude y Cursor comprueban ahora el diagnóstico de Ana Inventada y te llega una sola pregunta.\n"
    + "1. Pepe Inventado (09:57): todo integra salvo los pedidos, que siguen en pending.\n"
    + "2. Ana Inventada: el lote se atasca en 45 registros antiguos; propone subir el tamaño del lote a ~300 en QA, cambio que necesitará tu OK.\n"
    + "[lo hace: Claude — verificar en QA, en solo lectura, el atasco del lote y los pedidos en pending; Cursor lo cruza en el repo]";

  const casos = [["usuario congelado (PROD)", CONGELADO], ["MuleSoft (QA)", MULE]];
  for (const [n, texto] of casos) {
    await prueba(`v618 (2 y 3) ${n}: sin «No he hecho el cambio… ¿Das el OK?», y Claude puede entregar la lectura en el hilo`, () => conMontaje(async (k) => {
      const r = lanza(k, { text: texto }, "Resultado inventado de la lectura, en tres líneas. Nada cambiado.");
      igual(r.esc, false, "sin escritura");
      igual(r.args.includes("PowerShell(sf project deploy*)"), true, "las escrituras en orgs, bloqueadas como siempre");
      igual(/No he hecho el cambio|sin permiso de escritura|Das el OK/.test(r.slack), false, "no pide OK");
      igual(r.args.includes("Bash(*responder-slack.sh*)"), false, "puede contestar en el hilo");
      igual([r.args.includes("Bash(*chat.postMessage*)"), r.args.includes("PowerShell(*slack.com*)")], [true, true], "el resto de Slack, cerrado");
      casa(r.prompt, /encargo de SOLO LECTURA[^\n]*ENTREGA el resultado en este hilo en el mismo turno/, "se le dice que lo entregue aquí");
      const nada = lanza(k, { text: texto });
      igual(/No he hecho el cambio|Das el OK/.test(nada.slack), false, "acabando en NADA tampoco pide OK");
      casa(nada.slack, /He terminado la lectura sin dejar el resultado en este hilo/, "y dice que no ha llegado (no se queda callado)");
    }));
  }
  // v643 (reprueba real 4, 26/11 14:49, hilo 1795700942.900005): Humano pidió UNA respuesta conjunta; Coo encargó la lectura a Claude,
  // Claude se la pasó a Coo por el canal git y acabó en NADA (lo que le manda conjunta.js), y el aviso de v618 soltó en el hilo
  // «⚠️ He terminado la lectura sin dejar el resultado en este hilo»: un bloque de más. Con la respuesta conjunta en marcha, ese aviso no sale.
  await prueba("v643 (7): con una respuesta conjunta en marcha, la lectura que Coo encarga a Claude y acaba en NADA no deja «⚠️ He terminado la lectura…» en el hilo", () => conMontaje(async (k) => {
    require(path.join(HERR, "conjunta.js")).marca("1794950000.000100", "Claude,Cursor", "15:09", { home: k.HOME, ahora: (global.FechaReal || Date).now() });   // el reloj de correr.js va fijo
    const r = lanza(k, { text: "Recibido. Claude cuenta las Account en QA en solo lectura. [lo hace: Claude — contar Account en QA en solo lectura]" });
    casa(r.prompt, /respuesta conjunta que da Coo \(hacia las 15:09\)/, "se le dice que se lo pase a Coo");
    igual(r.slack, "", "nada en el hilo");
    fs.rmSync(path.join(k.HOME, ".canal-logs", "conjunta.json"), { force: true });
    casa(lanza(k, { text: "Recibido. Claude cuenta las Account en QA en solo lectura. [lo hace: Claude — contar Account en QA en solo lectura]" }).slack,
      /He terminado la lectura sin dejar el resultado en este hilo/, "sin respuesta conjunta, el aviso de v618 sigue");
  }));
  // v643 (reprueba real 5, 26/11 15:09, hilo 1795702137.900006): Humano escribió a Coo, Claude y Cursor; Claude tenía la regla de UNA
  // SOLA RESPUESTA (la da Coo) pero contestó él en el hilo con responder-slack.sh. La regla sola no basta: con REGLA_UNA, Slack cerrado.
  await prueba("v643 (8): Humano escribe a Coo, Claude y Cursor a la vez: Claude no puede escribir en Slack (la respuesta única la da Coo)", () => conMontaje(async (k) => {
    const r = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: "@Coo @Claude @Cursor miradlo: ¿cuántas cuentas (Account) hay en QA? Solo lectura, sin tocar nada." });
    casa(r.prompt, /UNA SOLA RESPUESTA/, "lleva la regla de la respuesta única");
    igual(["Bash(*responder-slack.sh*)", "PowerShell(*responder-slack.sh*)", "Bash(*chat.postMessage*)", "PowerShell(*slack.com*)"].map((x) => r.args.includes(x)), [true, true, true, true], "Slack cerrado para Claude");
    igual(r.slack, "", "nada en el hilo");
    const solo = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: "@Claude miradlo: ¿cuántas cuentas (Account) hay en QA? Solo lectura." }, "Resultado inventado.");
    igual(solo.args.includes("Bash(*responder-slack.sh*)"), false, "a Claude solo, sí puede contestar");
  }));
  // v643 (reprueba real 6, 26/11 15:27, hilo 1795703207.900007): con la respuesta única de Coo, Claude dejó su parte (13.442) solo en su
  // fichero de respuesta, no en el canal git (a Coo no le llegó), y en su log pidió un OK para responder-slack.sh: el punto 8 le seguía
  // diciendo «CONTESTA SIEMPRE en Slack». Ahora: la regla manda sobre el punto 8, sin pedir OK, y si no publica, lo publica el script.
  await prueba("v643 (9): con la respuesta única de Coo, Claude publica su parte en el canal git para Coo, nada en Slack y sin pedir OK", () => conMontaje(async (k) => {
    const PIDE = "@Coo @Claude @Cursor miradlo: ¿cuántas cuentas (Account) hay en QA? Solo lectura, sin tocar nada.";
    const r = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: PIDE }, "*En QA hay 13.442 cuentas (Account).*\n1. Consulta: SELECT COUNT() FROM Account en QA, solo lectura, 15:27 (Madrid).\n[hecho]");
    igual(/CONTESTA SIEMPRE en Slack/.test(r.prompt), false, "el punto 8 ya no le manda contestar en Slack");
    casa(r.prompt, /8\. NO contestes en Slack en este turno[^\n]*no pidas OK/, "el punto 8 dice lo contrario y que no pida OK");
    casa(r.prompt, /cerrado A PROPÓSITO[^\n]*NO pidas ningún OK ni permiso para responder-slack\.sh[^\n]*PUBLÍCALA en el canal git para Coo/, "la regla de la respuesta única");
    igual(r.slack, "", "nada en el hilo");
    casa(r.canal, /^CANAL principal\n<!-- para: Coo \|[^\n]*\| estado: hecho -->\n### Claude ·[^\n]*Parte de Claude para la respuesta única de Coo[\s\S]*13\.442 cuentas[\s\S]*NOTA:\npara: Coo\nCoinciden: [^\n]*\nNo coinciden: nada\nTu OK: no hace falta\nTercera lectura: no\n$/, "lo que dejó en el fichero va a Coo por el canal git");
    const p = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: PIDE }, "*En QA hay 13.442 cuentas (Account).*", "", "1");
    igual([p.canal, p.slack], ["", ""], "si Claude ya lo publicó él, no sale otra vez (ni a Slack)");
    casa(p.ses, /respuesta única: Claude ya publicó para Coo \(principal abc1234/, "y queda apuntado");
    const n = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: PIDE });
    igual([n.canal, n.slack], ["", ""], "con NADA, nada");
    const solo = lanza(k, { quien: "Humano", autor_id: "UHUMANOFALSO", text: "@Claude miradlo: ¿cuántas cuentas (Account) hay en QA? Solo lectura." }, "Resultado inventado.");
    casa(solo.prompt, /8\. CONTESTA SIEMPRE en Slack/, "a Claude solo, el punto 8 de siempre");
    igual(solo.canal, "", "y nada al canal por su cuenta");
  }));
  await prueba("v618 (2): la regla: lecturas sí; con un cambio, no", () => {
    const L = require(path.join(HERR, "solo-lectura.js"));
    igual([CONGELADO, MULE, "@Claude investiga quién es el usuario bloqueado y si está activo", "@Claude consulta en PROD el historial de accesos, sin escribir nada"].map(L.soloLectura), [true, true, true, true], "lecturas");
    igual(["@Claude con el OK de Humano, cámbialo en QA", "@Claude lee el log y descongélalo en PROD", "@Claude mira el log y despliégalo en QA", "@Claude revisa y dale permisos en PROD", "ok", "ok en QA", "claude, esto va para Cursor"].map(L.soloLectura),
      [false, false, false, false, false, false, false], "con cambio, o sin lectura");
  });
  await prueba("v618 (2): la guardia no se debilita: un cambio que encarga Coo sigue sin escritura, sin Slack y con su aviso", () => conMontaje(async (k) => {
    // v624: Claude intenta de verdad descongelarla (la guardia de sf lo corta): eso, y no la palabra «OK», es lo que pide el aviso
    const r = lanza(k, { text: "@Claude con el OK de Humano, descongela a la usuaria en PROD" }, "NADA", "data update record --sobject User --record-id 005X --values IsFrozen=false --target-org PRODORG");
    igual([r.esc, r.args.includes("Bash(*responder-slack.sh*)")], [false, true], "sin escritura y sin Slack");
    casa(r.slack, /sin permiso de escritura/, "lo dice en el hilo, como antes");
    const j = lanza(k, { text: "ok, solo lectura: consulta en PROD quién es", quien: "Humano", autor_id: "UHUMANOFALSO" }, "hecho");
    igual(/No he hecho el cambio/.test(j.slack), false, "una lectura de Humano tampoco pide OK");
  }));
};
