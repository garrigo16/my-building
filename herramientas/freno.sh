#!/usr/bin/env bash
set -euo pipefail
QUIEN=${1:?quien}; HILO=${2:--}
LOG="$HOME/.canal-lanzamientos.log"
# v638 (auditoría 25/11, punto 3: «no consigo despertar a Claude» a las 15:49, 16:07 y 17:54 con Humano trabajando a tope): lo que
# nace de un mensaje de HUMANO no es un lanzamiento automático. Quien lo lanza por él (atender-slack.sh, atender-cursor-slack.sh,
# avisar-coo.sh con quien=Humano) exporta CANAL_ORIGEN_HUMANO=1; el primer salto pasa siempre y NO se apunta en el log que cuenta
# (queda aparte, en .canal-lanzamientos-humano.log, para verlo). Los lanzadores lo quitan antes de seguir: el siguiente salto (una IA
# que despierta a otra) vuelve a contar, así que el ping-pong entre IAs sigue frenado.
if [ "${CANAL_ORIGEN_HUMANO:-0}" = 1 ]; then echo "$(date +%s) $QUIEN $HILO humano" >> "$HOME/.canal-lanzamientos-humano.log" 2>/dev/null; exit 0; fi
MAX=${FRENO_MAX:-40}; MAX_HILO=${FRENO_MAX_HILO:-6}
# Cursor 484 (hueco 6): cerrojo para que dos lanzamientos a la vez no pasen los dos (mkdir es atómico).
CERROJO="$LOG.cerrojo"
# v141: el cerrojo dura milisegundos; si lleva más de 2 min es de un freno.sh que murió con él puesto (si no, todo lo de
# entre IAs se quedaría frenado para siempre).
# No conseguir el cerrojo NO es ping-pong: se espera y, si aun así no, se deja pasar (y se apunta igual).
# rc98: la espera eran 300 vueltas de sleep 0.2, que en Git Bash cargado pasaban de 60 s, y el guardián mata
# lanzar-claude.sh a su tope → rc 98. Ahora la espera es de 30 s POR RELOJ (date +%s) y el cerrojo viejo
# (más de 2 min) se mira también DENTRO del bucle, cada ~2 s (un freno que murió mientras este esperaba).
TENGO=0; HASTA=$(( $(date +%s) + 30 )); VUELTA=0
while :; do
  [ $((VUELTA % 10)) = 0 ] && [ -n "$(find "$CERROJO" -maxdepth 0 -mmin +2 2>/dev/null)" ] && { rmdir "$CERROJO" 2>/dev/null || true; }
  mkdir "$CERROJO" 2>/dev/null && { TENGO=1; break; }
  [ "$(date +%s)" -ge "$HASTA" ] && break
  VUELTA=$((VUELTA + 1)); sleep 0.2
done
if [ "$TENGO" = 1 ]; then trap 'rmdir "$CERROJO" 2>/dev/null' EXIT
else echo "$(date +%s) $QUIEN $HILO" >> "$LOG"; echo "freno: sin cerrojo en 30 s, dejo pasar a $QUIEN" >&2; exit 0; fi
AHORA=$(date +%s)
touch "$LOG"
NH=0; NQ=0
if [ "$HILO" != "-" ]; then
  NH=$(awk -v t=$((AHORA-3600)) -v h="$HILO" '$1>=t && $3==h' "$LOG" | wc -l)
  NQ=$(awk -v t=$((AHORA-3600)) -v h="$HILO" -v q="$QUIEN" '$1>=t && $3==h && $2==q' "$LOG" | wc -l)
  if [ "$NH" -ge "$MAX_HILO" ]; then
    echo "FRENO: $NH lanzamientos automáticos en este hilo en la última hora (máx. $MAX_HILO). No lanzo a $QUIEN." >&2
    exit 12
  fi
fi
N=$(awk -v t=$((AHORA-3600)) '$1>=t' "$LOG" | wc -l)
if [ "$N" -ge "$MAX" ] && ! { [ "$HILO" != "-" ] && [ "$NQ" -eq 0 ]; }; then
  echo "FRENO: $N lanzamientos automáticos en la última hora (máx. $MAX). No lanzo a $QUIEN." >&2
  exit 12
fi
echo "$AHORA $QUIEN $HILO" >> "$LOG"
