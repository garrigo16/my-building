// adjuntos-ficheros.js - v656b (26/11, Humano: «añadiendo PDF y otros ficheros»). Además de imágenes y vídeos, cualquier fichero normal:
//   · el tipo lo dicen los primeros bytes (nunca la extensión ni el Content-Type); la extensión del guardado la pone ese tipo;
//   · nada ejecutable: exe, msi, bat, ps1, scripts con #!, paquetes Java/Android… → 415 con un mensaje claro, y nada en el disco;
//   · límite por clase (documento 50 MB, imagen 25, vídeo 200…);
//   · rotación de la carpeta: por encima del tope se borran los días más viejos (nunca los de la última semana) y, si no basta, aviso;
//   · /api/enviar con un PDF: a Slack solo «📎 nombre (adjunto local)»; a Claude, la ruta y cómo leerlo.
// Antes: rojo (sobre main no hay adjuntos.js; con el v656 de solo imágenes y vídeos, un PDF da 415). Después: verde.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
// un zip mínimo con el nombre de su primera entrada (lo que miran detecta() y Word/Excel)
const zip = (nombre) => { const h = Buffer.alloc(30); h.write("504b0304", 0, "hex"); h.writeUInt16LE(nombre.length, 26); return Buffer.concat([h, Buffer.from(nombre), Buffer.from("contenido")]); };

