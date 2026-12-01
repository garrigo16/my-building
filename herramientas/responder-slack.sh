#!/usr/bin/env bash
# responder-slack.sh - Claude contesta a Humano en Slack, en el hilo de su mención.
# Uso: responder-slack.sh <channel> <thread_ts> <fichero-con-el-texto>
#      responder-slack.sh --reaccion <channel> <ts> <emoji>      (p. ej. eyes, white_check_mark)
# Secreto: SLACK_BOT_TOKEN (xoxb-) en ~/.config/canal-slack.env. Va en config de curl, no en argv.
# Codigos: 0 ok · 2 uso · 8 sin token · 9 Slack rechazó.
set -euo pipefail
CFG="$HOME/.config/canal-slack.env"
lee_env() { local f=$1 l k v q=" ${*:2} "; [ -f "$f" ] || return 0; while IFS= read -r l || [ -n "$l" ]; do l=${l%$'\r'}; l=${l#export }; k=${l%%=*}; [ "$k" != "$l" ] || continue; case "$q" in *" $k "*) v=${l#*=}; v=${v%"${v##*[![:space:]]}"}; case $v in \"*\") v=${v#\"}; v=${v%\"};; \'*\') v=${v#\'}; v=${v%\'};; esac; export "$k=$v";; esac; done < "$f"; }   # v691 (Miquel, punto 5): del .env solo las claves de este script, sin ejecutarlo
[ -f "$CFG" ] && { lee_env "$CFG" SLACK_BOT_TOKEN SLACK_API_URL; }
[ -n "${SLACK_BOT_TOKEN:-}" ] || { echo "sin SLACK_BOT_TOKEN" >&2; exit 8; }
API=https://slack.com/api
if [ "${CANAL_PRUEBAS:-0}" = 1 ] && [ -n "${SLACK_API_URL:-}" ]; then API=$SLACK_API_URL; fi
BODYF=$(mktemp); CURLCFG=$(umask 077; mktemp)
trap 'rm -f "$BODYF" "$CURLCFG"' EXIT
printf 'header = "Authorization: Bearer %s"\n' "$SLACK_BOT_TOKEN" > "$CURLCFG"

if [ "${1:-}" = "--reaccion" ]; then
  CH=${2:?channel}; TS=${3:?ts}; EMO=${4:?emoji}
  CH="$CH" TS="$TS" EMO="$EMO" node -e 'const e=process.env;process.stdout.write(JSON.stringify({channel:e.CH,timestamp:e.TS,name:e.EMO}))' > "$BODYF"
  METODO=reactions.add
else
  CH=${1:?channel}; TS=${2:?thread_ts}; TXT=${3:?fichero}
  [ -s "$TXT" ] || { echo "texto vacío" >&2; exit 2; }
  # Ningún valor secreto puede salir a Slack (v141: también los del token de la oficina, MuleSoft y el calendario).
  for SEC in "$CFG" "$HOME/.config/oficina-slack.env" "$HOME/.config/mulesoft.env" "$HOME/.config/oficina-calendario.env"; do
    [ -f "$SEC" ] || continue
    while IFS='=' read -r _ v; do
      v=${v//\"/}; v=${v//\'/}
      [ ${#v} -ge 12 ] || continue
      if grep -qF -- "$v" "$TXT"; then echo "el texto contiene un secreto; no lo envío" >&2; exit 2; fi
    done < <(tr -d '\r' < "$SEC" | grep -E '^[A-Z_]+=')
  done
  # v782: la jerga interna («Claude de la oficina», «permiso denegado»,
  # «se lo paso a un Claude»…) no se para, pero se anota en .evidencia/escalados.log («jerga: …») para el parte del jefe.
  node "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/jerga.js" --anota "$TXT" "slack $CH $TS" 2>&1 >/dev/null | head -1 >&2 || true
  CH="$CH" TS="$TS" TXT="$TXT" node -e '
    const e=process.env, t=require("fs").readFileSync(e.TXT,"utf8").split(String.fromCharCode(13)).join("");
    process.stdout.write(JSON.stringify({channel:e.CH, thread_ts:e.TS, text:t.slice(0,39000)}));' > "$BODYF"
  METODO=chat.postMessage
fi
ESPERA=${RESPONDER_ESPERA:-3}
for intento in 1 2 3; do
  RESP=$(curl -sS -m 20 -K "$CURLCFG" -X POST -H 'Content-Type: application/json; charset=utf-8' --data-binary "@$BODYF" "$API/$METODO" 2>/dev/null || true)
  if printf '%s' "$RESP" | grep -q '"ok": *true'; then
    # v753: apunta el ts de lo publicado (el Claude del tema y un coordinador pueden compartir bot; así contexto-hilo.js sabe qué es suyo)
    if [ "$METODO" = chat.postMessage ]; then { PTS=$(printf '%s' "$RESP" | grep -o '"ts": *"[0-9.]*"' | head -1 | grep -o '[0-9.]*' || true); if [ -n "$PTS" ]; then mkdir -p "$HOME/.canal-logs" && echo "$CH $TS $PTS" >> "$HOME/.canal-logs/bot-publicados.log"; fi; } 2>/dev/null || true; fi
    echo "SLACK $METODO ok"; exit 0; fi
  if [ -n "$RESP" ] && ! printf '%s' "$RESP" | grep -qE '"error": *"(ratelimited|fatal_error|internal_error|service_unavailable|request_timeout)"'; then break; fi
  [ "$intento" -lt 3 ] && sleep $(( intento * ESPERA ))
done
echo "SLACK $METODO rechazado: $(printf '%s' "${RESP:-sin respuesta}" | cut -c1-200)" >&2
if [ "$METODO" = chat.postMessage ]; then
  mkdir -p "$HOME/.canal-logs"
  printf '%s NO SALIÓ hilo %s canal %s: %s · texto en %s\n' "$(date -Is)" "$TS" "$CH" "$(printf '%s' "${RESP:-sin respuesta}" | tr -d '\r\n' | cut -c1-120)" "$TXT" >> "$HOME/.canal-logs/slack-no-enviado.log"
fi
exit 9
