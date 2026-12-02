#!/usr/bin/env bash
set -uo pipefail
_cfg="$(dirname "${BASH_SOURCE[0]}")/config.sh"; [ -f "$_cfg" ] && . "$_cfg"   # identidad: config.local.json (ver config.js)
J=${1:?json}
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO=${CANAL_REPO:-"$HOME/Documents/TuEmpresa/tu-repo"}
mkdir -p "$HOME/.canal-logs"
JTXT=$(cat "$J")   # v829: el JSON se lee una vez; más abajo se borra el fichero y `leer` no puede volver a abrirlo (ENOENT)
leer() { JTXT="$JTXT" K="$1" node -e 'const j=JSON.parse(process.env.JTXT);process.stdout.write(String(j[process.env.K]||""))'; }
CH=$(leer channel); TS=$(leer ts); HILO=$(leer thread_ts); QUIEN=$(leer quien); QUIEN=${QUIEN:-Humano}
SOLO_PR=$(leer solo_pr)
SOLO_PRIV=$(leer solo_priv)   # v135: ídem para contestar por privado: solo responder-privado.sh
DESDE_OFICINA=$(leer oficina); ESCRITURA_OFI=$(leer escritura)   # v142: marca explícita de la oficina (ver más abajo)
OK_REENV=$(leer ok_reenviado)   # v155: la escucha reenvía a Claude tu OK a una pregunta de Coo cuyo trabajo hace Claude
# v589: quién lo escribió de verdad (ID de Slack) y, si Coo reenvía un OK, el mensaje real que la escucha ha comprobado
AUTOR_ID=$(leer autor_id); APP_ID=$(leer app_id); OK_HEREDADO_J=$(leer ok_heredado); OK_REF=$(leer ok_ref); OK_ALCANCE_J=$(leer ok_alcance); OK_REF_FALLIDA=$(leer ok_ref_fallida)
MIRADA=0; [ "$(leer mirada)" = "true" ] && [ "$(leer oficina)" = "true" ] && [ "$QUIEN" != "Humano" ] && MIRADA=1
NORMAL_TXT=""; [ "$MIRADA" = 1 ] && NORMAL_TXT=$(leer normal)
CON_COO=0; leer text | grep -qiE "<@${SLACK_COO_ID:-UCOO0000001}>|(^|[^[:alnum:]_])@coo([^[:alnum:]_]|\$)" && CON_COO=1
TXTF=$(mktemp)
JTXT="$JTXT" node -e 'const j=JSON.parse(process.env.JTXT);
  process.stdout.write(String(j.text||"").replace(/<@[A-Z0-9]+>/g,"").trim())' > "$TXTF"