module.exports = async ({ prueba, igual, casa }) => {
  console.log("v656b: adjuntos de cualquier fichero (PDF, Office, zip…), sin ejecutables, con límite y rotación");
  let A = null; try { A = require("../adjuntos.js"); } catch (e) {}
  await prueba("v656b: el tipo por los primeros bytes: PDF, Word, Excel, zip, 7z, audio, texto; la extensión del nombre no manda", () => {
    if (!A || !A.detecta) throw new Error("no hay detecta() en oficina/adjuntos.js");
    const d = (b, n) => { const r = A.detecta(Buffer.isBuffer(b) ? b : Buffer.from(b), n); return r.error ? "✖" : `${r.clase}/${r.ext}`; };
    igual(d(PDF, "factura.pdf"), "documento/pdf", "PDF");
    igual(d(PDF, "factura.jpg"), "documento/pdf", "un PDF llamado .jpg sigue siendo PDF");
    igual(d(zip("word/document.xml"), "carta.docx"), "documento/docx", "Word");
    igual(d(zip("xl/workbook.xml"), "cuentas"), "documento/xlsx", "Excel sin extensión");
    igual(d(zip("ppt/presentation.xml"), "x.pptx"), "documento/pptx", "PowerPoint");
    igual(d(zip("fotos/a.jpg"), "fotos.zip"), "archivo/zip", "zip");
    igual(d(zip("fotos/a.jpg"), "fotos.raro"), "archivo/zip", "zip con otra extensión");
    igual(d(Buffer.from("377abcaf271c0004", "hex"), "a.7z"), "archivo/7z", "7z");
    igual(d(Buffer.from("d0cf11e0a1b11ae10000", "hex"), "viejo.xls"), "documento/xls", "Excel viejo");
    igual(d("ID3\x03\x00\x00\x00", "nota.mp3"), "audio/mp3", "mp3");
    igual(d("fecha;importe\n2026-11-26;10\n", "datos.csv"), "texto/csv", "csv");
    igual(d("hola, esto son unas notas\n", "notas.loquesea"), "texto/txt", "texto con otra extensión → .txt");
    igual(d("<html><script>alert(1)</script></html>", "pagina.html"), "texto/txt", "html → .txt (no se abre en el navegador)");
  });
  await prueba("v656b: nada ejecutable (exe, msi, bat, ps1, scripts, jar…), con un mensaje claro; ni un binario desconocido", () => {
    if (!A || !A.detecta) throw new Error("no hay detecta() en oficina/adjuntos.js");
    const err = (b, n) => (A.detecta(Buffer.isBuffer(b) ? b : Buffer.from(b), n).error || "");
    for (const [b, n] of [["MZ\x90\x00\x03", "setup.pdf"], ["MZ\x90\x00", "programa"], ["\x7fELF\x02\x01", "bin"], ["#!/bin/bash\nrm -rf /\n", "notas.txt"],
      [PDF, "instalador.exe"], [Buffer.from("d0cf11e0a1b11ae1", "hex"), "setup.msi"], ["@echo off\ndel *.*\n", "limpia.bat"], ["Remove-Item -Recurse C:\\\n", "x.ps1"],
      ["WScript.Echo 1", "x.vbs"], ["alert(1)", "x.js"], [zip("META-INF/MANIFEST.MF"), "app.zip"], [zip("AndroidManifest.xml"), "x.zip"], [zip("word/document.xml"), "macro.docm"]])
      casa(err(b, n), /no se admiten ejecutables ni scripts/, `rechazado ${n}`);
    casa(err(Buffer.from([0, 1, 2, 3, 0, 0, 255, 254, 0, 9]), "x.dat"), /no reconozco el tipo/, "binario desconocido");
    igual(A.detecta(Buffer.from("hola"), encodeURIComponent("informe final.PS1")).error ? "✖" : "ok", "✖", "la extensión en mayúsculas y codificada también");
  });
  await prueba("v656b: límites por clase y clase de un adjunto ya guardado por su extensión", () => {
    if (!A || !A.LIMITE || !A.claseDeRuta) throw new Error("no hay LIMITE/claseDeRuta");
    const MB = 1024 * 1024;
    igual([A.LIMITE.imagen, A.LIMITE.video, A.LIMITE.documento, A.LIMITE.archivo, A.LIMITE.texto].map((x) => x / MB), [25, 200, 50, 100, 10], "MB");
    igual(["a.pdf", "a.xlsx", "a.zip", "a.mp4", "a.png", "a.csv", "a.mp3"].map(A.claseDeRuta), ["documento", "documento", "archivo", "video", "imagen", "texto", "audio"], "clases");
  });
  await prueba("v656b: rotación: por encima del tope se borran los días más viejos (no los de la última semana); si no basta, aviso", () => {
    if (!A || !A.rota) throw new Error("no hay rota() en oficina/adjuntos.js");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "adj-rota-")), ahora = new Date("2026-11-26T12:00:00").getTime();
    const dia = (n) => { const d = new Date(ahora - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const pon = (n, kb) => { fs.mkdirSync(path.join(dir, dia(n)), { recursive: true }); fs.writeFileSync(path.join(dir, dia(n), "x.bin"), Buffer.alloc(kb * 1024)); };
    try {
      pon(40, 400); pon(20, 400); pon(10, 400); pon(3, 300); pon(0, 300);   // 1800 KB
      let r = A.rota(dir, { tope: 5000 * 1024, ahora });
      igual([r.borrados, r.aviso], [[], ""], "por debajo del tope no se toca nada");
      r = A.rota(dir, { tope: 1500 * 1024, ahora });   // baja al 80 % (1200 KB): fuera el día de hace 40 y el de hace 20
      igual(r.borrados, [dia(40), dia(20)], "los más viejos primero, hasta el 80 % del tope");
      igual(fs.readdirSync(dir).sort(), [dia(10), dia(3), dia(0)], "lo demás sigue");
      igual(r.aviso, "", "ya cabe: sin aviso");
      r = A.rota(dir, { tope: 400 * 1024, ahora });   // ni quitando el de hace 10 cabe: lo de esta semana no se borra
      igual([r.borrados, fs.readdirSync(dir).sort()], [[dia(10)], [dia(3), dia(0)]], "nunca lo de la última semana");
      casa(r.aviso, /carpeta de adjuntos ocupa .* bórrala a mano/, "aviso");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  if (!A || !A.detecta) return;
  const { arranca } = require("./oficina-hija.js");
  const O = await arranca("adjuntos-ficheros");
  try {
    await prueba("v656b: POST /api/adjunto: un PDF y un Excel se guardan; un exe, un .ps1 o un PDF de más de 50 MB, no (y nada queda en el disco)", async () => {
      igual(O.listo, true, "la oficina hija está lista con el Slack falso"); if (!O.listo) return;
      const sube = (buf, nombre, o = {}) => O.pide("POST", "/api/adjunto", buf, { ...O.DE_LA_PAGINA, "Content-Type": "application/octet-stream", "X-Oficina-Clave": O.k, "X-Nombre": encodeURIComponent(nombre), ...o });
      const nada = () => { try { return fs.readdirSync(O.ADJ).flatMap((x) => fs.readdirSync(path.join(O.ADJ, x))); } catch (e) { return []; } };
      let r = await sube(Buffer.from("MZ\x90\x00 programa"), "factura.pdf"); igual([r.st, /ejecutables/.test(r.j && r.j.error)], [415, true], "un exe que se llama .pdf");
      r = await sube(Buffer.from("Get-ChildItem"), "script.ps1"); igual([r.st, r.j && r.j.error], [415, "no se admiten ejecutables ni scripts (.ps1): por seguridad no se guarda"], "un ps1, con mensaje claro");
      const gordo = Buffer.alloc(50 * 1024 * 1024 + 10); PDF.copy(gordo);
      r = await sube(gordo, "gordo.pdf"); igual([r.st === 413 || r.st === 0, r.st === 413 ? /50 MB para un documento/.test(r.j.error) : true], [true, true], "PDF de más de 50 MB");
      for (let i = 0; i < 20 && nada().length; i++) await new Promise((x) => setTimeout(x, 100));
      igual(nada(), [], "nada de lo rechazado se ha quedado en el disco");
      r = await sube(PDF, "Factura noviembre.pdf", { "Content-Type": "application/pdf" });
      igual([r.st, r.j.tipo, r.j.nombre, fs.readFileSync(r.j.ruta).equals(PDF)], [200, "documento", "Factura-noviembre.pdf", true], "PDF guardado tal cual");
      O.pdf = r.j;
      r = await sube(zip("xl/workbook.xml"), "cuentas.xlsx");
      igual([r.st, r.j.tipo, path.extname(r.j.ruta)], [200, "documento", ".xlsx"], "Excel guardado");
    });
    await prueba("v656b: /api/enviar con un PDF: a Slack solo «📎 nombre (adjunto local)»; a Claude, la ruta y que lo lea con Read", async () => {
      if (!O.listo || !O.pdf) throw new Error("sin oficina hija o sin PDF");
      const antes = O.publicados().length;
      const r = await O.pide("POST", "/api/enviar", { k: O.k, hilo: O.RAIZ, texto: "@Claude resume el PDF", adjuntos: [O.pdf.id] }, O.DE_LA_PAGINA);
      igual([r.st, (r.j.despierta || []).includes("Claude")], [200, true], "enviado y Claude despierto");
      igual(O.publicados().slice(antes).map((x) => x.body.text), ["@Claude resume el PDF\n📎 Factura-noviembre.pdf (adjunto local)"], "a Slack, solo la mención");
      igual(O.llamadas().filter((x) => /^files\.|upload/i.test(x.m) || x.body === "BINARIO").length, 0, "ninguna subida a Slack");
      const e = O.encargos().filter((x) => /resume el PDF/.test(x.text)).pop();
      if (!e) throw new Error("no está el encargo de Claude");
      igual(e.text.includes(O.pdf.ruta), true, "Claude recibe la ruta del PDF");
      casa(e.text, /PDF \(léelo con Read/, "y cómo leerlo");
      casa(e.text, /no ejecutes nada/, "y que no ejecute nada");
    });
  } finally { O.cierra(); }
};
