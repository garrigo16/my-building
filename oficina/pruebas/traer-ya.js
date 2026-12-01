// traer-ya.js - v755:
// botón «⚡ Traer ya» en la zona «Te tocan» (tocan-pc.js) → POST /api/traer-ya → webhook de Grok (Charla) con el encargo de traer lo nuevo.
// Servidor: traerYa() con disparar falso (nunca el webhook real): dispara UNA vez con el texto, antirrebote 2 min («ya pedido hace X s»),
// sin webhook o con grok-apagado no dispara y lo dice. Página: en Edge headless (refugio-cdp.js), el botón sale sin solapar «Nuevo tema»
// ni el naranja, y al pulsarlo (fetch falso) enseña «Pedido a Charla HH:MM».
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const S = require("../server.js");
const Real = global.FechaReal || Date;
const CONF = { GROK_WEBHOOK_URL: "http://127.0.0.1:9/falso", GROK_WEBHOOK_KEY: "clave-falsa" };
function hilo(ts, titulo, caja) {
  const t = Real.now();
  return { ts, titulo, tema: titulo, proyecto: "Oficina", url: "", estado: caja === "toca" ? "humano" : "marcha", caja, cajaPor: "", teToca: "", motivo: "", espera: [], enMarcha: [], trabajan: [], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [{ quien: "Claude", texto: "¿Ok?", t: t - 6e4 }], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "¿Ok?", t: t - 6e4 }, sf: {}, dueno: {} };
}
const estado = () => { const t = Real.now(); return { listo: true, t, hilos: [hilo("600.1", "Luis por Chat", "toca"), hilo("600.2", "Otra cosa", "toca")], monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: { k: "clave-prueba" }, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 755, update: {}, rendimiento: {}, horarioLaboral: { fuera: false, hoy: "08:30-18:00" } }; };

