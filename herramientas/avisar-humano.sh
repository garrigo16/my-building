#!/usr/bin/env bash
# avisar-humano.sh - mensaje corto a #canal-humano con mención a Humano, para cuando algo
# automático se para (freno, error de Cursor, Grok sin configurar). No pasa por validar-nota.
# Uso: avisar-humano.sh "<texto de una línea>"
set -euo pipefail
TXT=${1:?texto}
CFG="$HOME/.config/canal-slack.env"
lee_env() { local f=$1 l k v q=" ${*:2} "; [ -f "$f" ] || return 0; while IFS= read -r l || [ -n "$l" ]; do l=${l%$'\r'}; l=${l#export }; k=${l%%=*}; [ "$k" != "$l" ] || continue; case "$q" in *" $k "*) v=${l#*=}; v=${v%"${v##*[![:space:]]}"}; case $v in \"*\") v=${v#\"}; v=${v%\"};; \'*\') v=${v#\'}; v=${v%\'};; esac; export "$k=$v";; esac; done < "$f"; }   # v691 (Miquel, punto 5): del .env solo las claves de este script, sin ejecutarlo
[ -f "$CFG" ] && { lee_env "$CFG" SLACK_HUMANO_ID SLACK_WEBHOOK_CANAL; }   # sin CR: el Bloc de notas guarda CRLF
eval "$(node "$(dirname "${BASH_SOURCE[0]}")/ids-slack.js" --sh 2>/dev/null)"   # IDs de Slack: config.local.json manda sobre el .env
[ -n "${SLACK_WEBHOOK_CANAL:-}" ] || { echo "sin webhook: $TXT" >&2; exit 8; }
M="@humano"; [ -n "${SLACK_HUMANO_ID:-}" ] && M="<@$SLACK_HUMANO_ID>"
TXF=$(mktemp); printf '%s %s' "$M" "$TXT" > "$TXF"
BODYF=$(mktemp); TXF="$TXF" node -e 'process.stdout.write(JSON.stringify({text:require("fs").readFileSync(process.env.TXF,"utf8")}))' > "$BODYF"
CURLCFG=$(umask 077; mktemp); printf 'url = "%s"\n' "$SLACK_WEBHOOK_CANAL" > "$CURLCFG"
RESP=$(curl -sS -m 20 -K "$CURLCFG" -X POST -H 'Content-Type: application/json' --data-binary "@$BODYF" || true)
rm -f "$TXF" "$BODYF" "$CURLCFG"
# Cursor 484 (hueco 3): si Slack no lo acepta, el que llama tiene que saberlo.
if [ "$RESP" != "ok" ]; then
  echo "AVISO A HUMANO NO ENTREGADO (${RESP:-sin respuesta}): $TXT" >&2
  echo "$(date '+%d/%m %H:%M') NO ENTREGADO: $TXT" >> "$HOME/.canal-logs/avisos-no-entregados.log" 2>/dev/null || true
  exit 9
fi
