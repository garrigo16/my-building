// movil-tailscale.js - v621: la oficina en el móvil de Humano por Tailscale («tailscale serve», solo tailnet).
// «tailscale serve --https=4443 http://127.0.0.1:4317» deja intacto el Host (<equipo>.<tailnet>.ts.net:4443), llega desde
// 127.0.0.1 y pone Tailscale-User-Login con la identidad de verdad (la del cliente la cambia). La oficina admite ese Host y ese
// Origin SOLO si está ~/.config/oficina-movil.json ({ origen, usuario }) y el usuario es ese. Lo local, igual que siempre.
// Primero las reglas sueltas; luego la oficina DE VERDAD en un proceso hijo AISLADO (HOME temporal, puerto libre, fetch falso
// que no deja salir nada, sin repo): pide como lo haría tailscale serve. Y la PWA (manifest y service worker) que sirve.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { spawn } = require("child_process");

const ORIGEN = "https://movil-prueba.tail-test.ts.net:4443", HOST = "movil-prueba.tail-test.ts.net:4443", USUARIO = "duenyo@example.invalid";

module.exports = async ({ prueba, igual }) => {
  const S = require("../server.js");
  console.log("la oficina en el móvil por Tailscale (v621)");

  await prueba("v621: oficina-movil.json solo vale con un origen https exacto de *.ts.net y un usuario; si no, no hay móvil", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "movil-")); fs.mkdirSync(path.join(d, ".config"));
    const con = (o) => { fs.writeFileSync(path.join(d, ".config", "oficina-movil.json"), typeof o === "string" ? o : JSON.stringify(o)); return S.leeMovil(d); };
    try {
      igual(S.leeMovil(d), null, "sin fichero, sin móvil");
      igual(con({ origen: ORIGEN, usuario: "Duenyo@Example.invalid" }), { origen: ORIGEN, host: HOST, usuario: USUARIO }, "bien (usuario en minúsculas)");
      igual(con({ origen: "https://movil-prueba.tail-test.ts.net/", usuario: USUARIO }), { origen: "https://movil-prueba.tail-test.ts.net", host: "movil-prueba.tail-test.ts.net", usuario: USUARIO }, "puerto 443: sin puerto");
      for (const mal of [{ origen: "http://movil-prueba.tail-test.ts.net", usuario: USUARIO }, { origen: "https://ejemplo.com", usuario: USUARIO },
        { origen: "https://a:b@movil-prueba.tail-test.ts.net", usuario: USUARIO }, { origen: ORIGEN + "/ruta", usuario: USUARIO },
        { origen: ORIGEN + "?x=1", usuario: USUARIO }, { origen: ORIGEN, usuario: "" }, { origen: ORIGEN, usuario: "a b@c" }, { origen: ORIGEN }, "no es json"])
        igual(con(mal), null, "no vale: " + JSON.stringify(mal));
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  await prueba("v621: por Tailscale, solo el Host del móvil + llegando de 127.0.0.1 + Tailscale-User-Login del dueño; lo local, como siempre; el Origin del móvil solo con el Host del móvil", async () => {
    const local = [...S.HOSTS][0];
    const req = (host, extra = {}, peer = "127.0.0.1") => ({ method: "POST", url: "/api/enviar", socket: { remoteAddress: peer }, headers: { host, ...extra } });
    const movil = { origen: ORIGEN, host: HOST, usuario: USUARIO };
    const ID = { "tailscale-user-login": "Duenyo@example.invalid" }, PAG = { origin: ORIGEN, "sec-fetch-site": "same-origin" };
    try {
      S.setMovil(null);
      igual([S.hostOk(req(local)), S.hostOk(req(HOST, ID))], [true, false], "sin oficina-movil.json, solo lo local (como antes)");
      S.setMovil(movil);
      igual(S.hostOk(req(local)), true, "lo local sigue");
      igual(S.hostOk(req(HOST, ID)), true, "el móvil con la identidad del dueño");
      igual(S.hostOk(req(HOST, ID, "::ffff:127.0.0.1")), true, "127.0.0.1 en IPv6 también");
      igual(S.hostOk(req(HOST)), false, "sin identidad (no viene de tailscale serve), no");
      igual(S.hostOk(req(HOST, { "tailscale-user-login": "otro@example.invalid" })), false, "otro usuario de la tailnet, no");
      igual(S.hostOk(req(HOST, ID, "100.64.0.7")), false, "si no llega de 127.0.0.1, no");
      igual(S.hostOk(req("otro.tail-test.ts.net:4443", ID)), false, "otro equipo de la tailnet, no");
      igual(S.postLocal(req(HOST, { ...ID, ...PAG })), true, "POST de la página del móvil");
      igual(S.postLocal(req(HOST, { ...ID, ...PAG, "sec-fetch-site": "cross-site" })), false, "POST de otra web, no");
      igual(S.postLocal(req(HOST, { ...ID, origin: "https://ejemplo.com", "sec-fetch-site": "same-origin" })), false, "con otro Origin, no");
      igual(S.postLocal(req(local, { ...ID, ...PAG })), false, "Origin del móvil con Host local, no (no se mezclan)");
      igual(S.postLocal(req(HOST, { ...ID, origin: "http://" + local, "sec-fetch-site": "same-origin" })), false, "Origin local con Host del móvil, no");
      igual(S.postLocal(req(local, { origin: "http://" + local, "sec-fetch-site": "same-origin" })), true, "POST local de siempre");
    } finally { S.setMovil(null); }
  });

  await prueba("v621: la oficina de verdad (aislada) contesta al móvil como si viniera de tailscale serve, y a nadie más; sirve la PWA", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "movil-ofi-")); fs.mkdirSync(path.join(d, ".config"));
    fs.writeFileSync(path.join(d, ".config", "oficina-movil.json"), JSON.stringify({ origen: ORIGEN, usuario: USUARIO }));
    const FF = path.join(d, "fetch-falso.js");
    fs.writeFileSync(FF, `globalThis.fetch = async () => { throw new Error("fetch no permitido en la prueba"); };\n`);
    const puerto = await new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
    const p = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { windowsHide: true, stdio: "ignore",
      env: { ...process.env, OFICINA_SIN_AL_DIA: "1", OFICINA_RELEVO_LANZA: "directo", HOME: d, USERPROFILE: d, OFICINA_PORT: String(puerto), OFICINA_REPO: path.join(d, "no-hay-repo"), CANAL_BASH: path.join(d, "no-existe", "bash.exe"), NODE_OPTIONS: `--require "${FF.replace(/\\/g, "/")}"` } });
    const pide = (metodo, ruta, cab = {}, cuerpo) => new Promise((r) => {
      const q = http.request({ host: "127.0.0.1", port: puerto, method: metodo, path: ruta, headers: { "Content-Type": "application/json", ...cab } }, (x) => {
        let b = ""; x.on("data", (c) => b += c).on("end", () => { let j = null; try { j = JSON.parse(b); } catch (e) {} r({ st: x.statusCode, j, tipo: x.headers["content-type"] || "", b }); }); });
      q.on("error", () => r({ st: 0, j: null })); if (cuerpo) q.write(JSON.stringify(cuerpo)); q.end(); });
    const MOVIL = { Host: HOST, "Tailscale-User-Login": USUARIO };
    try {
      let est = null;
      for (let i = 0; i < 120 && !est; i++) { await new Promise((x) => setTimeout(x, 500)); const r = await pide("GET", "/api/estado", { Host: `127.0.0.1:${puerto}` }); if (r.st === 200 && r.j && r.j.envio && r.j.envio.k) est = r.j; }
      igual(!!est, true, "la oficina aislada arranca y contesta en local");
      if (!est) return;
      let r = await pide("GET", "/api/estado", MOVIL);
      igual([r.st, !!(r.j && r.j.envio && r.j.envio.k)], [200, true], "el móvil ve el estado (y la clave de la página)");
      const k = r.j.envio.k;
      igual((await pide("GET", "/api/estado", { Host: HOST })).st, 403, "sin identidad de Tailscale, no");
      igual((await pide("GET", "/api/estado", { Host: HOST, "Tailscale-User-Login": "otro@example.invalid" })).st, 403, "otro usuario, no");
      igual((await pide("GET", "/api/estado", { Host: "otro.tail-test.ts.net:4443", "Tailscale-User-Login": USUARIO })).st, 403, "otro nombre, no");
      igual((await pide("GET", "/api/diario", MOVIL)).st, 200, "el diario también");
      r = await pide("POST", "/api/apuntes", { ...MOVIL, Origin: ORIGEN, "Sec-Fetch-Site": "same-origin" }, { k, nota: { hilo: "1", texto: "x" } });
      igual(r.j && r.j.error === "origen no permitido", false, "un POST de la página del móvil pasa el cerrojo de origen (luego, sin turno, solo lectura)");
      r = await pide("POST", "/api/apuntes", { ...MOVIL, Origin: "https://ejemplo.com", "Sec-Fetch-Site": "cross-site" }, { k });
      igual([r.st, r.j && r.j.error], [403, "origen no permitido"], "un POST de otra web por el móvil, no");
      r = await pide("POST", "/api/enviar", { Host: HOST, Origin: ORIGEN, "Sec-Fetch-Site": "same-origin" }, { k, hilo: "1", texto: "hola" });
      igual([r.st, r.j && r.j.error], [403, "origen no permitido"], "enviar sin identidad de Tailscale, no");
      r = await pide("GET", "/manifest.webmanifest", MOVIL);
      igual([r.st, /^application\/manifest\+json/.test(r.tipo), r.j && r.j.display, r.j && r.j.start_url], [200, true, "fullscreen", "/"], "manifest de la PWA (v637: a pantalla completa)");
      r = await pide("GET", "/sw.js", MOVIL);
      igual([r.st, /^text\/javascript/.test(r.tipo), /addEventListener\(["']fetch/.test(r.b), /\/api\//.test(r.b)], [200, true, true, true], "service worker (no guarda /api/)");
      for (const ic of ["icono-192.png", "icono-512.png", "icono-maskable-192.png", "icono-maskable-512.png"]) { r = await pide("GET", "/" + ic, MOVIL); igual([r.st, r.tipo.split(";")[0]], [200, "image/png"], ic); }
      const html = (await pide("GET", "/", MOVIL)).b || "";
      igual([/rel="manifest" href="\/manifest.webmanifest"/.test(html), /serviceWorker\.register\(["']\/sw\.js/.test(html), /name="theme-color"/.test(html)], [true, true, true], "index.html enlaza manifest y registra el service worker");
    } finally {
      try { p.kill(); } catch (e) {} await new Promise((x) => setTimeout(x, 400));
      fs.rmSync(d, { recursive: true, force: true });
    }
  });
};
