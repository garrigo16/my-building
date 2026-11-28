// adjuntos.js - v656 (26/11, Humano: «que se pueda meter imágenes y vídeos… como te hago a ti»). Pegar (Ctrl+V), arrastrar o 📎 en la
// caja de escribir de un hilo. POST /api/adjunto guarda el fichero EN LOCAL (~/.canal-logs/adjuntos/AAAA-MM-DD/<hora>-<azar>-<nombre>)
// y /api/enviar lleva sus ids: a Slack solo sale «📎 nombre (adjunto local)», nunca el fichero; a Claude, las rutas para leerlas con
// Read; de un vídeo, ffmpeg saca en segundo plano (sin ventana) una hoja de contactos y 5 fotogramas que van como imágenes con la ruta.
// Defensas, las de /api/apuntes: Host local o Tailscale, Origin + Sec-Fetch-Site same-origin, clave del arranque (cabecera
// X-Oficina-Clave: el cuerpo es el fichero tal cual).
// v656b: cualquier fichero normal (PDF, Word, Excel, PowerPoint, zip, audio, texto…): el tipo por los primeros bytes (detecta()), nunca por
// la extensión; ejecutables y scripts fuera con un mensaje claro; límite por clase (LIMITE); rotación de la carpeta por tamaño (rota()).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process");

const MB = 1024 * 1024;
// v656b (26/11, Humano: «añadiendo PDF y otros ficheros»): cualquier fichero normal. El TIPO lo dicen los primeros bytes (nunca la
// extensión ni el Content-Type, que puede mentir), la extensión del fichero guardado la pone ese tipo y nada ejecutable entra.
const LIMITE = { imagen: 25 * MB, video: 200 * MB, audio: 100 * MB, documento: 50 * MB, archivo: 100 * MB, texto: 10 * MB };
const MAXIMO = Math.max(...Object.values(LIMITE));
const at = (b, i, hex) => b.length >= i + hex.length / 2 && b.slice(i, i + hex.length / 2).toString("hex") === hex;
const asc = (b, i, t) => b.length >= i + t.length && b.slice(i, i + t.length).toString("latin1") === t;
// extensiones que se ejecutan (o se abren con algo que ejecuta) en Windows, Mac o Linux: fuera aunque el contenido parezca otra cosa
const EJECUTABLES = new Set(("exe dll com scr pif cpl msi msp mst msc msix msixbundle appx appxbundle appref-ms application gadget sys drv ocx " +
  "bat cmd ps1 psm1 psd1 ps1xml psc1 vbs vbe js jse mjs cjs wsf wsh wsc ws hta lnk url reg inf scf sct shb shs chm jar jnlp class " +
  "sh bash zsh csh ksh fish command py pyw pyc pyz rb pl php lua tcl app dmg pkg deb rpm apk xapk ipa run bin elf out iso img vhd vhdx " +
  "xpi crx vsix nupkg docm xlsm pptm dotm xltm potm ppam xlam sldm").split(/\s+/));
