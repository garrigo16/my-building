// auditor-cajas.js - v804 (caja única): «una sola función decide la caja de cada hilo (toca / espera IA /
// espera persona / cerrado) y la usan la cabecera, la sala, los botones, deTi y /api/estado». Esto lo comprueba SIN IA sobre lo que da
// /api/estado y cuenta las contradicciones (tiene que dar 0):
//   a) en «Te toca» (deTi, o la cola de fuera de horario) con una caja que no es «toca»;
//   b) caja «toca» y no está en «Te toca»;
//   c) estado «humano» (de Humano) con otra caja;
//   d) botones o pregunta a Humano (pideOk, opciones, botones, teToca) en un hilo que no es «toca» («¿OK a Claude para
//      seguir?» con el hilo en «Esperando a Claude»);
//   e) IA parada (atascado) en «Te toca» o con botones a Humano (A/B «@Claude sigue con este tema…»);
//   f) la caja única del servidor (h.cajaUnica) dice otra cosa que la caja;
//   g) la sala dice lo contrario que la caja («depende de ti» fuera de «Te toca»; «Esperando a…»/«escalado al coordinador» en «Te toca»).
// Lo aparcado fuera de horario (h.aparcado, horario-laboral.js) cuenta con la caja y el estado que tenía: sigue siendo de Humano a las 8:30.
// A mano: `node herramientas/auditor-cajas.js [fichero.json]` (sin fichero, contra /api/estado de OFICINA_URL o 127.0.0.1:4317; solo lee).
"use strict";

const TOCA_TXT = /^\s*(?:depende de ti|🙋|✋\s*espera a Humano|te toca\b)/i;
const ESPERA_TXT = /^\s*(?:⏳\s*)?(?:Esperando a\b|En marcha:|⏫|escalado al coordinador|lo lleva\b|No te toca\b)/i;

// estado = lo que da /api/estado ({ hilos, deTi, horarioLaboral }). Devuelve [{ hilo, titulo, caja, regla, causa }]
function audita(estado) {
  const hilos = (estado && estado.hilos) || [], out = [];
  const enTi = new Set([...((estado && estado.deTi) || []), ...(((estado && estado.horarioLaboral) || {}).cola || [])]
    .filter((d) => d && d.hilo && (!d.tipo || d.tipo === "hilo")).map((d) => d.hilo));
  const mal = (h, caja, regla, causa) => out.push({ hilo: h.ts, titulo: String(h.titulo || "").slice(0, 100), caja, regla, causa });
  for (const h of hilos) {
    const ap = h.aparcado && typeof h.aparcado === "object" ? h.aparcado : null;
    const caja = ap && ap.caja ? ap.caja : h.caja, est = ap && ap.estado ? ap.estado : h.estado, toca = caja === "toca";
    const por = String(h.cajaPor || "");
    if (enTi.has(h.ts) && !toca) mal(h, caja, "a", `en «Te toca» con la caja «${caja}»`);
    if (toca && !enTi.has(h.ts)) mal(h, caja, "b", "caja «toca» y no está en «Te toca»");
    if (est === "humano" && !toca) mal(h, caja, "c", `de Humano (estado «humano») con la caja «${caja}»`);
    const pide = [h.pideOk && "pregunta", (h.opciones || []).length && "opciones", h.botones && "botones", String(h.teToca || "").trim() && "te toca"].filter(Boolean);
    if (!toca && pide.length) mal(h, caja, "d", `${pide.join(", ")} a Humano con la caja «${caja}»`);
    if (h.atascado && (toca || pide.length)) mal(h, caja, "e", `${h.atascado.ia || "la IA"} parada con ${toca ? "la caja «toca»" : pide.join(", ")}`);
    if (h.cajaUnica && h.cajaUnica.caja && (h.cajaUnica.caja === "toca") !== toca) mal(h, caja, "f", `la caja única dice «${h.cajaUnica.caja}» y la caja «${caja}»`);
    if (!toca && !ap && TOCA_TXT.test(por)) mal(h, caja, "g", `la sala dice «${por.slice(0, 60)}» con la caja «${caja}»`);
    if (toca && ESPERA_TXT.test(por)) mal(h, caja, "g", `la sala dice «${por.slice(0, 60)}» en «Te toca»`);
  }
  return out;
}

module.exports = { audita };

if (require.main === module) {
  (async () => {
    const f = process.argv[2];
    const est = f ? JSON.parse(require("fs").readFileSync(f, "utf8"))
      : await (await fetch((process.env.OFICINA_URL || "http://127.0.0.1:4317") + "/api/estado", { signal: AbortSignal.timeout(20e3) })).json();
    const r = audita(est);
    for (const x of r) console.log(`${x.regla}) ${x.hilo} · ${x.titulo} · ${x.causa}`);
    console.log(`contradicciones: ${r.length} (hilos ${(est.hilos || []).length}, Te toca ${(est.deTi || []).length}${est.horarioLaboral && est.horarioLaboral.fuera ? `, aparcados ${(est.horarioLaboral.cola || []).length}` : ""})`);
    process.exit(r.length ? 1 : 0);
  })().catch((e) => { console.error(e.message); process.exit(2); });
}
