// coo-permiso.js - v669 (26/11, PRJB-1483, hilo 1795688198.023679). 21:31 Coo propone un texto para una persona y pide «[te toca: ¿OK a
// ese texto…?]»; 21:51:50 Humano «@Coo respuesta: OK, adelante»; 21:51:52 la oficina despierta a Coo (webhook 200) y Coo no contesta:
// estaba esperando una aprobación de permiso en la app de Claude («¿Permitir que Coo · Coordinador envíe desde Slack?»). Mientras, la
// página decía «⚠ Coo no ha contestado» y el tema salía en «Te toca» con «Claude ha dejado el siguiente paso en …siguiente-paso.md»
// (el revisor de temas sin dueño). Reglas:
//   1) Coo despertado y más de 3 min callado → «Te toca» con la acción concreta: «Coo puede estar esperando tu permiso en la app de
//      Claude (Slack): apruébalo allí» (heurística: la oficina no ve el permiso), y UNA línea de prioridad alta para Voz;
//   2) si lo último del hilo es la respuesta/OK de Humano a una IA, NO es «Te toca» (salvo la acción del permiso).
// Estado real copiado de la oficina a las 22:13 (los mensajes del hilo, con las personas cambiadas por «Persona A/B/C»). Sin Slack ni red.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const S = require(process.env.V669_SERVER || "../server.js"), D = S.DUENOS;
const MIN = 60e3, PRJB = "1795688198.023679";
const MSGS = [{"quien":"Humano","t":1795717234340,"texto":"Claude y Cursor están en ello, respuesta conjunta hacia las 19:39 [lo hace: Coo — juntar la respuesta]"},{"quien":"Claude","t":1795718288393,"texto":"@Humano La oficina (encargo sin cerrar) le ha pedido algo a Coo en este hilo y no he podido despertarlo (fallo del webhook). Cuando puedas, menciónalo tú."},{"quien":"Coo","t":1795718395385,"texto":"Según git, ya está en PROD desde el 25/11 (hotfix de Persona A, PR #5082) y no está en QA. Falta que Claude y Cursor lo crucen antes de proponerte el texto para Persona B.\n1. PROD: el arreglo del flow es el commit d69a2bb68c (Persona A, 25/11 15:29). Lo miré en git entre las 19:20 y las 19:38, sin cruzar todavía.\n2. QA no tiene ese commit. Para alinearlo hay que llevarlo de PROD a QA, y eso lo hace Persona A.\n3. Persona C no aparece en el arreglo del flow.\n[lo hace: Coo — cruce 3/3 con Claude y Cursor y una sola pregunta sobre el Jira de Persona B]"},{"quien":"Coo","t":1795718887614,"texto":"Coo: PRJB-1483 ya está en PROD desde el 25/11 a las 15:29: hotfix de Persona A, PR #5082 (d69a2bb68c). Claude, Cursor y yo coincidimos en git. 1. Autoría: la rama feature/prjb-1483-eici-bypass es tuya; lo subió Persona A en el hotfix. Persona C no aparece en el fix. 2. QA: en git, QA no tiene ese hotfix (último cambio del flow 776d79b7b6, 19/11). Llevarlo de PROD a QA es de Persona A. Lo que Claude dice de la org QA («ya probado el fix») queda sin verificar por mí. 3. Jira: Persona B lo puso en «Listo producción» con fecha 09/12 y pide evidencias. Claude tiene el comentario preparado: ya está en PROD desde el 25/11, evidencias de la prueba y fecha corregida. [te toca: ¿OK a que Claude publique ese comentario en PRJB-1483?]"},{"quien":"Humano","t":1795724932743,"texto":"@Coo ok"},{"quien":"Coo","t":1795724961042,"texto":"Recibido tu OK: Claude publica ahora el comentario en PRJB-1483.\n1. Contenido: en PROD desde el 25/11 (hotfix PR #5082), evidencias de la prueba y fecha corregida.\n2. Al publicarlo, Claude deja aquí el enlace al comentario.\n[lo hace: Claude — publicar en PRJB-1483 el comentario preparado para Persona B y dejar el enlace en este hilo]"},{"quien":"Coo","t":1795725111129,"texto":"Coo: Claude ha publicado el comentario en PRJB-1483 (id 1191716, según su bloque del canal 124ef54af8; no lo he visto en Jira, así que está sin verificar). 1. Le toca a Persona B cambiar la fecha del 09/12 al despliegue real. 2. Sigue faltando llevar a QA el hotfix de PROD (PR #5082, d69a2bb68c). Es tarea de Persona A y nadie se lo ha pedido todavía. Texto propuesto para Persona A por Slack: «Hola Persona A, el hotfix de PRJB-1483 (PR #5082, d69a2bb68c) está en PROD desde el 25/11 pero no en QA. ¿Puedes llevarlo también a QA cuando te venga bien?» [espera: Persona B — fecha en PRJB-1483] [te toca: ¿OK a ese texto para Persona A, tal cual?]"},{"quien":"Humano","t":1795726310860,"texto":"@Coo respuesta: OK, adelante"}];
const T_OK = 1795726310860, T_AVISO = 1795726312658;   // 21:51:50 el OK de Humano; 21:51:52 la oficina despierta a Coo (actividad.json)
const RUTA = "C:\\Users\\x\\.canal-logs\\guardian-trabajo\\sin-dueno-1795727223111\\siguiente-paso.md";
const hilo = (o = {}) => ({ ts: PRJB, titulo: "PRJB-1483 · [CORE] - PRJK-101: flow \"Checkbox EICI Products RG ZOBR\" bloqueado por…", url: "https://x/p1795726310859759",
  estado: "espera_ia", motivo: "esperando a Coo", espera: ["Coo"], enMarcha: [], trabajan: [], git: [], despertando: false, esperaPerdida: true, esperaFuera: true,
  ult: { quien: "Humano", t: T_OK, texto: "@Coo respuesta: OK, adelante" }, desde: T_OK, msgs: MSGS.map((m) => ({ ...m })), ...o });
