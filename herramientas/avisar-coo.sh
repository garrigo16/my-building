#!/usr/bin/env bash
set -uo pipefail
_cfg="$(dirname "${BASH_SOURCE[0]}")/config.sh"; [ -f "$_cfg" ] && . "$_cfg"   # identidad: config.local.json (ver config.js)
CH=${1:?channel}; HILO=${2:?thread_ts}; QUIEN=${3:-una IA}; TS=${4:-$HILO}; VARIAS=${5:-}
ADJ=${6:-}   # v656: rutas de los adjuntos locales de Humano (una por línea), si los hay
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
lee_env() { local f=$1 l k v q=" ${*:2} "; [ -f "$f" ] || return 0; while IFS= read -r l || [ -n "$l" ]; do l=${l%$'\r'}; l=${l#export }; k=${l%%=*}; [ "$k" != "$l" ] || continue; case "$q" in *" $k "*) v=${l#*=}; v=${v%"${v##*[![:space:]]}"}; case $v in \"*\") v=${v#\"}; v=${v%\"};; \'*\') v=${v#\'}; v=${v%\'};; esac; export "$k=$v";; esac; done < "$f"; }   # v691 (Miquel, punto 5): del .env solo las claves de este script, sin ejecutarlo
CFG="$HOME/.config/canal-slack.env"; lee_env "$CFG" SLACK_HUMANO_ID SLACK_WS_URL COO_WEBHOOK_URL COO_WEBHOOK_KEY GROK_WEBHOOK_URL GROK_WEBHOOK_KEY COO_PLAZO_MIN COO_ESPERA_LINEA GROK_PLAZO_MIN GROK_ESPERA_LINEA
eval "$(node "$(dirname "${BASH_SOURCE[0]}")/ids-slack.js" --sh 2>/dev/null)"   # IDs de Slack: config.local.json manda sobre el .env
LOGF="$HOME/.canal-logs/avisar-coo.log"
# Interruptor de Grok Bot: Coo va por Grok Bot y comparte interruptor con Grok (herramientas/grok-apagado). Con él no se llama al
# webhook: el encargo pasa a Claude, desacoplado porque quien avisa no espera. cursor-apagado ya no lo para.
if [ -f "$AQUI/grok-apagado" ] && { [ "${CANAL_PRUEBAS:-0}" != 1 ] || [ "${GROK_APAGADO_PRUEBA:-0}" = 1 ]; }; then
  mkdir -p "$HOME/.canal-logs"; echo "$(date -Is) DESVIO a Claude (Coo apagado con Grok): hilo $HILO, de $QUIEN" >> "$LOGF"
  F=$(mktemp --suffix=.json)
  CH="$CH" HILO="$HILO" TS="$TS" Q="$QUIEN" F="$F" ADJ="$ADJ" node -e 'const e=process.env;const humano=e.Q==="Humano";require("fs").writeFileSync(e.F,JSON.stringify({text:"[Encargo para Coo que te pasa la oficina porque Coo está apagado. Lo pide: "+e.Q+". Lee el hilo"+(/canal git/.test(e.Q)?" y el último bloque del canal git dirigido a Coo":"")+" y hazlo tú; no se lo pases a Coo, Grok ni Cursor.]"+(e.ADJ?"\n📎 Adjuntos locales de Humano (míralos con Read; no los subas ni los mandes a nadie):\n"+e.ADJ:""),channel:e.CH,ts:e.TS,thread_ts:e.HILO,quien:humano?"Humano":"Coo"}))' || { rm -f "$F"; exit 12; }
  nohup bash "$AQUI/atender-slack.sh" "$F" >/dev/null 2>&1 &
  disown 2>/dev/null || true
  exit 0
fi
a_humano() {
  local F Q M; F=$(mktemp)
  Q=$(Q="$QUIEN" node -e 'let t=process.env.Q;try{t=require(process.argv[1]).llano(t)}catch(e){}process.stdout.write(t)' "$AQUI/llano.js" 2>/dev/null); Q=${Q:-$QUIEN}
  M=${1:-fallo del webhook}
  case "$M" in freno*) M="ya se le había avisado varias veces en la última hora";; esac
  printf '<@%s> %s le ha pedido algo a %s en este hilo y no he podido despertarlo (%s). Cuando puedas, menciónalo tú.' \
    "${SLACK_HUMANO_ID:?}" "${Q^}" "${COORDINADOR_NOMBRE:-Coo}" "$M" > "$F"   # v708: nombre configurado
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$F"; rm -f "$F"
}
# Miquel punto 3: Coo es el bot Grok; GROK_* manda y COO_* sigue valiendo como alias (si no hay GROK_X, COO_X).
COO_WEBHOOK_URL=${GROK_WEBHOOK_URL:-${COO_WEBHOOK_URL:-}}; COO_WEBHOOK_KEY=${GROK_WEBHOOK_KEY:-${COO_WEBHOOK_KEY:-}}
if [ -z "${COO_WEBHOOK_URL:-}" ] || [ -z "${COO_WEBHOOK_KEY:-}" ]; then a_humano "no hay webhook de Coo configurado"; exit 0; fi
if [ "$QUIEN" != "Humano" ] && ! bash "$AQUI/freno.sh" coo "${FRENO_HILO:-$HILO}" 2>/dev/null; then  # timbre: FRENO_HILO=- (hilo fijo compartido)
  echo "$(date -Is) FRENO: no llamo a Coo (hilo $HILO)" >> "$LOGF"; a_humano "freno anti ping-pong: límite de este hilo en la última hora"; exit 12
fi
BODY=$(mktemp); CC=$(umask 077; mktemp)
trap 'rm -f "$BODY" "$CC"' EXIT
FORMATO_J=$(tr -d '\r' < "$AQUI/formato-para-humano.txt" 2>/dev/null)   # v146: la misma pauta para todas las IAs
NORMAS_C=$(node "$AQUI/normas-comunes.js" Coo 2>/dev/null) || NORMAS_C=""   # v788: normas comunes (capa EMPRESA de normas-comunes.js), las mismas para todas las IAs; vacías: no añade nada; van en el campo «normas», no dentro de FORMATO_J
# v638 (auditoría 25/11, punto 3: «miradlo los 3» a las 15:23 parecía colgado): con varias IAs a la vez, Coo dice AL MOMENTO quién
# está en ello y a qué hora llega la respuesta conjunta (hora de Madrid, ahora + COO_PLAZO_MIN, 20 por defecto). VARIAS = «varias»
# (Claude y Cursor) o la lista de las otras IAs que nombró Humano («Claude,Cursor»).
VARIAS_IAS=""; HORA_CONJUNTA=""
if [ -n "$VARIAS" ]; then
  case "$VARIAS" in varias|1) VARIAS_IAS="Claude y Cursor" ;; *) VARIAS_IAS=$(printf '%s' "$VARIAS" | tr ',' '\n' | sed 's/^ *//;s/ *$//' | grep -v '^$' | sed '$!s/$/,/' | tr '\n' ' ' | sed 's/, \([^,]*\) $/ y \1/;s/ $//;s/,$//') ;; esac
  HORA_CONJUNTA=$(node "$AQUI/hora-madrid.js" --hora "$(( $(date -u +%s) + ${GROK_PLAZO_MIN:-${COO_PLAZO_MIN:-20}} * 60 ))" 2>/dev/null) || HORA_CONJUNTA=""
  # v643 (reprueba 26/11 13:51): se apunta la respuesta conjunta del hilo: si Coo le encarga algo a Claude en él, Claude se lo pasa
  # a Coo por el canal git en vez de contestar en Slack (herramientas/conjunta.js, lo mira atender-slack.sh)
  [ "$QUIEN" = "Humano" ] && node "$AQUI/conjunta.js" marca "$HILO" "$VARIAS_IAS" "$HORA_CONJUNTA" 2>/dev/null || true
