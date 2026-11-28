// cielo-refugio.js - v639 (26/11, Humano, captura del móvil de las 20:26: «el corte entre el cielo y la franja de árboles y colinas»).
// De noche (y al atardecer) el cielo tenía un escalón: una línea más oscura que seguía la cresta unos 130 px (de mundo) por encima de la
// hierba. Causa: `veloFranja()` (refugio-exterior.js) oscurece la cumbre de noche con un polígono cuyo borde de arriba, alt(x)-130, cae
// en pleno cielo y empezaba de golpe con alfa 0,5 (0,2 al atardecer). Arreglo: ese borde entra fundido (de 0 a su alfa en ~40 px de
// pantalla, sea cual sea el zoom), así que arriba del todo la capa es transparente y no queda línea.
// Se mira de día, al atardecer y de noche, en el móvil (375×812) y en el PC (1400×900), con la cámara en la cresta: en cada columna se
// compara la luz del cielo 3 px por encima y 3 px por debajo de ese borde (mediana de todas las columnas, para que los árboles y las
// estrellas no cuenten). Antes: de noche ~8-9 niveles de salto (se ve); después: ≤ 2 (no se ve).
// Edge headless por CDP, perfil temporal y datos inventados; no se envía nada.
"use strict";
const { conNavegador, espera } = require("./refugio-cdp.js");
const Real = global.FechaReal || Date;
function estado() {
  const t = Real.now();
  const hilos = Array.from({ length: 6 }, (_, i) => ({ ts: "300." + i, titulo: "Tema " + i, tema: "Tema " + i, proyecto: "Oficina", url: "", estado: "marcha", caja: "trabajando", motivo: "", espera: [], enMarcha: ["Claude"], trabajan: [{ ia: "Claude", desde: t - 6e4 }], sinSenal: [], terminaron: [], avisados: [], despertar: [], asuntoJ: [], cruzado: [], opciones: [], git: [], participan: ["Claude"], msgs: [], n: 1, desde: t - 6e4, temaDesde: t - 6e4, creado: t - 6e4, tSlack: t - 6e4, ult: { quien: "Claude", texto: "hola", t: t - 6e4 }, sf: {}, dueno: {} }));
  return { listo: true, t, hilos, monis: [], deTi: [], frenosHora: 0, relanzar: [], linea: [], git: [], errores: {}, alDia: {}, canalHoy: {}, entreIAs: {}, escucha: {}, freno: {}, envio: {}, turno: {}, semana: [], historial: {}, consumo: {}, gastoSes: {}, coordinadores: [], diarioOtro: {}, coordinacion: {}, reuniones: null, casa: "", version: 639, update: {}, rendimiento: {} };
}
// el salto de luz del cielo en el borde de arriba del velo (alt(x)-130), en píxeles de pantalla; mediana de las columnas con cielo a los dos lados
const MIDE = `(()=>{ const rv=refugioVivo, c=rv.camara(), e=rv.exterior(), cam=c.cam, z=cam.z, vw=c.vw, vh=c.vh, cv=document.getElementById('rv-lienzo'), dpr=cv.width/vw;
  const q=cv.getContext('2d'), img=q.getImageData(0,0,cv.width,cv.height).data, L=(x,y)=>{ const i=(Math.round(y*dpr)*cv.width+Math.round(x*dpr))*4; return .2126*img[i]+.7152*img[i+1]+.0722*img[i+2]; };
  const saltos=[]; for(let xs=4;xs<vw-4;xs+=3){ const xw=cam.x+(xs-vw/2)/z, top=e.alt(xw)-130, ys=(top-cam.y)*z+vh/2; if(ys<12||ys>vh-12) continue;
    // solo donde a 3 px por arriba y por abajo hay cielo liso (ni árbol ni estrella: vecinos parecidos en vertical)
    const a=[L(xs,ys-6),L(xs,ys-3)], b=[L(xs,ys+3),L(xs,ys+6)]; if(Math.abs(a[0]-a[1])>3||Math.abs(b[0]-b[1])>3) continue; saltos.push(Math.abs(a[1]-b[0])); }
  saltos.sort((p,r)=>p-r); return { n:saltos.length, mediana:saltos.length?+saltos[saltos.length>>1].toFixed(2):null, z:+z.toFixed(3) }; })()`;

module.exports = async ({ prueba }) => {
  console.log("v639: el cielo del Refugio no tiene corte encima de la franja de árboles y colinas (día, tarde y noche; móvil y PC)");
  const hay = await conNavegador("cielo-refugio", estado, async ({ ev, abre, errores, manda, sesion }) => {
    for (const [q, w, h, dpr, movil] of [["móvil 375×812", 375, 812, 3, true], ["PC 1400×900", 1400, 900, 1, false]]) {
      await abre(w, h, dpr, movil);
      for (const fr of ["noche", "tarde", "dia"]) {
        await prueba(`v639: ${q}, ${fr}: sin línea entre el cielo y la franja de árboles`, async () => {
          await ev(`window.__fr=${JSON.stringify(fr)}; franja=()=>window.__fr; window.__clima={cloud:0,wind:3}; tapado=()=>({vis:1,cov:0,malo:false}); 1`);
          await ev(`(()=>{ const c=refugioVivo.camara(); if(!window.__cam0) window.__cam0={x:c.obj.x,z:c.obj.z}; const Y=refugioVivo.exterior().Y; refugioVivo.mira(__cam0.x+(${movil ? 120 : 0}), Y-${movil ? 120 : 110}, __cam0.z*(${movil ? 2.2 : 1.6})); return 1; })()`);
          await espera(2200);
          const m = await ev(MIDE);
          if (process.env.V639_CAPTURAS) { const { data } = await manda("Page.captureScreenshot", { format: "png" }, sesion()); require("fs").writeFileSync(require("path").join(process.env.V639_CAPTURAS, `cielo-${movil ? "movil" : "pc"}-${fr}.png`), Buffer.from(data, "base64")); }
          if (process.env.V639_VER) console.log("      ", JSON.stringify(m));
          if (m.n < 20) throw new Error("pocas columnas con cielo en el borde: " + JSON.stringify(m));
          if (m.mediana > 2) throw new Error(`se ve el corte: salto de luz de ${m.mediana} niveles en el borde (${m.n} columnas, z ${m.z})`);
        });
      }
    }
    await prueba("v639: el cielo se pinta sin errores", async () => { const e = errores.filter((x) => !/ResizeObserver/.test(x)); if (e.length) throw new Error(e.slice(0, 2).join(" | ")); });
  });
  if (!hay) console.log("  ⚠ sin Edge ni Chrome: no se comprueba el cielo del Refugio");
};
