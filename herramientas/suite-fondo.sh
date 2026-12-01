#!/usr/bin/env bash
# suite-fondo.sh - v781 (subidas en 5 min o menos): la suite completa DESPUÉS de subir, en segundo plano.
# sube.sh solo espera a los tests de zona rápidos (los que tardan ≤ SUBE_LENTO_SEG según ~/.oficina/tiempos-tests.json); tras el ff
# de main lanza esto con nohup. Corre la suite entera (oficina/pruebas/*.js con correr-lotes.js, en paralelo) en un worktree aparte
# del commit subido y, si sale en rojo, hace la vuelta atrás que ya existe (sube.sh --deshacer <commit>: git revert, push, reinicio
# y humo) y deja UNA línea en .evidencia/escalados.log («!! suite en rojo …»), que lee el parte del jefe.
# Uso: suite-fondo.sh <repo> <commit> [base]      (log: .evidencia/suite-fondo-<commit>.log; base: el main de antes, v793)
# v790 (meta de Humano: «subida ≤5 min y que no se pare por nada»): dos subidas seguidas dejaron cada una
# su suite completa a la vez y la siguiente subida se paró por tests de zona en rojo bajo esa carga; peor: una suite en rojo por
# carga deshace un commit bueno. Ahora: 1) UNA suite a la vez: cerrojo .evidencia/suite-fondo.cerrojo («pid-windows commit inicio»); la
# siguiente espera su turno; si el pid ya no vive o el cerrojo pasa de SUITE_CERROJO_MAX_SEG (2 h), se limpia; 2) la suite corre con
# prioridad baja (nice -n 10 = BelowNormal en Windows, y sus hijos: node, bash, navegadores); 3) antes de deshacer, los ficheros en rojo
# (lista LOTES_FALLAN de correr-lotes.js) se repiten solos, uno a uno, con prioridad normal y aún con el cerrojo; solo si vuelven a
# fallar se deshace. Lo que pasó, una línea en escalados.log (con «!!» solo si se deshace).
# v793: y lo que sigue en rojo se corre en la base (paso 4): si ya fallaba allí, no es de esta subida y no se deshace.
# Variables (pruebas): SUITE_CMD (en vez de correr-lotes; si escribe la lista en rojo en $LOTES_FALLAN, se repite igual), SUITE_DESHACER
# (en vez de sube.sh --deshacer), OFICINA_ESCALADOS_LOG, SUITE_CERROJO, SUITE_ESPERA_SEG (15), SUITE_NICE (10), SUITE_REPITE_MAX (40).
set -u
REPO="$1"; C="$2"; AQUI="$(cd "$(dirname "$0")" && pwd)"
ESC="${OFICINA_ESCALADOS_LOG:-$REPO/.evidencia/escalados.log}"; mkdir -p "$(dirname "$ESC")"
T0=$(date +%s); echo "suite-fondo: $C inicio $(date '+%d/%m %H:%M:%S')"
# 1) v790: una suite a la vez (cerrojo con el pid de Windows: dos Git Bash distintos no comparten la tabla de procesos)
CERROJO="${SUITE_CERROJO:-$REPO/.evidencia/suite-fondo.cerrojo}"; mkdir -p "$(dirname "$CERROJO")"
YO=$(cat /proc/$$/winpid 2>/dev/null || echo $$)
vivo() { [ -n "$1" ] && node -e 'try{process.kill(+process.argv[1],0)}catch(e){process.exit(e.code==="EPERM"?0:1)}' "$1" 2>/dev/null; }
ESPERO=""; VACIO=0
while ! ( set -o noclobber; echo "$YO $C $(date +%s)" > "$CERROJO" ) 2>/dev/null; do
  OP=""; OC=""; OT=""; read -r OP OC OT < "$CERROJO" 2>/dev/null; [ -e "$CERROJO" ] || continue   # recién soltado: otra vez
  if [ -z "$OP" ] && [ $(( VACIO += 1 )) -lt 5 ]; then sleep 1; continue; fi   # recién creado y aún vacío: 5 s de gracia
  if vivo "$OP" && [ $(( $(date +%s) - ${OT:-0} )) -lt "${SUITE_CERROJO_MAX_SEG:-7200}" ]; then
    [ -n "$ESPERO" ] || echo "suite-fondo: $C espera su turno (suite de ${OC:-?} en marcha, pid $OP)"; ESPERO=1; sleep "${SUITE_ESPERA_SEG:-15}"
  else echo "suite-fondo: cerrojo viejo (pid ${OP:-?} de ${OC:-?}: ya no vive o pasa de ${SUITE_CERROJO_MAX_SEG:-7200} s), se limpia"
    [ "$(cat "$CERROJO" 2>/dev/null)" = "$(echo $OP $OC $OT)" ] && rm -f "$CERROJO"; VACIO=0; fi
