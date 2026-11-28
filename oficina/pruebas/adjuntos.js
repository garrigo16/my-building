// adjuntos.js - v656 (26/11, Humano: «que se pueda meter imágenes y vídeos… como te hago a ti»). Sin navegador, con la oficina de verdad
// en un proceso hijo aislado (oficina-hija.js: Slack falso, nada sale del equipo):
//   · POST /api/adjunto: solo desde la página (Host, Origin, Sec-Fetch-Site), con la clave del arranque, solo imagen o vídeo (tipo y
//     primeros bytes), 25 MB imagen y 200 MB vídeo; se guarda en ~/.canal-logs/adjuntos/AAAA-MM-DD/ con nombre único;
//   · de un vídeo (mp4 hecho con ffmpeg), hoja de contactos y 5 fotogramas;
//   · /api/enviar con adjuntos: a Slack solo «📎 nombre (adjunto local)» (ni el fichero ni la ruta, ninguna subida); a Claude, las rutas
//     de la imagen, del vídeo y de sus fotogramas; un id de fuera de la carpeta, no.
// Antes: rojo (no hay /api/adjunto). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { arranca, medios } = require("./oficina-hija.js");

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v656: adjuntos (imágenes y vídeos) en la caja de escribir, guardados en local");
  const A = require("../adjuntos.js");
  await prueba("v656: nombres limpios con la extensión del tipo; ids solo de la carpeta de adjuntos", () => {
    igual(A.nombreLimpio(encodeURIComponent("..\\..\\Captura de pantalla 2026-11-26 á las 10.png"), "png"), "Captura-de-pantalla-2026-11-26-a-las-10.png", "nombre");
    igual(A.nombreLimpio("virus.exe", "jpg"), "virus.jpg", "la extensión la pone el tipo");
    igual(A.nombreLimpio("", "mp4"), "adjunto.mp4", "sin nombre");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "adj-ids-")); fs.mkdirSync(path.join(dir, "2026-11-26")); fs.writeFileSync(path.join(dir, "2026-11-26", "101010-abcdef-x.png"), "x");
    igual(A.resuelve(["2026-11-26/101010-abcdef-x.png"], dir).adjs.map((a) => [a.nombre, a.tipo]), [["x.png", "imagen"]], "uno bueno");
    for (const malo of [["../secreto.txt"], ["2026-11-26/../../x"], ["C:/Windows/win.ini"], ["2026-11-26/no-esta.png"], "x", [1]])
      igual(!!A.resuelve(malo, dir).error, true, "no vale " + JSON.stringify(malo));
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const W = fs.mkdtempSync(path.join(os.tmpdir(), "adj-medios-")), M = medios(W);
  if (!M) { console.log("  ⚠ sin ffmpeg: no se comprueban los adjuntos de punta a punta"); return; }
  const O = await arranca("adjuntos");
  try {
    await prueba("v656: POST /api/adjunto, defensas, tipos y tamaños; se guarda en local con nombre único", async () => {
      igual(O.listo, true, "la oficina hija está lista con el Slack falso"); if (!O.listo) return;
      const PNG = fs.readFileSync(M.png), cab = (o = {}) => ({ ...O.DE_LA_PAGINA, "Content-Type": "image/png", "X-Oficina-Clave": O.k, "X-Nombre": encodeURIComponent("captura de pantalla.png"), ...o });
      const sube = (buf, o) => O.pide("POST", "/api/adjunto", buf, cab(o));
      let r = await O.pide("POST", "/api/adjunto", PNG, { Host: `127.0.0.1:${O.puerto}`, "Content-Type": "image/png", "X-Oficina-Clave": O.k });
      igual([r.st, r.j && r.j.error], [403, "origen no permitido"], "sin Origin ni Sec-Fetch-Site (otra web o un script)");
      r = await sube(PNG, { Origin: "https://malo.example", "Sec-Fetch-Site": "cross-site" }); igual(r.st, 403, "desde otra web");
      r = await sube(PNG, { Host: "malo.example:80" }); igual(r.st, 403, "con otro Host");
      r = await sube(PNG, { "X-Oficina-Clave": "otra" }); igual([r.st, r.j && r.j.error], [403, "clave"], "con otra clave");
      r = await O.pide("GET", "/api/adjunto", null, O.DE_LA_PAGINA); igual(r.st, 405, "GET no");
      r = await sube(Buffer.from("MZ\x90\x00 esto es un exe"), { "Content-Type": "application/octet-stream" }); igual(r.st, 415, "un exe");
      r = await sube(Buffer.from("MZ\x90\x00 esto es un exe disfrazado de png"), {}); igual([r.st, /ejecutables/.test(r.j && r.j.error)], [415, true], "un exe que dice ser png");
      const grande = Buffer.alloc(25 * 1024 * 1024 + 1); PNG.copy(grande);
      r = await sube(grande); igual([r.st === 413 || r.st === 0, r.st === 413 ? /25 MB/.test(r.j.error) : true], [true, true], "imagen de más de 25 MB");
      r = await sube(PNG.slice(0, 50), { "Content-Type": "video/mp4", "Content-Length": String(200 * 1024 * 1024 + 1) }); igual([r.st, /200 MB/.test(r.j && r.j.error)], [413, true], "vídeo de más de 200 MB (por la cabecera, sin leerlo)");
      const nada = () => { try { return fs.readdirSync(O.ADJ).flatMap((x) => fs.readdirSync(path.join(O.ADJ, x))); } catch (e) { return []; } };
      for (let i = 0; i < 20 && nada().length; i++) await new Promise((x) => setTimeout(x, 100));
      igual(nada(), [], "nada de lo rechazado se ha quedado en el disco");
      // v656b: el tipo lo dicen los bytes, no el Content-Type: un png que dice ser vídeo se guarda como png; un svg (texto), como .txt
      r = await sube(PNG.slice(0, 100), { "Content-Type": "video/mp4" }); igual([r.st, r.j.tipo, path.extname(r.j.id)], [200, "imagen", ".png"], "un png que dice ser vídeo es un png");
      r = await sube(Buffer.from("<svg onload=alert(1)>"), { "Content-Type": "image/svg+xml", "X-Nombre": "logo.svg" }); igual([r.st, r.j.tipo, path.extname(r.j.id)], [200, "texto", ".txt"], "un svg se guarda como texto (nunca como svg)");
      fs.rmSync(O.ADJ, { recursive: true, force: true });
      r = await sube(PNG);
      igual([r.st, r.j.ok, r.j.tipo, r.j.nombre, r.j.bytes], [200, true, "imagen", "captura-de-pantalla.png", PNG.length], "una captura buena");
      casa(r.j.id, /^\d{4}-\d{2}-\d{2}\/\d{6}-[0-9a-f]{6}-captura-de-pantalla\.png$/, "id: día/hora-azar-nombre");
      igual([path.dirname(r.j.ruta) === path.join(O.ADJ, r.j.id.split("/")[0]), fs.readFileSync(r.j.ruta).equals(PNG)], [true, true], "guardada tal cual en ~/.canal-logs/adjuntos/AAAA-MM-DD/");
      const r2 = await sube(PNG); distinto(r2.j.id, r.j.id);
      igual(O.llamadas().filter((x) => x.m !== "conversations.history" && x.m !== "conversations.replies" && x.m !== "users.info" && x.m !== "auth.test").length, 0, "subir un adjunto no llama a Slack");
    });
    await prueba("v656: vídeo: se guarda y ffmpeg saca la hoja de contactos y 5 fotogramas (sin ventana)", async () => {
      if (!O.listo) throw new Error("sin oficina hija");
      const MP4 = fs.readFileSync(M.mp4);
      const r = await O.pide("POST", "/api/adjunto", MP4, { ...O.DE_LA_PAGINA, "Content-Type": "video/mp4", "X-Oficina-Clave": O.k, "X-Nombre": "prueba.mp4" });
      igual([r.st, r.j.tipo, r.j.nombre], [200, "video", "prueba.mp4"], "vídeo guardado");
      const d = A.dirFotos(r.j.ruta), hecho = path.join(d, "hecho.json");
      for (let i = 0; i < 120 && !fs.existsSync(hecho); i++) await new Promise((x) => setTimeout(x, 250));
      const h = JSON.parse(fs.readFileSync(hecho, "utf8"));
      igual([h.fotos.length, !!h.contactos, Math.round(h.dur)], [5, true, 4], "5 fotogramas, hoja de contactos y duración");
      for (const f of [h.contactos, ...h.fotos]) igual(fs.readFileSync(f).slice(0, 3).toString("hex"), "ffd8ff", "es un jpg: " + path.basename(f));
      O.video = r.j;
    });
    await prueba("v656: /api/enviar con adjuntos: a Slack solo «📎 nombre (adjunto local)»; a Claude, las rutas y los fotogramas; nada se sube", async () => {
      if (!O.listo || !O.video) throw new Error("sin oficina hija o sin vídeo");
      const img = await O.pide("POST", "/api/adjunto", fs.readFileSync(M.png), { ...O.DE_LA_PAGINA, "Content-Type": "image/png", "X-Oficina-Clave": O.k, "X-Nombre": "captura.png" });
      const envia = (o) => O.pide("POST", "/api/enviar", { k: O.k, hilo: O.RAIZ, ...o }, O.DE_LA_PAGINA);
      let r = await envia({ texto: "@Claude mira", adjuntos: ["../../.config/oficina-slack.env"] });
      igual([r.st, r.j.error], [400, "adjunto desconocido"], "un id de fuera de la carpeta");
      r = await envia({ texto: "", adjuntos: [] }); igual(r.st, 400, "sin texto y sin adjuntos, no");
      const antes = O.publicados().length;
      r = await envia({ texto: "@Claude mira la captura y el vídeo", adjuntos: [img.j.id, O.video.id] });
      igual([r.st, r.j.ok, (r.j.despierta || []).includes("Claude")], [200, true, true], "enviado y Claude despierto");
      const pub = O.publicados().slice(antes);
      igual(pub.map((x) => x.body.text), ["@Claude mira la captura y el vídeo\n📎 captura.png (adjunto local)\n📎 prueba.mp4 (adjunto local)"], "a Slack: el texto y solo la mención de cada adjunto");
      igual(JSON.stringify(pub).includes(O.d.replace(/\\/g, "\\\\")) || JSON.stringify(pub).includes("adjuntos"), false, "ni rutas ni carpetas en Slack");
      igual(O.llamadas().filter((x) => /^files\.|upload/i.test(x.m) || x.body === "BINARIO").length, 0, "ninguna subida de ficheros a Slack");
      const e = O.encargos().filter((x) => /mira la captura/.test(x.text)).pop();
      if (!e) throw new Error("no está el encargo de Claude");
      igual([e.text.includes(img.j.ruta), e.text.includes(O.video.ruta)], [true, true], "Claude recibe la ruta de la imagen y la del vídeo");
      const fot = A.dirFotos(O.video.ruta);
      igual([e.text.includes(path.join(fot, "contactos.jpg")), [1, 2, 3, 4, 5].every((i) => e.text.includes(path.join(fot, `fotograma-${i}.jpg`)))], [true, true], "y la hoja de contactos y los 5 fotogramas");
      casa(e.text, /míralos con Read/, "con la indicación de leerlos");
      igual([e.quien, e.oficina, e.escritura], ["Humano", true, false], "como mensaje de Humano, sin permiso de escritura");
      r = await envia({ texto: "", adjuntos: [img.j.id] });
      igual([r.st, O.publicados().slice(-1)[0].body.text], [200, "📎 captura.png (adjunto local)"], "solo la captura, sin texto: vale");
    });
  } finally { O.cierra(); fs.rmSync(W, { recursive: true, force: true }); }
};
const distinto = (a, b) => { if (a === b) throw new Error(`no debería repetirse «${b}»`); };
