#!/usr/bin/env bash
# sube.sh - v652: de «rama lista» a producción en un solo comando, sin turnos de IA entre pasos (objetivo: 5 min).
# Uso:  bash herramientas/sube.sh --rutas            B1: dice qué config (~/.config/oficina/sube.env) y qué puerta usa este equipo
#       bash herramientas/sube.sh <rama>             sube la rama: ff/rebase, tests de zona, puerta, ff de main, push, reinicio, humo
#       bash herramientas/sube.sh --atras <commit>    vuelta atrás: git revert de todo lo subido a main después de <commit>, push,
#                                                     reinicio y humo (el <commit> es el «antes=» de la línea de subidas.log)
#       bash herramientas/sube.sh --deshacer <commit> git revert de ese commit de main, push, reinicio y humo (la suite de noche)
#       SUBE_OK_TERCEROS=1 bash herramientas/sube.sh <rama>   con el OK de Humano cuando la rama toca envíos a terceros
# Pasos: a) la rama tiene que hacer ff sobre main; si no, rebase automático en su worktree (si hay conflicto, aborta y para).
#        b) tests de zona con oficina/pruebas/correr.js (OFICINA_PRUEBAS_FICHEROS): los ficheros de pruebas que cambian y los que
#           nombran a los ficheros cambiados; sin ninguno, el humo mínimo (los casos de correr.js). Con vigilancia de ventanas.
#           p1: repartidos con herramientas/correr-lotes.js (un correr.js por fichero, LOTES_N a la vez, los lentos primero) y
#           reintento único de lo que falla (si pasa al repetirlo solo, sube y la línea de subidas.log dice «reintento_pasado=»).
#        c) puerta_main.py (orden de Humano, se mantiene): la línea de evidencia la genera este script (test rojo→verde que declara
#           la rama en su commit, arranque real = humo de producción con vuelta atrás automática, equipo = hostname). Sin test
#           rojo→verde declarado, para, salvo que la rama solo toque documentación.
#        d) ff de main y push (nunca force).  e) reinicio de escucha y oficina.  f) humo: :4317 da 200 y /api/estado trae hilos.
#        f2) v759 guardia de «toca»: antes del reinicio cuenta los hilos con caja «toca» en /api/estado (si no responde o no está
#           listo, sin medida previa y no bloquea); tras el humo espera listo:true (SUBE_TOCA_SEG, 90 s) y vuelve a contar: si sube
#           más de SUBE_TOCA_MAX (3), es humo fallido. subidas.log: toca_antes/toca_despues.
#        g) si el humo falla: git revert de lo subido, push, reinicio, humo y aviso (log y relevo del coordinador).
#        h) UNA línea por subida en .evidencia/subidas.log con segundos por paso.
# Nunca: force push, reset, reescribir main ni borrar ramas. Variables para las pruebas (repo de juguete): SUBE_REPO, SUBE_TESTS,
# SUBE_REINICIO, SUBE_HUMO_URL, SUBE_HUMO_SEG, SUBE_TOCA_MAX, SUBE_TOCA_SEG, SUBE_PUERTA, SUBE_LOG, SUBE_RELEVO, SUBE_VIGILA=0, SUBE_REMOTO.
set -u
AQUI="${SUBE_AQUI:-$(cd "$(dirname "$0")" && pwd)}"
# el ff cambia este mismo fichero mientras corre: bash lo lee a trozos, así que se corre desde una copia
if [ -z "${SUBE_COPIA:-}" ]; then t="$(mktemp)"; cp "$0" "$t"; SUBE_COPIA=1 SUBE_AQUI="$AQUI" exec bash "$t" "$@"; fi
REPO="${SUBE_REPO:-$(cd "$AQUI/.." && pwd)}"; REPO="$(cygpath -m "$REPO" 2>/dev/null || echo "$REPO")"
# B1: rutas por equipo. Orden: variable de entorno > ${SUBE_CONFIG:-~/.config/oficina/sube.env} > lo de casa SOLO si existe aquí.
# La config no se ejecuta (no es «source»): solo se leen SUBE_PUERTA, SUBE_RELEVO y SUBE_PY. Ejemplo: herramientas/sube.env.ejemplo
CONF="${SUBE_CONFIG:-$HOME/.config/oficina/sube.env}"
if [ -f "$CONF" ]; then
  CR=$'\r'
  while IFS= read -r l || [ -n "$l" ]; do
    l="${l%"$CR"}"; k="${l%%=*}"; v="${l#*=}"; [ "$k" != "$l" ] || continue
    case "$k" in SUBE_PUERTA|SUBE_RELEVO|SUBE_PY) ;; *) continue;; esac
    v="${v#\"}"; v="${v%\"}"; v="${v#'}"; v="${v%'}"
    declare -p "$k" >/dev/null 2>&1 || export "$k=$v"
  done < "$CONF"
