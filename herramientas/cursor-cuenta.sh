# cursor-cuenta.sh - v580: con qué cuenta de Cursor trabaja ESTE equipo (se carga con «.», no se ejecuta).
# - Si ~/.config/canal-slack.env tiene CURSOR_API_KEY_PERSONAL (una cuenta personal, con su propia cuota), Cursor va con esa clave
#   aunque exista herramientas/cursor-apagado: el interruptor es para la cuenta del equipo.
# - Sin ella, con herramientas/cursor-apagado, nada llama a la API de Cursor y el trabajo pasa a Claude.
# La clave personal se pone a mano en cada equipo que deba usarla; nunca va al repo.

# cursor_personal: 0 si este equipo tiene la clave personal; la deja en CURSOR_API_KEY (y en CURSOR_API_KEY_PERSONAL)
cursor_personal() {
  if [ -z "${CURSOR_API_KEY_PERSONAL:-}" ]; then
    local c="$HOME/.config/canal-slack.env"
    [ -f "$c" ] || return 1
    CURSOR_API_KEY_PERSONAL=$(tr -d '\r' < "$c" | sed -n 's/^CURSOR_API_KEY_PERSONAL=//p' | tail -n 1 | sed "s/^[[:space:]]*[\"']\{0,1\}//; s/[\"']\{0,1\}[[:space:]]*$//")
  fi
  [ -n "${CURSOR_API_KEY_PERSONAL:-}" ] || return 1
  export CURSOR_API_KEY_PERSONAL CURSOR_API_KEY="$CURSOR_API_KEY_PERSONAL"
}

# cursor_desviado <carpeta de herramientas>: 0 si el trabajo de Cursor tiene que pasar a Claude (interruptor puesto y sin clave
# personal). En pruebas (CANAL_PRUEBAS=1) el interruptor solo cuenta con CURSOR_APAGADO_PRUEBA=1, como antes.
cursor_desviado() {
  [ -f "$1/cursor-apagado" ] || return 1
  { [ "${CANAL_PRUEBAS:-0}" != 1 ] || [ "${CURSOR_APAGADO_PRUEBA:-0}" = 1 ]; } || return 1
  ! cursor_personal
}

# cursor_elegir <carpeta de herramientas>: v649 (26/11, Humano: «prioridad 1 cuentas de la empresa... cuentas personales pero que el trabajo no pare»).
# La clave de TEAM va SIEMPRE primero; la personal solo si Team está agotado (interruptor cursor-apagado o freno por cuota de Team,
# cursor-sin-cuota.js). El freno de Team se reprueba cada hora: en cuanto Team acepta, se borra y se vuelve a Team.
# Deja CUENTA = team | personal | ninguna (ninguna = todas frenadas: el trabajo pasa a Claude) y CURSOR_API_KEY con la clave elegida.
cursor_elegir() {
  local d="$1" c="$HOME/.config/canal-slack.env" t="" p="" off=0 f=""
  if [ -f "$c" ]; then
    for f in CURSOR_API_KEY CURSOR_API_KEY_PERSONAL; do
      local v; v=$(tr -d '\r' < "$c" | sed -n "s/^$f=//p" | tail -n 1 | sed "s/^[[:space:]]*[\"']\{0,1\}//; s/[\"']\{0,1\}[[:space:]]*$//")
      if [ "$f" = CURSOR_API_KEY ]; then t=$v; else p=$v; fi
    done
  fi
  p=${CURSOR_API_KEY_PERSONAL:-$p}
  if [ -z "$t" ] && [ "${CURSOR_API_KEY:-}" != "$p" ]; then t=${CURSOR_API_KEY:-}; fi
  if [ -f "$d/cursor-apagado" ]; then if [ "${CANAL_PRUEBAS:-0}" != 1 ] || [ "${CURSOR_APAGADO_PRUEBA:-0}" = 1 ]; then off=1; fi; fi
  local tf=0 pf=0
  if [ -f "$d/cursor-sin-cuota.js" ]; then
    if node "$d/cursor-sin-cuota.js" activo team; then tf=1; fi
    if node "$d/cursor-sin-cuota.js" activo personal; then pf=1; fi
  fi
  CUENTA=team
  if [ -n "$t" ] && [ "$off" = 0 ] && [ "$tf" = 0 ]; then CURSOR_API_KEY=$t
  elif [ -n "$p" ] && [ "$pf" = 0 ]; then
    CUENTA=personal; CURSOR_API_KEY=$p; export CURSOR_API_KEY_PERSONAL=$p
    if [ -n "$t" ]; then mkdir -p "$HOME/.canal-logs"; echo "$(date -Is) Team sin cuota → personal" >> "$HOME/.canal-logs/cursor-arranques.log"; echo "Team sin cuota → personal"; fi
  elif [ -n "$t$p" ]; then CUENTA=ninguna; CURSOR_API_KEY=${p:-$t}
  else CURSOR_API_KEY=""; fi
  export CURSOR_API_KEY CUENTA CURSOR_CUENTA=$CUENTA
}

# cursor_hay_personal: 0 si este equipo tiene clave personal (sin tocar CURSOR_API_KEY)
cursor_hay_personal() { ( cursor_personal ) >/dev/null 2>&1; }
