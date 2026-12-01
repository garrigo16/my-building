// traer-ya-hilo.js - v766: el botón pide el tema que Humano tiene delante
// y la oficina lo publica EN ESE HILO con el bot («🤖 Oficina: …», nunca etiqueta ni mención) y despierta a Coo con ese mensaje
// (avisar-coo.sh, como el resto de avisos), en vez de un POST suelto al webhook. Se ve «pedido HH:MM (hilo X)» y, si pasan 4 min sin
// mensaje de Coo en el hilo, «sin respuesta de Coo desde HH:MM». Todo falso: ni Slack, ni webhook, ni ventanas (Chrome headless sin ventana).
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const S = require("../server.js");
const Real = global.FechaReal || Date;
const CONF = { GROK_WEBHOOK_URL: "http://127.0.0.1:9/falso", GROK_WEBHOOK_KEY: "clave-falsa" };
const H = (ts, caja, origen, desde) => ({ ts, caja, origen, desde });
function hilo(ts, titulo) {
  const t = Real.now();
  return { ts, titulo, tema: titulo, proyecto: "Oficina", url: "", estado: "humano", caja: "toca", cajaPor: "", teToca: "", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [{ quien: "Claude", texto: "¿Ok?", t: t - 6e4 }], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "¿Ok?", t: t - 6e4 }, sf: {}, dueno: {} };
}
const estado = () => { const t = Real.now(); return { listo: true, t, hilos: [hilo("600.1", "Jordi por Chat"), hilo("600.2", "Otra cosa")], monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: { k: "clave-prueba" }, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 766, update: {}, rendimiento: {}, horarioLaboral: { fuera: false, hoy: "08:30-18:00" } }; };