fi
PUERTA_CASA="${SUBE_PUERTA_DEFECTO:-$HOME/.claude/osiris/herramientas/puerta_main.py}"
RELEVO_CASA="${SUBE_RELEVO_DEFECTO:-$HOME/.claude/handoffs/oficina/coordinador.md}"
if [ -n "${SUBE_PUERTA:-}" ]; then PUERTA="$SUBE_PUERTA"; elif [ -f "$PUERTA_CASA" ]; then PUERTA="$PUERTA_CASA"; elif [ -f "${SUBE_PUERTA_REPO:-$AQUI/puerta_main.py}" ]; then PUERTA="${SUBE_PUERTA_REPO:-$AQUI/puerta_main.py}"; else PUERTA=""; fi   # copia que viaja con el repo
if [ -n "${SUBE_RELEVO+x}" ]; then RELEVO="$SUBE_RELEVO"; elif [ -d "$(dirname "$RELEVO_CASA")" ]; then RELEVO="$RELEVO_CASA"; else RELEVO=""; fi
LOG="${SUBE_LOG:-$REPO/.evidencia/subidas.log}"
HUMO_URL="${SUBE_HUMO_URL:-http://127.0.0.1:4317}"; HUMO_SEG="${SUBE_HUMO_SEG:-60}"
REMOTO="${SUBE_REMOTO:-origin}"
TOCA_MAX="${SUBE_TOCA_MAX:-3}"; TOCA_SEG="${SUBE_TOCA_SEG:-90}"; TOCA_ANTES="-"; TOCA_DESPUES="-"
PY="${SUBE_PY:-$(command -v python || command -v python3 || command -v py)}"
puerta_ok() {  # B1: sin puerta no se sube (nunca se salta en silencio)
  if [ -z "$PUERTA" ]; then echo "falta la puerta (puerta_main.py) en este equipo ($(hostname)): no está $PUERTA_CASA. Pon SUBE_PUERTA=<ruta a puerta_main.py> en $CONF (ejemplo: herramientas/sube.env.ejemplo) o en el entorno. No se sube sin puerta."; return 1; fi
  [ -f "$PUERTA" ] || { echo "falta la puerta: $PUERTA no existe (SUBE_PUERTA del entorno o de $CONF). No se sube sin puerta."; return 1; }
  [ -n "$PY" ] || { echo "falta python para la puerta: pon SUBE_PY=<ruta a python> en $CONF. No se sube sin puerta."; return 1; }
}
mkdir -p "$(dirname "$LOG")"
g() { git -C "$REPO" "$@"; }
T0=$(date +%s); TP=$T0; TIEMPOS=""
paso() { local n=$(date +%s); TIEMPOS="$TIEMPOS $1=$((n - TP))"; TP=$n; }
RAMA="-"; ANTES="-"; NUEVO="-"; TESTS="-"; VIG="-"
linea() {  # h) una línea por subida
  echo "$(date '+%Y-%m-%d %H:%M:%S') | rama=$RAMA | commit=$NUEVO antes=$ANTES | t:$TIEMPOS total=$(( $(date +%s) - T0 )) | tests=$TESTS | vigila=$VIG | toca_antes=$TOCA_ANTES toca_despues=$TOCA_DESPUES | equipo=$(hostname) | $1" >> "$LOG"
}
aviso() { echo "⚠ sube.sh: $1"; [ -n "$RELEVO" ] && echo "- $(date '+%d/%m %H:%M') ⚠ sube.sh: $1" >> "$RELEVO" 2>/dev/null; }
para() { echo "✘ sube.sh: $1"; linea "PARADA: $1"; exit 1; }

