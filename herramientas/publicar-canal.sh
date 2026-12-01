#!/usr/bin/env bash
set -euo pipefail
_cfg="$(dirname "${BASH_SOURCE[0]}")/config.sh"; [ -f "$_cfg" ] && . "$_cfg"   # identidad: config.local.json (ver config.js)

CANAL=${1:?canal: principal|segundo-canal}; BLOQUE=${2:?fichero de bloque}; MSG=${3:?mensaje de commit}; shift 3
case "$CANAL" in
  principal) WT=${WT:-$HOME/wt-canal-claude}; RAMA=${CANAL_RAMA:-canal/humano/claude-cursor}; FICH=${CANAL_FICHERO:-CANAL_CLAUDE_CURSOR.md} ;;
  "${CANAL2_NOMBRE:-proyecto}")       WT=${WT:-$HOME/wt-${CANAL2_NOMBRE:-proyecto}-claude};   RAMA=${CANAL2_RAMA:-canal/proyecto/compartido};  FICH=${CANAL2_FICHERO:-CANAL_PROYECTO.md} ;;
  *) echo "canal desconocido: $CANAL" >&2; exit 2 ;;
esac
MAX=${MAX_REINTENTOS:-3}

[ -s "$BLOQUE" ] || { echo "bloque vacío: $BLOQUE" >&2; exit 2; }
grep -q '^<!-- para:' "$BLOQUE" || { echo "el bloque no tiene cabecera '<!-- para:'" >&2; exit 2; }
if tr -d '\000' < "$BLOQUE" | cmp -s - "$BLOQUE"; then :; else echo "el bloque tiene bytes nulos" >&2; exit 2; fi
# Cursor 478 (huecos 1 y 6): todo se valida ANTES del push. Si algo falla, no se publica nada.
case "$MSG" in *"[skip ci]"*) ;; *) echo "el mensaje de commit no lleva [skip ci]" >&2; exit 2 ;; esac
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# v643 (reprueba de v638, 26/11 08:31, «¿cuántas cuentas hay en QA?»): Claude pasó NOTA="Account QA: 13373" (un TEXTO, no un
# fichero) → «nota vacia»; al reintentar sin NOTA, su bloque «para: Coo» entró sin timbre y Coo nunca se enteró (avisar-coo.log sin
# nada del 26/11). Ahora: si NOTA es un texto, o no viene y el bloque es para Coo (Coo no tiene otro aviso que el timbre), la nota se
# escribe aquí con el «para:» de la cabecera. NOTA="" (vacía a propósito) sigue sin nota.
PARA_CAB=$(tr -d '\r' < "$BLOQUE" | grep -m1 '^<!-- para:' | sed -n 's/^<!-- para:[[:space:]]*\([^|>]*\).*$/\1/p' | sed 's/[[:space:]]*$//;s/-*$//;s/[[:space:]]*$//')
NOTA_HECHA=""
nota_minima() {   # $1 = texto de la nota («Coinciden:»)
  NOTA_HECHA=$(mktemp); local t; t=$(printf '%s' "$1" | tr -d '\r' | tr '\n' ' ' | cut -c1-200)
  { echo "para: ${PARA_CAB:-Coo}"
    printf '%s\n' "$PARA_CAB" | grep -qi 'cursor' && echo "@cursor"
    echo "Coinciden: ${t:-lo del bloque}"; echo "No coinciden: nada"; echo "Tu OK: no hace falta"; echo "Tercera lectura: no"; } > "$NOTA_HECHA"
  NOTA=$NOTA_HECHA; trap 'rm -f "$NOTA_HECHA"' EXIT
}
if [ -n "${NOTA:-}" ] && [ ! -f "$NOTA" ]; then
  echo "AVISO: NOTA no es un fichero; uso su texto como nota (para: ${PARA_CAB:-Coo})" >&2; nota_minima "$NOTA"
