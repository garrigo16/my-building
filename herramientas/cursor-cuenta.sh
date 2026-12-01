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
  # v768: cursor-apagado = «Team agotada»; solo se desvía a Claude si la personal también está agotada (sin clave o cursor-personal-apagado)
  [ -f "$1/cursor-personal-apagado" ] && return 0
  ! cursor_personal
}
