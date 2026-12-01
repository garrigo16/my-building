// prod-seguridad.js - v618 (24/11, tema «Salesforce Security · usuario congelado en PROD»). Todo inventado (personas, ids, textos).
//  1. La tarjeta sacaba «¿Descongelo a <usuario> en PROD?» con «OK, adelante / No / Cámbialo…»: una acción de SEGURIDAD en PROD
//     no puede salir como botón de sí, ni en el servidor ni en la página (segunda barrera).
//  (2 y la entrega en el hilo del 3: pruebas/lectura-entrega.js, con atender-slack.sh de verdad)
//  3. Si llega una lectura terminada al canal git y no al hilo, la oficina la enseña como «pendiente de entregar», no como «queda tu
//     decisión» con un botón de sí.
//  4. «Te toca» solo con una petición concreta a Humano, dicha en una frase (teToca). Un tema retenido por una IA o por el jefe no le
//     toca, salvo que la retención diga expresamente que la decisión es suya.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("../server.js");
const { cargaPagina } = require("./dom-falso.js");

module.exports = async ({ prueba, igual, casa, distinto, C, T, setAhora }) => {
  console.log("v618: seguridad en PROD sin botón de sí, la lectura no pide OK y se entrega, y «Te toca» solo si es tuyo de verdad");
  const { m } = C;
  const L0 = (o) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], ...(o || {}) });
  const PREG = "¿Descongelo a Ana Inventada en PROD?";
  const raiz = (hm, tit) => m(hm, "Coo", `_Hilo: ${tit}_\nObjetivo: saber quién es el usuario congelado`);

  // ---------- 1. servidor ----------
  const hiloSeg = () => { const r = raiz("09:00:00", "Seguridad inventada · usuario congelado en PROD");
    return [r, m("09:05:00", "Humano", "@Coo mira quién es el usuario que ha congelado Salesforce en PROD"),
      m("09:30:00", "Claude", `Claude: es una usuaria de prueba, congelada por intentos fallidos. [te toca: ${PREG}] [lo hace: Claude — descongelarla tras tu OK]`)]; };
  const ver = (msgs, hm = "09:40", L, git = []) => { setAhora(T(hm)); const a = S.analizar([{ ts: msgs[0].ts, msgs }], L0(L), null, null, git); return { a, h: a.hilos[0] }; };

  await prueba("v618 (1): «¿Descongelo a X en PROD?» llega sin OK ni opciones: la pregunta, el aviso y teToca", () => {
    const { a, h } = ver(hiloSeg());
    igual(h.estado, "humano", "es tuya");
    igual([h.pideOk && h.pideOk.manual && h.pideOk.manual.tipo, h.pideOk.opciones, h.opciones], ["seguridad", [], []], "sin botones que respondan solos");
    casa(h.pideOk.manual.como, /Acción de seguridad en PROD: escríbelo tú/, "el aviso");
    casa(h.teToca, /Descongelo a Ana Inventada en PROD/, "qué se te pide, en una frase");
    const d = a.deTi.find((x) => x.hilo === h.ts); casa(d && d.teToca, /Descongelo/, "y en «Te toca»");
  });
  await prueba("v618 (1): la regla: seguridad en PROD sí; lo mismo en QA, o un despliegue en PROD, no", () => {
    igual(["¿Descongelo a Ana Inventada en PROD?", "¿Le reseteo la contraseña en producción?", "¿Desactivo al usuario de pruebas en PROD?", "¿Le asigno el permission set en PRODORG?",
      "¿Revoco los tokens de la integración en PROD?", "¿Amplío el rango de IP en PROD?", "¿Cierro sus sesiones en PROD?", "¿Le quito el MFA en PROD?"].map(S.seguridadProd), [true, true, true, true, true, true, true, true], "seguridad en PROD");
    igual(["¿Descongelo a Ana Inventada en QA?", "¿Despliego el piloto en PROD?", "¿Lo mando a Eva?", "¿Productos nuevos en el catálogo?"].map(S.seguridadProd), [false, false, false, false], "lo demás no");
    const { h } = ver([raiz("09:00:00", "Piloto inventado"), m("09:05:00", "Humano", "@Claude prepara el piloto"), m("09:30:00", "Claude", "Claude: listo. [te toca: ¿OK a desplegar el piloto en QA?]")]);
    igual([h.estado, !!(h.pideOk && h.pideOk.manual)], ["humano", false], "control: una escritura normal sigue siendo una decisión con su OK");
  });
  await prueba("v618 (1): una decisión del canal git con una opción de seguridad en PROD: esa opción, sin botón", () => {
    const tit = "Seguridad inventada B";
    const B = `<!-- para: JJ | id: COO-SEG-1 | accion: decision | estado: te toca: Humano — elige -->\n### Coo · 24/11 · [DECISIÓN][SEG-INV] ${tit} · hilo Slack ${m("09:00:00").ts}\n\n`
      + "DECISIÓN HUMANO: `D-SEG-1`\n- (a) descongelar a la usuaria en PROD\n- (b) dejarla congelada y avisar a su responsable\nVoto Coo: (b)";
    const git = [{ canal: "principal", todos: S.bloquesDeTexto(B, () => T("09:20")) }];
    const { h } = ver([raiz("09:00:00", tit), m("09:05:00", "Humano", "@Coo mira la usuaria congelada en PROD")], "09:40", {}, git);
    igual(!!h.ahora, true, "es una decisión del canal git (h.ahora)"); {
      igual(h.ahora.ops.filter((o) => o.seguridad).map((o) => o.l), ["a"], "la (a) marcada");
      igual([h.opciones.some((o) => /^\(a\)/.test(o)), h.opciones.some((o) => /^\(b\)/.test(o))], [false, true], "sin el botón de la (a); la (b), sí");
    }
    igual((h.opciones || []).some((o) => /descongelar/i.test(o)), false, "ninguna opción rápida que descongele");
  });

  // ---------- 1. página (segunda barrera) ----------
  const HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8"), SRV = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  await prueba("v618 (1): la página tiene la MISMA regla que el servidor", () => {
    // el entorno lleva el alias de la org de producción de config.local.json: el servidor lo arma con prodEntornoRe y la página
    // parte del de ejemplo (PRODORG) y lo cambia con el que trae /api/estado (ponOrgProd)
    const ent = (HTML.match(/^let SEG_PROD_ENTORNO=(\/.*\/[a-z]*);/m) || [])[1];
    igual(String(ent || "").toLowerCase(), String(require("../../herramientas/config.js").prodEntornoRe("PRODORG")).toLowerCase(), "SEG_PROD_ENTORNO de la página = prodEntornoRe del servidor con el alias de ejemplo");
    casa(SRV, /^const SEG_PROD_ENTORNO = require\(.*config\.js"\)\)\.prodEntornoRe\(CONF\.salesforce\.orgProd\);$/m);
    casa(HTML, /ponOrgProd\(/);
    for (const n of ["SEG_PROD_ACCION", "AVISO_SEG_PROD"]) {
      const s = (SRV.match(new RegExp(`^const ${n} = (.*);$`, "m")) || [])[1], p = (HTML.match(new RegExp(`^const ${n}=(.*);$`, "m")) || [])[1];
      igual(!!s && s === p, true, `${n} igual en server.js y en index.html`);
    }
  });
  await prueba("v618 (1): la página no pinta ningún sí para seguridad en PROD, aunque el servidor no lo marque", async () => {
    const { a } = ver(hiloSeg());
    const P = cargaPagina({ estado: { listo: true, t: T("09:40"), ...a, envio: { directo: true, k: "x" } } }); await P.reposa(); P.suelta();
    const f = P.ctx;
    const sinMarca = f.botonesOK({ pregunta: PREG, de: "Claude", opciones: [] });
    const conMarca = f.botonesOK(a.hilos[0].pideOk);
    for (const [n, html] of [["sin marca del servidor", sinMarca], ["con la marca", conMarca]]) {
      igual(/OK, adelante|OK, envíalo|Cámbialo|Adelante|Sí,/.test(html), false, n + ": ni OK ni Cámbialo");
      casa(html, />No</, n + ": queda el No"); casa(html, /Acción de seguridad en PROD/, n + ": y el aviso");
    }
    const dec = f.botonesDecision({ id: "COO-SEG-1", ops: [{ l: "A", t: "descongelar a la usuaria en PROD" }, { l: "B", t: "dejarla congelada" }], voto: "B" });
    igual([/\(A\)/.test(dec), /\(B\)/.test(dec), /Acción de seguridad en PROD/.test(dec)], [false, true, true], "decisión: sin A, con B y el aviso");
    const control = f.botonesOK({ pregunta: "¿OK a desplegar el piloto en QA?", de: "Claude", opciones: [] });
    casa(control, /OK, adelante/, "control: lo demás sigue con su OK");
  });

  // ---------- 3. la oficina: lectura en el canal git que no ha llegado al hilo ----------
  const tit3 = "Seguridad inventada C · usuario congelado en PROD";
  const hilo3 = (extra = []) => [raiz("09:00:00", tit3), m("09:05:00", "Humano", "@Coo mira quién es el usuario que ha congelado Salesforce en PROD"),
    m("09:10:00", "Coo", "@Claude SOLO LECTURA: consulta en PROD quién es y por qué. Sin OK de escritura."),
    m("09:41:00", "Claude", "⚠️ No he hecho el cambio: he trabajado sin permiso de escritura porque el mensaje es de Coo. ¿Das el OK aquí, diciendo en qué entorno?"), ...extra];
  const B3 = `<!-- para: Coo | id: CLAUDE-SEG-9 | accion: hecho | estado: te toca: ${PREG} -->\n### Claude · 24/11 · [SEG-INV] ${tit3} · hilo Slack ${m("09:00:00").ts}\n\nLectura PROD (sf data query, 24/11 09:40):\n1. Usuaria: Ana Inventada, perfil inventado, activa.\n2. Congelada por 5 intentos fallidos.`;
  const git3 = () => [{ canal: "principal", todos: S.bloquesDeTexto(B3, () => T("09:40")) }];
  await prueba("v618 (3): la lectura terminada en el canal git y no en el hilo: «pendiente de entregar», no «queda tu decisión»", () => {
    const { a, h } = ver(hilo3(), "09:50", {}, git3());
    distinto(h.estado, "humano", "no te toca");
    casa(h.motivo, /Claude dejó la lectura en el canal git \(09:40\) y no ha llegado a este hilo: pendiente de entregar/, "lo que pasa");
    igual([/queda tu decisión/.test(h.motivo), h.pideOk, (h.opciones || []).length], [false, null, 0], "sin decisión ni botones");
    igual(a.deTi.some((d) => d.hilo === h.ts), false, "fuera de «Te toca»");
    igual((h.despertar || []).length, 0, "y no se despierta sola a la IA en bucle");
    const lista = S.DUENOS.fijaDuenos(a, { ahora: T("09:50"), guardianActivo: true, despertados: {} });
    igual([lista.length, a.deTi.some((d) => d.hilo === h.ts), h.dueno && h.dueno.etiqueta], [0, false, "Pendiente de entregar"], "su dueño es la IA que la hizo");
  });
  await prueba("v618 (3): cuando Claude la trae al hilo, vuelve tu pregunta (sin botón de sí)", () => {
    const { h } = ver(hilo3([m("09:45:00", "Claude", `Claude: es Ana Inventada, congelada por 5 intentos fallidos. [te toca: ${PREG}]`)]), "09:50", {}, git3());
    igual([h.estado, h.porEntregar, h.pideOk && h.pideOk.manual && h.pideOk.manual.tipo], ["humano", undefined, "seguridad"], "tu decisión, a mano");
  });

  await prueba("v618 (3): el caso MuleSoft: la verificación en QA hecha en el canal git no sale como «ya está con ello»: pendiente de entregar", () => {
    const tit = "Integración inventada · nueva versión";
    const msgs = [raiz("08:00:00", tit), m("10:19:00", "Humano", "@Coo @Claude @Cursor como va este tema?"),
      m("10:21:00", "Coo", "Las colas ya no son el problema: Claude y Cursor lo comprueban ahora.\n[lo hace: Claude — verificar en QA, en solo lectura, el atasco del lote y los pedidos en pending; Cursor lo cruza en el repo]"),
      m("10:22:30", "Claude", "⚠️ No he hecho el cambio: he trabajado sin permiso de escritura porque el mensaje es de Coo. ¿Das el OK aquí, diciendo en qué entorno?")];
    const B = `<!-- para: Coo | id: CLAUDE-MULE-INV | accion: hecho | estado: hecho -->\n### Claude · 24/11 · 10:22 · [MULE-INV] ${tit} · hilo Slack ${msgs[0].ts} · para Coo\n\nSOQL en QA (24/11, 10:22): 127 registros inventados, todos en failed; ninguno en pending.`;
    const { a, h } = ver(msgs, "10:40", {}, [{ canal: "principal", todos: S.bloquesDeTexto(B, () => T("10:22")) }]);
    casa(h.motivo, /Claude dejó la lectura en el canal git \(10:22\) y no ha llegado a este hilo: pendiente de entregar/, "lo que pasa de verdad");
    igual([h.estado === "humano", a.deTi.some((d) => d.hilo === h.ts)], [false, false], "no te toca");
  });
  // ---------- 4. retenidos: solo te tocan si la retención dice que es tuyo ----------
  const hilo4 = () => [raiz("08:00:00", "Urgencia inventada"), m("08:10:00", "Coo", "Va para Claude.\n[lo hace: Claude — revisar la PR inventada]")];
  await prueba("v618 (4): un tema retenido por una IA o por el jefe no te toca; se ve por qué y nadie lo despierta", () => {
    const msgs = hilo4(), { a, h } = ver(msgs, "09:00", { retenidos: new Map([[msgs[0].ts, { motivo: "decidir la PR inventada a QA y probar el portal", t: T("08:30") }]]) });
    distinto(h.estado, "humano", "no es tuyo");
    igual(a.deTi.some((d) => d.hilo === h.ts), false, "fuera de «Te toca»");
    casa(h.motivo, /retenido \(aún no te toca\): decidir la PR inventada/, "con el motivo");
    igual([a.relanzar.filter((r) => r.hilo === h.ts).length, h.retenido.motivo], [0, "decidir la PR inventada a QA y probar el portal"], "la retención sigue, sin relanzar");
    const lista = S.DUENOS.fijaDuenos(a, { ahora: T("09:00"), guardianActivo: true, despertados: {} });
    igual([lista.length, a.deTi.some((d) => d.hilo === h.ts), h.dueno && h.dueno.etiqueta], [0, false, "Retenido"], "ni el guardián ni «Te toca»: lo tiene la retención");
  });
  await prueba("v618 (4): si la retención dice que la decisión es tuya, sí te toca, con ese texto", () => {
    const msgs = hilo4(), { a, h } = ver(msgs, "09:00", { retenidos: new Map([[msgs[0].ts, { motivo: "decide Humano: si la PR inventada va a QA hoy", t: T("08:30") }]]) });
    igual([h.estado, h.caja], ["humano", "toca"], "tuyo");
    const d = a.deTi.find((x) => x.hilo === h.ts); casa(d && d.teToca, /decide Humano: si la PR inventada va a QA hoy/, "con su frase");
    igual(["decidir la PR a QA", "espera mi OK", "la decisión es tuya: X", "OK de Humano para publicar", "Humano tiene que elegir"].map((x) => S.RETENIDO_TUYO.test(x)), [false, false, true, true, true], "la regla");
  });
  await prueba("v618: una pausa hasta mañana a las 08:00 no dice «hasta las 08:00» (parecía caducada a las 10:20)", () => {
    const ahora = T("10:20"), manana8 = T("08:00") + 86400e3;
    igual([S.hastaCuando(T("18:00"), ahora), S.hastaCuando(manana8, ahora)], ["las 18:00", "mañana a las 08:00"], "hoy y mañana");
    casa(S.hastaCuando(T("08:00") + 3 * 86400e3, ahora), /^el \S+ \d{1,2}\/\d{1,2} a las 08:00$/, "otro día, con su fecha");
  });
  await prueba("v618 (4): todo lo que está en «Te toca» dice qué se te pide (teToca no vacío)", () => {
    const { a } = ver(hiloSeg());
    for (const d of a.deTi.filter((x) => x.tipo === "hilo")) if (!d.teToca) throw new Error(`«${d.titulo}» en «Te toca» sin decir qué se pide`);
  });
};
