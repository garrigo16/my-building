// luces-hdr.js - v741: capa WebGPU HDR para las luces de las salas del edificio.
// SOLO si hay navigator.gpu y la pantalla es HDR ((dynamic-range: high)) se crea un canvas WebGPU #rv-luces encima de #rv-lienzo
// (rgba16float, toneMapping extended, alpha premultiplicada) y se pintan los halos de las salas encendidas con brillo >1 (más que el
// blanco del texto). Sin GPU, sin HDR, sin adaptador o con el dispositivo perdido: no hay capa y queda lo de v730 tal cual.
// El texto y los rótulos NO pasan por aquí (van en el 2D/HTML, en SDR). Si cambia el HDR (otro monitor, HDR on/off) se crea/quita sola.
(function (raiz) {
  "use strict";
  const TOPE = 2.5;   // no deslumbrar: tope 2,5× el blanco SDR
  const BRILLO = { persona: 2.5, fallo: 2.2, trabaja: 2.2, fija: 1.8 };
  const activar = (d) => !!(d && d.gpu && d.hdr);
  const detecta = (w) => {
    w = w || {};
    const gpu = !!(w.navigator && w.navigator.gpu);
    let hdr = false; try { hdr = !!(w.matchMedia && w.matchMedia("(dynamic-range: high)").matches); } catch (e) {}
    return { gpu, hdr };
  };
  // brillo de una luz (1 = blanco SDR). En SDR, 1 (como hoy); apagada o cerrada, 0; el texto nunca pasa de 1.
  const brillo = ({ hdr, est, texto } = {}) => {
    if (est === "cerrado" || est === "apagada") return 0;
    if (texto || !hdr) return 1;
    return Math.min(TOPE, BRILLO[est] || 1.8);
  };
  // luces del mundo {x,y,r,est} -> halos en píxeles del lienzo {x,y,r,i,c} con la transform de la cámara T {a,ox,oy}
  const halos = (luces, T, { hdr, alfa = 1 } = {}) => {
    const out = [];
    for (const l of luces || []) {
      const b = brillo({ hdr, est: l.est }); if (b <= 0 || alfa <= 0) continue;
      out.push({ x: l.x * T.a + T.ox, y: l.y * T.a + T.oy, r: l.r * T.a, i: b * alfa, c: l.est === "fallo" ? [1, .35, .3] : [1, .9, .7] });
    }
    return out;
  };

  const WGSL = `
struct H { c: vec4f, r: vec4f };
@group(0) @binding(0) var<storage, read> hs: array<H>;
@group(0) @binding(1) var<uniform> tam: vec4f;
struct V { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) col: vec4f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V {
  let e = array<vec2f, 6>(vec2f(-1,-1), vec2f(1,-1), vec2f(-1,1), vec2f(-1,1), vec2f(1,-1), vec2f(1,1));
  let h = hs[ii]; let q = e[vi]; let px = h.r.xy + q * h.r.z;
  var o: V; o.p = vec4f(px.x / tam.x * 2.0 - 1.0, 1.0 - px.y / tam.y * 2.0, 0.0, 1.0); o.q = q; o.col = h.c; return o;
}
@fragment fn fs(v: V) -> @location(0) vec4f {
  let f = exp(-dot(v.q, v.q) * 3.0) * max(0.0, 1.0 - dot(v.q, v.q));
  return vec4f(v.col.rgb * v.col.a * f * 0.35, 0.0);   // alpha 0 + premultiplicada = se SUMA a lo de debajo (como "lighter")
}`;

  // instala la capa sobre el lienzo; devuelve {pinta(luces,T,alfa), activa()}. Sin GPU/HDR no crea nada.
  function instala({ lienzo, win, permitido = () => true } = {}) {   // v745: permitido() = false en el portátil (perfil-pintado.js)
    win = win || (typeof window !== "undefined" ? window : {});
    let cv = null, ctx = null, dev = null, pipe = null, buf = null, uni = null, cap = 0, bg = null, ultimo = null, arrancando = false;
    const quita = () => { if (cv && cv.parentNode) cv.parentNode.removeChild(cv); if (dev) try { dev.destroy(); } catch (e) {} cv = ctx = dev = pipe = buf = uni = bg = null; cap = 0; };
    async function arranca() {
      if (arrancando || cv || !permitido() || !activar(detecta(win)) || !lienzo) return; arrancando = true;
      try {
        const ad = await win.navigator.gpu.requestAdapter(); if (!ad) return;
        const d = await ad.requestDevice(); if (!permitido() || !activar(detecta(win))) { d.destroy(); return; }
        const c = win.document.createElement("canvas"); c.id = "rv-luces"; c.setAttribute("aria-hidden", "true");
        c.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;dynamic-range-limit:no-limit";
        const x = c.getContext("webgpu"); if (!x) { d.destroy(); return; }
        x.configure({ device: d, format: "rgba16float", colorSpace: "display-p3", toneMapping: { mode: "extended" }, alphaMode: "premultiplied" });
        const m = d.createShaderModule({ code: WGSL });
        pipe = d.createRenderPipeline({ layout: "auto", vertex: { module: m, entryPoint: "vs" },
          fragment: { module: m, entryPoint: "fs", targets: [{ format: "rgba16float", blend: { color: { srcFactor: "one", dstFactor: "one", operation: "add" }, alpha: { srcFactor: "one", dstFactor: "one", operation: "add" } } }] },
          primitive: { topology: "triangle-list" } });
        uni = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        d.lost.then(() => { if (dev === d) { dev = null; quita(); } });   // driver, suspensión: vuelta al fallback 2D
        lienzo.parentNode.insertBefore(c, lienzo.nextSibling);
        cv = c; ctx = x; dev = d;
        if (ultimo) pinta(...ultimo);
      } catch (e) { quita(); } finally { arrancando = false; }
    }
    function pinta(luces, T, alfa = 1) {
      ultimo = [luces, T, alfa];
      if (!permitido()) { if (cv) quita(); return; }
      if (!cv) { if (activar(detecta(win))) arranca(); return; }
      if (cv.width !== T.W || cv.height !== T.H) { cv.width = T.W; cv.height = T.H; }
      const hs = halos(luces, T, { hdr: true, alfa }), n = hs.length;
      if (n > cap) { cap = Math.max(16, n * 2); buf = dev.createBuffer({ size: cap * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); bg = null; }
      if (!bg) bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }, { binding: 1, resource: { buffer: uni } }] });
      const f = new Float32Array(Math.max(1, n) * 8);
      hs.forEach((h, k) => f.set([h.c[0], h.c[1], h.c[2], h.i, h.x, h.y, h.r, 0], k * 8));
      dev.queue.writeBuffer(buf, 0, f); dev.queue.writeBuffer(uni, 0, new Float32Array([T.W, T.H, 0, 0]));
      const e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: "clear", storeOp: "store" }] });
      if (n) { p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(6, n); }
      p.end(); dev.queue.submit([e.finish()]);
    }
    try { const mq = win.matchMedia && win.matchMedia("(dynamic-range: high)"); if (mq && mq.addEventListener) mq.addEventListener("change", () => { if (activar(detecta(win))) arranca(); else quita(); }); } catch (e) {}
    return { pinta, activa: () => !!cv };
  }

  const api = { activar, detecta, brillo, halos, instala, TOPE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.LucesHDR = api;
})(typeof window !== "undefined" ? window : this);