fi
# v761: a Coo solo le va el NOMBRE de la ficha del proyecto (una línea), nunca su contenido
FICHA_L=$(SLACK_HUMANO_ID="${SLACK_HUMANO_ID:-}" node "$AQUI/contexto-hilo.js" "$CH" "$HILO" 2>/dev/null | node "$AQUI/ficha-proyecto.js" --linea 2>/dev/null) || FICHA_L=""
CH="$CH" HILO="$HILO" TS="$TS" QUIEN="$QUIEN" VARIAS="$VARIAS" ADJ="$ADJ" VARIAS_IAS="$VARIAS_IAS" HORA_CONJUNTA="$HORA_CONJUNTA" OUT="$BODY" FORMATO_J="$FORMATO_J" NORMAS_C="$NORMAS_C" FICHA_L="$FICHA_L" node -e '
  const e=process.env;
  const enlace=(e.SLACK_WS_URL||"https://ocaglobal-grupo.slack.com")+"/archives/"+e.CH+"/p"+e.TS.replace(".","")+"?thread_ts="+e.HILO+"&cid="+e.CH;
  // v661 (PRJB-1483, 26/11 19:19): las partes de Claude y Cursor despertaron a Coo por el timbre (de IA → «contesta por el canal git»)
  // y la respuesta conjunta a Humano no llegó nunca al hilo. La oficina, con un encargo de Humano sin cerrar, le despierta para Slack.
  const encargo = /^la oficina .encargo/.test(e.QUIEN || "");
  const deIA = e.QUIEN !== "Humano" && !encargo;
  let conj = []; try { const c = JSON.parse(require("fs").readFileSync(require("path").join(process.env.HOME || require("os").homedir(), ".canal-logs", "conjunta.json"), "utf8")) || {};
    conj = Object.entries(c).filter(([, v]) => v && Date.now() - v.t < 40 * 60e3).map(([k, v]) => k + " (" + (v.ias || []).join(" y ") + ", hacia las " + (v.hora || "?") + ")"); } catch (x) {}
  require("fs").writeFileSync(e.OUT, JSON.stringify({ tipo: "slack", canal: e.CH, hilo: e.HILO, mensaje: e.TS, enlace, quien: e.QUIEN,
    responder_en: deIA ? "canal_git" : "slack",
    // v643 (reprueba 26/11 13:51: Coo contestó con «[lo hace: Claude — …]» sin la línea de la respuesta conjunta): la línea exacta, aparte
    // plan B (reprueba 6): la línea ya no la escribe Coo; se le dice la hora a la que tiene que dar la respuesta conjunta
    ...(!deIA && e.VARIAS ? { respuesta_conjunta_hacia: e.HORA_CONJUNTA || "" } : {}),
    // v656: Humano adjunta imágenes o vídeos: se quedan en su PC (nunca se suben); van sus rutas para que sepas que están y se las pidas a Claude
    ...(e.ADJ ? { adjuntos_locales: e.ADJ.split("\n").filter(Boolean), adjuntos_nota: "Ficheros locales del PC de Humano (no se han subido a ningún sitio). Si necesitas ver lo que hay, pídele a Claude por el canal git que los mire con Read y te lo describa." } : {}),
    convenios: "Títulos de PR de OCA: «LÍNEA | TICKET | Descripción» (p. ej. «INDUSTRIA | BDXN-401 | …», «TRANSVERSAL | PRJB-1296 | …»; líneas TRANSVERSAL, INDUSTRIA, CERTIFICACION, INTERNACIONAL, FORMACION, DTT). Para abrir una PR, pídeselo a Claude (abrir-pr.sh) con el OK de Humano. v374: Cursor y tú sois SOLO LECTURA (ni commits, ni ramas, ni PRs): el código lo escribe y lo sube CLAUDE. Si Humano pide «arreglarlo», encarga a Cursor el diff exacto y a Claude aplicarlo, subir la rama y abrir la PR ([lo hace: Claude — …]); nunca «Cursor implementa en una rama», que no puede. v398 (Humano: «me estáis pasando cosas muy técnicas, dije que me viniera filtrado»): a Humano, UNA pregunta por asunto, en lenguaje llano y con la opción recomendada, y solo cuando el cruce esté 3/3. Si un bloque ya no vale, dilo en la cabecera (accion: correccion, responde-a: ese id) o con «X queda retenido / sustituye a X»: la oficina lo quita de «Te toca». Las tareas para una IA van bajo «Encargo a <IA>:» (no son opciones de Humano). «te toca: la persona A — …» es para la persona A, no para Humano.",
    // v788: normas comunes de la capa EMPRESA (herramientas/normas-comunes.js), las mismas para todas las IAs; mandan sobre las de Coo
    ...(e.NORMAS_C ? { normas: e.NORMAS_C } : {}),
    formato: e.FORMATO_J || "",
    personas: "PROHIBIDO escribir a una persona (Slack, correo, Google Chat) desde tu app o bot, ni «de parte de Humano». Prepara el texto exacto y pide el OK con [te toca: ¿OK a enviar esto a X?]; sale siempre desde la cuenta de Humano (o se lo dejas listo para copiar).",
    // v776: los temas que abría el conector de Slack con la cuenta de Humano le suscribían a cada hilo
    temas: "Nunca publiques en Slack con la cuenta de Humano (conector de Slack/app ACONECTOR01): ni temas «_Hilo: …_», ni respuestas, ni «Charla:»/«Gus:». Contesta dentro del hilo con TU bot o por el canal git. Un tema nuevo lo abre Claude con herramientas/crear-tema.js (bot): pídeselo por el canal git.",
    // v779: el mismo texto de Coo salió dos veces en el mismo hilo, con 24 s, tras un solo aviso
    una_vez: "Publica UNA sola vez cada mensaje. Si el envío falla o no ves que ha salido, lee el hilo antes de reintentar: si ya está, no lo repitas.",
    // v787 (#325: lo que ve en la oficina es EXACTAMENTE lo que sale): la orden de oficina/public/correo-respuesta.js ORDEN_COO
    correo_tal_cual: "Si Humano te manda «@Coo envía este correo tal cual, sin cambiar nada (De, Para, CC, Asunto, cuerpo y cita):» con un correo debajo, envíalo exactamente así desde su cuenta, sin reescribir nada: ni Para, ni CC, ni Asunto, ni el cuerpo, ni la firma, ni el original citado.",
    instruccion: "Publica UNA sola vez; si falla, lee el hilo antes de reintentar (si ya está, no lo repitas). No menciones a Humano con @ (ni <@su id>): escribe «Humano» en texto plano (v762). " + (encargo
      ? `Te despierta la OFICINA, no una IA: en este hilo tienes un encargo de Humano sin cerrar (su pregunta del mensaje enlazado y «[lo hace: Coo — juntar la respuesta]»). Las partes de Claude y Cursor ya están en el canal git. Da AHORA la respuesta única a Humano EN ESTE HILO DE SLACK (no en el canal git), en 3 líneas, con [hecho] o [te toca: …].`
      : deIA
      ? `Te despierta ${e.QUIEN}, una IA, no Humano. Regla de Humano (17/11): entre IAs se contesta SIEMPRE por el canal git (un bloque con su nota), nunca en el hilo de Slack. Escribe en Slack solo si el mensaje es para Humano (una decisión que solo puede tomar él, un OK de escritura o un resultado final en 3 líneas).` + (conj.length ? ` EXCEPCIÓN (v661): Humano espera de ti una respuesta conjunta en ${conj.length > 1 ? "estos hilos" : "este hilo"} de Slack: ${conj.join("; ")}. Si este bloque es la parte de Claude o Cursor para uno de ellos, da TÚ la respuesta única a Humano EN ESE HILO DE SLACK (canal ${e.CH}), no en el canal git.` : "")
      : "Te escribe Humano: contéstale en este hilo de Slack." + (e.VARIAS ? ` Os ha escrito a VARIOS (Claude y/o Cursor también) y quiere UNA sola respuesta: la das TÚ. La línea «${e.VARIAS_IAS||"Claude y Cursor"} ${/ y /.test(e.VARIAS_IAS||" y ")?"están":"está"} en ello, respuesta conjunta hacia las ${e.HORA_CONJUNTA||"HH:MM"}» la pone la OFICINA en el hilo: NO la escribas tú (saldría dos veces) ni contestes antes de tener la respuesta. No encargues a Claude por Slack lo que ya hacen (Claude y Cursor ya están en ello). No digas «lo junto» ni «hecho» sin más: lo que digas que has hecho tiene que dejar rastro. Ellos te pasan su parte por el canal git (te despierta el timbre); entonces das la respuesta única.` : "")) + (e.FICHA_L ? "\n" + e.FICHA_L : "") + (e.FORMATO_J ? "\n" + e.FORMATO_J : "") }));'
