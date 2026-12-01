#!/usr/bin/env bash
# suite-fondo.sh - v781 (subidas en 5 min o menos): la suite completa DESPUÉS de subir, en segundo plano.
# sube.sh solo espera a los tests de zona rápidos (los que tardan ≤ SUBE_LENTO_SEG según ~/.oficina/tiempos-tests.json); tras el ff
# de main lanza esto con nohup. Corre la suite entera (oficina/pruebas/*.js con correr-lotes.js, en paralelo) en un worktree aparte
# del commit subido y, si sale en rojo, hace la vuelta atrás que ya existe (sube.sh --deshacer <commit>: git revert, push, reinicio
# y humo) y deja UNA línea en .evidencia/escalados.log («!! suite en rojo …»), que lee el parte del jefe.
# Uso: suite-fondo.sh <repo> <commit>      (log: .evidencia/suite-fondo-<commit>.log)
# Variables (pruebas): SUITE_CMD (en vez de correr-lotes), SUITE_DESHACER (en vez de sube.sh --deshacer), OFICINA_ESCALADOS_LOG.
set -u
REPO="$1"; C="$2"; AQUI="$(cd "$(dirname "$0")" && pwd)"
ESC="${OFICINA_ESCALADOS_LOG:-$REPO/.evidencia/escalados.log}"; mkdir -p "$(dirname "$ESC")"
T0=$(date +%s); echo "suite-fondo: $C inicio $(date '+%d/%m %H:%M:%S')"
WT="$(mktemp -d)/suite"
git -C "$REPO" worktree add -q --detach "$WT" "$C" || { echo "suite-fondo: sin worktree de $C"; exit 2; }
if [ -n "${SUITE_CMD:-}" ]; then (cd "$WT" && bash -c "$SUITE_CMD"); RC=$?
else LISTA=$(cd "$WT/oficina/pruebas" && ls -- *.js | grep -vxE 'correr\.js|casos-hoy\.js|en-vivo\.js' | tr '\n' ',')
  (cd "$WT" && OFICINA_PRUEBAS_FICHEROS="correr.js,$LISTA" LOTES_TOPE_SEG="${SUITE_TOPE_SEG:-400}" node "$AQUI/correr-lotes.js"); RC=$?; fi
git -C "$REPO" worktree remove --force "$WT" 2>/dev/null
echo "suite-fondo: $C fin rc=$RC en $(( $(date +%s) - T0 )) s"
[ "$RC" = 0 ] && exit 0
echo "$(date '+%d/%m %H:%M') !! suite en rojo tras subir $C -> vuelta atrás (sube.sh --deshacer $C); log .evidencia/suite-fondo-$C.log" >> "$ESC"
if [ -n "${SUITE_DESHACER:-}" ]; then bash -c "$SUITE_DESHACER $C"; else bash "$AQUI/sube.sh" --deshacer "$C"; fi
exit 1