module.exports = async ({ prueba, igual }) => {
  console.log("v755: «Traer ya» en «Te tocan»: pide a Charla que traiga ya lo nuevo");
  await prueba("v755: POST dispara UNA vez con el texto y el antirrebote de 2 min responde «ya pedido hace X s»", async () => {
    if (typeof S.traerYa !== "function") throw new Error("no existe traerYa en server.js");
    const llamadas = [], avisos = [], est = { t: 0 };
    const publicar = async (x) => { llamadas.push(x); return "1796000000.000200"; }, lanzarAviso = async (x) => { avisos.push(x); return { code: 200 }; };
    const o = { conf: () => CONF, apagado: () => false, hiloFijo: () => ({ canal: "C0TRAERYA1", hilo: "1796000000.000100" }), publicar, lanzarAviso, est };
    const a = await S.traerYa({ ...o, ahora: 1e12 });
    igual([a.code, a.body.ok, !!a.body.yaPedido], [200, true, false], "primera");
    const b = await S.traerYa({ ...o, ahora: 1e12 + 40e3 });
    igual([b.code, b.body.yaPedido, b.body.hace], [200, true, 40], "a los 40 s");
    igual(llamadas.length, 1, "llamadas al webhook");
    igual(/Charla|Coo/.test(llamadas[0].texto) && /Google Chat/.test(llamadas[0].texto), true, "texto del encargo");
    igual([llamadas[0].canal, llamadas[0].hilo, avisos[0].canal, avisos[0].hilo], ["C0TRAERYA1", "1796000000.000100", "C0TRAERYA1", "1796000000.000100"], "publica y avisa en el hilo");
    const sh = await S.traerYa({ ...o, hiloFijo: () => null, est: { t: 0 }, ahora: 1e12 }); igual([sh.code, sh.body.motivo], [409, "sin-hilo"], "sin hilo no llama");
    igual(/<@/.test(JSON.stringify(llamadas[0]) + JSON.stringify(avisos[0])), false, "sin mencionar a nadie (nada con la cuenta de Humano)");
    await S.traerYa({ ...o, ahora: 1e12 + 121e3 }); igual(llamadas.length, 2, "pasados 2 min se puede otra vez");
  });
  await prueba("v755: sin hilo fijo usa el primero de «Te tocan», si no el último de Chat/Correo, y si no hay ninguno 409 sin llamar", async () => {
    if (typeof S.traerYaHilo !== "function") throw new Error("no existe traerYaHilo en server.js");
    const sinConf = { leer: () => { throw new Error("no hay"); }, canal: () => "C0IAS0001" };
    const H = (ts, caja, origen, desde) => ({ ts, caja, origen, desde });
    const e1 = { hilos: [H("1.1", "toca", "", 100), H("1.2", "toca", "", 300), H("1.3", "marcha", "Chat", 900)], deTi: [{ hilo: "1.1" }] };
    igual(S.traerYaHilo({ ...sinConf, est: () => e1 }), { canal: "C0IAS0001", hilo: "1.1" }, "el de más arriba en «Te tocan» (orden de deTi)");
    const e2 = { hilos: [H("2.1", "toca", "", 100), H("2.2", "toca", "", 300)], deTi: [] };
    igual(S.traerYaHilo({ ...sinConf, est: () => e2 }).hilo, "2.2", "sin deTi: el más nuevo");
    const e3 = { hilos: [H("3.1", "marcha", "Correo · Ana", 100), H("3.2", "esperando", "Chat · Luis", 500), H("3.3", "marcha", "Jira", 900)] };
    igual(S.traerYaHilo({ ...sinConf, est: () => e3 }).hilo, "3.2", "sin «Te tocan»: el último de Chat/Correo");
    igual(S.traerYaHilo({ ...sinConf, est: () => ({ hilos: [H("4.1", "marcha", "Jira", 1)] }) }), null, "ninguno");
    igual(S.traerYaHilo({ leer: () => JSON.stringify({ traerYa: { canal: "C0FIJO0001", hilo: "9.9" } }), est: () => e1, canal: () => "C0IAS0001" }), { canal: "C0FIJO0001", hilo: "9.9" }, "traerYa.hilo configurado manda");
    let n = 0; const r = await S.traerYa({ conf: () => CONF, apagado: () => false, hiloFijo: () => S.traerYaHilo({ ...sinConf, est: () => ({ hilos: [] }) }), publicar: async () => { n++; return "1.1"; }, lanzarAviso: async () => { n++; return { code: 200 }; }, est: { t: 0 }, ahora: 1e12 });
    igual([r.code, r.body.motivo, n], [409, "sin-hilo", 0], "sin hilo: 409 y no llama");
  });
  await prueba("v755: sin webhook o con grok-apagado no dispara y lo dice", async () => {
    if (typeof S.traerYa !== "function") throw new Error("no existe traerYa en server.js");
    let n = 0; const disparar = async () => { n++; return "1.1"; };
    const a = await S.traerYa({ conf: () => ({}), apagado: () => false, publicar: disparar, lanzarAviso: disparar, est: { t: 0 }, ahora: 1e12 });
    igual([a.code, a.body.ok, a.body.motivo], [409, false, "sin-webhook"], "sin webhook");
    const b = await S.traerYa({ conf: () => CONF, apagado: () => true, publicar: disparar, lanzarAviso: disparar, est: { t: 0 }, ahora: 1e12 });
    igual([b.code, b.body.ok, b.body.motivo], [409, false, "apagado"], "grok-apagado");
    igual(n, 0, "llamadas al webhook");
  });
  const hay = await conNavegador("traer-ya", estado, async ({ ev, abre, manda, sesion, errores }) => {
    await abre(1400, 900, 1, false); await espera(900);
    const MIRA = `(()=>{ const q=(i)=>{const e=document.getElementById(i); if(!e||e.hidden) return null; const r=e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom];};
      const t=document.getElementById('pc-traer-ya'); return {ty:q('pc-traer-ya'),nt:q('pc-nuevo-tema'),b:q('pc-tocan'),txt:t?t.innerText:'',fs:t?parseFloat(getComputedStyle(t).fontSize):0,vw:innerWidth,vh:innerHeight}; })()`;
    const solapa = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    await prueba("v755: PC: «⚡ Traer ya» sale, discreto, sin solapar «Nuevo tema» ni el naranja y dentro de la ventana", async () => {
      const m = await ev(MIRA); if (!m.ty) throw new Error("no sale «Traer ya» en la zona «Te tocan»");
      igual(/Traer ya/.test(m.txt), true, "texto «" + m.txt + "»");
      if (m.fs > 13) throw new Error("letra demasiado grande: " + m.fs);
      if (solapa(m.ty, m.nt) || solapa(m.ty, m.b)) throw new Error("se solapa: " + JSON.stringify(m));
      if (m.ty[0] < 0 || m.ty[3] > m.vh) throw new Error("fuera de la ventana: " + JSON.stringify(m.ty));
    });
    await prueba("v755: al pulsarlo hace POST /api/traer-ya con la clave y enseña «Pedido a Charla HH:MM»", async () => {
      const r = await ev(`(async()=>{ const ll=[], f0=window.fetch; window.fetch=(u,o)=>{ ll.push([String(u),(o&&o.method)||'GET',o&&o.body||'']);
          return Promise.resolve(new Response(JSON.stringify({ok:true,t:Date.UTC(2026,11,1,11,50)}),{status:200,headers:{'Content-Type':'application/json'}})); };
        document.getElementById('pc-traer-ya').click(); await new Promise(r=>setTimeout(r,400)); window.fetch=f0;
        const p=ll.find(l=>/\\/api\\/traer-ya$/.test(l[0])); return {p:p?[p[1],JSON.parse(p[2]).k]:null,txt:document.getElementById('pc-traer-ya').innerText}; })()`);
      igual(r.p, ["POST", "clave-prueba"], "llamada");
      igual(r.txt, "pedido 12:50 (hilo 600.1)", "respuesta en la página");
      const m = await ev(MIRA); if (solapa(m.ty, m.nt) || solapa(m.ty, m.b) || m.ty[0] < 0) throw new Error("con la respuesta se solapa o se sale: " + JSON.stringify(m));
    });
    await prueba("v755: sin webhook, el botón lo dice", async () => {
      const r = await ev(`(async()=>{ const f0=window.fetch; window.fetch=()=>Promise.resolve(new Response(JSON.stringify({ok:false,motivo:'sin-webhook',error:'No hay webhook de Grok configurado: no se puede pedir a Charla.'}),{status:409}));
        document.getElementById('pc-traer-ya').click(); await new Promise(r=>setTimeout(r,400)); window.fetch=f0; return document.getElementById('pc-traer-ya').innerText; })()`);
      igual(/No pedido: No hay webhook/.test(r), true, "texto «" + r + "»");
    });
    await prueba("v755: sin errores en la página", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba el botón en la página");
};