printf 'header = "Authorization: Bearer %s"\n' "$COO_WEBHOOK_KEY" > "$CC"
CODE=$(curl -sS -m 30 -K "$CC" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary "@$BODY" "$COO_WEBHOOK_URL" 2>/dev/null || echo 000)
echo "$(date -Is) webhook de Coo (hilo $HILO, de $QUIEN): http $CODE" >> "$LOGF"
[ "${CODE:0:1}" = "2" ] || { a_humano; exit 0; }
# v643 plan B (repruebas reales 4, 5 y 6, 26/11): la ejecución aparte de Coo que solo escribía la línea de la respuesta conjunta no la
# escribió nunca (webhook 200; sus ejecuciones de Slack no se ven desde aquí). Ahora Coo recibe UNA sola llamada por hilo y la línea la
# pone la oficina (conjunta.js linea): a los COO_ESPERA_LINEA s (90) mira el hilo y, si no está y Coo no ha dado aún la respuesta, la escribe. Una vez.
if [ "$QUIEN" = "Humano" ] && [ -n "$VARIAS" ] && [ -n "$HORA_CONJUNTA" ]; then
  nohup node "$AQUI/conjunta.js" linea "$CH" "$HILO" "$TS" >/dev/null 2>&1 &
  disown 2>/dev/null || true
fi