elif [ -z "${NOTA+x}" ] && printf '%s\n' "$PARA_CAB" | grep -qiE '(^|[^[:alnum:]])coo([^[:alnum:]]|$)'; then
  echo "AVISO: sin NOTA= y el bloque es para Coo: pongo la nota mínima para que le llegue el timbre" >&2
  nota_minima "$(tr -d '\r' < "$BLOQUE" | grep -v '^<!--' | grep -v '^#' | grep -m1 -v '^[[:space:]]*$')"
fi
# la nota hecha aquí no puede tumbar el bloque: si su texto no pasa (p. ej. una palabra que parece un secreto), va sin él
if [ -n "$NOTA_HECHA" ] && ! bash "$AQUI/validar-nota.sh" "$NOTA" 2>/dev/null; then rm -f "$NOTA_HECHA"; nota_minima "ver el bloque en el canal"; fi
if [ -n "${NOTA:-}" ]; then bash "$AQUI/validar-nota.sh" "$NOTA" || exit 2; fi
CFG_SEC="$HOME/.config/canal-slack.env"
if [ -f "$CFG_SEC" ]; then
  for f in "$BLOQUE" "${@%%:*}"; do
    [ -f "$f" ] || continue
    # v643 (reprueba 26/11 13:52): el bloque de Cursor con el usuario de la consulta («juan.avilac@…com.qa») no salía porque
    # JIRA_EMAIL y BITBUCKET_EMAIL valen lo mismo; un correo o un ID de Slack no son secretos (los tokens y claves siguen mirándose)
    while IFS='=' read -r k v; do
      case "$k" in *_EMAIL|*_ID) continue ;; esac
      [ ${#v} -ge 12 ] || continue
      if grep -qF -- "$v" "$f"; then echo "$f contiene un valor secreto de $CFG_SEC; no publico" >&2; exit 2; fi
    done < <(tr -d '\r' < "$CFG_SEC" | grep -E '^[A-Z_]+=')
  done
fi

cd "$WT"
# v701: cerrojo mientras publico. La oficina (server.js rescataSucio) no rescata ni limpia un worktree sucio si hay un cerrojo de
# menos de 30 min: una publicación en marcha lo ensucia. Se borra al salir (con la nota hecha aquí, si la hay).
CERROJO="$HOME/.canal-logs/publicar-canal-$CANAL.cerrojo"
mkdir -p "$HOME/.canal-logs"; echo $$ > "$CERROJO"
trap 'rm -f "$CERROJO" ${NOTA_HECHA:+"$NOTA_HECHA"}' EXIT
git diff --quiet && git diff --cached --quiet || { echo "worktree $WT sucio; no publico" >&2; exit 3; }

traer() { timeout 90 git -c gc.auto=0 fetch -q origin "+refs/heads/$RAMA:refs/remotes/origin/$RAMA" || true; }

# v638 (auditoría 25/11, punto 1: el bloque de Cursor «Cursor-slack-mww7utyr» entró TRES veces en el canal, 15:28, 15:29 y 15:30): un
# push que da error aunque el commit ya haya entrado (red lenta, verificación que falla, la nota o un lanzamiento que fallan después)
# hacía que quien llama (o el bucle de abajo, con REAPLICAR_SIN_LEER=1) lo volviera a publicar. El id de la cabecera manda: si ese
# bloque ya está en el canal (rama remota), no se publica otra vez y se da por publicado (código 0, sin nota: ya salió con el primero).
# Los ids genéricos («id: Coo», «id: Claude»…) no cuentan: no distinguen un bloque de otro.
ID_BLOQUE=$(tr -d '\r' < "$BLOQUE" | grep -m1 '^<!--' | sed -n 's/^.*[|[:space:]]id:[[:space:]]*\([^|[:space:]]*\).*$/\1/p')
# v692 (#220: «id: 0» dos veces en 309b6513e8): un id de relleno (solo dígitos: «0», «1»…) no distingue un bloque de otro y luego sale
# «repetido» en las auditorías y en el guardián. No se publica: código 16, «ID DE RELLENO», y se pide un id de verdad.
case "$ID_BLOQUE" in *[!0-9]*|'') ;; *) echo "ID DE RELLENO: «id: $ID_BLOQUE» no vale (solo dígitos); ponle un id de verdad (p. ej. TEMA-QUE-HACES-301126) y vuelve a lanzar el mismo comando" >&2; exit 16 ;; esac
case "$ID_BLOQUE" in ''|[Cc]oo|[Cc]laude|[Cc]ursor|[Gg]rok|[Cc]harla|[Gg]us|[Jj]uanjo|[Jj][Jj]) ID_BLOQUE="" ;; esac
ya_esta() {   # 0 si el bloque con ese id ya está en origin/$RAMA (en una cabecera, no citado en el texto)
  [ -n "$ID_BLOQUE" ] || return 1
  git show "refs/remotes/origin/$RAMA:$FICH" 2>/dev/null | tr -d '\r' | grep '^<!--' | grep -qE "[|[:space:]]id:[[:space:]]*$(printf '%s' "$ID_BLOQUE" | sed 's/[.[\*^$()+?{}|]/\&/g')([[:space:]]|\||-->|$)" || return 1
  # v642 (un mismo código entró dos veces en el canal, con un minuto de diferencia, y eran dos bloques DISTINTOS): el
  # id ya está, pero ¿es ESTE bloque (un reintento) u otro con el mismo id? Si es otro, no se publica (dos bloques con un id) ni se da
  # por publicado (se perdería en silencio): código 15, «ID REPETIDO». Sin node,
  # como en v638 (solo el id).
  local tit rc=0
  tit=$(git show "refs/remotes/origin/$RAMA:$FICH" 2>/dev/null | node "$AQUI/mismo-bloque.js" "$BLOQUE" "$ID_BLOQUE" 2>/dev/null) || rc=$?
  if [ "$rc" = 3 ]; then
    echo "ID REPETIDO: el id $ID_BLOQUE ya lo lleva otro bloque en $RAMA («$tit»); no publico el tuyo. Ponle un id nuevo (el siguiente libre) y vuelve a lanzar el mismo comando" >&2
    git checkout -q --detach "refs/remotes/origin/$RAMA" 2>/dev/null || true
    exit 15
  fi
  return 0
}
ya_publicado() {
  echo "YA PUBLICADO: el bloque $ID_BLOQUE ya está en $RAMA ($(git rev-parse --short "refs/remotes/origin/$RAMA")); no lo repito"
  [ -n "${CANAL_PUB_MARCA:-}" ] && { echo "$CANAL ya" >> "$CANAL_PUB_MARCA"; } 2>/dev/null || true
  git checkout -q --detach "refs/remotes/origin/$RAMA" 2>/dev/null || true
  git rev-parse "refs/remotes/origin/$RAMA" > "$HOME/.publicar-canal-$CANAL.leido" 2>/dev/null || true
  exit 0
}

