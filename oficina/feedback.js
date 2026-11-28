// feedback.js - v631 (25/11, pedido: «mete un botón de feedback arriba para que puedan poner cosillas ellos también»).
// Quien usa la oficina (también desde otra instalación) deja errores, sugerencias y cosas raras con «💬 Feedback» (barra del
// Refugio). Esto es lo del servidor:
//   GET  /api/feedback                      → { ok, autor, auto, destino, n, notas: [lo último primero], sinEnviar }
//   POST /api/feedback { k, tipo, texto, autor?, captura? }   → guarda una nota
//   POST /api/feedback { k, enviar: true }  → sube la carpeta a la rama feedback/<autor> del remoto origin (solo al pulsar)
// Mismas defensas que /api/apuntes (solo Host local, Origin y Sec-Fetch-Site de la propia página, JSON y la clave del arranque),
// pero SIN turno: el feedback no depende de quién atiende.
// Se guarda en ~/.oficina/feedback/: feedback.jsonl (una nota por línea: id, autor, fecha ISO, versión, tipo, texto, captura) y
// capturas/<id>.png|jpg (PNG o JPEG de verdad, 2 MB como mucho).
// El autor sale de la configuración (config.local.json: «nombre», o OFICINA_NOMBRE); si no hay, el que se escribe en el
// formulario. «Enviar» usa git de fontanería (hash-object, mktree, commit-tree y push de esa rama sola), como
// herramientas/estado-oficina.js: no toca el árbol de trabajo, el índice ni otras ramas. Sin remoto o si falla, se queda en local.
// Solo sube cuando se pulsa «Enviar»; la página lo pulsa sola tras guardar únicamente con "feedback": { "enviar": "auto" } en
// config.local.json (sin fichero de config, nunca).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process");
const P = fs.promises;

const TIPOS = ["error", "sugerencia", "rara"];
const MAX_IMG = 2 * 1024 * 1024, MAX_TEXTO = 4000, MAX_CUERPO = Math.ceil(MAX_IMG * 4 / 3) + 64 * 1024;
const FICH = "feedback.jsonl", CAPS = "capturas";

