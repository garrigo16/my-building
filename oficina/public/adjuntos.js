// adjuntos.js - v656 (26/11, Humano: «que se pueda meter imágenes y vídeos… como te hago a ti»). En la caja de escribir de un hilo
// (#p-txt, también en la vista móvil A, que usa la misma caja): pegar (Ctrl+V), arrastrar o 📎. Cada fichero se sube al momento a
// /api/adjunto (se guarda en el PC, nunca en Slack), sale en miniatura con su × para quitarlo y, al enviar, el mensaje lleva sus ids.
// v656b: cualquier fichero normal (PDF, Word, Excel, zip, audio, texto…; el servidor mira los primeros bytes); ejecutables y scripts, no.
// Aquí solo se adelanta el aviso (por la extensión y el tamaño máximo); quien decide es el servidor. window.ADJ: ids() (los ya subidos), subiendo() (cuántos faltan), limpia().
(function () {
  "use strict";
  const MB = 1024 * 1024, MAX = 200 * MB;
  const EJEC = /\.(exe|dll|com|scr|pif|cpl|msi|msp|msc|msix|appx|bat|cmd|ps1|psm1|vbs|vbe|js|jse|mjs|wsf|wsh|hta|lnk|url|reg|inf|jar|sh|py|pyw|rb|pl|php|app|dmg|pkg|deb|rpm|apk|iso|docm|xlsm|pptm)$/i;
  let lista = [];   // { n, file, url, estado: "subiendo"|"listo"|"error", id, error }
  let n = 0;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clase = (t) => (/^video\//.test(t) ? "video" : /^image\/(png|jpeg|gif|webp|bmp)$/.test(t) ? "imagen" : "fichero");
  const icono = (n) => (/\.pdf$/i.test(n) ? "PDF" : /\.(docx?|odt|rtf)$/i.test(n) ? "DOC" : /\.(xlsx?|ods|csv)$/i.test(n) ? "XLS" : /\.(pptx?|odp)$/i.test(n) ? "PPT" : /\.(zip|7z|rar|gz)$/i.test(n) ? "ZIP" : /\.(mp3|wav|ogg|flac|m4a)$/i.test(n) ? "♪" : "📄");
  const st = document.createElement("style");
  st.textContent = `
  #p-adj{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 6px}#p-adj:empty{display:none}
  #p-adj .adj{position:relative;width:76px;height:76px;border:1px solid var(--line,#ccc);border-radius:10px;overflow:hidden;background:light-dark(#f4f4f5,#27272a)}
  #p-adj .adj img,#p-adj .adj video{width:100%;height:100%;object-fit:cover;display:block}
  #p-adj .adj .adj-q{position:absolute;top:3px;right:3px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;font-size:15px;line-height:24px;padding:0;cursor:pointer}
  #p-adj .adj .adj-e{position:absolute;left:0;right:0;bottom:0;font-size:10.5px;line-height:1.25;padding:2px 4px;background:rgba(0,0,0,.6);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #p-adj .adj.error{border-color:#dc2626}#p-adj .adj.error .adj-e{background:#b91c1c}
  #p-adj .adj .adj-f{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:4px;gap:2px;text-align:center}
  #p-adj .adj .adj-f b{font-size:15px}#p-adj .adj .adj-f small{font-size:10px;line-height:1.15;word-break:break-all;max-height:3.5em;overflow:hidden}
  #p-adj .adj .adj-v{position:absolute;left:4px;top:4px;font-size:12px;background:rgba(0,0,0,.6);color:#fff;border-radius:6px;padding:0 4px}
  #p-clip{min-width:40px;cursor:pointer}
  .p-resp.adj-sobre{outline:2px dashed light-dark(#2563eb,#60a5fa);outline-offset:-4px}`;
  document.head.appendChild(st);

  function pinta() {
    const c = $("p-adj"); if (!c) return;
    c.innerHTML = lista.map((a) => `<div class="adj ${a.estado}" data-n="${a.n}" title="${esc(a.file.name || "")}">`
      + (clase(a.file.type) === "video" ? `<video src="${a.url}" muted preload="metadata"></video><span class="adj-v">▶</span>` : clase(a.file.type) === "imagen" ? `<img src="${a.url}" alt="${esc(a.file.name || "imagen")}">` : `<div class="adj-f"><b>${esc(icono(a.file.name || ""))}</b><small>${esc(a.file.name || "fichero")}</small></div>`)
      + `<button type="button" class="adj-q" aria-label="Quitar ${esc(a.file.name || "adjunto")}" title="Quitar">×</button>`
      + (a.estado === "subiendo" ? `<span class="adj-e">subiendo…</span>` : a.estado === "error" ? `<span class="adj-e">✖ ${esc(a.error || "error")}</span>` : "")
      + `</div>`).join("");
  }
  function aviso(t) { const r = $("p-res"); if (r) { r.className = "res ko"; r.textContent = t; } }
  async function sube(a) {
    try {
      const k = (typeof J !== "undefined" && J && J.envio && J.envio.k) || "";
      const r = await fetch("/api/adjunto", { method: "POST", body: a.file, headers: { "Content-Type": a.file.type || "application/octet-stream", "X-Oficina-Clave": k, "X-Nombre": encodeURIComponent(a.file.name || "") } });
      let j = {}; try { j = await r.json(); } catch (e) {}
      if (!r.ok || !j.ok) throw new Error(j.error || "error " + r.status);
      a.estado = "listo"; a.id = j.id; a.ruta = j.ruta; if (j.aviso) aviso("⚠ " + j.aviso);
    } catch (e) { a.estado = "error"; a.error = e.message; }
    pinta();
  }
  function anade(files) {
    for (const f of [...(files || [])]) {
      if (!f) continue;
      if (EJEC.test(f.name || "")) { aviso(`✖ «${f.name}»: no se admiten ejecutables ni scripts`); continue; }
      if (!f.size) { aviso(`✖ «${f.name || "fichero"}»: está vacío`); continue; }
      if (f.size > MAX) { aviso(`✖ «${f.name}»: demasiado grande (máximo ${MAX / MB} MB)`); continue; }
      if (lista.length >= 10) { aviso("✖ Como mucho 10 adjuntos por mensaje"); break; }
      const nombre = f.name || `captura-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}.${((f.type || "").split("/")[1] || "png").replace("jpeg", "jpg")}`;
      const file = f.name ? f : new File([f], nombre, { type: f.type });
      const a = { n: ++n, file, url: URL.createObjectURL(file), estado: "subiendo" };
      lista.push(a); sube(a);
    }
    pinta();
  }
  function quita(nn) { const a = lista.find((x) => x.n === nn); if (a) URL.revokeObjectURL(a.url); lista = lista.filter((x) => x.n !== nn); pinta(); }
  window.ADJ = {
    ids: () => lista.filter((a) => a.estado === "listo").map((a) => a.id),
    subiendo: () => lista.filter((a) => a.estado === "subiendo").length,
    errores: () => lista.filter((a) => a.estado === "error").length,
    limpia: () => { lista.forEach((a) => URL.revokeObjectURL(a.url)); lista = []; pinta(); },
    anade, lista: () => lista.map((a) => ({ nombre: a.file.name, estado: a.estado, id: a.id, ruta: a.ruta, error: a.error })),
  };

  function monta() {
    const ta = $("p-txt"), resp = ta && ta.closest(".p-resp"), fila = $("p-enviar") && $("p-enviar").parentNode;
    if (!ta || !resp || !fila || $("p-adj")) return;
    const c = document.createElement("div"); c.id = "p-adj"; c.setAttribute("aria-label", "Adjuntos"); resp.insertBefore(c, ta);
    const inp = document.createElement("input"); inp.type = "file"; inp.id = "p-fich"; inp.multiple = true; inp.hidden = true;
    const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.id = "p-clip"; b.textContent = "📎"; b.title = "Adjuntar imagen, vídeo, PDF u otro fichero (también puedes pegar con Ctrl+V o arrastrar)"; b.setAttribute("aria-label", "Adjuntar fichero");
    fila.insertBefore(b, $("p-enviar")); fila.appendChild(inp);
    b.addEventListener("click", () => inp.click());
    inp.addEventListener("change", () => { anade(inp.files); inp.value = ""; });
    c.addEventListener("click", (e) => { const q = e.target.closest(".adj-q"); if (q) quita(+q.closest(".adj").dataset.n); });
    ta.addEventListener("paste", (e) => {
      const cd = e.clipboardData; if (!cd) return;
      const fs = [...(cd.files || [])].length ? [...cd.files] : [...(cd.items || [])].filter((i) => i.kind === "file").map((i) => i.getAsFile()).filter(Boolean);
      if (!fs.length) return;   // texto: lo de siempre
      e.preventDefault(); anade(fs);
    });
    const hayFich = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files");
    resp.addEventListener("dragover", (e) => { if (!hayFich(e)) return; e.preventDefault(); resp.classList.add("adj-sobre"); });
    resp.addEventListener("dragleave", (e) => { if (!resp.contains(e.relatedTarget)) resp.classList.remove("adj-sobre"); });
    resp.addEventListener("drop", (e) => { if (!hayFich(e)) return; e.preventDefault(); resp.classList.remove("adj-sobre"); anade(e.dataTransfer.files); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", monta); else monta();
})();