traer
VISTO=$(git rev-parse "origin/$RAMA")
# Lo último que esta IA leyó del canal (fichero de estado o LEIDO=<sha>). Si origin avanzó desde
# entonces, se para ANTES de publicar: el fetch de arriba no basta, lo que entró entre la última
# lectura y este fetch no se ha leído. Tras parar, el estado pasa a VISTO y se relanza tras leer.
ESTADO="$HOME/.publicar-canal-$CANAL.leido"
LEIDO=${LEIDO:-$(cat "$ESTADO" 2>/dev/null || true)}
[ -n "$LEIDO" ] && LEIDO=$(git rev-parse --verify -q "$LEIDO^{commit}" 2>/dev/null || printf '%s' "$LEIDO")
# rc-lento: lanzar-claude.sh le da a la IA LEIDO=<sha de la nota>; tras publicar ella misma, su segundo bloque con el mismo LEIDO
# paraba por SU PROPIO commit. Los commits que este script empujó se apuntan en PROPIOS; si lo no leído son solo esos, se publica.
PROPIOS="$HOME/.publicar-canal-$CANAL.propios"
solo_propios() {   # 0 si LEIDO es antecesor de VISTO y todo LEIDO..VISTO está en PROPIOS
  [ -s "$PROPIOS" ] && git merge-base --is-ancestor "$LEIDO" "$VISTO" 2>/dev/null || return 1
  local c; for c in $(git rev-list "$LEIDO..$VISTO" 2>/dev/null); do grep -qx "$c" "$PROPIOS" || return 1; done
}
if [ -n "$LEIDO" ] && [ "$LEIDO" != "$VISTO" ] && solo_propios; then
  echo "(lo no leído desde $(git rev-parse --short "$LEIDO") son solo commits tuyos; publico)" >&2; LEIDO=$VISTO