done
trap '[ "$(cut -d" " -f1 "$CERROJO" 2>/dev/null)" = "$YO" ] && rm -f "$CERROJO"' EXIT; trap 'exit 143' TERM INT HUP
[ -n "$ESPERO" ] && echo "suite-fondo: $C turno a las $(date '+%H:%M:%S') ($(( $(date +%s) - T0 )) s esperando)"
# 2) v790: la suite, con prioridad baja (y sin reintento propio de correr-lotes: el reintento es el paso 3, ya sin carga)
D="$(mktemp -d)"; WT="$D/suite"; FALLAN_F="$D/fallan.txt"; : > "$FALLAN_F"
git -C "$REPO" worktree add -q --detach "$WT" "$C" || { echo "suite-fondo: sin worktree de $C"; exit 2; }
NICE=""; command -v nice >/dev/null 2>&1 && NICE="nice -n ${SUITE_NICE:-10}"
if [ -n "${SUITE_CMD:-}" ]; then (cd "$WT" && LOTES_FALLAN="$FALLAN_F" $NICE bash -c "$SUITE_CMD"); RC=$?
else LISTA=$(cd "$WT/oficina/pruebas" && ls -- *.js | grep -vxE 'correr\.js|casos-hoy\.js|en-vivo\.js' | tr '\n' ',')
  (cd "$WT" && OFICINA_PRUEBAS_FICHEROS="correr.js,$LISTA" LOTES_TOPE_SEG="${SUITE_TOPE_SEG:-400}" LOTES_REINTENTOS=0 LOTES_FALLAN="$FALLAN_F"     $NICE node "$AQUI/correr-lotes.js"); RC=$?; fi
# 3) v790: antes de deshacer, lo que sale en rojo se repite solo, uno a uno, con prioridad normal (seguimos con el cerrojo)
FALLAN=$(tr ',\n' '  ' < "$FALLAN_F" | xargs echo); RAZON=""
if [ "$RC" != 0 ] && [ -n "$FALLAN" ]; then
  N=$(echo $FALLAN | wc -w)
  if [ "$N" -le "${SUITE_REPITE_MAX:-40}" ]; then
    echo "suite-fondo: $N en rojo ($FALLAN): se repiten solos, uno a uno"; : > "$FALLAN_F.2"
    (cd "$WT" && OFICINA_PRUEBAS_FICHEROS="${FALLAN// /,}" LOTES_N=1 LOTES_REINTENTOS=0 LOTES_TOPE_SEG="${SUITE_TOPE_SEG:-400}"       LOTES_FALLAN="$FALLAN_F.2" node "$AQUI/correr-lotes.js"); RC2=$?
    SIGUEN=$(tr ',\n' '  ' < "$FALLAN_F.2" | xargs echo)
    if [ "$RC2" = 0 ]; then RC=0
      echo "$(date '+%d/%m %H:%M') suite de fondo de $C: $N en rojo con carga ($FALLAN) pasan al repetirlos solos; sin vuelta atrás; log .evidencia/suite-fondo-$C.log" >> "$ESC"
    else SIGUEN="${SIGUEN:-$FALLAN}"; RAZON="repetidos solos, siguen en rojo: $SIGUEN"; fi
  else RAZON="$N ficheros en rojo, más de ${SUITE_REPITE_MAX:-40}: sin repetir"; fi