module.exports = async ({ prueba, igual }) => {
  console.log("v766: «Traer ya» va al hilo que Humano tiene delante, con el bot, y se ve si Coo contesta");
  await prueba("v766: traerYaHilo con pedido usa ese hilo si existe; si no existe, desconocido", async () => {
    if (typeof S.traerYaHilo !== "function") throw new Error("no existe traerYaHilo");
    const sinConf = { leer: () => { throw new Error("no hay"); }, canal: () => "C0IAS0001" };
    const e = { hilos: [H("1.1", "toca", "", 100), H("1.2", "marcha", "", 300)], deTi: [] };
    igual(S.traerYaHilo({ ...sinConf, est: () => e, pedido: "1.2" }), { canal: "C0IAS0001", hilo: "1.2" }, "el pedido, aunque no esté en «Te tocan»");
    igual(S.traerYaHilo({ ...sinConf, est: () => e, pedido: "9.9" }), { desconocido: true }, "pedido que no existe");
    igual(S.traerYaHilo({ ...sinConf, est: () => e }).hilo, "1.1", "sin pedido, como antes");
  });
  await prueba("v766: traerYa publica en el hilo con el bot (sin etiqueta ni mención) y despierta a Coo con ese mensaje", async () => {
    const pub = [], av = [], est = { t: 0 };
    const o = { conf: () => CONF, apagado: () => false, hiloFijo: (p) => ({ canal: "C0TRAERYA1", hilo: p || "1.1" }), est,
      publicar: async (x) => { pub.push(x); return "1796999999.000200"; }, lanzarAviso: async (x) => { av.push(x); return { code: 200 }; } };
    const a = await S.traerYa({ ...o, pedido: "1796125184.097589", ahora: 1e12 });
    igual([a.code, a.body.ok, a.body.hilo], [200, true, "1796125184.097589"], "respuesta");
    igual(pub.length, 1, "una publicación");
    igual([pub[0].canal, pub[0].hilo], ["C0TRAERYA1", "1796125184.097589"], "en el hilo pedido");
    igual(/^🤖 Oficina/.test(pub[0].texto), true, "empieza por «🤖 Oficina»: " + pub[0].texto);
    igual(/<@|\[(hecho|espera|te toca|lo hace)/i.test(pub[0].texto), false, "sin menciones ni corchetes");
    igual(/Charla|Coo/.test(pub[0].texto) && /Google Chat/.test(pub[0].texto), true, "pide traer lo nuevo de Chat/correo");
    igual(av.length, 1, "un aviso a Coo");
    igual([av[0].canal, av[0].hilo, av[0].ts, av[0].quien], ["C0TRAERYA1", "1796125184.097589", "1796999999.000200", "Humano"], "con el mensaje publicado");
    igual([est.hilo, est.code, est.t], ["1796125184.097589", 200, 1e12], "queda anotado (estado.traerYa)");
    const b = await S.traerYa({ ...o, pedido: "1796125184.097589", ahora: 1e12 + 30e3 });
    igual([b.body.yaPedido, av.length, pub.length], [true, 1, 1], "antirrebote: no repite");
  });
  await prueba("v766: hilo desconocido 404 sin publicar; si falla publicar o el aviso, 502 y se puede reintentar", async () => {
    let n = 0; const base = { conf: () => CONF, apagado: () => false, publicar: async () => { n++; return "1.1"; }, lanzarAviso: async () => { n++; return { code: 200 }; } };
    const d = await S.traerYa({ ...base, hiloFijo: () => ({ desconocido: true }), est: { t: 0 }, ahora: 1e12 });
    igual([d.code, d.body.motivo, n], [404, "hilo-desconocido", 0], "desconocido");
    const est = { t: 0 };
    const p = await S.traerYa({ ...base, hiloFijo: () => ({ canal: "C1", hilo: "1.1" }), publicar: async () => { throw new Error("slack caído"); }, est, ahora: 1e12 });
    igual([p.code, p.body.ok, est.t], [502, false, 0], "falla publicar");
    const l = await S.traerYa({ ...base, hiloFijo: () => ({ canal: "C1", hilo: "1.1" }), lanzarAviso: async () => ({ code: 500 }), est, ahora: 1e12 });
    igual([l.code, l.body.ok, est.t], [502, false, 0], "falla el aviso (http 500)");
  });
  await prueba("v766: POST /api/traer-ya pasa el hilo del cuerpo (si tiene forma de ts) a traerYa", async () => {
    const { EventEmitter } = require("events");
    const pide = (cuerpo) => new Promise((ok) => { const req = new EventEmitter(), pedidos = [];
      const res = { writeHead: (c) => { res.c = c; }, end: (b) => ok({ code: res.c, body: JSON.parse(b), pedidos }) };
      S.traerYaRuta(req, res, { local: () => true, conf: () => CONF, apagado: () => false, est: { t: 0 },
        hiloFijo: (p) => { pedidos.push(p); return p ? { canal: "C1", hilo: p } : { canal: "C1", hilo: "1.1" }; },
        publicar: async () => "2.2", lanzarAviso: async () => ({ code: 200 }) });
      req.emit("data", JSON.stringify(cuerpo)); req.emit("end"); });
    const a = await pide({ k: S.claveOficina, hilo: "1796125184.097589" });
    igual([a.code, a.pedidos[0], a.body.hilo], [200, "1796125184.097589", "1796125184.097589"], "con hilo");
    const b = await pide({ k: S.claveOficina, hilo: "../malo" });
    igual([b.code, b.pedidos[0]], [200, ""], "hilo raro se ignora");
  });
  const hay = await conNavegador("traer-ya-hilo", estado, async ({ ev, abre, errores }) => {
    await abre(1400, 900, 1, false); await espera(900);
    await prueba("v766: el botón manda el hilo del tema (el primero de «Te tocan») y enseña «pedido HH:MM (hilo X)»", async () => {
      const r = await ev(`(async()=>{ const ll=[], f0=window.fetch; window.fetch=(u,o)=>{ ll.push([String(u),(o&&o.method)||'GET',o&&o.body||'']);
          return Promise.resolve(new Response(JSON.stringify({ok:true,t:Date.UTC(2026,11,1,11,50),hilo:'600.1'}),{status:200,headers:{'Content-Type':'application/json'}})); };
        document.getElementById('pc-traer-ya').click(); await new Promise(r=>setTimeout(r,400)); window.fetch=f0;
        const p=ll.find(l=>/\\/api\\/traer-ya$/.test(l[0])); return {p:p?JSON.parse(p[2]):null,txt:document.getElementById('pc-traer-ya').innerText}; })()`);
      igual([r.p && r.p.k, r.p && r.p.hilo], ["clave-prueba", "600.1"], "cuerpo");
      igual(r.txt, "pedido 12:50 (hilo 600.1)", "texto");
    });
    await prueba("v766: a los 4 min sin mensaje de Coo en el hilo: «sin respuesta de Coo desde HH:MM»; con mensaje de Coo vuelve a «Traer ya»", async () => {
      const r = await ev(`(async()=>{ const t=Date.now()-5*60e3; J.traerYa={t,hilo:'600.1'}; window.tocanPC.pinta(); await new Promise(r=>setTimeout(r,200));
        const a=document.getElementById('pc-traer-ya').innerText;
        J.hilos.find(h=>h.ts==='600.1').msgs.push({quien:'Coo',texto:'nada nuevo',t:t+60e3}); window.tocanPC.pinta(); await new Promise(r=>setTimeout(r,200));
        return {a,b:document.getElementById('pc-traer-ya').innerText}; })()`);
      igual(/^sin respuesta de Coo desde \d\d:\d\d$/.test(r.a), true, "sin respuesta «" + r.a + "»");
      igual(r.b, "⚡ Traer ya", "con respuesta de Coo");
    });
    await prueba("v766: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Chrome: no se comprueba el botón en la página");
};