fi
if [ -n "$LEIDO" ] && [ "$LEIDO" != "$VISTO" ] && [ "${REAPLICAR_SIN_LEER:-0}" != 1 ]; then
  echo "NO publicado: hay commits que no has leído. Léelos y vuelve a lanzar el mismo comando:" >&2
  git log --format='  %h %cd %s' --date=format:%H:%M "$LEIDO..origin/$RAMA" >&2 || true
  echo "$VISTO" > "$ESTADO"; exit 6
fi
# v738: otro Claude pasó el fichero de bloque del anterior con el mensaje de SU tema y el bloque salía dos veces en el canal. Se apunta qué id se
# mandó con qué mensaje; el mismo id con otro mensaje es el bloque de otro: se para (17) y no sale «YA PUBLICADO» ni «ID REPETIDO»
# (que invitaba a cambiarle el id y publicar el texto equivocado). Con el mismo mensaje es un reintento: sigue la guarda de siempre.
MARCAS="$HOME/.publicar-canal-$CANAL.ids"; MSG1=$(printf '%s' "$MSG" | head -n1 | tr -d '\r\t')
if [ -n "$ID_BLOQUE" ] && [ -s "$MARCAS" ]; then
  antes=$(awk -F'\t' -v id="$ID_BLOQUE" '$1==id{m=$2} END{print m}' "$MARCAS" 2>/dev/null)
  if [ -n "$antes" ] && [ "$antes" != "$MSG1" ]; then
    echo "BLOQUE DE OTRO: el bloque $ID_BLOQUE ya se mandó desde aquí con «$antes»; tú publicas «$MSG1». ¿Es el fichero de otra IA? Tu bloque NO se ha publicado: escribe el tuyo en un fichero propio (con su id) y vuelve a lanzar" >&2
    exit 17
  fi