elif [ "$RC" != 0 ]; then RAZON="sin lista de ficheros en rojo"; fi
# 4) v793: dos subidas se deshicieron por ficheros que ya fallaban en el commit de antes. Lo que sigue en rojo se corre también en la base (3.er argumento, el main de antes
# del ff que pasa sube.sh; sin él, el padre de <commit>), en otro worktree y uno a uno: solo se deshace si alguno pasa allí o no
# existía (test nuevo). Si todos fallaban ya en la base: una línea en escalados.log, sin «!!» y sin vuelta atrás.
if [ "$RC" != 0 ] && [ -n "${SIGUEN:-}" ] && [ "${RC2:-0}" != 0 ]; then
  BASE="${3:-$(git -C "$REPO" rev-parse --short "$C^" 2>/dev/null)}"; WTB="$D/base"; YA=""; NUEVOS=""; EN_BASE=""
  if [ -z "$BASE" ]; then :   # primer commit del repo: sin base con la que comparar, se deshace como antes
  elif ! git -C "$REPO" worktree add -q --detach "$WTB" "$BASE" 2>/dev/null; then RAZON="$RAZON; sin worktree de la base $BASE"
  else
    for f in $SIGUEN; do if [ -f "$WTB/oficina/pruebas/$f" ]; then EN_BASE="$EN_BASE $f"; else NUEVOS="$NUEVOS $f"; fi; done
    if [ -n "$EN_BASE" ]; then
      echo "suite-fondo: se corren en la base $BASE (el commit de antes), uno a uno:$EN_BASE"; : > "$FALLAN_F.b"
      (cd "$WTB" && OFICINA_PRUEBAS_FICHEROS="$(echo $EN_BASE | tr ' ' ',')" LOTES_N=1 LOTES_REINTENTOS=0 LOTES_TOPE_SEG="${SUITE_TOPE_SEG:-400}" \
        LOTES_FALLAN="$FALLAN_F.b" node "$AQUI/correr-lotes.js"); RCB=$?
      BF=" $(tr ',\n' '  ' < "$FALLAN_F.b" | xargs echo) "; [ "$RCB" = 0 ] && BF=""   # base en verde (o sin lista): todos pasan allí
      for f in $EN_BASE; do case "$BF" in *" $f "*) YA="$YA $f";; *) NUEVOS="$NUEVOS $f";; esac; done
    fi
    git -C "$REPO" worktree remove --force "$WTB" 2>/dev/null
    YA=$(echo $YA); NUEVOS=$(echo $NUEVOS)
    if [ -z "$NUEVOS" ]; then RC=0; NY=$(echo $YA | wc -w); [ "$NY" = 1 ] && FX="fichero" || FX="ficheros"
      echo "suite-fondo: los $NY en rojo ya fallaban en $BASE: no son de esta subida, sin vuelta atrás"
      echo "$(date '+%d/%m %H:%M') suite: $NY $FX ya en rojo antes de $C (no es de esta subida): ${YA// /, }" >> "$ESC"
    else RAZON="$RAZON; de esta subida, pasan en $BASE o son nuevos: $NUEVOS${YA:+; ya en rojo en $BASE: $YA}"; fi
  fi
fi
git -C "$REPO" worktree remove --force "$WT" 2>/dev/null; rm -rf "$D"
echo "suite-fondo: $C fin rc=$RC en $(( $(date +%s) - T0 )) s"
[ "$RC" = 0 ] && exit 0
echo "$(date '+%d/%m %H:%M') !! suite en rojo tras subir $C ($RAZON) -> vuelta atrás (sube.sh --deshacer $C); log .evidencia/suite-fondo-$C.log" >> "$ESC"
# v803: con la base (el main de antes del ff = el «antes» de la versión), sube.sh deshace la versión entera, no solo <commit>
if [ -n "${SUITE_DESHACER:-}" ]; then bash -c "$SUITE_DESHACER $C ${3:-}"; else bash "$AQUI/sube.sh" --deshacer "$C" ${3:+"$3"}; fi
exit 1