const extDe = (n) => { const m = /\.([A-Za-z0-9-]{1,12})$/.exec(String(n || "").trim()); return m ? m[1].toLowerCase() : ""; };
const nombreCrudo = (n) => { try { return decodeURIComponent(String(n || "")); } catch (e) { return String(n || ""); } };
const NO_EJEC = (que) => `no se admiten ejecutables ni scripts (${que}): por seguridad no se guarda`;
// ¿parece texto? sin bytes nulos ni de control raros en el trozo leído
function esTexto(b) {
  if (!b.length) return false;
  let raros = 0; for (const c of b) { if (c === 0) return false; if (c < 9 || (c > 13 && c < 32)) raros++; }
  return raros / b.length < 0.02;
}
const TEXTO_OK = new Set(["txt", "csv", "tsv", "md", "json", "log", "xml", "yaml", "yml", "ini", "srt", "vtt"]);
const OLE_OK = new Set(["doc", "xls", "ppt", "msg"]), ZIP_OK = new Set(["docx", "xlsx", "pptx", "odt", "ods", "odp", "epub", "zip"]);
// detecta(primeros bytes, nombre que trae) → { clase, ext } o { error } (415). El nombre solo sirve para rechazar ejecutables y para
// elegir entre formatos que comparten firma (un .xlsx y un .docx son los dos un zip).
function detecta(b, nombre) {
  const e = extDe(nombreCrudo(nombre));
  if (EJECUTABLES.has(e)) return { error: NO_EJEC("." + e) };
  if (at(b, 0, "4d5a")) return { error: NO_EJEC("programa de Windows") };
  if (at(b, 0, "7f454c46")) return { error: NO_EJEC("programa de Linux") };
  if (["feedface", "feedfacf", "cefaedfe", "cffaedfe", "cafebabe"].some((h) => at(b, 0, h))) return { error: NO_EJEC("programa de Mac o Java") };
  if (asc(b, 0, "#!")) return { error: NO_EJEC("script") };
  if (at(b, 0, "89504e470d0a1a0a")) return { clase: "imagen", ext: "png" };
  if (at(b, 0, "ffd8ff")) return { clase: "imagen", ext: "jpg" };
  if (asc(b, 0, "GIF8")) return { clase: "imagen", ext: "gif" };
  if (asc(b, 0, "RIFF") && asc(b, 8, "WEBP")) return { clase: "imagen", ext: "webp" };
  if (asc(b, 0, "RIFF") && asc(b, 8, "WAVE")) return { clase: "audio", ext: "wav" };
  if (asc(b, 0, "RIFF") && asc(b, 8, "AVI ")) return { clase: "video", ext: "avi" };
  if (asc(b, 0, "BM") && at(b, 6, "00000000")) return { clase: "imagen", ext: "bmp" };
  if (at(b, 0, "49492a00") || at(b, 0, "4d4d002a")) return { clase: "imagen", ext: "tif" };
  if (asc(b, 4, "ftyp")) {
    const marca = b.slice(8, 12).toString("latin1");
    if (/^(heic|heix|hevc|mif1|msf1)$/.test(marca)) return { clase: "imagen", ext: "heic" };
    if (/^avif/.test(marca)) return { clase: "imagen", ext: "avif" };
    if (/^M4A |^M4B /.test(marca)) return { clase: "audio", ext: "m4a" };
    if (/^qt  /.test(marca)) return { clase: "video", ext: "mov" };
    return { clase: "video", ext: "mp4" };
  }
  if (["moov", "mdat", "wide", "free"].some((t) => asc(b, 4, t))) return { clase: "video", ext: "mov" };
  if (at(b, 0, "1a45dfa3")) return { clase: "video", ext: b.includes(Buffer.from("webm")) ? "webm" : "mkv" };
  if (asc(b, 0, "ID3") || at(b, 0, "fffb") || at(b, 0, "fff3") || at(b, 0, "fff2")) return { clase: "audio", ext: "mp3" };
  if (asc(b, 0, "OggS")) return { clase: "audio", ext: "ogg" };
  if (asc(b, 0, "fLaC")) return { clase: "audio", ext: "flac" };
  if (asc(b, 0, "%PDF-")) return { clase: "documento", ext: "pdf" };
  if (asc(b, 0, "{\rtf")) return { clase: "documento", ext: "rtf" };
  if (at(b, 0, "d0cf11e0a1b11ae1")) return { clase: "documento", ext: OLE_OK.has(e) ? e : "doc" };   // Word/Excel/PowerPoint viejos, Outlook
  if (at(b, 0, "504b0304") || at(b, 0, "504b0506")) {
    if (b.includes(Buffer.from("META-INF/MANIFEST.MF")) || b.includes(Buffer.from("AndroidManifest.xml"))) return { error: NO_EJEC("paquete Java o Android") };
    const d = b.includes(Buffer.from("word/")) ? "docx" : b.includes(Buffer.from("xl/")) ? "xlsx" : b.includes(Buffer.from("ppt/")) ? "pptx" : "";
    const ext = d || (ZIP_OK.has(e) ? e : "zip");
    return { clase: ext === "zip" ? "archivo" : "documento", ext };
  }
  if (at(b, 0, "377abcaf271c")) return { clase: "archivo", ext: "7z" };
  if (asc(b, 0, "Rar!")) return { clase: "archivo", ext: "rar" };
  if (at(b, 0, "1f8b")) return { clase: "archivo", ext: "gz" };
  if (esTexto(b)) return { clase: "texto", ext: TEXTO_OK.has(e) ? e : "txt" };   // un .svg o un .html se guardan como .txt: no se ejecutan
  return { error: "no reconozco el tipo de fichero (vale imagen, vídeo, audio, PDF, Word, Excel, PowerPoint, zip, 7z, rar o texto)" };
}
const CLASES_EXT = {};
for (const [c, xs] of Object.entries({ imagen: "png jpg gif webp bmp tif heic avif", video: "mp4 mov webm mkv avi", audio: "wav mp3 ogg flac m4a",
  documento: "pdf rtf doc xls ppt msg docx xlsx pptx odt ods odp epub", archivo: "zip 7z rar gz", texto: [...TEXTO_OK].join(" ") })) for (const x of xs.split(" ")) CLASES_EXT[x] = c;