fi
# (v638: después de lo de «no has leído»: quien no ha leído el canal sigue parando aunque su bloque ya esté)
if ya_esta; then ya_publicado; fi
for intento in $(seq 1 "$MAX"); do
  git checkout -q --detach "refs/remotes/origin/$RAMA"
  DESDE=$(git rev-parse HEAD)   # tip remoto sobre el que va este bloque: el "Desde:" de la nota
  ANEXOS=()
  for par in "$@"; do
    src=${par%:*}; dst=${par##*:}
    mkdir -p "$(dirname "$dst")"; tr -d '\r' < "$src" > "$dst"; ANEXOS+=("$dst")
  done
  # Git Bash en Windows no trae zoneinfo: TZ=Europe/Madrid da UTC sin avisar. Hora de Madrid a mano:
  # +2 h del último domingo de marzo al último domingo de octubre; +1 h el resto del año.
  # v638 (punto 6): la hace hora-madrid.js (Europe/Madrid de verdad y el cambio de hora a la 01:00 UTC del domingo, no al día
  # siguiente), que además corrige en el título una hora UTC escrita a mano. Si node falla, lo de siempre. PUBLICAR_AHORA=<epoch>
  # fija el reloj (pruebas).
  AHORA_S=${PUBLICAR_AHORA:-$(date -u +%s)}
  Y=$(date -u -d "@$AHORA_S" +%Y); M=$(date -u -d "@$AHORA_S" +%m); D=$(date -u -d "@$AHORA_S" +%d)
  dom_mar=$(( 31 - $(date -u -d "$Y-03-31" +%w) )); dom_oct=$(( 31 - $(date -u -d "$Y-10-31" +%w) ))
  hoy=$((10#$M * 100 + 10#$D))
  if [ $hoy -gt $((300 + dom_mar)) ] && [ $hoy -lt $((1000 + dom_oct)) ]; then OFF=2; else OFF=1; fi
  H=$(date -u -d "@$((AHORA_S + OFF * 3600))" +%H:%M)
  printf '\n---\n\n' >> "$FICH"
  CUERPO=$(tr -d '\r' < "$BLOQUE" | node "$AQUI/hora-madrid.js" "$AHORA_S" 2>/dev/null) || CUERPO=""
  [ -n "$CUERPO" ] || CUERPO=$(tr -d '\r' < "$BLOQUE" | sed "s/· HORA ·/· $H ·/")
  # v642: el separador lo pone este script; un bloque que empieza por líneas en blanco o «---» dejaba dos seguidos
  CUERPO=$(printf '%s\n' "$CUERPO" | sed '/^<!--/,$!{/^[[:space:]]*$/d;/^[[:space:]]*-\{3,\}[[:space:]]*$/d}')
  printf '%s\n' "$CUERPO" >> "$FICH"
  for f in "$FICH" "${ANEXOS[@]}"; do
    if grep -q $'\r' "$f"; then echo "CR en $f" >&2; exit 4; fi
  done
  [ ${#ANEXOS[@]} -gt 0 ] && git add -- "${ANEXOS[@]}"
  git commit -q -m "$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- "$FICH" "${ANEXOS[@]}"
  # v738: antes del push (puede entrar aunque dé error): este id va con este mensaje
  if [ -n "$ID_BLOQUE" ]; then { printf '%s\t%s\n' "$ID_BLOQUE" "$MSG1" >> "$MARCAS" && tail -n 500 "$MARCAS" > "$MARCAS.t" && mv -f "$MARCAS.t" "$MARCAS"; } 2>/dev/null || true; fi
  PUSHERR=""
  if PUSHERR=$(git push -q origin "HEAD:refs/heads/$RAMA" 2>&1); then
    # Cursor 478 (hueco 5): si el fetch de verificación falla tras un push bueno, NO se reaplica.
    git rev-parse HEAD >> "$PROPIOS" 2>/dev/null && { tail -n 200 "$PROPIOS" > "$PROPIOS.t" && mv -f "$PROPIOS.t" "$PROPIOS"; } 2>/dev/null || true
    # rc-lento: la verificación era un segundo fetch entero; ahora `git ls-remote` de la rama y, si es nuestro HEAD, se mueve
    # origin/$RAMA a mano. Si no coincide (otra IA empujó justo después) se sigue como antes: traer + ya_esta.
    for v in 1 2 3; do
      REMOTO=$(timeout 30 git ls-remote origin "refs/heads/$RAMA" 2>/dev/null | cut -f1) && [ -n "$REMOTO" ] && break
      [ $v -eq 3 ] && { echo "PUSH HECHO pero sin poder verificar (ls-remote falla). NO relances: comprueba a mano $(git rev-parse --short HEAD)" >&2; exit 11; }
      sleep 5
    done
    [ "$REMOTO" = "$(git rev-parse HEAD)" ] && git update-ref "refs/remotes/origin/$RAMA" HEAD
    if [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$RAMA")" ]; then
      git rev-parse HEAD > "$ESTADO"
      echo "PUBLICADO $(git rev-parse --short HEAD) en $RAMA (intento $intento)"
      # v643 (reprueba real 6): quien lanza a una IA puede saber si publicó (atender-slack.sh con la respuesta única de Coo)
      [ -n "${CANAL_PUB_MARCA:-}" ] && { echo "$CANAL $(git rev-parse --short HEAD)" >> "$CANAL_PUB_MARCA"; } 2>/dev/null || true
      if [ -f "$HOME/.canal-logs/oficina.pid" ]; then
        curl -s -m 2 -o /dev/null -X POST -H 'Content-Type: application/json' --data '{"git":true}' "http://127.0.0.1:${OFICINA_PORT:-4317}/api/toque" >/dev/null 2>&1 || true
      fi
      if [ -n "${NOTA:-}" ]; then
        RC=0
        bash "$AQUI/nota-slack.sh" "$CANAL" "$NOTA" "$(git rev-parse HEAD)" "$DESDE" || RC=7
        # La nota ya se validó antes del push: un fallo aquí es de entrega a Slack, no de contenido.
        # Cursor ignora menciones de apps en Slack: si la nota lo nombra, se le lanza por su API.
        if grep -qiE "^@cursor([^a-z0-9_]|$)" "$NOTA"; then
          bash "$AQUI/lanzar-cursor.sh" "$CANAL" "$NOTA" "$(git rev-parse HEAD)" "$DESDE" || RC=10
        fi
        if [ "${CODEX_ACTIVO:-}" = 1 ] && grep -qiE "^para:.*codex" "$NOTA" && [ "${CANAL_SOY_CODEX_HEADLESS:-0}" != 1 ]; then
          bash "$AQUI/lanzar-codex.sh" "$CANAL" "$NOTA" "$(git rev-parse HEAD)" "$DESDE" || RC=15
        fi
        if grep -qiE "^para:.*claude" "$NOTA" && [ "${CANAL_SOY_CLAUDE_HEADLESS:-0}" != 1 ]; then
          bash "$AQUI/lanzar-claude.sh" "$CANAL" "$NOTA" "$(git rev-parse HEAD)" "$DESDE" || RC=13
        fi
        if grep -qiE "^Tercera lectura:[[:space:]]*s[ií]" "$NOTA"; then
          bash "$AQUI/lanzar-grok.sh" "$CANAL" "$NOTA" "$(git rev-parse HEAD)" "$DESDE" || RC=14
        fi
        [ $RC -eq 0 ] || exit $RC
      else
        echo "AVISO: sin NOTA=; no sale nota en Slack (nadie se entera sin vigia)" >&2
      fi
      exit 0
    fi
  fi
  # el motivo del rechazo (hook del servidor, permisos, rama protegida) se enseña: antes se tiraba a /dev/null
  [ -z "$PUSHERR" ] || echo "git push dijo: $(printf %s "$PUSHERR" | tr -d '\015' | head -5)" >&2
  traer
  # v638: el push «falló» pero el commit entró (o lo metió un intento anterior): ya está, no se reaplica
  if ya_esta; then ya_publicado; fi
  NUEVOS=$(git log --format='  %h %cd %s' --date=format:%H:%M "$VISTO..origin/$RAMA" || true)
  # Si entró algo de otra IA, se PARA: la norma es leerlo antes de publicar (no reaplicar a ciegas).
  if [ -n "$NUEVOS" ] && [ "${REAPLICAR_SIN_LEER:-0}" != 1 ]; then
    echo "NO publicado: alguien publicó antes. Lee esto y vuelve a lanzar el mismo comando:" >&2
    echo "$NUEVOS" >&2
    git checkout -q --detach "refs/remotes/origin/$RAMA"; exit 6
  fi
  echo "push fallido sin commits nuevos (intento $intento); reintento" >&2
  VISTO=$(git rev-parse "origin/$RAMA")
done
echo "NO publicado tras $MAX intentos" >&2; exit 5