// ---------- configuración ----------
// Los mismos ficheros que update.js (EDIFICIO_CONFIG, ../config.local.json, ./config.local.json). Nada de nombres fijos aquí.
async function leeConfig({ dir = __dirname, env = process.env, leer = (f) => P.readFile(f, "utf8") } = {}) {
  let c = null;
  const cand = env.EDIFICIO_CONFIG === "ninguno" ? [] : [env.EDIFICIO_CONFIG, path.join(dir, "..", "config.local.json"), path.join(dir, "config.local.json")].filter(Boolean);
  for (const f of cand) { try { const x = JSON.parse(String(await leer(f)).replace(/^﻿/, "")); if (x && typeof x === "object") { c = x; break; } } catch (e) {} }
  const fb = (c && c.feedback && typeof c.feedback === "object") ? c.feedback : {};
  return { nombre: limpiaAutor(env.OFICINA_NOMBRE || (c && c.nombre) || ""), enviar: String(fb.enviar || "").toLowerCase() === "auto" ? "auto" : "manual",
    destino: limpiaAutor(fb.destino || ""), remoto: /^[\w.-]{1,40}$/.test(String(fb.remoto || "")) ? String(fb.remoto) : "origin" };
}
const limpiaAutor = (s) => String(s || "").replace(/[\x00-\x1f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
// «Eva Ruiz» → «feedback/evaruiz»
function ramaDe(autor) {
  const s = String(autor || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
  return "feedback/" + (s || "sin-nombre");
}
// la versión de la oficina: la «## vNNN» más alta del LEEME
function versionDe(txt) { let v = 0; for (const m of String(txt || "").matchAll(/^## v(\d{3,})\b/gm)) v = Math.max(v, +m[1]); return v ? "v" + v : ""; }
async function version(leeme) { try { return versionDe(await P.readFile(leeme, "utf8")); } catch (e) { return ""; } }

// ---------- notas ----------
function captura(c) {
  if (!c) return { buf: null };
  if (typeof c !== "object" || typeof c.datos !== "string") return { error: "captura rota" };
  const datos = c.datos.replace(/^data:image\/(png|jpeg);base64,/, "");
  if (datos.length > Math.ceil(MAX_IMG * 4 / 3) + 4) return { error: "la captura pasa de 2 MB", code: 413 };
  const buf = Buffer.from(datos, "base64");
  if (buf.length > MAX_IMG) return { error: "la captura pasa de 2 MB", code: 413 };
  if (buf.length > 8 && buf.slice(0, 8).toString("hex") === "89504e470d0a1a0a") return { buf, ext: "png" };
  if (buf.length > 3 && buf.slice(0, 3).toString("hex") === "ffd8ff") return { buf, ext: "jpg" };
  return { error: "la captura tiene que ser PNG o JPEG" };
}
async function lista(dir) {
  let t = ""; try { t = await P.readFile(path.join(dir, FICH), "utf8"); } catch (e) { return []; }
  return t.split(/\r?\n/).filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter((x) => x && typeof x === "object");
}
async function guarda(dir, { autor, tipo, texto, cap, version: ver, ahora = Date.now() }) {
  const f = new Date(ahora), id = "fb-" + f.toISOString().replace(/\D/g, "").slice(0, 14) + "-" + crypto.randomBytes(3).toString("hex");
  await P.mkdir(path.join(dir, CAPS), { recursive: true });
  let rel = null;
  if (cap && cap.buf) { rel = `${CAPS}/${id}.${cap.ext}`; await P.writeFile(path.join(dir, CAPS, `${id}.${cap.ext}`), cap.buf); }
  const nota = { id, autor, fecha: f.toISOString(), version: ver || "", tipo, texto, captura: rel };
  await P.appendFile(path.join(dir, FICH), JSON.stringify(nota) + "\n");
  return nota;
}
const FICH_ENVIADO = (dir) => path.join(path.dirname(dir), "feedback-enviado.json");   // fuera de la carpeta: no viaja
async function enviado(dir) { try { return JSON.parse(await P.readFile(FICH_ENVIADO(dir), "utf8")) || {}; } catch (e) { return {}; } }

// ---------- subir (git de fontanería) ----------
function git(repo, args, { input, env, timeout = 60e3 } = {}) {
  return new Promise((ok) => {
    let out = "", err = "", hecho = false;
    const p = spawn("git", ["-C", repo, "-c", "gc.auto=0", ...args], { windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", ...(env || {}) } });
    const acaba = (o) => { if (!hecho) { hecho = true; clearTimeout(t); ok(o); } };
    const t = setTimeout(() => { try { p.kill(); } catch (e) {} acaba({ ok: false, out: "", err: "tardó demasiado" }); }, timeout);
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => acaba({ ok: false, out: "", err: e.message }));
    p.on("close", (c) => acaba({ ok: c === 0, out: out.trim(), err: err.trim() }));
    if (input !== undefined) p.stdin.end(input); else p.stdin.end();
  });
}
const primera = (s) => String(s || "").split(/\r?\n/).map((l) => l.replace(/^(fatal|error):\s*/i, "").trim()).filter(Boolean)[0] || "";

async function sube({ repo, dir, autor, remoto = "origin", ahora = Date.now() } = {}) {
  const rama = ramaDe(autor), REF = `refs/remotes/${remoto}/${rama}`;
  const no = (linea) => ({ ok: false, subido: false, rama, linea });
  const g = (a, o) => git(repo, a, o);
  if (!repo || !fs.existsSync(repo)) return no("Guardado en local: no encuentro el repo de esta instalación, no se ha subido.");
  if (!(await g(["rev-parse", "--git-dir"])).ok) return no("Guardado en local: la carpeta de la instalación no es un repo git, no se ha subido.");
  if (!(await g(["remote", "get-url", remoto])).ok) return no(`Guardado en local: el repo no tiene remoto «${remoto}», no se ha subido.`);
  let filas;
  try {
    const top = (await P.readdir(dir, { withFileTypes: true })).filter((d) => d.isFile() && d.name === FICH);
    if (!top.length) return no("Aún no hay notas guardadas: nada que enviar.");
    const caps = (await P.readdir(path.join(dir, CAPS), { withFileTypes: true }).catch(() => [])).filter((d) => d.isFile() && /^[\w.-]+\.(png|jpg)$/.test(d.name)).map((d) => d.name).sort();
    const blob = async (f) => { const r = await g(["hash-object", "-w", "--no-filters", f]); if (!r.ok) throw new Error(primera(r.err)); return r.out; };
    filas = [`100644 blob ${await blob(path.join(dir, FICH))}\t${FICH}`];
    if (caps.length) {
      const fc = []; for (const c of caps) fc.push(`100644 blob ${await blob(path.join(dir, CAPS, c))}\t${c}`);
      const t = await g(["mktree"], { input: fc.join("\n") + "\n" }); if (!t.ok) throw new Error(primera(t.err));
      filas.push(`040000 tree ${t.out}\t${CAPS}`);
    }
  } catch (e) { return no("Guardado en local: no he podido preparar el envío (" + (e.message || e) + ")."); }
  const arbol = await g(["mktree"], { input: filas.sort((a, b) => a.split("\t")[1].localeCompare(b.split("\t")[1])).join("\n") + "\n" });
  if (!arbol.ok) return no("Guardado en local: no he podido preparar el envío (" + primera(arbol.err) + ").");
  const n = (await lista(dir)).length;
  // quién firma: la identidad de git de este equipo; si no tiene, el autor de las notas
  const conId = (await g(["var", "GIT_COMMITTER_IDENT"])).ok && (await g(["var", "GIT_AUTHOR_IDENT"])).ok;
  const idEnv = conId ? {} : { GIT_AUTHOR_NAME: autor || "oficina", GIT_AUTHOR_EMAIL: rama.slice(9) + "@oficina.invalid", GIT_COMMITTER_NAME: autor || "oficina", GIT_COMMITTER_EMAIL: rama.slice(9) + "@oficina.invalid" };
  let ultimoErr = "";
  for (let i = 0; i < 2; i++) {
    await g(["fetch", "-q", "--no-write-fetch-head", remoto, `+refs/heads/${rama}:${REF}`]);   // (si aún no existe, falla y empieza de cero)
    const pa = await g(["rev-parse", "--verify", "-q", REF + "^{commit}"]), padre = pa.ok ? pa.out : "";
    if (padre && (await g(["rev-parse", padre + "^{tree}"])).out === arbol.out) {
      await P.writeFile(FICH_ENVIADO(dir), JSON.stringify({ t: ahora, commit: padre, n, rama })).catch(() => {});
      return { ok: true, subido: true, sinCambios: true, rama, commit: padre, linea: `Ya estaba todo enviado ✔ (rama ${rama}).` };
    }
    const c = await g(["commit-tree", arbol.out, ...(padre ? ["-p", padre] : []), "-m", `feedback de ${autor || "sin nombre"}: ${n} nota${n === 1 ? "" : "s"} (${new Date(ahora).toISOString()})`], { env: idEnv });
    if (!c.ok) return no("Guardado en local: no he podido preparar el envío (" + primera(c.err) + ").");
    const p = await g(["push", "-q", remoto, `${c.out}:refs/heads/${rama}`], { timeout: 90e3 });
    if (p.ok) {
      await g(["update-ref", REF, c.out]);
      await P.writeFile(FICH_ENVIADO(dir), JSON.stringify({ t: ahora, commit: c.out, n, rama })).catch(() => {});
      return { ok: true, subido: true, rama, commit: c.out, linea: `Enviado ✔ ${n} nota${n === 1 ? "" : "s"} a la rama ${rama}.` };
    }
    ultimoErr = primera(p.err);
  }
  return no(`Guardado en local; no se ha podido subir a ${rama}: ${ultimoErr || "el push no ha ido"}.`);
}

// ---------- la ruta ----------
// o: { dir, clave, hostOk, origenOk, postLocal, leeme, repo, cfg: () => config, ahora }
function ruta(req, res, o) {
  const fin = (code, x) => { if (res.headersSent) return; res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(x)); };
  const origen = req.headers.origin || "";
  if (!o.hostOk(req) || (origen && !o.origenOk(req, origen))) return fin(403, { ok: false, error: "origen no permitido" });
  const conf = async () => { try { return (await (typeof o.cfg === "function" ? o.cfg() : o.cfg || leeConfig())) || {}; } catch (e) { return {}; } };
  if (req.method === "GET") {
    return (async () => {
      const c = await conf(), ns = await lista(o.dir), e = await enviado(o.dir);
      fin(200, { ok: true, autor: c.nombre || "", auto: c.enviar === "auto", destino: c.destino || "", n: ns.length, sinEnviar: Math.max(0, ns.length - (+e.n || 0)),
        notas: ns.slice(-50).reverse().map((x) => ({ id: x.id, autor: x.autor, fecha: x.fecha, version: x.version, tipo: x.tipo, texto: String(x.texto || "").slice(0, 600), captura: !!x.captura })) });
    })().catch(() => fin(500, { ok: false, error: "no se pudo leer" }));
  }
  if (req.method !== "POST") return fin(405, { ok: false, error: "método" });
  if (!o.postLocal(req)) return fin(403, { ok: false, error: "origen no permitido" });
  if (!/application\/json/.test(req.headers["content-type"] || "")) return fin(415, { ok: false, error: "json" });
  let cuerpo = "", grande = false;
  req.setEncoding("utf8");
  req.on("data", (d) => { if (grande) return; cuerpo += d; if (cuerpo.length > MAX_CUERPO) { grande = true; cuerpo = ""; } });
  req.on("end", async () => { try {
    if (grande) return fin(413, { ok: false, error: "demasiado grande (la captura, 2 MB como mucho)" });
    let j; try { j = JSON.parse(cuerpo); } catch (e) { return fin(400, { ok: false, error: "json roto" }); }
    if (!j || typeof j !== "object" || j.k !== o.clave) return fin(403, { ok: false, error: "clave" });
    const c = await conf();
    if (j.enviar === true) {
      const ns = await lista(o.dir), autor = c.nombre || (ns.length ? ns[ns.length - 1].autor : "");
      const r = await sube({ repo: o.repo, dir: o.dir, autor, remoto: c.remoto || "origin", ahora: o.ahora ? o.ahora() : Date.now() });
      return fin(200, r);
    }
    const tipo = String(j.tipo || ""), texto = String(j.texto || "").replace(/\r\n/g, "\n").trim();
    if (!TIPOS.includes(tipo)) return fin(400, { ok: false, error: "tipo: error, sugerencia o rara" });
    if (!texto) return fin(400, { ok: false, error: "escribe qué pasa" });
    if (texto.length > MAX_TEXTO) return fin(400, { ok: false, error: `como mucho ${MAX_TEXTO} letras` });
    const autor = c.nombre || limpiaAutor(j.autor);
    if (!autor) return fin(400, { ok: false, error: "falta tu nombre", pideNombre: true });
    const cap = captura(j.captura);
    if (cap.error) return fin(cap.code || 400, { ok: false, error: cap.error });
    const nota = await guarda(o.dir, { autor, tipo, texto, cap, version: await version(o.leeme), ahora: o.ahora ? o.ahora() : Date.now() });
    fin(200, { ok: true, nota: { ...nota, captura: !!nota.captura }, n: (await lista(o.dir)).length, auto: c.enviar === "auto" });
  } catch (e) { fin(500, { ok: false, error: "no se pudo guardar" }); } });
}

module.exports = { ruta, sube, guarda, lista, leeConfig, ramaDe, versionDe, version, captura, limpiaAutor, TIPOS, MAX_IMG };
