#!/usr/bin/env bash
# claude-auth.sh - P0.3 (28/11): ¿tiene sesión el CLI de Claude? La comprobación que hacía lanzar-claude.sh, compartida con
# atender-slack.sh (antes lanzaba `claude -p` sin mirar y, sin sesión, se quedaba colgado). Se carga con `.`; no lee ni
# muestra ningún token: solo mira si CLAUDE_CODE_OAUTH_TOKEN viene puesto o si `claude auth status` dice loggedIn.
# claude_sesion_ok <cli>: 0 si hay sesión; 1 si no, o si `auth status` no contesta en CLAUDE_AUTH_TOPE s (30 por defecto).
claude_sesion_ok() {
  [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && return 0
  [ "${CANAL_PRUEBAS:-0}" = 1 ] && return 0
  [ -x "${1:-}" ] || return 1
  timeout "${CLAUDE_AUTH_TOPE:-30}" "$1" auth status 2>/dev/null | grep -q '"loggedIn": *true'
}
CLAUDE_SIN_SESION_MSG="el CLI de Claude no tiene sesión válida en este equipo: falta 'claude.exe auth login' (o CLAUDE_CODE_OAUTH_TOKEN en ~/.config/canal-slack.env)."