const claseDeRuta = (f) => CLASES_EXT[extDe(f)] || "documento";
const NOMBRE_CLASE = { imagen: "una imagen", video: "un vídeo", audio: "un audio", documento: "un documento", archivo: "un comprimido", texto: "un texto" };
// nombre para enseñar y para el fichero: sin carpetas ni raros, con la extensión del TIPO (no la que diga el nombre)
function nombreLimpio(n, ext) {
  let s = ""; try { s = decodeURIComponent(String(n || "")); } catch (e) { s = String(n || ""); }
  s = path.basename(s.replace(/\\/g, "/")).replace(/\.[A-Za-z0-9]{1,5}$/, "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60) || "adjunto";
  return `${s}.${ext}`;
}
const dia = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hhmmss = (d = new Date()) => [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, "0")).join("");
const ID_OK = /^\d{4}-\d{2}-\d{2}\/[\w.-]{1,120}$/;
const esVideo = (f) => claseDeRuta(f) === "video";
const dirFotos = (ruta) => ruta.replace(/\.[^.\\/]+$/, "") + "-fotogramas";

// ---------- fotogramas de un vídeo (ffmpeg en segundo plano, sin ventana) ----------
const FFMPEG = () => process.env.OFICINA_FFMPEG || "ffmpeg", FFPROBE = () => process.env.OFICINA_FFPROBE || "ffprobe";
function corre(exe, args, tope = 120e3) {
  return new Promise((ok) => {
    let out = "", p; try { p = spawn(exe, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return ok({ rc: -1, out: "" }); }
    const t = setTimeout(() => { try { p.kill(); } catch (e) {} }, tope);
    p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", () => {});
    p.on("error", () => { clearTimeout(t); ok({ rc: -1, out }); }); p.on("close", (rc) => { clearTimeout(t); ok({ rc, out }); });
  });
}
const enMarcha = new Map();   // ruta del vídeo → promesa de { contactos, fotos[] }
function fotogramas(ruta, n = 5) {
  if (enMarcha.has(ruta)) return enMarcha.get(ruta);
  const p = (async () => {
    const d = dirFotos(ruta); fs.mkdirSync(d, { recursive: true });
    const pr = await corre(FFPROBE(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", ruta], 30e3);
    const dur = Math.max(0, parseFloat(pr.out) || 0);
    const fotos = [];
    for (let i = 1; i <= n; i++) {
      const t = dur ? (dur * (i - 0.5)) / n : i - 1, f = path.join(d, `fotograma-${i}.jpg`);
      const r = await corre(FFMPEG(), ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", ruta, "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", f]);
      if (r.rc === 0 && fs.existsSync(f)) fotos.push(f);
    }
    const c = path.join(d, "contactos.jpg");
    const r = await corre(FFMPEG(), ["-v", "error", "-y", "-i", ruta, "-vf", `fps=${dur ? (12 / dur).toFixed(4) : 1},scale=320:-2,tile=4x3`, "-frames:v", "1", "-q:v", "4", c]);
    const hecho = { contactos: r.rc === 0 && fs.existsSync(c) ? c : "", fotos, dur };
    try { fs.writeFileSync(path.join(d, "hecho.json"), JSON.stringify(hecho)); } catch (e) {}
    return hecho;
  })().catch(() => ({ contactos: "", fotos: [], dur: 0 }));
  enMarcha.set(ruta, p); p.then(() => setTimeout(() => enMarcha.delete(ruta), 600e3).unref());
  return p;
}
// lo ya sacado (otra oficina, tras un reinicio): hecho.json; si no, se saca ahora
function fotogramasDe(ruta) {
  if (enMarcha.has(ruta)) return enMarcha.get(ruta);
  try { return Promise.resolve(JSON.parse(fs.readFileSync(path.join(dirFotos(ruta), "hecho.json"), "utf8"))); } catch (e) {}
  return fotogramas(ruta);
}

// ---------- ids que llegan con /api/enviar → adjuntos de verdad (nada fuera de la carpeta) ----------
function resuelve(ids, dir) {
  if (ids === undefined || ids === null) return { adjs: [] };
  if (!Array.isArray(ids) || ids.length > 10) return { error: "adjuntos no válidos" };
  const adjs = [];
  for (const id of ids) {
    if (typeof id !== "string" || !ID_OK.test(id) || id.includes("..")) return { error: "adjunto desconocido" };
    const ruta = path.join(dir, ...id.split("/"));
    if (!ruta.startsWith(path.resolve(dir) + path.sep)) return { error: "adjunto desconocido" };
    let st; try { st = fs.statSync(ruta); } catch (e) { return { error: "adjunto desconocido" }; }
    if (!st.isFile()) return { error: "adjunto desconocido" };
    adjs.push({ id, ruta, nombre: id.split("/")[1].replace(/^\d{6}-[0-9a-f]{6}-/, ""), tipo: claseDeRuta(ruta), bytes: st.size });
  }
  return { adjs };
}
// lo que sale a Slack: solo la mención, nunca el fichero ni la ruta
const textoSlack = (adjs) => adjs.map((a) => `📎 ${a.nombre} (adjunto local)`).join("\n");
// lo que reciben las IAs que corren en este PC (Claude): las rutas, y de cada vídeo sus fotogramas. espera: lo que se aguarda a ffmpeg.
const COMO_LEER = {
  imagen: "imagen", audio: "audio (no lo puedes oír: di qué es por el nombre y el tamaño, o sácale datos con ffprobe)",
  texto: "texto (léelo con Read)", archivo: "comprimido (lista su contenido sin extraer nada ejecutable)",
};
const kb = (n) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function queDocumento(a) {
  const e = extDe(a.ruta);
  if (e === "pdf") return "PDF (léelo con Read; si es largo, por páginas)";
  if (/^(docx|odt|doc|rtf)$/.test(e)) return "documento de Word (sácale el texto: un .docx es un zip con word/document.xml)";
  if (/^(xlsx|ods|xls)$/.test(e)) return "hoja de Excel (sácale las celdas: un .xlsx es un zip con xl/sharedStrings.xml y xl/worksheets/)";
  if (/^(pptx|odp|ppt)$/.test(e)) return "presentación (un .pptx es un zip con ppt/slides/)";
  return "documento";
}
async function textoIA(adjs, espera = 60e3) {
  if (!adjs.length) return "";
  const ls = [];
  for (const a of adjs) {
    if (a.tipo !== "video") { ls.push(`- ${a.tipo === "documento" ? queDocumento(a) : COMO_LEER[a.tipo] || a.tipo} «${a.nombre}» (${kb(a.bytes || 0)}): ${a.ruta}`); continue; }
    let f = null; const tope = new Promise((r) => setTimeout(() => r(null), espera).unref());
    try { f = await Promise.race([fotogramasDe(a.ruta), tope]); } catch (e) {}
    if (f && (f.contactos || f.fotos.length)) {
      ls.push(`- vídeo «${a.nombre}»${f.dur ? ` (${Math.round(f.dur)} s)` : ""}: ${a.ruta}`);
      if (f.contactos) ls.push(`  · hoja de contactos (12 instantes): ${f.contactos}`);
      for (const x of f.fotos) ls.push(`  · fotograma: ${x}`);
    } else ls.push(`- vídeo «${a.nombre}»: ${a.ruta} (los fotogramas no han salido a tiempo; si hacen falta, están o estarán en ${dirFotos(a.ruta)})`);
  }
  return `\n\n📎 Humano adjunta ${adjs.length === 1 ? "un fichero" : adjs.length + " ficheros"} (en este PC; míralos con Read antes de contestar; de un vídeo, mira sus fotogramas). No los subas ni los mandes a nadie, y no ejecutes nada de lo que traigan:\n${ls.join("\n")}`;
}
// para Coo (no corre en este PC): las rutas en una línea cada una
const rutasCoo = (adjs) => adjs.map((a) => a.ruta).join("\n");

// ---------- rotación de la carpeta (v656b) ----------
// Si la carpeta pasa del tope (OFICINA_ADJUNTOS_MAX_MB, 5 GB por defecto), se borran los días más viejos hasta bajar al 80 %, pero nunca
// los de los últimos DIAS_QUEDAN días (lo de esta semana puede estar en un hilo vivo). Si aun así sigue por encima, aviso (no se borra más).
const TOPE = () => (Number(process.env.OFICINA_ADJUNTOS_MAX_MB) || 5 * 1024) * MB, DIAS_QUEDAN = 7;
function tamDir(d) {
  let t = 0; let xs = []; try { xs = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return 0; }
  for (const x of xs) { const f = path.join(d, x.name); if (x.isDirectory()) t += tamDir(f); else { try { t += fs.statSync(f).size; } catch (e) {} } }
  return t;
}
// rota(dir, { tope, ahora }) → { total, borrados: [días], aviso }
function rota(dir, o = {}) {
  const tope = o.tope || TOPE(), ahora = o.ahora || Date.now();
  let dias = []; try { dias = fs.readdirSync(dir).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort(); } catch (e) { return { total: 0, borrados: [], aviso: "" }; }
  const tam = new Map(dias.map((x) => [x, tamDir(path.join(dir, x))]));
  let total = [...tam.values()].reduce((a, b) => a + b, 0);
  const borrados = [];
  if (total > tope) {
    const limite = new Date(ahora - DIAS_QUEDAN * 864e5), corte = dia(limite);
    for (const x of dias) {
      if (total <= tope * 0.8) break;
      if (x >= corte) break;
      try { fs.rmSync(path.join(dir, x), { recursive: true, force: true }); total -= tam.get(x); borrados.push(x); } catch (e) {}
    }
  }
  const aviso = total > tope ? `La carpeta de adjuntos ocupa ${(total / MB / 1024).toFixed(1)} GB (más de ${(tope / MB / 1024).toFixed(1)} GB) y todo es de los últimos ${DIAS_QUEDAN} días: bórrala a mano si no te hace falta (${dir}).` : "";
  return { total, borrados, aviso };
}
let ultimaRota = 0, ultimoAviso = "";
function rotaDeVezEnCuando(dir, anota) {
  if (Date.now() - ultimaRota < 600e3) return ultimoAviso;
  ultimaRota = Date.now();
  try { const r = rota(dir); if (r.borrados.length && anota) anota(`adjuntos: rotación, borrados los días ${r.borrados.join(", ")}`); if (r.aviso && anota) anota("adjuntos: " + r.aviso); ultimoAviso = r.aviso; } catch (e) {}
  return ultimoAviso;
}

// ---------- POST /api/adjunto ----------
// o: { dir, clave, hostOk, origenOk, postLocal, conTurno, sinTurno, anota }
const CABEZA = 4096;   // lo que se lee antes de decidir el tipo (texto o zip necesitan algo más que la firma)
function ruta(req, res, o) {
  const fin = (code, x) => { if (res.headersSent) return; res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...(code >= 400 ? { Connection: "close" } : {}) }); res.end(JSON.stringify(x)); };
  const corta = (code, x) => { fin(code, x); res.on("finish", () => { try { req.destroy(); } catch (e) {} }); };
  if (req.method !== "POST") return corta(405, { ok: false, error: "solo POST" });
  if (!o.postLocal(req)) return corta(403, { ok: false, error: "origen no permitido" });
  if (o.conTurno && !o.conTurno()) return corta(423, { ok: false, error: o.sinTurno ? o.sinTurno() : "sin turno" });
  if (req.headers["x-oficina-clave"] !== o.clave) return corta(403, { ok: false, error: "clave" });
  const crudo = req.headers["x-nombre"], ePedida = extDe(nombreCrudo(crudo));
  if (EJECUTABLES.has(ePedida)) return corta(415, { ok: false, error: NO_EJEC("." + ePedida) });   // sin leer nada
  const largo = +req.headers["content-length"];
  const grande = (clase) => `demasiado grande (máximo ${LIMITE[clase] / MB} MB para ${NOMBRE_CLASE[clase]})`;
  if (largo > MAXIMO) return corta(413, { ok: false, error: `demasiado grande (máximo ${MAXIMO / MB} MB)` });
  const ahora = new Date(), d = dia(ahora), azar = crypto.randomBytes(3).toString("hex"), carpeta = path.join(o.dir, d);
  const parte = path.join(carpeta, `${hhmmss(ahora)}-${azar}.parte`);
  try { fs.mkdirSync(carpeta, { recursive: true }); } catch (e) { return corta(500, { ok: false, error: "no se pudo guardar" }); }
  const w = fs.createWriteStream(parte); let n = 0, cabeza = Buffer.alloc(0), tipo = null, malo = false, max = MAXIMO;
  const tira = (code, x) => { if (malo) return; malo = true; req.unpipe && req.unpipe(); w.destroy(); fs.rm(parte, { force: true }, () => {}); corta(code, x); };
  const decide = () => {   // con la cabeza ya leída (o el fichero entero si es más corto): tipo y límite
    tipo = detecta(cabeza, crudo);
    if (tipo.error) return tira(415, { ok: false, error: tipo.error });
    max = LIMITE[tipo.clase];
    if (largo > max || n > max) return tira(413, { ok: false, error: grande(tipo.clase) });
  };
  w.on("error", () => tira(500, { ok: false, error: "no se pudo guardar" }));
  req.on("data", (c) => {
    if (malo) return; n += c.length;
    if (n > max) return tira(413, { ok: false, error: tipo ? grande(tipo.clase) : `demasiado grande (máximo ${MAXIMO / MB} MB)` });
    if (!tipo) { cabeza = Buffer.concat([cabeza, c]).slice(0, CABEZA); if (cabeza.length >= CABEZA) { decide(); if (malo) return; } }
    if (!w.write(c)) { req.pause(); w.once("drain", () => req.resume()); }
  });
  req.on("aborted", () => tira(400, { ok: false, error: "subida cortada" }));
  req.on("end", () => {
    if (malo) return;
    if (!n) return tira(415, { ok: false, error: "el fichero está vacío" });
    if (!tipo) { decide(); if (malo) return; }
    const { clase, ext } = tipo, nombre = nombreLimpio(crudo, ext), fich = `${hhmmss(ahora)}-${azar}-${nombre}`, final = path.join(carpeta, fich);
    w.end(() => {
      try { fs.renameSync(parte, final); } catch (e) { return tira(500, { ok: false, error: "no se pudo guardar" }); }
      const id = `${d}/${fich}`;
      if (o.anota) o.anota(`adjunto guardado ${id} (${clase}, ${n} bytes)`);
      if (clase === "video") fotogramas(final);   // en segundo plano: /api/enviar lo espera si aún no ha acabado
      const aviso = rotaDeVezEnCuando(o.dir, o.anota);
      fin(200, { ok: true, id, ruta: final, nombre, tipo: clase, bytes: n, ...(aviso ? { aviso } : {}) });
    });
  });
}

module.exports = { ruta, resuelve, textoSlack, textoIA, rutasCoo, fotogramas, fotogramasDe, nombreLimpio, detecta, rota, claseDeRuta, LIMITE, EJECUTABLES, ID_OK, dirFotos };