reinicio() {  # e) mata SOLO los node de escucha y oficina de este repo (por su línea de comandos) y lanza las dos tareas
  if [ -n "${SUBE_REINICIO+x}" ]; then bash -c "$SUBE_REINICIO"; return $?; fi
  powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -w "$AQUI/reinicia-oficina.ps1")" -Repo "$(cygpath -w "$REPO")"
}
humo() {  # f) 200 en la oficina y /api/estado con datos; como mucho HUMO_SEG segundos
  local fin=$(( $(date +%s) + HUMO_SEG )) c
  while [ "$(date +%s)" -le "$fin" ]; do
    c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HUMO_URL/" 2>/dev/null)
    if [ "$c" = "200" ] && curl -s --max-time 5 "$HUMO_URL/api/estado" 2>/dev/null | grep -q '"hilos"'; then echo "humo: $HUMO_URL 200 y /api/estado con hilos"; return 0; fi
    sleep 2
  done
  echo "humo: FALLA ($HUMO_URL da «${c:-nada}» o /api/estado sin hilos tras ${HUMO_SEG} s)"; return 1
}
toca_mide() {  # v759: nº de hilos con caja «toca» en /api/estado; vacío si no responde, no es JSON o aún no está listo
  curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{try{const j=JSON.parse(s);
    if(j&&j.listo===true&&!j.heredado&&Array.isArray(j.hilos))console.log(j.hilos.filter((h)=>h&&h.caja==="toca").length)}catch(e){}})' 2>/dev/null
}
toca_espera() {  # v759: tras el humo, espera a listo:true (como mucho TOCA_SEG s) y cuenta
  local fin=$(( $(date +%s) + TOCA_SEG )) n
  while :; do n=$(toca_mide); [ -n "$n" ] && { echo "$n"; return 0; }; [ "$(date +%s)" -lt "$fin" ] || return 1; sleep 2; done
}
revertir() {  # git revert (nunca reset) de los commits de main entre $1 (excluido) y HEAD, por la primera línea de padres
  local c
  for c in $(g rev-list --first-parent "$1..HEAD"); do
    if [ "$(g rev-list --parents -n 1 "$c" | wc -w)" -gt 2 ]; then g revert --no-edit -m 1 "$c" >/dev/null || { g revert --abort; return 1; }
    else g revert --no-edit "$c" >/dev/null || { g revert --abort; return 1; }; fi
  done
}
atras() {  # g) y --atras: revert, push, reinicio, humo
  revertir "$1" || { aviso "el revert de $1..main tiene conflicto: main se queda como está, hay que mirarlo a mano"; return 1; }
  g push "$REMOTO" main >/dev/null 2>&1 || aviso "push del revert a $REMOTO falló"
  reinicio; humo
}
en_main() { [ "$(g rev-parse --abbrev-ref HEAD)" = "main" ] || para "el repo de producción $REPO no está en main"
  [ -z "$(g status --porcelain --untracked-files=no)" ] || para "el repo de producción $REPO tiene cambios sin commit"; }