const despertados = (h) => ({ [D.claveDe(h)]: { fase: "paso", ruta: RUTA, t: T_OK + 15 * MIN } });   // el revisor sin dueño dejó su paso
const ctx = (t, h) => ({ ahora: t, guardianActivo: true, despertados: despertados(h), humanoActivo: true });
const A_22_13 = T_OK + 21 * MIN + 10e3;
const memFs = (ini = {}) => { const d = { ...ini }; return { d, lee: (f) => (path.basename(f) in d ? JSON.parse(d[path.basename(f)]) : null), escribe: (f, t) => { d[path.basename(f)] = t; return true; } }; };

module.exports = async ({ prueba, igual, casa, setAhora }) => {
  console.log("v669: el OK de Humano a Coo no va a «Te toca»; Coo callado tras el aviso → «aprueba su permiso en la app de Claude»");

  await prueba("v669 2) PRJB-1483 22:13: lo último es el OK de Humano a Coo → no «Te toca», aunque el revisor sin dueño dejara su paso (antes: «Claude ha dejado el siguiente paso…»)", () => {
    const h = hilo(), d = D.duenoDe(h, ctx(A_22_13, h));
    igual([d.tipo, d.quien], ["ia", "Coo"], "le toca a Coo (no a Humano, ni a Claude por el «[lo hace: Claude]» de las 21:29)");
    const a = { hilos: [hilo()], deTi: [] }; D.fijaDuenos(a, ctx(A_22_13, a.hilos[0]));
    igual([a.deTi.length, a.hilos[0].caja === "toca"], [0, false], "fuera de «Te toca»");
  });
  await prueba("v669 1) Coo despertado a las 21:51:52 y callado: a los 2 min nada; pasados 3 min, «Te toca» con «apruébalo en la app de Claude»", () => {
    const h1 = hilo({ cooAvisado: { t: T_AVISO } }), d1 = D.duenoDe(h1, ctx(T_AVISO + 2 * MIN, h1));
    igual([d1.tipo, !!d1.permiso], ["ia", false], "a los 2 min sigue siendo de Coo");
    const a = { hilos: [hilo({ cooAvisado: { t: T_AVISO } })], deTi: [] }; D.fijaDuenos(a, ctx(A_22_13, a.hilos[0]));
    const h = a.hilos[0];
    igual([h.dueno.tipo, !!h.dueno.permiso, h.caja, a.deTi.length], ["humano", true, "toca", 1], "en «Te toca», una vez");
    casa(a.deTi[0].texto, /^Coo puede estar esperando tu permiso en la app de Claude \(Slack\): apruébalo allí$/, "la acción concreta");
    // y si analizar() ya lo tenía en «Te toca» con otra frase, se cambia por la del permiso (sin duplicar)
    const b = { hilos: [hilo({ cooAvisado: { t: T_AVISO }, estado: "humano" })], deTi: [{ tipo: "hilo", hilo: PRJB, texto: "Claude ha dejado el siguiente paso" }] };
    D.fijaDuenos(b, ctx(A_22_13, b.hilos[0])); igual([b.deTi.length, /permiso/.test(b.deTi[0].texto)], [1, true], "la misma entrada, con el permiso");
    // cuando Coo contesta, se acaba la espera del permiso
    const c = hilo({ cooAvisado: { t: T_AVISO }, msgs: [...MSGS, { quien: "Coo", t: A_22_13 + MIN, texto: "Enviado a Persona A.\n[hecho]" }] });
    igual(!!D.duenoDe(c, ctx(A_22_13 + 2 * MIN, c)).permiso, false, "Coo contestó: ya no hay permiso pendiente");
  });
  await prueba("v669 1) aviso para Voz: UNA línea de prioridad alta por espera (ni en la vuelta siguiente ni tras un reinicio)", () => {
    const fsm = memFs(), lineas = [];
    const vuelta = (t) => { setAhora(t); const a = { hilos: [hilo({ cooAvisado: { t: T_AVISO } })], deTi: [] };
      D.publica(a, { logs: "/x", ahora: t, lee: fsm.lee, escribe: fsm.escribe, vigila: () => ({ causa: "humano-activo" }), despierta: () => {}, avisa: (h) => { lineas.push(h.ts); return true; } }); };
    vuelta(T_AVISO + 2 * MIN); igual(lineas.length, 0, "antes de 3 min, nada");
    vuelta(T_AVISO + 4 * MIN); vuelta(A_22_13); igual(lineas, [PRJB], "una sola línea");
    const fsm2 = memFs(fsm.d); D.publica({ hilos: [hilo({ cooAvisado: { t: T_AVISO } })], deTi: [] }, { logs: "/x", ahora: A_22_13 + MIN, lee: fsm2.lee, escribe: fsm2.escribe,
      vigila: () => ({}), despierta: () => {}, avisa: (h) => { lineas.push(h.ts); return true; } });
    igual(lineas.length, 1, "tras un reinicio (mismo disco), no se repite");
    // el formato de la línea, como las de pendientes.jsonl (en un fichero temporal, nunca el de verdad)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v669-")), f = path.join(dir, "pendientes.jsonl");
    try {
      igual(D.avisoPermisoJsonl({ ts: PRJB, titulo: "PRJB-1483 · flow", permisoCoo: { t: T_AVISO } }, f), true, "escrita");
      const j = JSON.parse(fs.readFileSync(f, "utf8").trim());
      igual([j.de, j.prioridad, j.id], ["oficina", "alta", `oficina-permiso-coo-${PRJB}-${T_AVISO}`], "campos");
      casa(j.ts, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/, "hora con zona"); casa(j.texto, /permiso en la app de Claude.*PRJB-1483/, "texto");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  await prueba("v669 1) analizar(): el aviso a Coo que salió bien (actividad.json) da h.cooAvisado; si falló o Coo ya escribió, no", () => {
    const sl = MSGS.map((m) => ({ ts: (m.t / 1000).toFixed(6), quien: m.quien, texto: m.texto, menc: /@Coo\b/.test(m.texto) ? ["Coo"] : [], ...(m.ofi ? { ofi: true } : {}) }));
    const L0 = (act) => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [], arrancando: { [PRJB]: { Coo: act } } });
    setAhora(A_22_13);
    const de = (act, extra = []) => S.analizar([{ ts: PRJB, msgs: [...sl, ...extra] }], L0(act), null, null, []).hilos.find((x) => x.ts === PRJB);
    igual(de({ ini: T_AVISO, fin: T_AVISO + 1600, rc: 0, lanzador: false }).cooAvisado, { t: T_AVISO }, "despertado bien");
    igual(de({ ini: T_AVISO, fin: T_AVISO + 1600, rc: 7, lanzador: false }).cooAvisado, undefined, "el webhook falló");
    igual(de({ ini: T_AVISO, fin: T_AVISO + 1600, rc: 0, lanzador: false }, [{ ts: ((T_AVISO + MIN) / 1000).toFixed(6), quien: "Coo", texto: "Hecho.", menc: [] }]).cooAvisado, undefined, "Coo ya contestó");
  });
  await prueba("v677 con Grok Bot (sin grok-apagado): Coo callado 3 min sigue en «Te toca», pero sin «app de Claude» (27/11 11:20, DA-CL-020)", () => {
    const a = { hilos: [hilo({ cooAvisado: { t: T_AVISO } })], deTi: [] }; D.fijaDuenos(a, { ...ctx(A_22_13, a.hilos[0]), cooEnGrok: true });
    const h = a.hilos[0];
    igual([h.dueno.tipo, !!h.dueno.permiso, h.caja, a.deTi.length, h.permisoCoo.grok, h.dueno.etiqueta], ["humano", true, "toca", 1, true, "Mira si Coo contestó"], "en «Te toca», una vez, marcado Grok, sin «Aprueba el permiso»");
    casa(a.deTi[0].texto, /^Coo \(Grok\) no ha contestado en el hilo: mira si te pide permiso en Grok o si contestó fuera del hilo$/, "el texto de Grok");
    const b = { hilos: [hilo({ cooAvisado: { t: T_AVISO } })], deTi: [] }; D.fijaDuenos(b, ctx(A_22_13, b.hilos[0]));
    casa(b.deTi[0].texto, /app de Claude/, "sin la marca (Coo en Claude, como el 26/11 en casa): el texto de v669");
  });
  await prueba("v669 1) la página: a Coo, pasados 3 min, «puede estar esperando tu permiso en la app de Claude», no «no ha contestado»", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
    const lin = (re) => (html.match(re) || [""])[0];
    const textoAviso = new Function("hora", `${lin(/const PERMISO_COO=[^\n]*/)}\n${lin(/const textoAviso=[^\n]*/)}\nreturn textoAviso;`)(() => "21:51");
    setAhora(A_22_13);
    // v677: la página solo llega aquí con Grok Bot (avisosGrok sale vacío con grok-apagado): sin «app de Claude»
    casa(textoAviso("Coo", T_AVISO), /^🔐 Coo \(Grok\) no ha contestado en el hilo: mira si te pide permiso en Grok o si contestó fuera del hilo \(avisado a las 21:51\)$/, "Coo");
    igual(/app de Claude/.test(textoAviso("Coo", T_AVISO)), false, "nada de «app de Claude» con Grok");
    casa(textoAviso("Charla", T_AVISO), /no ha contestado/, "Charla, como siempre");
    casa(html, /if\(h\.dueno&&h\.dueno\.permiso\) return "🔐 "\+esc\(h\.dueno\.texto\)/, "el estado del tema enseña la acción");
  });
};