rm -f "$J"
PRIMERA=$(grep -m1 -v '^[[:space:]]*$' "$TXTF" || true)
ES_OK=0; printf '%s\n' "$PRIMERA" | grep -qiE '^[[:space:]]*(@[[:alnum:]_.-]+[[:space:],:]*)*(ok|okey|okay)([[:space:][:punct:]]|$)' && ES_OK=1
OK_INICIO=0; printf '%s\n' "$PRIMERA" | grep -qiE '^[[:space:]]*(@[[:alnum:]_.-]+[[:space:],:]*)*((s(i|í)|vale)[[:space:],]+)?(ok|okey|okay|adelante)([[:space:][:punct:]]|$)' && OK_INICIO=1
SINMENC=$(printf '%s' "$PRIMERA" | sed -E 's/(^|[[:space:]])@[[:alnum:]_.-]+[,:]?//g; s/^[[:space:]]+//')
OK_CORTO=0
if [ "$(grep -cv '^[[:space:]]*$' "$TXTF")" -le 1 ] && [ ${#SINMENC} -le 80 ] && ! printf '%s' "$SINMENC" | grep -q '?' \
   && printf '%s\n' "$SINMENC" | grep -qiE '(^|[^[:alpha:]])(ok|okey|okay|vale|adelante|dale|hazlo|s(i|í)|env(i|í)alo|m(a|á)ndalo|s(u|ú)belo|(a|á)brel(a|o))([^[:alpha:]]|$)' \
   && ! printf '%s\n' "$SINMENC" | grep -qiE '(^|[^[:alpha:]])(no|espera|cancela|todav(i|í)a|a(u|ú)n)([^[:alpha:]]|$)'; then OK_CORTO=1; fi
[ "$OK_CORTO" = 1 ] && { ES_OK=1; OK_INICIO=1; }
# v153: el OK de Humano vale para lo que Claude propuso, sea escribir en un org, abrir la PR o contestar por privado
[ "$QUIEN" = "Humano" ] && [ "$ES_OK" = 1 ] && OK_TODO=1 || OK_TODO=0
# (desde la oficina manda su marca: el servidor ya ha decidido si el mensaje es un OK)
if [ "$DESDE_OFICINA" = "true" ]; then { [ "$ESCRITURA_OFI" = "true" ] && [ "$QUIEN" = "Humano" ]; } && OK_TODO=1 || OK_TODO=0; fi
# v784: si escribe una PERSONA contesta Opus sin tener que pedirlo. Personas: Humano (en la copia de un compañero, su dueño
# también llega como Humano) y los nombres de PERSONAS_SLACK (separados por espacios). Lo que no es una persona (Coo, Cursor,
# la oficina, otra app o IA) sigue con Sonnet, aunque diga «opus». La mirada sigue en Haiku (abajo).
PERS=${PERSONAS_SLACK:-}; ES_PERSONA=0; case " humano ${PERS,,} " in *" ${QUIEN,,} "*) ES_PERSONA=1 ;; esac
NAVEGADOR=0; [ "$QUIEN" = "Humano" ] && grep -qiE '🌐|con (el )?navegador|usa (el )?navegador|abre (el )?navegador' "$TXTF" && NAVEGADOR=1
PIDE_MULE=0; grep -qiE 'mule|anypoint|cloudhub' "$TXTF" && PIDE_MULE=1
OK_PR=0
if [ "$QUIEN" = "Humano" ] && [ "$OK_INICIO" = 1 ] \
   && grep -qiE '(^|[^[:alpha:]])PRs?([^[:alpha:]]|$)|pull ?request' "$TXTF"; then OK_PR=1; fi
[ "$OK_TODO" = 1 ] && OK_PR=1   # v153
# v777: en una copia de la oficina de un compañero, «abre la PR a PROD» quedó en OK_PR=0 y la oficina le dijo «le denegaron el permiso».
# el OK de la PR solo se leía en un «ok/adelante» AL PRINCIPIO y, con él, regla-ok.js lo tomaba como OK de escritura en PROD y lo
# tumbaba (l. «v589c» abajo). El dueño de la copia (QUIEN=Humano: su id de config.local.json, comprobado abajo con AUTOR_ID) que PIDE
# expresamente abrir una PR («abre la PR a PROD», «crea la pull request…») da con eso su OK para ABRIRLA (solo abrirla: nunca
# aprobar ni mergear). La guardia sigue: un tercero, un ID sin comprobar, una negación o una espera, no abren nada.
PIDE_PR=0
if [ "$QUIEN" = "Humano" ]    && grep -qiE '(^|[^[:alpha:]])((a|á)bre|abrid|abrir|crea|crear|lanza|lanzar|monta|montar)([[:space:]]+[^[:space:]]+){0,2}[[:space:]]+(PRs?|pull ?request)([^[:alpha:]]|$)' "$TXTF"    && ! grep -qiE '(^|[^[:alpha:]])(no (la |las )?(abras|abr(a|á)is|abrir|crees|lances|montes)|espera|todav(i|í)a no|a(u|ú)n no|cancela)([^[:alpha:]]|$)' "$TXTF"; then PIDE_PR=1; OK_PR=1; fi
if [ "$DESDE_OFICINA" = "true" ]; then ES_OK=0; [ "$ESCRITURA_OFI" = "true" ] && ES_OK=1; fi
if [ "$SOLO_PR" = "true" ]; then ES_OK=0; [ "$QUIEN" = "Humano" ] && OK_PR=1; fi   # v129: desde la oficina, el ok solo abre PRs
[ "$SOLO_PRIV" = "true" ] && ES_OK=0   # v135: desde la oficina, el ok solo contesta por privado
OK_PRIV=0
if [ "$QUIEN" = "Humano" ] && [ "$OK_INICIO" = 1 ] \
   && grep -qiE 'cont(e|é)sta(le)?|resp(o|ó)nde(le)?|d(i|í)le (a|que)|por privado|por dm|escr(i|í)bele' "$TXTF"; then OK_PRIV=1; fi
[ "$OK_TODO" = 1 ] && [ "$SOLO_PR" != "true" ] && OK_PRIV=1   # v153
if [ "$OK_REENV" = "true" ] && [ "$QUIEN" = "Humano" ]; then ES_OK=1; OK_TODO=1; OK_PR=1; OK_PRIV=1; fi
# v589 (informe 23/11, punto 1): la decisión final, en regla-ok.js. Si no se puede decidir, sin escritura.
HUMANO_ID=$({ tr -d '\r' < "$HOME/.config/canal-slack.env"; } 2>/dev/null | sed -n 's/^SLACK_HUMANO_ID=//p' | tail -1 | tr -d "\"' ")
# v750: la sandbox de desarrollo propia, de config.local.json ("sandbox"; sandbox-dev.js valida que no sea producción). Sin clave, vacío.
SANDBOX_DEV=$(node "$AQUI/sandbox-dev.js" --nombre 2>/dev/null | tr -d '\r'); SANDBOX_TXT=""
[ -n "$SANDBOX_DEV" ] && SANDBOX_TXT=" Sandbox de desarrollo propia: $SANDBOX_DEV (mismas reglas que QA/UAT)."
_ID_CFG=$(node "$(dirname "${BASH_SOURCE[0]}")/ids-slack.js" --sh 2>/dev/null | sed -n "s/^export SLACK_HUMANO_ID=//p" | tr -d "'"); [ -n "$_ID_CFG" ] && HUMANO_ID=$_ID_CFG   # config.local.json manda sobre el .env
# v773 «UN OK CUBRE EL CAMINO»: la oficina devuelve a la IA un «te toca» de método con el enlace al OK de Humano. Lo que diga el json no
# vale: aquí se lee el hilo en Slack y se comprueba con regla-ok.js (okHeredado: mensaje real de Humano, a mano, de este hilo, OK claro y
# del mismo entorno). Si no se puede comprobar, sin escritura, como siempre.
OK_CAMINO=""
if [ "$(leer ok_camino)" = "true" ] && [ "$DESDE_OFICINA" = "true" ]; then
  OK_HEREDADO_J=""; OK_REF=""; OK_ALCANCE_J=""; OK_REF_FALLIDA=""
  VC=$(OK_CANAL="$CH" OK_HILO="$HILO" OK_TS="$TS" OK_HUMANO="$HUMANO_ID" node "$AQUI/regla-ok.js" --camino < <(leer text) 2>/dev/null) || VC=""
  case "$VC" in 1\|*) OK_CAMINO=1; VC=${VC#1|}; OK_REF=${VC%%|*}; OK_ALCANCE_J=${VC#*|}; OK_HEREDADO_J=true ;; *) OK_REF_FALLIDA=${VC#0|}; OK_REF_FALLIDA=${OK_REF_FALLIDA:-no se ha podido comprobar el OK enlazado} ;; esac
fi
OK_ANTES=$ES_OK
# v753: si un coordinador habló en el hilo
# DESPUÉS de la última respuesta de este Claude, no se lanza: se apunta y se avisa en el hilo para que conteste él o se revise con su contexto.
COO_DESP=$(SLACK_HUMANO_ID="$HUMANO_ID" node "$AQUI/contexto-hilo.js" --coordinador-despues "$CH" "$HILO" "$TS" 2>/dev/null) || COO_DESP=""
if [ -n "$COO_DESP" ]; then
  mkdir -p "$HOME/.canal-logs"
  echo "$(date -Is) hilo $HILO NO LANZO: coordinador después de mi última respuesta: $COO_DESP" | tee -a "$HOME/.canal-logs/avisos-coordinador.log" >> "$HOME/.canal-logs/sesiones-slack.log"
  AV=$(mktemp); printf '🤖 *Oficina*: El coordinador ha hablado después de mi última respuesta (ts %s); no contesto sin su contexto: que conteste él, o lo reviso con lo que ha dicho.
' "${COO_DESP%% *}" > "$AV"
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV" "$TXTF"
  exit 0
fi
# v589c: un OK sin entorno solo vale si responde a la última pregunta de una IA que nombra uno, no productivo. Si no se lee, sin escritura.
OK_PREGUNTA=""; OK_PREGUNTA_FALLO=""
if [ "$ES_OK" = 1 ] && [ "$QUIEN" = "Humano" ]; then
  PREG=$(OK_CANAL="$CH" OK_HILO="$HILO" OK_TS="$TS" OK_HUMANO="$HUMANO_ID" node "$AQUI/regla-ok.js" --pregunta < "$TXTF" 2>/dev/null) || PREG=""
  case "$PREG" in *"|"*) OK_PREGUNTA=${PREG%%|*}; OK_PREGUNTA_FALLO=${PREG#*|} ;; *) OK_PREGUNTA_FALLO="no se ha podido leer el hilo" ;; esac
fi
DEC=$(OK_CAMINO="$OK_CAMINO" OK_PREGUNTA="$OK_PREGUNTA" OK_PREGUNTA_FALLO="$OK_PREGUNTA_FALLO" OK_QUIEN="$QUIEN" OK_AUTOR="$AUTOR_ID" OK_HUMANO="$HUMANO_ID" OK_APP="$APP_ID" OK_OFICINA="$DESDE_OFICINA" OK_BASE="$ES_OK" \
  OK_HEREDADO="$OK_HEREDADO_J" OK_REF="$OK_REF" OK_ALCANCE="$OK_ALCANCE_J" OK_REF_FALLIDA="$OK_REF_FALLIDA" \
  node "$AQUI/regla-ok.js" --decide < "$TXTF" 2>/dev/null) || DEC=""
[ -n "$DEC" ] || DEC="0||$OK_ANTES|no he podido comprobar el OK"
IFS='|' read -r OK_FINAL OK_ALCANCE OK_PIDE OK_CAUSA OK_SIN_ENTORNO <<< "$DEC"
# v618: un encargo de SOLO LECTURA (solo-lectura.js) no pide ningún OK de escritura: sin el aviso «¿Das el OK aquí?» al acabar.
# No abre nada (OK_FINAL, la escritura, sigue saliendo solo de regla-ok.js). Si no se puede decidir, como antes.
OK_LECTURA=$(node "$AQUI/solo-lectura.js" < "$TXTF" 2>/dev/null) || OK_LECTURA=0
[ "$OK_LECTURA" = 1 ] && [ "$OK_FINAL" != 1 ] && OK_PIDE=0
OK_HER=0
if [ "$OK_FINAL" = 1 ] && [ "$QUIEN" = "Humano" ]; then ES_OK=1
elif [ "$OK_FINAL" = 1 ]; then OK_HER=1
else ES_OK=0; [ "$OK_ANTES" = 1 ] && [ "$DESDE_OFICINA" != "true" ] && [ "$OK_SIN_ENTORNO" != 1 ] && { OK_TODO=0; [ "$PIDE_PR" = 1 ] || OK_PR=0; OK_PRIV=0; }; fi   # v589c (v777: pedir abrir la PR no es escribir en el org): sin entorno no se abre el org, pero la PR y el privado no tocan ninguno
# sin ID verificado, tampoco valen la PR ni el privado
if [ "$QUIEN" = "Humano" ] && [ "$DESDE_OFICINA" != "true" ] && { [ -z "$AUTOR_ID" ] || [ "$AUTOR_ID" != "$HUMANO_ID" ] || [ -n "$APP_ID" ]; }; then OK_TODO=0; OK_PR=0; OK_PRIV=0; fi
INSTR_PRIV="Privados de Slack: si en este hilo se trajo la respuesta de alguien por privado («💬 X contestó por privado»), puedes contestarle en ese mismo privado con bash $AQUI/responder-privado.sh $HILO <fichero_texto> (prueba antes con --prueba). Sale con la cuenta de Humano y deja copia en el hilo. SOLO con el OK de Humano en su mensaje para ESA respuesta; si no lo hay, propón el texto y pídeselo. Tono de Humano: cercano, corto, sin firmas."
# v762: nunca <@Humano> ni hilos de compañeros
INSTR_PRIV="$INSTR_PRIV No menciones a Humano con @ (ni <@su id>): escribe «Humano» en texto plano; lo que le toca ya le sale en la oficina. No publiques en hilos ni canales de compañeros (solo en este hilo del canal de las IAs) salvo que el encargo lo pida expresamente."
INSTR_PR="PRs en Bitbucket: bash $AQUI/abrir-pr.sh <rama-origen> <rama-destino> \"<LÍNEA | TICKET | Descripción>\" <descripcion.md> (prueba antes con --prueba). Título SIEMPRE con el formato: «LÍNEA | TICKET | Descripción», p. ej. «INDUSTRIA | BDXN-401 | …», «TRANSVERSAL | PRJB-1296 | …», «CERTIFICACION | CERTA-226 | …» (líneas: TRANSVERSAL, INDUSTRIA, CERTIFICACION, INTERNACIONAL, FORMACION, DTT; la línea es la del negocio del cambio, no siempre la del prefijo del ticket); descripción corta en español, sin repetir el ticket al final. SOLO abre la PR: nunca la apruebes, mergees ni declines. Úsala solo en un turno con el OK de Humano para ESA PR; si no lo hay, prepara título y descripción y pídeselo en una línea. Si falta el token, dile a Humano exactamente qué falta."

# lentitud Slack: la reacción (curl) va en segundo plano, no retrasa el arranque.
( bash "$AQUI/responder-slack.sh" --reaccion "$CH" "$TS" eyes >/dev/null 2>&1 || true ) &

if [ "$QUIEN" != "Humano" ] && ! bash "$AQUI/freno.sh" slack "$HILO" 2>/dev/null; then
  echo "$(date -Is) FRENO: no abro Claude para $QUIEN en el hilo $HILO" >> "$HOME/.canal-logs/freno.log"
  bash "$AQUI/responder-slack.sh" --reaccion "$CH" "$TS" no_entry_sign >/dev/null 2>&1 || true
  MARCA="$HOME/.canal-logs/freno-avisado-$HILO"
  if [ ! -f "$MARCA" ] || [ $(( $(date +%s) - $(stat -c %Y "$MARCA") )) -ge 3600 ]; then
    touch "$MARCA"; AV=$(mktemp)
    printf '🚫 Freno anti ping-pong: no abro a Claude en este hilo ahora (límite de la última hora). Si hace falta ya, que lo pida Humano a mano: a él no se le frena.' > "$AV"
    bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV"
  fi
  rm -f "$TXTF"; exit 12
fi
# v638 (auditoría 25/11, punto 3): lo que nace de un mensaje de Humano no cuenta como lanzamiento automático en freno.sh (el primer
# salto: la IA a la que esta IA pase el recado); un recado de una IA sí cuenta.
if [ "$QUIEN" = "Humano" ]; then export CANAL_ORIGEN_HUMANO=1; else unset CANAL_ORIGEN_HUMANO; fi

CERROJO_H="$HOME/.canal-logs/hilo-ocupado-$HILO"
quita_cerrojo() { rm -f "$CERROJO_H/pid" 2>/dev/null; rmdir "$CERROJO_H" 2>/dev/null; }
# lentitud Slack: antes `sleep 10`; ahora se mira cada 1 s, mismo tope (30 min por reloj).
T0_H=$SECONDS
for i in $(seq 1 100000); do
  if mkdir "$CERROJO_H" 2>/dev/null; then echo $$ > "$CERROJO_H/pid"; break; fi
  OTRO=$(cat "$CERROJO_H/pid" 2>/dev/null || true)
  if [ -n "$(find "$CERROJO_H" -maxdepth 0 -mmin +90 2>/dev/null)" ] \
     || { [ -n "$OTRO" ] && ! kill -0 "$OTRO" 2>/dev/null; } \
     || { [ -z "$OTRO" ] && [ -n "$(find "$CERROJO_H" -maxdepth 0 -mmin +1 2>/dev/null)" ]; }; then quita_cerrojo; continue; fi
  [ "$i" = 1 ] && echo "$(date -Is) hilo $HILO espera turno: ya hay un Claude en el hilo (pid ${OTRO:-?})" >> "$HOME/.canal-logs/sesiones-slack.log"
  [ $((SECONDS - T0_H)) -ge 1800 ] && { echo "$(date -Is) hilo $HILO sigue ocupado tras 30 min: lanzo igualmente" >> "$HOME/.canal-logs/sesiones-slack.log"; break; }
  sleep 1
done
trap 'quita_cerrojo' EXIT

EQ_AQUI=$(tr -d '\r\n ' < "$HOME/.config/oficina-equipo.txt" 2>/dev/null | tr 'A-Z' 'a-z' || true)
TOPE_VEZ=$({ tr -d '\r' < "$HOME/.config/canal-slack.env"; } 2>/dev/null | sed -n 's/^CLAUDES_A_LA_VEZ=//p' | tail -1 | tr -dc '0-9')
TOPE_VEZ=${CLAUDES_A_LA_VEZ:-${TOPE_VEZ:-$([ "$EQ_AQUI" = portatil ] && echo 2 || echo 4)}}
[ "$QUIEN" = "Humano" ] && TOPE_VEZ=$((TOPE_VEZ + 1))
HUECOS="$HOME/.canal-logs/claude-huecos"; mkdir -p "$HUECOS"; HUECO=""
quita_hueco() { [ -n "$HUECO" ] && { rm -f "$HUECO/pid" 2>/dev/null; rmdir "$HUECO" 2>/dev/null; }; HUECO=""; }
# lentitud Slack: sondeo de 1 s con tope de 60 min por reloj (antes `sleep 10` x 360).
T0_V=$SECONDS
for i in $(seq 1 100000); do
  for n in $(seq 1 "$TOPE_VEZ"); do
    D="$HUECOS/$n"
    if mkdir "$D" 2>/dev/null; then echo $$ > "$D/pid"; HUECO=$D; break 2; fi
    P=$(cat "$D/pid" 2>/dev/null || true)
    if [ -n "$(find "$D" -maxdepth 0 -mmin +120 2>/dev/null)" ] || { [ -n "$P" ] && ! kill -0 "$P" 2>/dev/null; } \
       || { [ -z "$P" ] && [ -n "$(find "$D" -maxdepth 0 -mmin +1 2>/dev/null)" ]; }; then rm -f "$D/pid"; rmdir "$D" 2>/dev/null; fi
  done
  [ "$i" = 1 ] && echo "$(date -Is) hilo $HILO espera hueco: ya hay $TOPE_VEZ Claude trabajando en este equipo" >> "$HOME/.canal-logs/sesiones-slack.log"
  [ $((SECONDS - T0_V)) -ge 3600 ] && { echo "$(date -Is) hilo $HILO sin hueco tras 60 min: lanzo igualmente" >> "$HOME/.canal-logs/sesiones-slack.log"; break; }
  sleep 1
done
trap 'quita_hueco; quita_cerrojo; [ -n "${SF_GUARDA:-}" ] && rm -rf "$SF_GUARDA"' EXIT

CLI=${CLAUDE_CLI:-$(ls -d $HOME/AppData/Roaming/Claude/claude-code/*/*/claude.exe 2>/dev/null | sort -V | tail -1)}
CFG="$HOME/.config/canal-slack.env"
CLAUDE_CODE_OAUTH_TOKEN=$(tr -d '\r' < "$CFG" | sed -n 's/^CLAUDE_CODE_OAUTH_TOKEN=//p' | tail -1 | tr -d "\"' ")
[ -n "$CLAUDE_CODE_OAUTH_TOKEN" ] && export CLAUDE_CODE_OAUTH_TOKEN
# v276: Git Bash donde esté (%LOCALAPPDATA%\Programs\Git o %ProgramFiles%\Git, como acepta el instalador; si no, este mismo bash)
gitbash() { local p; for p in "$HOME/AppData/Local/Programs/Git/bin/bash.exe" "$(cygpath -u "${PROGRAMFILES:-C:\\Program Files}")/Git/bin/bash.exe"; do
  [ -f "$p" ] && { cygpath -w "$p"; return; }; done; cygpath -w "$(command -v bash)"; }
export CLAUDE_CODE_GIT_BASH_PATH=${CLAUDE_CODE_GIT_BASH_PATH:-$(gitbash)}
# P0.3 (28/11): sin sesión, `claude -p` se quedaba colgado. Ahora se mira antes (la misma comprobación que lanzar-claude.sh) y se
# falla en segundos con la causa en el hilo y por stderr. Código 8, como lanzar-claude.sh.
. "$AQUI/claude-auth.sh"
# CLAUDE_CLI a mano solo lo fijan las pruebas (CLIs de mentira sin `auth status`): ahí no se comprueba salvo CLAUDE_AUTH_COMPROBAR=1.
if { [ -z "${CLAUDE_CLI:-}" ] || [ "${CLAUDE_AUTH_COMPROBAR:-0}" = 1 ]; } && ! claude_sesion_ok "$CLI"; then
  echo "$(date -Is) hilo $HILO sin sesión de Claude: no lanzo claude -p" >> "$HOME/.canal-logs/sesiones-slack.log"
  echo "atender-slack.sh: $CLAUDE_SIN_SESION_MSG" >&2
  AV=$(mktemp); printf '⚠️ No puedo abrir a Claude: %s' "$CLAUDE_SIN_SESION_MSG" > "$AV"
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV" "$TXTF"; exit 8
fi

LOGF="$HOME/.canal-logs/slack-$(date +%Y%m%d-%H%M%S).log"
RESPF="$HOME/.canal-logs/slack-respuesta-$TS.txt"
SESDIR="$HOME/.canal-logs/sesiones-slack"; mkdir -p "$SESDIR"
SESF="$SESDIR/$CH-$HILO"
REANUDA=0
TOPE_CTX=${TOPE_CTX:-100000}; ROTA=0
ctx_de() { local t; t=$(ls "$HOME"/.claude/projects/*/"$1".jsonl 2>/dev/null | head -1); [ -n "$t" ] || { echo 0; return; }
  tail -c 400000 "$t" | grep '"usage"' | tail -1 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let n=0;try{const u=JSON.parse(s).message.usage;n=(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0)}catch(e){}process.stdout.write(String(n))})'; }
if [ -s "$SESF" ]; then
  VIEJA=$(tr -d '\r\n ' < "$SESF"); CTX=$(ctx_de "$VIEJA")
  if [ "${CTX:-0}" -gt "$TOPE_CTX" ]; then
    echo "$(date -Is) hilo $HILO sesion_nueva ctx=$CTX vieja=$VIEJA" >> "$HOME/.canal-logs/sesiones-slack.log"
    rm -f "$SESF"; ROTA=1
  fi
fi
if [ -s "$SESF" ]; then SES=(--resume "$(cat "$SESF")"); REANUDA=1; else
  SID=$(node -e 'process.stdout.write(require("crypto").randomUUID())'); echo "$SID" > "$SESF"; SES=(--session-id "$SID"); fi
PROMPTF=$(mktemp)
RELACIONADOS=$(HILO="$HILO" F="$HOME/.canal-logs/temas-relacionados.json" node -e '
try { const j = JSON.parse(require("fs").readFileSync(process.env.F, "utf8")); const l = ((j && j.hilos) || {})[process.env.HILO] || [];
  if (l.length) process.stdout.write("CONTEXTO DEL TEMA: el mismo asunto tiene también estos hilos en #canal-humano (pueden traer el correo, el chat o el Jira que te falta). LÉELOS (conversations.replies) ANTES de contestar, pedir un OK o pararte; no te pares por falta de algo que esté ahí:\n"
    + l.slice(0, 6).map((x) => "- «" + x.titulo + "»" + (x.origen ? " (" + x.origen + ")" : "") + (x.por === "persona" ? " [misma persona]" : "") + ": ts " + x.ts + ", último mensaje " + x.hora).join("\n"));
} catch (e) {}' 2>/dev/null)
# v751: el contexto del hilo va DENTRO del prompt (también lo de coordinadores/apps y los «te toca»): al reanudar, Claude no releía el hilo
CTX_HILO=$(SLACK_HUMANO_ID="$HUMANO_ID" node "$AQUI/contexto-hilo.js" "$CH" "$HILO" 2>/dev/null) || CTX_HILO=""
# v761: la ficha del proyecto (carpeta «fichas» de config), elegida por el hilo (título en CTX_HILO) y el mensaje; sin config, nada
FICHA=$( { printf '%s\n' "$CTX_HILO"; cat "$TXTF"; } | node "$AQUI/ficha-proyecto.js" --bloque 2>/dev/null) || FICHA=""
REGLA_CANAL="REGLA: lo TÉCNICO entre IAs (análisis, cifras, veredictos, encargos a Coo o a Cursor) va por el CANAL GIT, no por Slack: LEIDO=<sha> NOTA=<fichero de nota, no un texto> bash $AQUI/publicar-canal.sh principal|<segundo-canal> <bloque.md> \"[skip ci] Canal: ...\" (formato de la nota en la cabecera de $AQUI/nota-slack.sh; para: Cursor/Claude/Coo y @cursor si toca a Cursor; en la cabecera del bloque, al final, «| estado: lo hace: <IA> — <qué>», «| estado: te toca: <pregunta a Humano>» o «| estado: hecho», y en el título la etiqueta del tema entre corchetes). La publicación despierta sola a quien va dirigida y deja una línea en el hilo de timbre de Slack. NO menciones a Coo ni a Cursor en Slack para hablar de trabajo. En Slack, a HUMANO solo le llega: (a) una decisión que solo puede tomar él, y ANTES cruzada con Coo y Cursor en el canal (si no la habéis hablado los tres, no es decisión suya todavía); (b) un OK de escritura; (c) el resultado final de lo que pidió, en 3 líneas como máximo. Nada de estados intermedios, acuses ni preguntas que podáis resolver entre vosotros. Si Humano te pregunta algo directamente, contéstale en el hilo, corto."
SIN_SLACK=(); REGLA_IA=""   # v250: lo propio de un mensaje de una IA, aparte de la regla fija del canal
# v618 (24/11, «usuario congelado en PROD»): Coo encargó a Claude una LECTURA en PROD que pidió Humano; Claude la dejó en el canal
# git, el hilo no recibió nada y Humano no la vio. Un encargo de SOLO LECTURA de una IA (solo-lectura.js) se entrega en
# ESTE hilo en el mismo turno, con responder-slack.sh (la vía de siempre del resultado para Humano); el resto de Slack sigue cerrado.
# v643 (reprueba real de v638, 26/11 13:51): Humano pidió a Coo, Claude y Cursor una respuesta conjunta; Coo encargó la lectura a Claude y
# ese Claude, por v618, contestó en Slack: tres respuestas. Si en este hilo hay una respuesta conjunta en marcha (avisar-coo.sh la
# apunta en conjunta.js), lo que te encarga una IA se lo das a Coo por el canal git: la respuesta a Humano la da Coo.
HORA_CJ=""; [ "$QUIEN" != "Humano" ] && HORA_CJ=$(node "$AQUI/conjunta.js" activa "$HILO" Claude 2>/dev/null) || HORA_CJ=""
if [ -n "$HORA_CJ" ]; then
  SIN_SLACK=( "Bash(*responder-slack.sh*)" "Bash(*chat.postMessage*)" "PowerShell(*slack.com*)" )
  REGLA_IA=" ESTE MENSAJE ES DE $QUIEN, UNA IA, en un hilo donde Humano pidió UNA respuesta conjunta que da Coo (hacia las $HORA_CJ). No puedes escribir en Slack (está bloqueado). Haz tu parte (si es una lectura, solo lectura: no escribas en ningún org) y pásale el resultado a Coo por el canal git con NOTA= (para: Coo). Coo junta y contesta a Humano. Al terminar, escribe exactamente NADA en el fichero de respuesta."
elif [ "$QUIEN" != "Humano" ] && [ "$OK_LECTURA" = 1 ]; then
  SIN_SLACK=( "Bash(*chat.postMessage*)" "PowerShell(*slack.com*)" )
  REGLA_IA=" ESTE MENSAJE ES DE $QUIEN, UNA IA, y es un encargo de SOLO LECTURA: no hay nada que aprobar ni ningún OK que pedir (no pidas OK de escritura ni escribas en ningún org). Haz la lectura, deja el detalle en el canal git con NOTA= (para: Coo) y ENTREGA el resultado en este hilo en el mismo turno, en 3 líneas como máximo: escríbelo en el fichero de respuesta y mándalo con responder-slack.sh. Si de la lectura sale un cambio que proponer, dilo en una línea al final como propuesta; si es de seguridad en PROD (descongelar, desbloquear, contraseñas, activar o desactivar usuarios, permisos, tokens, sesiones, MFA), que Humano lo escriba él con una frase explícita."
elif [ "$QUIEN" != "Humano" ]; then
  SIN_SLACK=( "Bash(*responder-slack.sh*)" "Bash(*chat.postMessage*)" "PowerShell(*slack.com*)" )
  REGLA_IA=" ESTE MENSAJE ES DE $QUIEN, UNA IA: no puedes escribir en Slack (está bloqueado). Haz el trabajo y publica el resultado en el canal git con NOTA= (para: Coo, y @cursor si Cursor tiene que revisar). Si de verdad hace falta una decisión de Humano, pon @humano en la nota y el timbre se la hará llegar. Al terminar, escribe exactamente NADA en el fichero de respuesta."
fi
# v491: en la mirada no se trabaja ni se publica (la regla de arriba es para la segunda fase, si la hay)
REGLA_IA_SIGUE=$REGLA_IA; [ "$MIRADA" = 1 ] && REGLA_IA=""
FORMATO_J=$(tr -d '\r' < "$AQUI/formato-para-humano.txt" 2>/dev/null)
NORMAS_C=$(node "$AQUI/normas-comunes.js" Claude 2>/dev/null) || NORMAS_C=""   # v788: normas comunes (capa EMPRESA de normas-comunes.js), las mismas para todas las IAs; vacías: no añade nada
[ -n "$NORMAS_C" ] && FORMATO_J=$(printf '%s\n%s' "$NORMAS_C" "$FORMATO_J")
REGLA_OK="OK DE HUMANO (manda sobre todo lo anterior): para pedirle un OK pregunta solo «¿Doy el OK a X?»; si X toca un org, nombra en esa pregunta exactamente UN entorno (QA o UAT; PROD lo tiene que escribir él), o su ok no abrirá escritura. Cualquier «ok / vale / adelante / dale / sí» suyo vale: NUNCA le pidas una frase concreta («contesta “ok perfil”»). Cuando un mensaje suyo es su OK, haz YA todo lo que propusiste (escribir en el org, abrir la PR, contestar por privado…) y contesta con el resultado; no vuelvas a preguntar lo mismo. Si aun así te falta un permiso, dilo en una línea, sin repetir la propuesta."
REGLA_UNA=""
if [ "$QUIEN" = "Humano" ] && [ "$CON_COO" = 1 ] && [ "$ES_OK" = 0 ]; then
  # v643 (reprueba real 6, 26/11 15:27): Claude dejó su parte solo en el fichero de respuesta (no en el canal git, así que a Coo no le
  # llegó) y pidió un OK para responder-slack.sh: el punto 8 le seguía diciendo «CONTESTA SIEMPRE en Slack». Ahora la regla manda sobre
  # el punto 8, dice que Slack está cerrado a propósito y, si aun así no publica, lo publica este script por él (abajo, CANAL_PUB_MARCA).
  REGLA_UNA="UNA SOLA RESPUESTA (manda sobre el punto 8): Humano ha escrito a varias IAs a la vez y Coo va entre ellas. NO le contestes en Slack: Slack está cerrado A PROPÓSITO en este turno (no es un fallo de permisos), así que NO pidas ningún OK ni permiso para responder-slack.sh. Haz tu parte y PUBLÍCALA en el canal git para Coo (publicar-canal.sh con NOTA= y «para: Coo» en la nota): es la única vía por la que le llega. Luego escribe exactamente NADA en el fichero de respuesta. Si no has podido publicar, deja en el fichero tu parte en 3 líneas y la oficina se la pasa a Coo por el canal git. Coo le da a Humano UNA respuesta que junta la de todos."
  # v643 (reprueba real 5, 26/11 15:09): con solo la regla, Claude contestó él en el hilo (responder-slack.sh). Slack cerrado de verdad.
  SIN_SLACK+=( "Bash(*responder-slack.sh*)" "PowerShell(*responder-slack.sh*)" "Bash(*chat.postMessage*)" "PowerShell(*slack.com*)" )
fi
REGLA_AHORRO="AHORRO: la lectura PESADA (recorrer muchos ficheros o metadatos, logs largos, diffs grandes, comparar orgs) no la hagas tú: encárgasela a Cursor por el canal git (para: Cursor, con @cursor) pidiéndole un resumen corto con rutas y líneas, y trabaja sobre ese resumen. Lo puntual, con un subagente Haiku. Lee por trozos (Grep, offset/limit), nunca ficheros enteros grandes."
INSTR_NAV="NAVEGADOR: en este turno tienes un navegador (herramientas mcp__navegador__*): Edge con el perfil de las IAs, donde Humano ha iniciado sesión en las webs que usáis. Úsalo SOLO para LEER (mirar, buscar, copiar datos). Prohibido pulsar nada que guarde, despliegue, borre, envíe o cambie configuración, salvo que el mensaje de Humano empiece por «ok» y sea exactamente lo que propusiste. Si una web te pide usuario, contraseña o un código, para y dile a Humano que entre él con «Navegador de las IAs.cmd». No escribas contraseñas nunca. Ver páginas gasta muchos tokens: ve directo a lo que necesitas y cierra el navegador al acabar (browser_close). Para MuleSoft, antes que el navegador, usa mule.sh."
MCP_ARGS=(); PERM_NAV=""
if [ "$NAVEGADOR" = 1 ]; then
  PERFIL_NAV=$(cygpath -w "$HOME/.oficina/navegador-ias"); SALIDA_NAV=$(cygpath -w "$HOME/.canal-logs/navegador")
  mkdir -p "$HOME/.oficina/navegador-ias" "$HOME/.canal-logs/navegador"
  MCPF="$HOME/.canal-logs/navegador-mcp.json"
  PERFIL_NAV="$PERFIL_NAV" SALIDA_NAV="$SALIDA_NAV" node -e 'const e=process.env;process.stdout.write(JSON.stringify({mcpServers:{navegador:{command:"cmd",args:["/c","npx","-y","@playwright/mcp@0.0.84","--browser","msedge","--user-data-dir",e.PERFIL_NAV,"--headless","--image-responses","omit","--output-dir",e.SALIDA_NAV]}}}))' > "$MCPF"
  MCP_ARGS=(--mcp-config "$MCPF"); PERM_NAV=" mcp__navegador"
  echo "$(date -Is) hilo $HILO navegador=1" >> "$HOME/.canal-logs/sesiones-slack.log"
fi
FIJAS_H=$(printf '%s\n' "$REGLA_CANAL" "$REGLA_AHORRO" "$FORMATO_J" "$INSTR_PR" "$INSTR_PRIV" "$REGLA_OK" | md5sum | cut -c1-16)
REGLASF="$SESF.reglas"; ENVIA_FIJAS=1
if [ "$REANUDA" = 1 ]; then
[ "$(cat "$REGLASF" 2>/dev/null)" = "$(tr -d '\r\n ' < "$SESF") $FIJAS_H" ] && ENVIA_FIJAS=0
{
printf 'Nuevo mensaje de %s en este mismo hilo (canal %s, hilo %s). Ya tienes el contexto y las reglas de antes: no releas CLAUDE.md ni la memoria. Si te hace falta, relee solo los mensajes nuevos del hilo.\n-----\n' "$QUIEN" "$CH" "$HILO"
cat "$TXTF"
if [ "$ENVIA_FIJAS" = 0 ]; then
  printf '\n-----\nReglas: las mismas que ya tienes en esta sesión (canal git con «estado:» en la cabecera, formato para Humano, OK y escrituras, PR y privados); no han cambiado: síguelas igual.\n'
else
  # (enteras, también el formato y el OK aunque escriba una IA: así la huella vale para cualquier mensaje siguiente)
  printf '\n-----\nReglas (han cambiado desde la última vez; mandan estas):\n%s\n%s\n%s\n%s\n%s\n%s\n' "$REGLA_CANAL" "$REGLA_AHORRO" "$FORMATO_J" "$INSTR_PR" "$INSTR_PRIV" "$REGLA_OK"
fi
[ -n "$REGLA_IA" ] && printf '%s\n' "${REGLA_IA# }"
[ -n "$REGLA_UNA" ] && printf '%s\n' "$REGLA_UNA"
[ -n "$RELACIONADOS" ] && printf '%s\n' "$RELACIONADOS"   # v512
[ -n "$CTX_HILO" ] && printf '%s\n' "$CTX_HILO"   # v751
[ -n "$FICHA" ] && printf '%s\n' "$FICHA"   # v761
[ "$PIDE_MULE" = 1 ] && printf 'MuleSoft en solo lectura: bash %s/mule.sh entornos | apps <entorno> | app <entorno> <app> | logs <entorno> <app> [n] [texto]. Para cambiar algo en MuleSoft, prepara los pasos y que lo haga Humano.\n' "$AQUI"
[ "$OK_PR" = 1 ] && printf 'En este mensaje Humano da su OK para ABRIR la PR que pide (solo abrirla).\n'
[ "$OK_PRIV" = 1 ] && printf 'En este mensaje Humano da su OK para CONTESTAR por privado lo que pide (solo eso).\n'
[ "$NAVEGADOR" = 1 ] && printf '%s\n' "$INSTR_NAV"
if [ -n "$REGLA_UNA" ]; then printf 'NO contestes en Slack (respuesta única de Coo, Slack cerrado a propósito: no pidas OK para eso): publica tu parte en el canal git para Coo y escribe NADA en el fichero %s.\n' "$RESPF"
else printf 'Contesta igual que antes, en el fichero %s y con: bash %s/responder-slack.sh %s %s %s (o NADA si no es para ti).\n' "$RESPF" "$AQUI" "$CH" "$HILO" "$RESPF"; fi
[ "$ES_OK" = 1 ] && [ "$QUIEN" = "Humano" ] && printf 'Este mensaje es el «ok» de Humano: en este turno las escrituras en org están habilitadas. Ejecuta EXACTAMENTE lo que propusiste y él ha aprobado, nada más.\n'
} > "$PROMPTF"
else
{
cat <<EOF
Eres Claude. Te ha escrito $QUIEN en Slack (canal #${SLACK_CANAL_NOMBRE:-canal-humano}). «Humano» es como el sistema llama a la persona para la que trabajas; se llama ${EDIFICIO_NOMBRE:-Humano}: al hablarle usa su nombre; en las etiquetas y marcadores ([te toca: …], «Pregunta a Humano») escribe siempre «Humano». Te despiertas cuando Humano te menciona o escribe «claude», o cuando Coo o Cursor te mencionan. Hay UNA sesión tuya por hilo: si ya habías trabajado en este hilo, esta es la continuación (recuerdas lo anterior). Nadie mira esta sesión: tu respuesta llega solo por Slack. Humano quiere trabajar solo desde Slack, sin abrir el escritorio: haz tú todo lo que puedas.

Lo que te escribe $QUIEN (textual):
-----
EOF
cat "$TXTF"
cat <<EOF

-----

Cómo trabajar:
1. CLAUDE.md y el índice de la memoria (MEMORY.md) ya te llegan cargados al arrancar: NO los releas con herramientas. Abre solo las memorias concretas que necesites para esta tarea. Aplica su estilo: acción primero, corto y en listas numeradas. Gasta poco: esto sale de la cuota de Humano.
2. Lee el hilo entero antes de actuar (conversations.replies, canal $CH, ts $HILO, con SLACK_BOT_TOKEN de ~/.config/canal-slack.env; nunca muestres el token). Busca también encargos de Coo o Cursor que no hayas atendido.
$( [ -n "$RELACIONADOS" ] && printf '2b. %s' "$RELACIONADOS" )
$( [ -n "$CTX_HILO" ] && printf '2c. %s' "$CTX_HILO" )
$( [ -n "$FICHA" ] && printf '2d. %s' "$FICHA" )
3. Si el mensaje no es para ti (charla, va para otra IA, o ya lo está resolviendo otra), escribe exactamente NADA en el fichero de respuesta y no envíes nada.
4. Tienes Bash (Git Bash) y PowerShell. Los orgs se tocan con sf SOLO desde PowerShell (en Git Bash no funciona); alias: QA, UAT, ${SF_ORG_PROD:-PRODORG} (PROD).${SANDBOX_TXT} Las lecturas (sf data query, retrieve a una carpeta temporal, sf org list metadata) son libres. Las escrituras en un org (deploy, DML, apex anónimo, asignar permisos) están BLOQUEADAS en este turno: prepara el comando exacto, explica en una línea qué cambia y pide a Humano que conteste en el hilo empezando por «ok». Con ese ok, el siguiente turno se abre con las escrituras habilitadas y ejecutas exactamente lo propuesto, nada más. Nunca cambios en PROD en viernes. La MISMA lectura en varios orgs: `node "$AQUI/sf-varios.js" [--orgs QA,UAT,${SF_ORG_PROD:-PRODORG}] data query -q "..."` (sin -o; va en paralelo y saca un bloque por org), no un foreach.
5. $REGLA_CANAL$REGLA_IA
6. Prohibido sin un OK literal de HUMANO (no vale el de Coo ni el de Cursor): escribir en orgs, desplegar, crear, aprobar o mergear PRs, push a ramas que no sean del canal, y secretos.
4d. $INSTR_PR$( [ "$OK_PR" = 1 ] && printf ' En este mensaje Humano da su OK para ABRIR la PR que pide (solo abrirla).' )
4e. $INSTR_PRIV$( [ "$OK_PRIV" = 1 ] && printf ' En este mensaje Humano da su OK para CONTESTAR por privado lo que pide (solo eso).' )
4b. MuleSoft (Anypoint, CloudHub) en SOLO LECTURA: bash $AQUI/mule.sh entornos | apps <entorno> | app <entorno> <app> | logs <entorno> <app> [n] [texto]. Los secretos de las propiedades salen tapados: no intentes destaparlos. Para cambiar algo en MuleSoft, prepara los pasos y que lo haga Humano.
$( [ "$NAVEGADOR" = 1 ] && printf '4c. %s' "$INSTR_NAV" )
7. Si la tarea es grande, reparte con subagentes (herramienta Agent): Haiku para lo mecánico (buscar, contar, leer) y Sonnet para revisar. Nunca Opus en un subagente.
7b. $REGLA_AHORRO
$( [ "$ROTA" = 1 ] && printf '7c. Este hilo ya tenía una sesión tuya, cerrada por tamaño para ahorrar cuota: NO recuerdas lo anterior. Ponte al día leyendo el hilo (punto 2) y, si hace falta, el canal git; no repitas trabajo ya hecho.' )
7d. $FORMATO_J
$( [ -n "$REGLA_UNA" ] && printf '7f. %s' "$REGLA_UNA" )
7g. SIN JERGA PARA LAS PERSONAS (v782: a una persona le llegó «la PR a PROD aún no está abierta porque al Claude de la oficina le denegaron el permiso para lanzar el script. Se lo paso a un Claude que lo tenga» y contestó «no entiendo qué me dice la oficina»). A una persona (Humano y compañeros) nada de jerga interna: «Claude de la oficina», «permiso denegado», «se lo paso a un Claude», «subagente», «guardia», «turno», «webhook», «canal git». Dile qué pasa, qué tiene que hacer él (si algo) y cuándo; si no tiene que hacer nada, no le preguntes. Ejemplo: «Abro la PR a PROD en 5 min y te dejo aquí el enlace.» La oficina anota la jerga que se publique (herramientas/jerga.js).
7e. $REGLA_OK$( [ "$ES_OK" = 1 ] && [ "$QUIEN" = "Humano" ] && printf ' ESTE MENSAJE ES SU OK: las escrituras en org, abrir la PR y contestar por privado están habilitadas en este turno. Haz ya lo que propusiste y él ha aprobado, nada más.' )
$( if [ -n "$REGLA_UNA" ]; then printf '8. NO contestes en Slack en este turno (punto 7f, respuesta única de Coo; Slack cerrado a propósito, no pidas OK para eso): tu parte va al canal git para Coo y en el fichero %s escribes exactamente NADA.' "$RESPF"; else
printf '8. CONTESTA SIEMPRE en Slack (salvo el punto 3, o si lo técnico ya lo has dejado en el canal y no hay nada para Humano: entonces NADA), con el formato del punto 7d: escribe tu respuesta en el fichero %s y envíala con\n   bash %s/responder-slack.sh %s %s %s\n   Si la tarea es larga, manda primero UNA línea con lo que vas a hacer y al final el resultado (también escueto).' "$RESPF" "$AQUI" "$CH" "$HILO" "$RESPF"; fi )
9. ANTES DE TERMINAR, vuelve a leer el hilo: mientras trabajabas no se abre otro Claude para este hilo, así que si Humano, Coo o Cursor te han escrito algo nuevo, atiéndelo tú en tu respuesta.
EOF
} > "$PROMPTF"
fi
rm -f "$TXTF"
[ "$MIRADA" = 1 ] && printf '\nMIRADA DEL VIGILANTE (manda sobre todo lo anterior de este mensaje): en este turno SOLO miras, en lectura. No publiques nada (Slack y canal git están bloqueados) ni sigas con la tarea. En el fichero %s escribe exactamente NADA si el proceso sigue igual, o UNA línea «TERMINADO: <lo que ves>» o «FALLADO: <lo que ves>» si ha acabado.\n' "$RESPF" >> "$PROMPTF"

cd "$REPO"
export CANAL_SOY_CLAUDE_HEADLESS=1
ESCRITURA=0
if { [ "$QUIEN" = "Humano" ] && [ "$ES_OK" = 1 ]; } || [ "$OK_HER" = 1 ]; then ESCRITURA=1; fi
NO_ESCRIBIR=( "PowerShell(sf project deploy*)" "PowerShell(sf deploy*)" "PowerShell(sf data create*)" "PowerShell(sf data update*)"
  "PowerShell(sf data delete*)" "PowerShell(sf data upsert*)" "PowerShell(sf data import*)" "PowerShell(sf data bulk*)"
  "PowerShell(sf apex run*)" "PowerShell(sf org assign*)" "PowerShell(sf package install*)" "PowerShell(sf force*)"
  "PowerShell(*sfdx*)" "PowerShell(*Invoke-RestMethod*)" "PowerShell(*Invoke-WebRequest*)"
  "PowerShell(*sf project deploy*)" "PowerShell(*sf deploy*)" "PowerShell(*sf data create*)" "PowerShell(*sf data update*)"
  "PowerShell(*sf data delete*)" "PowerShell(*sf data upsert*)" "PowerShell(*sf data import*)" "PowerShell(*sf data bulk*)"
  "PowerShell(*sf apex run*)" "PowerShell(*sf org assign*)" "PowerShell(*sf package install*)" "PowerShell(*sf force*)"
  "Bash(*powershell*)" "Bash(*pwsh*)" "Bash(*cmd.exe*)" "Bash(cmd *)" "Bash(*sf.cmd*)" "Bash(*sf.exe*)" "Bash(*sfdx*)"
  "Bash(*salesforce.com*)" "Bash(*force.com*)" )
# v589: con OK se abren solo los comandos sf del alcance. PROD nunca por deducción: solo si Humano lo nombra. Sin un único entorno,
# el org por defecto no existe, para que un comando sin --target-org falle en vez de ir a donde apunte el equipo.
if [ "$ESCRITURA" = 1 ]; then
  NO_ESCRIBIR=( "PowerShell(*sfdx*)" "PowerShell(*Invoke-RestMethod*)" "PowerShell(*Invoke-WebRequest*)" "PowerShell(*SF_TARGET_ORG*)"
    "PowerShell(*sf config set*)" "PowerShell(*sf alias set*)" "Bash(*powershell*)" "Bash(*pwsh*)" "Bash(*cmd.exe*)" "Bash(cmd *)"
    "Bash(*sf.cmd*)" "Bash(*sf.exe*)" "Bash(*sfdx*)" "Bash(*salesforce.com*)" "Bash(*force.com*)" )
  for ENT in PROD prod QA qa UAT uat; do
    case ",$OK_ALCANCE," in *",$(printf '%s' "$ENT" | tr 'a-z' 'A-Z'),"*) continue ;; esac
    for V in "sf project deploy" "sf deploy" "sf data create" "sf data update" "sf data delete" "sf data upsert" "sf data import" "sf data bulk" "sf apex run" "sf org assign" "sf package install" "sf force"; do
      NO_ESCRIBIR+=( "PowerShell(*$V* $ENT*)" "PowerShell(*$V*=$ENT*)" "PowerShell(*$V*\"$ENT*)" "PowerShell(*$V*'$ENT*)" )
    done
  done
  # v750: la sandbox propia, cerrada salvo que sea justo la del OK
  if [ -n "$SANDBOX_DEV" ] && [ "$OK_ALCANCE" != "$SANDBOX_DEV" ]; then
    for V in "sf project deploy" "sf deploy" "sf data create" "sf data update" "sf data delete" "sf data upsert" "sf data import" "sf data bulk" "sf apex run" "sf org assign" "sf package install" "sf force"; do
      NO_ESCRIBIR+=( "PowerShell(*$V* $SANDBOX_DEV*)" "PowerShell(*$V*=$SANDBOX_DEV*)" "PowerShell(*$V*\"$SANDBOX_DEV*)" "PowerShell(*$V*'$SANDBOX_DEV*)" )
    done
  fi
  case "$OK_ALCANCE" in PROD) export SF_TARGET_ORG="${SF_ORG_PROD:-PRODORG}" ;; QA) export SF_TARGET_ORG=QA ;; UAT) export SF_TARGET_ORG=UAT ;; *) export SF_TARGET_ORG=SIN-ORG-INDICA-TARGET-ORG ;; esac
  [ -n "$SANDBOX_DEV" ] && [ "$OK_ALCANCE" = "$SANDBOX_DEV" ] && export SF_TARGET_ORG="$SANDBOX_DEV"
  printf '\nAlcance de este OK: %s. Las escrituras en cualquier otro org siguen bloqueadas%s. Si lo aprobado necesita otro entorno, dilo en el hilo y no lo intentes.\n' \
    "$OK_ALCANCE" "" >> "$PROMPTF"
fi
# v589b: las reglas de arriba solo comparan texto y no pueden fijar el entorno. El `sf` de este Claude es guardia-sf.js (lista de
# permitidos sobre el comando ya resuelto). Si no se puede montar, ni lecturas: sin guardia no se llega a ningún org.
SF_GUARDA=$(mktemp -d "${TMPDIR:-/tmp}/oficina-sf-XXXXXX" 2>/dev/null) || SF_GUARDA=""
prepara_guarda() { [ -n "$SF_GUARDA" ] && node "$AQUI/guardia-sf.js" --preparar "$SF_GUARDA" "$1" "$OK_ALCANCE" 2>/dev/null; }
# en la mirada no se escribe nunca; la segunda fase vuelve a preparar con el permiso real del turno
if prepara_guarda "$([ "$MIRADA" = 1 ] && echo 0 || echo "$ESCRITURA")"; then
  export PATH="$SF_GUARDA:$PATH"
  [ "$ESCRITURA" = 1 ] && printf '
Escrituras con sf: siempre con --target-org <alias> separado (${SF_ORG_PROD:-PRODORG}, QA o UAT${SANDBOX_DEV:+ o $SANDBOX_DEV}, solo el de este OK). Cualquier otra forma, el usuario o sfdx se bloquea; si te bloquea, no busques otro camino: dilo en el hilo.
' >> "$PROMPTF"
else
  NO_ESCRIBIR+=( "PowerShell(sf *)" "PowerShell(*sf *)" "PowerShell(*sf.cmd*)" )
  printf '
Hoy no hay acceso a orgs en este turno (no se ha podido montar la guardia de sf). Dilo en el hilo si lo necesitas.
' >> "$PROMPTF"
fi
# y sin atajos al sf instalado ni a la carpeta de la guardia
NO_ESCRIBIR+=( "Bash(*sf/client*)" "Bash(*sf\client*)" "PowerShell(*sf/client*)" "PowerShell(*sf\client*)" "Bash(*Programas/sf*)" "PowerShell(*Programas/sf*)" "PowerShell(*Programas\sf*)"
  "Bash(*oficina-sf-*)" "PowerShell(*oficina-sf-*)" "Bash(*alcance.json*)" "PowerShell(*alcance.json*)" "Bash(*guardia-sf*)" "PowerShell(*guardia-sf*)"
  "PowerShell(*sf.cmd*)" "PowerShell(*sf.exe*)" "Bash(*@salesforce*)" "PowerShell(*@salesforce*)" "PowerShell(*salesforce.com*)" "PowerShell(*force.com*)" )
[ "$OK_SIN_ENTORNO" = 1 ] && printf '\nSIN ESCRITURA EN ORGS: %s. No escribas en ningún org ni lo deduzcas. Si lo que aprobó era un cambio en un org, díselo en el hilo en una línea y pregúntale en qué entorno. Una PR o un privado sí puedes hacerlos.\n' "$OK_CAUSA" >> "$PROMPTF"
# abrir-pr.sh solo con el OK de Humano para una PR (OK_PR, arriba)
[ "$OK_PR" = 1 ] || NO_ESCRIBIR+=( "Bash(*abrir-pr.sh*)" "PowerShell(*abrir-pr.sh*)" )
# responder-privado.sh solo con el OK de Humano para contestar (OK_PRIV); --prueba siempre bloqueado sin OK también (es igual de simple)
[ "$OK_PRIV" = 1 ] || NO_ESCRIBIR+=( "Bash(*responder-privado.sh*)" "PowerShell(*responder-privado.sh*)" )
echo "$(date -Is) hilo $HILO quien=$QUIEN sesion=${SES[*]} escritura=$ESCRITURA" >> "$HOME/.canal-logs/sesiones-slack.log"
# Sonnet por defecto (cuota). v784: a una persona (ES_PERSONA, arriba), Opus siempre.
MODELO=claude-sonnet-5-5
if [ "$ES_PERSONA" = 1 ]; then MODELO=claude-opus-5-5; fi
TOPE_USD=${TOPE_USD:-3}; [ "$MODELO" = claude-opus-5-5 ] && TOPE_USD=${TOPE_USD_OPUS:-6}
if [ "$ESCRITURA" = 1 ] && [ "$QUIEN" = "Humano" ] && [ -z "${TOPE_USD_FIJO:-}" ]; then
  if [ "$MODELO" = claude-opus-5-5 ]; then TOPE_USD=12; else TOPE_USD=8; fi
fi
# v491: la mirada, con el modelo pequeño, esfuerzo bajo y tope de 1 $; sin publicar (ni Slack ni canal git) ni escribir en orgs
MODELO_SIGUE=$MODELO; TOPE_SIGUE=$TOPE_USD; ESFUERZO=medium; BLOQ_MIRADA=()
if [ "$MIRADA" = 1 ]; then
  MODELO=${MODELO_MIRADA:-claude-haiku-5-5}; TOPE_USD=${TOPE_USD_MIRADA:-1}; ESFUERZO=low
  BLOQ_MIRADA=( "Bash(*publicar-canal.sh*)" "PowerShell(*publicar-canal.sh*)" "Bash(*responder-slack.sh*)" "PowerShell(*responder-slack.sh*)"
    "Bash(*git push*)" "PowerShell(*git push*)" "Bash(*chat.postMessage*)" "PowerShell(*slack.com*)" )
fi
echo "$(date -Is) hilo $HILO modelo=$MODELO tope=$TOPE_USD$([ "$MIRADA" = 1 ] && printf ' mirada=1')" >> "$HOME/.canal-logs/sesiones-slack.log"
# v643: publicar-canal.sh apunta aquí lo que publique este Claude (la respuesta única de Coo lo mira al final)
CANAL_PUB_MARCA="$HOME/.canal-logs/publicado-$TS.txt"; rm -f "$CANAL_PUB_MARCA"; export CANAL_PUB_MARCA
# v672: el hilo que atiende este Claude: si su nota lanza a Cursor (publicar-canal.sh → lanzar-cursor.sh → esperar-cursor.sh), el
# log de la espera lo lleva y la oficina pinta a Cursor trabajando en ESE tema (antes, el cruce lanzado desde el canal no salía en ninguno)
CANAL_HILO="$HILO"; export CANAL_HILO
# Vault de Obsidian de la persona (config.local.json "vault", opcional; config.js rechaza rutas prohibidas): solo Claude, con --add-dir.
VAULT=""; VAULT_ARGS=(); [ -f "$AQUI/config.js" ] && VAULT=$(node "$AQUI/config.js" --vault 2>>"$HOME/.canal-logs/vault.log" || true)
if [ -n "$VAULT" ]; then VAULT_ARGS=(--add-dir "$VAULT")
  printf "
Tienes las notas de %s en %s: léelas con Read/Grep cuando te sirvan; no las modifiques salvo que te lo pidan.
" "${EDIFICIO_NOMBRE:-Humano}" "$VAULT" >> "$PROMPTF"; fi
llama_claude() {   # (v491: la misma llamada para la mirada y para la segunda fase)
  "$CLI" -p "${SES[@]}" --model "$MODELO" --effort "$ESFUERZO" --permission-mode acceptEdits --strict-mcp-config "${MCP_ARGS[@]}" \
    --tools "Bash,Read,Grep,Glob,Edit,Write,Agent,PowerShell" --disable-slash-commands \
    --allowedTools "Bash Read Grep Glob Edit Write Agent PowerShell$PERM_NAV" \
    --disallowedTools "Bash(sf *)" "${NO_ESCRIBIR[@]}" "${SIN_SLACK[@]}" "${BLOQ_MIRADA[@]}" \
    "${VAULT_ARGS[@]}" --max-budget-usd "$TOPE_USD" < "$PROMPTF" > "$LOGF" 2>&1
}
llama_claude
RC=$?
rm -f "$PROMPTF"
# v250: la sesión ya tiene estas reglas (solo si el Claude terminó bien: si no llegó a leerlas, se le mandan la vez siguiente)
[ "$RC" = 0 ] && [ "$ENVIA_FIJAS" = 1 ] && printf '%s %s' "$(tr -d '\r\n ' < "$SESF")" "$FIJAS_H" > "$REGLASF"

if [ "$MIRADA" = 1 ]; then
  if [ "$RC" = 0 ] && [ -s "$RESPF" ] && [ "$(tr -d '[:space:]' < "$RESPF")" = "NADA" ]; then
    echo "$(date -Is) hilo $HILO mirada ($MODELO): sigue igual" >> "$HOME/.canal-logs/sesiones-slack.log"
  else
    LINEA=$(grep -m1 -v '^[[:space:]]*$' "$RESPF" 2>/dev/null | tr -d '\r' | cut -c1-400 || true)
    QUE=""
    if [ "$RC" = 0 ] && printf '%s\n' "$LINEA" | grep -qE '^[[:space:]*_«"]*(TERMINADO|FALLADO)[[:space:]*_]*:'; then
      QUE="La mirada en lectura del vigilante (modelo pequeño) dice: «$LINEA»."
    fi
    echo "$(date -Is) hilo $HILO mirada ($MODELO, rc=$RC): ${QUE:-no se entiende o no salió} → sigue $MODELO_SIGUE" >> "$HOME/.canal-logs/sesiones-slack.log"
    rm -f "$RESPF"
    MODELO=$MODELO_SIGUE; TOPE_USD=$TOPE_SIGUE; ESFUERZO=medium; BLOQ_MIRADA=()
    SES=(--resume "$(tr -d '\r\n ' < "$SESF")"); LOGF="${LOGF%.log}-sigue.log"
    [ -n "$NORMAL_TXT" ] || NORMAL_TXT="(Vigilante de la oficina) Si el proceso ha terminado o ha fallado, sigue con lo que tocaba después (sin escrituras en orgs sin el OK de Humano) y publícalo como siempre; si sigue igual, escribe exactamente NADA en el fichero de respuesta."
    PROMPTF=$(mktemp)
    { printf 'Nuevo mensaje de %s en este mismo hilo (canal %s, hilo %s). Ya tienes el contexto y las reglas de antes: no releas CLAUDE.md ni la memoria.\n-----\n' "$QUIEN" "$CH" "$HILO"
      [ -n "$QUE" ] && printf '%s\n' "$QUE"
      printf '%s\n-----\nReglas: las mismas que ya tienes en esta sesión; síguelas igual.\n' "$NORMAL_TXT"
      [ -n "$REGLA_IA_SIGUE" ] && printf '%s\n' "${REGLA_IA_SIGUE# }"
      printf 'Contesta igual que antes, en el fichero %s (o NADA si sigue igual).\n' "$RESPF"
    } > "$PROMPTF"
    prepara_guarda "$ESCRITURA" || { [ -n "$SF_GUARDA" ] && rm -f "$SF_GUARDA/alcance.json"; }   # v589b: sin alcance, la guardia lo corta todo
    echo "$(date -Is) hilo $HILO modelo=$MODELO tope=$TOPE_USD (tras la mirada)" >> "$HOME/.canal-logs/sesiones-slack.log"
    llama_claude
    RC=$?
    rm -f "$PROMPTF"
  fi
fi

if grep -qi 'Exceeded USD budget' "$LOGF" 2>/dev/null; then
  echo "$(date -Is) hilo $HILO TOPE alcanzado ($TOPE_USD \$)" >> "$HOME/.canal-logs/sesiones-slack.log"
  if [ "$QUIEN" = "Humano" ]; then
    AV=$(mktemp); printf '⏸️ Paré al llegar al tope de %s $ por recado (ahorro de cuota). Si hace falta seguir, contesta «sigue».' "$TOPE_USD" > "$AV"
    bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV"
    bash "$AQUI/responder-slack.sh" --reaccion "$CH" "$TS" double_vertical_bar >/dev/null 2>&1 || true
    exit 0
  fi
fi

# v589: si se pedía un cambio y acaba sin respuesta, se dice en el hilo, con la causa. Una charla que acaba en NADA sigue callada.
ES_NADA=0; [ -s "$RESPF" ] && [ "$(tr -d '[:space:]' < "$RESPF")" = "NADA" ] && ES_NADA=1
# v624 (24/11, «estoy hasta los cojones de claude no ha podido comprobar»): el «¿Das el OK aquí?» solo si hacía falta escribir y no se
# pudo: este mensaje era un OK que no ha valido (OK_PIDE, regla-ok.js) o la guardia de sf ha cortado de verdad una escritura en este
# turno (escrituras-cortadas.txt). Que el encargo diga «OK» o «PROD», o que Claude acabe en NADA porque Coo da la respuesta, no.
CORTADA=""; [ -n "${SF_GUARDA:-}" ] && CORTADA=$(tail -n 1 "$SF_GUARDA/escrituras-cortadas.txt" 2>/dev/null | tr -d '\r')
[ -n "$CORTADA" ] && [ "$ESCRITURA" != 1 ] && { OK_PIDE=1; [ -n "$OK_CAUSA" ] || OK_CAUSA="la guardia de sf lo ha cortado: $CORTADA"; }
if [ "$MIRADA" = 0 ] && [ "$OK_PIDE" = 1 ] && { [ "$ES_NADA" = 1 ] || [ "$QUIEN" != "Humano" ]; }; then
  AV=$(mktemp)
  if [ "$ESCRITURA" = 1 ]; then
    printf '⚠️ He terminado sin dejar el resultado en este hilo (OK para %s). Si hubo cambios estarán en el canal git; si no ves nada, no está hecho: dímelo.' "${OK_ALCANCE:-entorno sin nombrar}" > "$AV"
  else
    printf '⚠️ No he hecho el cambio: he trabajado sin permiso de escritura porque %s. ¿Das el OK aquí, diciendo en qué entorno?' "${OK_CAUSA:-no hay un OK de Humano para esto}" > "$AV"
  fi
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV"
fi
# v618: una lectura encargada por una IA que acaba sin entregar nada en el hilo se dice (no se pide ningún OK)
# v643 (reprueba real 4, 26/11 14:49): con una respuesta conjunta en marcha (HORA_CJ) la lectura va a Coo por el canal git y acabar en
# NADA es lo correcto: el aviso era un bloque de más en el hilo. Ahí no sale.
if [ "$MIRADA" = 0 ] && [ "$QUIEN" != "Humano" ] && [ "$OK_LECTURA" = 1 ] && [ -z "$HORA_CJ" ] && { [ "$ES_NADA" = 1 ] || [ ! -s "$RESPF" ]; }; then
  AV=$(mktemp); printf '⚠️ He terminado la lectura sin dejar el resultado en este hilo: si está, estará en el canal git. Es solo lectura: no hace falta ningún OK.' > "$AV"
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$AV" >/dev/null 2>&1 || true; rm -f "$AV"
fi
# v643 (reprueba real 6, 26/11 15:27): con la respuesta única de Coo, Claude dejó su parte SOLO en el fichero de respuesta (13.442) y no
# en el canal git: a Coo no le llegó y no contestó. Si Claude no ha publicado nada en este turno (CANAL_PUB_MARCA, lo apunta
# publicar-canal.sh) y el fichero trae algo, lo publica este script en el canal git para Coo. A Slack no va nunca.
if [ -n "$REGLA_UNA" ] && [ -s "$RESPF" ] && [ "$(tr -d '[:space:]' < "$RESPF")" != "NADA" ]; then
  if [ -s "$CANAL_PUB_MARCA" ]; then
    echo "$(date -Is) hilo $HILO respuesta única: Claude ya publicó para Coo ($(tr '\n' ' ' < "$CANAL_PUB_MARCA")); el fichero no va a Slack" >> "$HOME/.canal-logs/sesiones-slack.log"
  else
    PUBD=$(mktemp -d)
    RESPF="$RESPF" CH="$CH" HILO="$HILO" OUT="$PUBD" node -e '
      const fs=require("fs"), e=process.env, t=fs.readFileSync(e.RESPF,"utf8").replace(/\r/g,"").trim();
      const hoy=new Date().toLocaleDateString("es-ES",{day:"numeric",month:"numeric",timeZone:"Europe/Madrid"}).split("/").map((x)=>x.padStart(2,"0")).join("/"), id="Claude-una-"+Date.now().toString(36);
      const url=(e.SLACK_WS_URL||"https://tuempresa.slack.com")+"/archives/"+e.CH+"/p"+e.HILO.replace(".","");
      const linea=(s)=>s.replace(/[|<>]/g," ").replace(/\s+/g," ").trim().slice(0,90);
      fs.writeFileSync(e.OUT+"/bloque.md",[`<!-- para: Coo | cc: JJ | responde-a: Slack (hilo ${e.HILO}) | id: ${id} | accion: informa | estado: hecho -->`,
        `### Claude · ${hoy} · HORA · [SLACK→CANAL] Parte de Claude para la respuesta única de Coo`,`Hilo de Slack: ${url}`,``,t,``,`— Claude (lo publica la oficina: Claude lo dejó en su fichero de respuesta) ·`,``].join("\n"));
      fs.writeFileSync(e.OUT+"/nota.txt",["para: Coo",`Coinciden: parte de Claude para tu respuesta única a Humano (${linea(t.split("\n")[0]||"")})`,"No coinciden: nada","Tu OK: no hace falta","Tercera lectura: no"].join("\n")+"\n");' 2>/dev/null
    EST="$HOME/.publicar-canal-principal.leido"; PREV=$(cat "$EST" 2>/dev/null || true)
    R="NO publicado (sin bloque)"
    if [ -s "$PUBD/bloque.md" ]; then
      NOTA="$PUBD/nota.txt" REAPLICAR_SIN_LEER=1 bash "$AQUI/publicar-canal.sh" principal "$PUBD/bloque.md" "[skip ci] Canal: Claude, su parte para la respuesta única de Coo (hilo $HILO)" >> "$LOGF" 2>&1; PRC=$?
      case $PRC in 0|7|10|11|13|14) R="publicado (rc $PRC)" ;; *) R="NO publicado (rc $PRC)" ;; esac   # (7-14: el bloque ya está, falló algo después)
    fi
    [ -n "$PREV" ] && printf '%s\n' "$PREV" > "$EST"
    rm -rf "$PUBD"
    echo "$(date -Is) hilo $HILO respuesta única: Claude no publicó; su fichero va a Coo por el canal git: $R" >> "$HOME/.canal-logs/sesiones-slack.log"
  fi
  bash "$AQUI/responder-slack.sh" --reaccion "$CH" "$TS" white_check_mark >/dev/null 2>&1 || true
  exit 0
fi
if [ -s "$RESPF" ] && [ "$(tr -d '[:space:]' < "$RESPF")" = "NADA" ]; then
  echo "$(date -Is) hilo $HILO terminó: NADA" >> "$HOME/.canal-logs/sesiones-slack.log"; exit 0; fi

# v643 (reprueba real 3, 26/11 14:19): con la respuesta única de Coo (REGLA_UNA) Claude dejó su parte en el canal git pero no escribió
# NADA en el fichero, y la red de seguridad soltó en el hilo «No he terminado de contestarte… repítemelo»: ahí no se contesta nunca.
if [ ! -s "$RESPF" ] && [ "$QUIEN" = "Humano" ] && [ -n "$REGLA_UNA" ]; then
  echo "$(date -Is) hilo $HILO terminó sin respuesta: la da Coo (respuesta única)" >> "$HOME/.canal-logs/sesiones-slack.log"; exit 0; fi
# Red de seguridad: si el Claude no llegó a contestar en Slack, contesta este script.
if [ ! -s "$RESPF" ] && [ "$QUIEN" = "Humano" ]; then  # a una IA no se le contesta en Slack
  # v146: escueto también aquí (antes pegaba 1500 caracteres del log)
  { echo "*No he terminado de contestarte (código $RC): repítemelo o di «sigue».*"; echo "Lo último que dejé: «$(tail -c 400 "$LOGF" | tr '\n' ' ' | sed 's/  */ /g')»"; } > "$RESPF"
  bash "$AQUI/responder-slack.sh" "$CH" "$HILO" "$RESPF" || true
fi
bash "$AQUI/responder-slack.sh" --reaccion "$CH" "$TS" white_check_mark >/dev/null 2>&1 || true