# ---------- --rutas (B1): qué config y qué rutas usa este equipo, sin subir nada ----------
if [ "${1:-}" = "--rutas" ]; then
  echo "config: $CONF ($([ -f "$CONF" ] && echo leída || echo 'no existe'))"
  echo "puerta: ${PUERTA:-(ninguna)}"; echo "relevo: ${RELEVO:-(ninguno)}"; echo "python: ${PY:-(ninguno)}"
  m=$(puerta_ok) || { echo "✘ sube.sh: $m"; exit 1; }; echo "puerta encontrada"; exit 0
fi

# ---------- --atras <commit> ----------
if [ "${1:-}" = "--atras" ]; then
  [ -n "${2:-}" ] || { echo "Uso: sube.sh --atras <commit>"; exit 2; }
  RAMA="--atras"; ANTES=$(g rev-parse HEAD); en_main
  g merge-base --is-ancestor "$2" HEAD || para "$2 no está en main"
  if atras "$2"; then NUEVO=$(g rev-parse --short HEAD); paso atras; linea "VUELTA ATRÁS a $2: OK"; aviso "vuelta atrás a $2 hecha (main $NUEVO)"; exit 0
  else NUEVO=$(g rev-parse --short HEAD); paso atras; linea "VUELTA ATRÁS a $2: humo FALLA"; aviso "vuelta atrás a $2 hecha pero el humo falla"; exit 1; fi
fi

# ---------- --deshacer <commit> (v653, la suite de noche): git revert de UN commit de main, push, reinicio y humo ----------
if [ "${1:-}" = "--deshacer" ]; then
  [ -n "${2:-}" ] || { echo "Uso: sube.sh --deshacer <commit>"; exit 2; }
  RAMA="--deshacer"; ANTES=$(g rev-parse --short HEAD); en_main
  g merge-base --is-ancestor "$2" HEAD || para "$2 no está en main"
  if [ "$(g rev-list --parents -n 1 "$2" | wc -w)" -gt 2 ]; then g revert --no-edit -m 1 "$2" >/dev/null; else g revert --no-edit "$2" >/dev/null; fi \
    || { g revert --abort 2>/dev/null; aviso "el revert de $2 tiene conflicto: main se queda como está"; para "revert de $2 con conflicto"; }
  NUEVO=$(g rev-parse --short HEAD); g push -q "$REMOTO" main 2>&1 || aviso "push del revert de $2 falló"
  paso revert; reinicio; paso reinicio
  if humo; then paso humo; linea "DESHECHO $2: OK"; exit 0; else paso humo; linea "DESHECHO $2: humo FALLA"; aviso "deshecho $2 pero el humo falla"; exit 1; fi
fi

RAMA="${1:-}"; [ -n "$RAMA" ] || { echo "Uso: sube.sh <rama> | --atras <commit>"; exit 2; }
g rev-parse --verify --quiet "refs/heads/$RAMA" >/dev/null || para "no existe la rama $RAMA"
m=$(puerta_ok) || para "$m"
en_main
g fetch -q "$REMOTO" main 2>/dev/null && { g merge-base --is-ancestor "$REMOTO/main" main || para "$REMOTO/main va por delante de main local: no subo sobre algo que no tengo"; }
ANTES=$(g rev-parse --short main)

# ---------- a) ff o rebase ----------
WT=$(g worktree list --porcelain | awk -v b="branch refs/heads/$RAMA" '/^worktree /{w=substr($0,10)} $0==b{print w}')
TMPWT=""
if [ -z "$WT" ]; then TMPWT="$(mktemp -d)/wt"; g worktree add -q "$TMPWT" "$RAMA" || para "no puedo abrir un worktree de $RAMA"; WT="$TMPWT"; fi
WT="$(cygpath -m "$WT" 2>/dev/null || echo "$WT")"
limpia() { [ -n "$TMPWT" ] && g worktree remove --force "$TMPWT" 2>/dev/null; }
trap limpia EXIT
[ "$WT" != "$REPO" ] || para "la rama $RAMA está en el propio repo de producción"
[ -z "$(git -C "$WT" status --porcelain --untracked-files=no)" ] || para "el worktree de $RAMA ($WT) tiene cambios sin commit: la rama no está lista"
if ! g merge-base --is-ancestor main "$RAMA"; then
  echo "a) $RAMA no hace ff sobre main: rebase en $WT"
  git -C "$WT" rebase -q main >/dev/null 2>&1 || { git -C "$WT" rebase --abort 2>/dev/null; para "rebase de $RAMA sobre main con conflicto (abortado; la rama queda como estaba)"; }
