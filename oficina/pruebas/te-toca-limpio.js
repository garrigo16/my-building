// te-toca-limpio.js - v797 #24: con un /api/estado de muchos hilos con pideOk (casi todos en la cola «🌙 te lo enseño mañana»),
// a Humano le salían de golpe muchos «¿Le contesto a…?» con [hecho] de hace casi dos semanas y la misma persona (Lu/Lucía) en
// varias entradas a la vez. Arreglo: solo cierres de las últimas 36 h; una entrada por persona («Lucía: 4 temas»); como mucho
// 3 personas con «¿Le contesto a…?» a la vez (el resto en cola; un OK que pidió una IA no entra en el tope); y la guardia de
// «toca» de sube.sh/actualizar-ahora.sh cuenta también lo aparcado fuera de horario (de noche la caja «toca» daba 0).
// Por analizar() de verdad, con títulos y personas inventados y edades del [hecho] de 20 h a 332 h.
"use strict";
const S = require("../server.js");
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");

module.exports = async ({ prueba, igual, casa, T, setAhora }) => {
  console.log("v797 #24: «Te toca» limpio (antigüedad, una entrada por persona, tope, guardia)");
  const L0 = () => ({ arranquesCursor: [], frenos: [], avisosCoo: [], sesionHilo: {}, lanzHilo: {}, cursorSlack: [], esperas: [], ultEsc: 0, lanz: [], timbreHilo: "", traspasos: [] });
  const AHORA = T("08:30:00"), H = 3600e3;
  const mt = (t, quien, texto) => ({ ts: (t / 1000).toFixed(6), quien, texto, menc: [] });
  let n = 0;
  // (a) v778: tema que pidió una persona, cerrado con [hecho] hace `horas` sin respuesta a ella
  const sol = (titulo, persona, horas) => { const t = AHORA - horas * H + (n++) * 1000;
    const r = mt(t - 2 * H, "Coo", `*Hilo: ${titulo}*\n📥 Origen: Chat · ${persona}\n🎯 Objetivo: lo que pidió`);
    return { ts: r.ts, msgs: [r, mt(t - H, "Coo", "Lo mira Claude."), mt(t, "Claude", "Claude: hecho y comprobado. [hecho: hecho y comprobado]")] }; };
  // (b) OK que pide una IA para contestar a una persona («¿OK a enviar esto a Lu?»), hace `horas`
  const okA = (titulo, persona, horas) => { const t = AHORA - horas * H + (n++) * 1000;
    const r = mt(t - H, "Coo", `*Hilo: ${titulo}*\n🎯 Objetivo: contestar a ${persona}`);
    return { ts: r.ts, msgs: [r, mt(t, "Coo", `Borrador para ${persona}: «Hola ${persona}, ya lo tienes.» [te toca: ¿OK a enviar esto a ${persona}?]`)] }; };
  const corre = (lista) => { setAhora(AHORA); return S.analizar(lista, L0(), null, null, []); };

  await prueba("v797 #24: 13 «¿Le contesto a…?» de 20 h a 332 h → solo salen los cierres de las últimas 36 h (Lucía y Marta)", () => {
    const casos = [["Marta · permiso de API para el usuario de integración", "Marta Ruiz Gil", 20],
      ["Lucía · accesos de un compañero nuevo (repositorio)", "Lucía", 20], ["Pablo · pide llamarte", "Pablo Sanz Mora", 41],
      ["PRJB-1001 · [CORE] flujo de casillas de productos", "Lucía Vidal Rey", 44], ["Ana · acceso a la herramienta de RR. HH. desde Linux", "Ana Pérez Soto", 45],
      ["PRJX-2002 · [FO] página de pedido en el perfil", "Laura Gómez Díaz", 118], ["Pedro · presentación de la integración", "Pedro Martín León", 136],
      ["Elena · reunión sobre el ritmo de trabajo", "Elena Ramos Cano", 163], ["Elena · renombrar y refrescar el entorno de pruebas", "Elena Ramos Cano", 188],
      ["OTRA URGENCIA CRITICA", "Laura", 212], ["Elena · invitación a una reunión a tres", "Elena", 282],
      ["Lucía · ¿tienes un momento?", "Lucía Vidal Rey", 332], ["Laura · reunión del sector", "Laura Gómez Díaz", 332]];
    const a = corre(casos.map(([t, p, h]) => sol(t, p, h)));
    const toca = a.hilos.filter((h) => h.estado === "humano" || h.colaSol).map((h) => h.titulo.split(" · ")[0]);
    igual(toca.sort().join(", "), "Lucía, Marta", "solo los de ≤ 36 h siguen pendientes de respuesta");
    const viejo = a.hilos.find((h) => /tienes un momento/.test(h.titulo));
    igual(viejo.estado, "cerrado", "el [hecho] de hace 332 h cierra como antes de v778 (" + viejo.motivo + ")");
  });

  await prueba("v797 #24: Lu/Lucía en 4 hilos (3 OK de IA y 1 «¿Le contesto?») → una sola entrada «Lucía: 4 temas» con los 4 hilos", () => {
    const lista = [okA("Lu · estado de los tickets", "Lu", 15), okA("Lu · accesos para un compañero (QA, DEV y repositorio)", "Lu", 15),
      okA("Lucía · accesos de un compañero nuevo (repositorio)", "Lucía", 15), sol("Lucía · accesos de un compañero nuevo (repositorio)", "Lucía", 21)];
    const a = corre(lista);
    const lu = a.deTi.filter((d) => /^Lu/.test(d.titulo));
    igual(lu.length, 1, "una entrada en «Te toca» (" + a.deTi.map((d) => d.teToca).join(" | ") + ")");
    casa(lu[0].teToca, /^Lucía: 4 temas/, "teToca con la persona y cuántos");
    igual(((lu[0].teTocaGrupo || {}).hilos || []).length, 4, "teTocaGrupo lleva los 4 hilos");
    const resto = a.hilos.filter((h) => h.ts !== lu[0].hilo);
    igual(resto.every((h) => h.estado !== "humano" && h.caja !== "toca"), true, "los otros 3 no cuentan como «toca»");
    casa(resto[0].motivo, /Va junto con/, "y dicen con cuál van");
  });

  await prueba("v797 #24: 5 personas con «¿Le contesto?» y un OK de IA a Luis → «Te toca» enseña 3 personas + el OK; 2 en cola", () => {
    const lista = [sol("Marta · permiso de API", "Marta Ruiz Gil", 20), sol("Lucía · accesos de un compañero nuevo (repositorio)", "Lucía", 21),
      sol("Pablo · pide llamarte", "Pablo Sanz Mora", 30), sol("Ana · acceso a la herramienta de RR. HH. desde Linux", "Ana Pérez Soto", 33),
      sol("Pedro · presentación de la integración", "Pedro Martín León", 35), okA("Mejoras del Edificio · comentarios de Luis (9 puntos)", "Luis", 15)];
    const a = corre(lista);
    igual(a.deTi.length, 4, "3 «¿Le contesto?» + el OK de Luis (" + a.deTi.map((d) => d.teToca).join(" | ") + ")");
    igual(a.deTi.some((d) => /Luis/.test(d.teToca)), true, "el OK que pidió una IA no se esconde");
    const cola = a.hilos.filter((h) => h.colaSol && h.colaSol.cola);
    igual(cola.length, 2, "2 en cola");
    casa(cola[0].motivo, /^📨 En cola: «¿Le contesto a .+\?» sale cuando contestes las de arriba$/, "motivo de la cola");
    igual(cola.every((h) => h.estado === "pausa" && h.caja === "esperando" && !h.pideOk), true, "en cola: sin «toca» ni botones");
  });

  await prueba("v797 #24: la guardia de «toca» (sube.sh y actualizar-ahora.sh) cuenta lo aparcado fuera de horario: 19 de noche, no 0", () => {
    const est = { listo: true, hilos: [] };
    for (let i = 0; i < 19; i++) est.hilos.push({ ts: String(i), estado: "pausa", caja: "esperando", aparcado: { caja: "toca", estado: "humano" } });
    for (let i = 19; i < 24; i++) est.hilos.push({ ts: String(i), estado: "espera_ia", caja: "esperando" });
    for (const f of ["sube.sh", "actualizar-ahora.sh"]) {
      const src = fs.readFileSync(path.join(__dirname, "..", "..", "herramientas", f), "utf8");
      const js = (src.match(/toca_mide\(\)\s*\{[\s\S]*?node -e '([^']+)'/) || [])[1];
      igual(!!js, true, f + ": toca_mide con su node -e");
      const out = execFileSync(process.execPath, ["-e", js], { input: JSON.stringify(est), encoding: "utf8", windowsHide: true }).trim();
      igual(out, "19", f + ": «toca» con lo aparcado");
    }
  });
};
