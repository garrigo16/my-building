#!/usr/bin/env bash
# probar-coo.sh - prueba de humo de TU Coo (GROK-PROPIO.md, paso 5): dispara el webhook de tu rutina de Grok con un mensaje de
# prueba (sin Slack, sin ventanas) y dice el código HTTP y qué significa. Lee ~/.config/canal-slack.env como avisar-coo.sh
# (GROK_* manda, COO_* vale como alias). NUNCA imprime la URL ni la clave (la clave va a curl por un fichero temporal, no por argv).
# Uso:  bash herramientas/probar-coo.sh [--seco]      --seco (o PROBAR_COO_SECO=1): solo mira la config, no llama al webhook.
# Sale con 0 si va bien (o en seco con todo configurado), 1 si el webhook no contesta 2xx y 2 si falta la URL o la clave.
set -uo pipefail
SECO=${PROBAR_COO_SECO:-0}; [ "${1:-}" = "--seco" ] && SECO=1
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
lee_env() { local f=$1 l k v q=" ${*:2} "; [ -f "$f" ] || return 0; while IFS= read -r l || [ -n "$l" ]; do l=${l%$'\r'}; l=${l#export }; k=${l%%=*}; [ "$k" != "$l" ] || continue; case "$q" in *" $k "*) v=${l#*=}; v=${v%"${v##*[![:space:]]}"}; case $v in \"*\") v=${v#\"}; v=${v%\"};; \'*\') v=${v#\'}; v=${v%\'};; esac; export "$k=$v";; esac; done < "$f"; }   # igual que avisar-coo.sh: solo estas claves, sin ejecutar el .env
CFG="$HOME/.config/canal-slack.env"; lee_env "$CFG" COO_WEBHOOK_URL COO_WEBHOOK_KEY GROK_WEBHOOK_URL GROK_WEBHOOK_KEY
URL=${GROK_WEBHOOK_URL:-${COO_WEBHOOK_URL:-}}; KEY=${GROK_WEBHOOK_KEY:-${COO_WEBHOOK_KEY:-}}
FALTA=""
[ -n "$URL" ] || FALTA="la URL (GROK_WEBHOOK_URL)"
[ -n "$KEY" ] || FALTA="${FALTA:+$FALTA y }la clave (GROK_WEBHOOK_KEY)"
if [ -n "$FALTA" ]; then
  echo "✘ Falta $FALTA en ~/.config/canal-slack.env. Cópialas del disparo por webhook de tu rutina de Grok (GROK-PROPIO.md, paso 3)."
  echo "  Sin Coo la oficina funciona igual (Claude y Cursor van solos)."
  exit 2
fi
echo "✔ URL y clave del webhook de Coo configuradas (no se muestran)."
[ -f "$AQUI/grok-apagado" ] && echo "⚠ Existe herramientas/grok-apagado: la oficina no llama a Coo (lo hace Claude). Esta prueba llama igual."
if [ "$SECO" = 1 ]; then echo "Modo seco: no llamo al webhook."; exit 0; fi
BODY=$(mktemp); CC=$(umask 077; mktemp)
trap 'rm -f "$BODY" "$CC"' EXIT
printf '%s' '{"tipo":"prueba","quien":"probar-coo.sh","responder_en":"ninguno","instruccion":"Mensaje de prueba de la oficina (probar-coo.sh) para comprobar que el webhook te despierta. No hagas nada: no publiques en Slack ni en el canal git."}' > "$BODY"
printf 'header = "Authorization: Bearer %s"\n' "$KEY" > "$CC"
# stderr de curl fuera: sus errores pueden llevar el nombre del servidor
CODE=$(curl -sS -m 30 -K "$CC" -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary "@$BODY" "$URL" 2>/dev/null) || true
CODE=${CODE:-000}
case "$CODE" in
  2??) echo "HTTP $CODE: ok, la rutina de Grok ha recibido la prueba. Ahora manda un tema de prueba y Coo debe contestar en el hilo."; exit 0 ;;
  401|403) echo "HTTP $CODE: la clave no vale (GROK_WEBHOOK_KEY). Vuelve a copiarla del disparo por webhook de tu rutina." ;;
  404) echo "HTTP $CODE: la URL no existe (GROK_WEBHOOK_URL). Comprueba que copiaste la URL entera y que la rutina sigue activa." ;;
  000) echo "HTTP $CODE: no hay respuesta (sin red, URL mal escrita o tardó más de 30 s)." ;;
  *) echo "HTTP $CODE: respuesta inesperada del webhook. Mira en Grok si la rutina tiene el disparo por webhook activo y reintenta más tarde." ;;
esac
exit 1