fi
[ "$(g rev-list --count "main..$RAMA")" -gt 0 ] || para "$RAMA no trae nada nuevo sobre main"
paso rebase

# ---------- b) tests de zona ----------
CAMB=$(g diff --name-only "main...$RAMA")
SOLO_DOC=1; while read -r f; do [ -z "$f" ] && continue; case "$f" in *.md|*.txt|.evidencia/*) ;; *) SOLO_DOC=0;; esac; done <<< "$CAMB"
# envíos a terceros (Slack fuera de #canal-humano: privados de Humano a otros, DMs): para y pide OK
TERC=$(grep -E '^(herramientas/responder-privado\.sh|oficina/privados\.js)$' <<< "$CAMB")
g diff "main...$RAMA" | grep -E '^\+[^+]' | grep -qE 'conversations\.open|im\.open|chat\.scheduleMessage' && TERC="$TERC (diff: abre conversaciones/DM)"
if [ -n "$TERC" ] && [ "${SUBE_OK_TERCEROS:-0}" != "1" ]; then para "toca envíos a terceros ($(echo $TERC)): hace falta el OK de Humano (SUBE_OK_TERCEROS=1)"; fi
P="oficina/pruebas"
# v678: la zona la calcula zona-tests.sh (con la zona fina de los ficheros centrales; probada en oficina/pruebas/zona-tests.js)
ZONA=$(bash "$AQUI/zona-tests.sh" "$REPO" "$RAMA" "$WT")
ZONA="${ZONA# }"; [ -n "$ZONA" ] || ZONA="correr.js"   # sin ninguno, el humo mínimo: los casos de correr.js
LISTA="${ZONA// /,}"; echo "b) tests de zona: $LISTA"
SAL="$(mktemp -d)"; VIGRES=""
if [ "${SUBE_VIGILA:-1}" = "1" ]; then
  powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -w "$AQUI/vigila-ventanas.ps1")" \
    -Salida "$(cygpath -w "$SAL/vigila.txt")" -Fin "$(cygpath -w "$SAL/fin")" -PidFile "$(cygpath -w "$SAL/pid")" &
  VPID=$!; sleep 3
fi
if [ -n "${SUBE_TESTS+x}" ]; then (cd "$WT" && bash -c "$SUBE_TESTS") > "$SAL/tests.txt" 2>&1; RC=$?
else ( cat /proc/$BASHPID/winpid > "$SAL/pid" 2>/dev/null; cd "$WT" && OFICINA_PRUEBAS_FICHEROS="$LISTA" node "$AQUI/correr-lotes.js" ) > "$SAL/tests.txt" 2>&1; RC=$?; fi
TESTS="$(echo $ZONA | wc -w) ficheros $(grep -aoE '[0-9]+ bien, [0-9]+ mal' "$SAL/tests.txt" | tail -1 | tr -d ',' | tr ' ' '_')"
LOTES=$(grep -aoE '[0-9]+ a la vez' "$SAL/tests.txt" | tail -1 | cut -d' ' -f1); [ -n "$LOTES" ] && TESTS="$TESTS en_${LOTES}_a_la_vez"
REINT=$(grep -aoE 'reintento pasado: [^ ]+' "$SAL/tests.txt" | tail -1 | cut -d' ' -f3); [ -n "$REINT" ] && TESTS="$TESTS reintento_pasado=$REINT"
if [ "${SUBE_VIGILA:-1}" = "1" ]; then
  sleep 2; touch "$SAL/fin"; wait "$VPID" 2>/dev/null
  VIGRES=$(grep -a 'RESUMEN' "$SAL/vigila.txt" | tail -1); VIG=$(echo "$VIGRES" | grep -oE '[0-9]+/[0-9]+/[0-9]+/[0-9]+' || echo "?")
  echo "vigilancia (visibles/cloaked/navegadores ajenos/huérfanos): $VIG"
fi
paso tests
[ "$RC" = 0 ] || { grep -a '✘' "$SAL/tests.txt" | head -5; para "tests de zona en rojo ($TESTS; salida en $SAL/tests.txt)"; }
[ "${SUBE_VIGILA:-1}" != "1" ] || [ "$VIG" = "0/0/0/0" ] || para "vigilancia de ventanas: $VIG (visibles/cloaked/navegadores ajenos/huérfanos; detalle en $SAL/vigila.txt)"

# ---------- c) puerta de main ----------
DECL=$(g log --format=%B "main..$RAMA" | grep -aiE 'rojo.{0,160}(→|->|=>).{0,60}verde|antes:? *rojo|falla antes' | head -1 | cut -c1-220)
if [ -z "$DECL" ] && [ "$SOLO_DOC" = 0 ]; then para "la rama no declara ningún test rojo→verde en sus commits (y no es solo documentación)"; fi
EVF="$REPO/.evidencia/${RAMA//\//-}.md"; mkdir -p "$REPO/.evidencia"; BAK=""
[ -f "$EVF" ] && { BAK="$SAL/ev.bak"; cp "$EVF" "$BAK"; }
{ echo; echo "<!-- sube.sh $(date '+%d/%m %H:%M'), temporal: se borra al pasar la puerta; queda en subidas.log -->"
  [ -n "$DECL" ] && echo "Test declarado en el commit: $DECL — antes: rojo, despues: verde. Tests de zona ($LISTA): $TESTS."
  echo "Arranque real: humo de producción tras la subida ($HUMO_URL 200 y /api/estado), con vuelta atrás automática si falla."
  echo "equipo: $(hostname)"; } >> "$EVF"
PSAL=$("$PY" "$PUERTA" "$REPO" "$RAMA" 2>&1); PRC=$?
grep -q '^puerta_main: ' <<< "$PSAL" || { PRC=1; PSAL="$PSAL
FALTA puerta de verdad: $PUERTA no se presenta como puerta_main.py (puerta de mentira)"; }
if [ -n "$BAK" ]; then cp "$BAK" "$EVF"; else rm -f "$EVF"; fi
echo "$PSAL"
if [ "$PRC" != 0 ]; then
  if [ "$SOLO_DOC" = 1 ] && [ "$(grep -c '^FALTA' <<< "$PSAL")" = 1 ] && grep -q '^FALTA test' <<< "$PSAL"; then echo "c) solo documentación: sin test rojo→verde"
  else para "puerta_main.py no pasa: $(grep '^FALTA' <<< "$PSAL" | tr '\n' ' ')"; fi
fi
paso puerta

# ---------- d) ff de main y push ----------
g merge --ff-only -q "$RAMA" || para "el ff de main a $RAMA falla"
NUEVO=$(g rev-parse --short HEAD)
g push -q "$REMOTO" main 2>&1 || aviso "push de main ($NUEVO) a $REMOTO falló: main local va por delante"
paso ff_push

# ---------- e) reinicio y f) humo ----------
TOCA_ANTES=$(toca_mide); [ -n "$TOCA_ANTES" ] || TOCA_ANTES="-"; echo "f2) «toca» antes del reinicio: $TOCA_ANTES"
CIERRES_F=$(mktemp 2>/dev/null || echo "${TMPDIR:-/tmp}/sube-cierres.$$")   # f3) v765 guardia de cierres: hilos abiertos antes (solo si listo)
curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node "$AQUI/guardia-cierres.js" abiertos > "$CIERRES_F" 2>/dev/null
CIERRES_N=$(node -e 'try{console.log(Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))).length)}catch(e){console.log(0)}' "$CIERRES_F" 2>/dev/null)
echo "f3) cierres: ${CIERRES_N:-0} temas abiertos antes del reinicio"
reinicio; paso reinicio
MOTIVO=""
if humo; then HUMO_OK=1
  if [ "$TOCA_ANTES" != "-" ]; then   # f2) v759 guardia de «toca»
    if TOCA_DESPUES=$(toca_espera); then echo "f2) «toca» $TOCA_ANTES→$TOCA_DESPUES (máximo +$TOCA_MAX)"
      [ $(( TOCA_DESPUES - TOCA_ANTES )) -gt "$TOCA_MAX" ] && MOTIVO="toca $TOCA_ANTES→$TOCA_DESPUES (sube más de $TOCA_MAX)"
    else TOCA_DESPUES="?"; echo "f2) /api/estado sin listo:true tras ${TOCA_SEG} s: sin medida de «toca» (no bloquea)"; fi
  fi
else HUMO_OK=0; fi
if [ "$HUMO_OK" = 1 ] && [ -z "$MOTIVO" ] && [ "${CIERRES_N:-0}" -gt 0 ]; then   # f3) v765: ¿alguno pasó a cerrado sin [hecho] válido?
  toca_espera >/dev/null 2>&1
  CIERRES_MAL=$(curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node "$AQUI/guardia-cierres.js" revisa "$CIERRES_F" 2>/dev/null)
  rm -f "$CIERRES_F"
  if [ -n "$CIERRES_MAL" ]; then paso humo; CIERRES_UNA=$(printf '%s' "$CIERRES_MAL" | tr '\n' ';' | sed 's/;$//; s/;/; /g')
    echo "✘ cierres sin [hecho] válido: $CIERRES_UNA"; linea "CIERRES sin [hecho] válido: $CIERRES_UNA (sin vuelta atrás)"
    aviso "$RAMA subida ($NUEVO) pero cerró temas sin [hecho] válido: $CIERRES_UNA. No se revierte: mirar a mano."; exit 3; fi
  echo "f3) cierres: ninguno sin [hecho] válido"
fi
if [ "$HUMO_OK" = 1 ] && [ -z "$MOTIVO" ]; then paso humo; linea "OK"; echo "✔ $RAMA en producción: main $ANTES→$NUEVO en $(( $(date +%s) - T0 )) s"
  [ -z "${SUBE_REPO:-}" ] && [ -f "$REPO/herramientas/contexto-trabajo.js" ] && node "$REPO/herramientas/contexto-trabajo.js" >/dev/null 2>&1   # v680: CONTEXTO-TRABAJO.md al día
  exit 0; fi
paso humo
# ---------- g) el humo falla: vuelta atrás ----------
# (v759: también si «toca» subió más de TOCA_MAX: MOTIVO)
if [ -n "$MOTIVO" ]; then QUE="TOCA $TOCA_ANTES→$TOCA_DESPUES"; POR="«$MOTIVO»"; echo "✘ sube.sh: $MOTIVO: vuelta atrás"; else QUE="HUMO FALLA"; POR="el humo falló"; fi
if atras "$ANTES"; then paso vuelta; NUEVO="$NUEVO→$(g rev-parse --short HEAD)"; linea "$QUE: revertido a $ANTES, humo OK"
  aviso "$RAMA subida y REVERTIDA: $POR tras subirla ($NUEVO). Producción vuelve a $ANTES y el humo pasa."
else paso vuelta; linea "$QUE: revert y humo de nuevo FALLA"; aviso "$RAMA: $POR, se revirtió a $ANTES y el humo SIGUE fallando. Mirar a mano."; fi
exit 1
