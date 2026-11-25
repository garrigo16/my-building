// solo-lectura.js - v618 (24/11, dos casos reales el mismo día: «usuario congelado en PROD» y «MuleSoft CH2»). Coo encargó a Claude
// una lectura («consulta en PROD quién es…», «[lo hace: Claude — verificar en QA, en solo lectura, …]»); Claude, despertado por una
// IA, no puede escribir en Slack, dejó la lectura en el canal git y acabó en NADA; y como el encargo decía «OK» («cambio que
// necesitará tu OK», «sin OK de escritura»), atender-slack.sh pegó en el hilo «⚠️ No he hecho el cambio: he trabajado sin permiso
// de escritura… ¿Das el OK aquí?». Humano veía eso en vez del resultado («siguen bloqueados»).
// ¿Es un encargo de SOLO LECTURA? Sí si lo dice expresamente («solo lectura», «en lectura», «read-only», «sin escribir»…) o si
// pide leer / consultar / verificar / investigar sin ningún verbo de cambio (lo negado no cuenta: «no cambies nada»).
// Esto NO abre nada: solo quita el aviso de «¿Das el OK?» y deja que la lectura se entregue en el hilo. La escritura sigue saliendo
// únicamente de regla-ok.js (el OK real de Humano con su entorno) y de la guardia de sf (guardia-sf.js).
"use strict";
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
const EXPRESA = /(^|[^\p{L}])(?:s[oó]lo\s+(?:de\s+)?lectura|en\s+(?:modo\s+)?lectura|de\s+s[oó]lo\s+lectura|read[-\s]?only|sin\s+escribir|sin\s+escrituras?|sin\s+tocar\s+nada)(?!\p{L})/iu;
const LECTURA = /(^|[^\p{L}])(?:lectura|consulta(?:r|s)?|lee(?:r|s)?|leelo|investiga(?:r|s)?|averigua(?:r|s)?|mira(?:r|s)?|revisa(?:r|s)?|comprueba(?:n|s)?|comprobar|verifica(?:r|s|n)?|chequea(?:r)?|busca(?:r|s)?|dime|quien\s+es)(?!\p{L})/iu;
// (verbos de cambio en infinitivo, imperativo o presente, sin tildes; no los participios: «el usuario congelado», «activo», «bloqueado» son datos)
const AR = String.raw`(?:a|ar|as|an|e|en|es|amos|emos|alo|ala|alos|alas|ale|ales|arlo|arla|arlos|arlas|arle|andolo)`;
const CAMBIO = new RegExp(String.raw`(^|[^\p{L}])(?:(?:cambi|modific|actualic|actualiz|borr|elimin|cre|despleg|desplegu|deploy|asign|resete|reset|activ|desactiv|congel|descongel|desbloque|bloque|revoc|regener|sub|arregl|aplic|ejecut|lanz|habilit|deshabilit|quit|anad)${AR}|despliega(?:lo|la)?|subir|corr[ie]g\p{L}*|restablec\p{L}*|escrib(?:e|ir|es|o|elo|ela|irlo)|escribelo|unfreeze|freeze|update|insert|delete|upsert|da(?:le|les|lo|la|selo))(?!\p{L})`, "iu");
// (lo negado no cuenta: «sin escribir nada», «no cambies nada», «ni lo toques», «nada de escrituras»)
const sinNegado = (t) => String(t || "").replace(/(^|[^\p{L}])(sin|no|ni|nunca|nada\s+de|tampoco)\s+[^.,;:!?\n]{0,60}/giu, "$1 ");
function soloLectura(t) {
  const s = sinTildes(t).replace(/<@[A-Z0-9]+>/g, " ").replace(/<?https?:\/\/\S+/g, " ");
  return EXPRESA.test(s) || (LECTURA.test(s) && !CAMBIO.test(sinNegado(s)));
}
module.exports = { soloLectura };

// atender-slack.sh: el texto por stdin; escribe 1 o 0
if (require.main === module) process.stdout.write(soloLectura(require("fs").readFileSync(0, "utf8")) ? "1" : "0");
