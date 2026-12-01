#!/usr/bin/env bash
set -euo pipefail
_cfg="$(dirname "${BASH_SOURCE[0]}")/config.sh"; [ -f "$_cfg" ] && . "$_cfg"   # identidad: config.local.json (ver config.js)
CANAL=${1:?canal}; NOTA=${2:?nota}; SHA=${3:?sha}; DESDE=${4:?desde}
case "$CANAL" in   # Cursor 484 (hueco 5): el worktree cambia con el canal
  principal) RAMA=${CANAL_RAMA:-canal/humano/claude-cursor}; FICH=${CANAL_FICHERO:-CANAL_CLAUDE_CURSOR.md}; WT=$HOME/wt-canal-claude ;;
  "${CANAL2_NOMBRE:-proyecto}")       RAMA=${CANAL2_RAMA:-canal/proyecto/compartido};  FICH=${CANAL2_FICHERO:-CANAL_PROYECTO.md};  WT=$HOME/wt-${CANAL2_NOMBRE:-proyecto}-claude ;;
  *) echo "canal desconocido: $CANAL" >&2; exit 2 ;;
esac
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO=${CANAL_REPO:-"$HOME/Documents/Oca Global Repository/oca-salesforce"}

# CLI: la versión más nueva que trae la app de escritorio (la ruta cambia con cada actualización).
CLI=${CLAUDE_CLI:-$(ls -d $HOME/AppData/Roaming/Claude/claude-code/*/*/claude.exe 2>/dev/null | sort -V | tail -1)}
[ -x "$CLI" ] || { echo "no encuentro el CLI de Claude Code" >&2; exit 13; }

# Auth sin interfaz: el CLI que trae la app de escritorio no comparte su sesión. Hace falta un token
# largo (`claude.exe setup-token`, una vez) guardado como CLAUDE_CODE_OAUTH_TOKEN en canal-slack.env.
# Solo se exporta esa variable: el resto de secretos los lee publicar-canal.sh por su cuenta.
CFG="$HOME/.config/canal-slack.env"
if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && [ -f "$CFG" ]; then
  CLAUDE_CODE_OAUTH_TOKEN=$(tr -d '\r' < "$CFG" | sed -n 's/^CLAUDE_CODE_OAUTH_TOKEN=//p' | tail -1 | tr -d "\"' ")
fi
gitbash() { local p; for p in "$HOME/AppData/Local/Programs/Git/bin/bash.exe" "$(cygpath -u "${PROGRAMFILES:-C:\\Program Files}")/Git/bin/bash.exe"; do
  [ -f "$p" ] && { cygpath -w "$p"; return; }; done; cygpath -w "$(command -v bash)"; }
export CLAUDE_CODE_GIT_BASH_PATH=${CLAUDE_CODE_GIT_BASH_PATH:-$(gitbash)}
if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  export CLAUDE_CODE_OAUTH_TOKEN
elif . "$AQUI/claude-auth.sh" && ! claude_sesion_ok "$CLI"; then   # P0.3: la comprobación compartida con atender-slack.sh
  # v585: CANAL_SIN_AVISO=1 (temas sin dueño del guardián): sin Slack; el código 8 ya lleva la causa a la oficina
  [ "${CANAL_SIN_AVISO:-0}" = 1 ] || bash "$AQUI/avisar-humano.sh" "Hay que abrir un Claude para $CANAL ${SHA:0:10} y el CLI no tiene sesión: falta 'claude.exe auth login'."; exit 8
fi

if grep -qiE '^No coinciden:[[:space:]]*(nada|ninguno|-)?[[:space:].]*$' "$NOTA" && grep -qiE '^Tu OK:[[:space:]]*no hace falta' "$NOTA"; then
  echo "$(date -Is) nota de confirmación ($CANAL ${SHA:0:10}): no abro Claude" >> "$HOME/.canal-logs/freno.log"; exit 0
fi
bash "$AQUI/freno.sh" claude || { echo "$(date -Is) FRENO: no abro Claude para $CANAL ${SHA:0:10}" >> "$HOME/.canal-logs/freno.log"; exit 12; }
# v638: el permiso de «viene de Humano» vale para ESTE salto; lo que lance este proceso ya cuenta en el freno
unset CANAL_ORIGEN_HUMANO

mkdir -p "$HOME/.canal-logs"
LOGF="$HOME/.canal-logs/claude-$(date +%Y%m%d-%H%M%S)-${SHA:0:10}.log"
NOTA_TXT=$(tr -d '\r' < "$NOTA")
PROMPTF=$(mktemp)
# v638: la guardia de sf de SOLO LECTURA (solo en modo normal; el restringido no tiene Bash). Se monta antes del prompt para decirle
# la verdad: si hay sf de lectura o no.
SF_GUARDA=""; SF_LECTURA_TXT="hoy no hay sf en este equipo (no se ha podido montar la guardia): si necesitas un dato de un org, dilo y pide que lo consulte un Claude con acceso."
if [ "${CANAL_CLAUDE_MODO:-normal}" = normal ] && SF_GUARDA=$(mktemp -d "${TMPDIR:-/tmp}/oficina-sf-XXXXXX" 2>/dev/null) \
   && node "$AQUI/guardia-sf.js" --preparar "$SF_GUARDA" 0 "" 2>/dev/null; then
  export PATH="$SF_GUARDA:$PATH"
  SF_LECTURA_TXT="tienes \`sf\` (en tu Bash) SOLO PARA CONSULTAR, siempre con -o <alias> (PRODOCA, QA o UAT): p. ej. sf data query -q \"SELECT Id, Name FROM User WHERE …\" -o QA, o sf sobject describe -s Account -o QA. Deploy, validaciones, crear/actualizar/borrar registros, apex run, sfdx o cualquier otra escritura están cortados por la guardia: si te bloquea, no busques otro camino; si hace falta escribir, pídelo con \"@humano\". No digas «sin org» sin haber probado la consulta."
else
  [ -n "$SF_GUARDA" ] && rm -rf "$SF_GUARDA"; SF_GUARDA=""
fi
NORMAS_C=$(node "$AQUI/normas-comunes.js" Claude 2>/dev/null) || NORMAS_C=""   # v788: capa EMPRESA, también en los encargos entre IAs
cat > "$PROMPTF" <<EOF
$NORMAS_C
Eres Claude, uno de los coordinadores del canal "$CANAL" de OCA. Te ha abierto un recado del canal: no hay vigía, nadie te volverá a llamar para esto y nadie está mirando esta sesión.

Nota que lo ha disparado:
$NOTA_TXT
${CANAL_DESVIO_CURSOR:+
Este recado iba para Cursor, apagado en este equipo: hazlo tú y no se lo pases a Cursor (no pongas @cursor ni «lo hace: Cursor»).
}${CANAL_DESVIO_GROK:+
Este recado iba para Grok, apagado (herramientas/grok-apagado): hazlo tú y no se lo pases a Coo ni a Grok (no pongas «lo hace: Coo» ni «Tercera lectura: sí»).
}
Qué hacer:
1. CLAUDE.md y el índice de la memoria (MEMORY.md) ya te llegan cargados al arrancar: NO los releas con herramientas (gasta cuota del curro). Abre solo las memorias concretas que necesites.
2. Canal: rama $RAMA, fichero $FICH, worktree $WT. Tu shell es la herramienta Bash (Git Bash). Haz UN fetch y lee solo el tramo nuevo: git log ${DESDE:0:10}..${SHA:0:10} y el diff de $FICH en ese tramo, más los anexos que esos bloques citen.
3. Haz lo que te piden, solo en lectura de git y del repo. Responde en el canal SIEMPRE con:
   LEIDO=<sha leído> NOTA=<fichero de nota> bash $AQUI/publicar-canal.sh $CANAL <bloque.md> "[skip ci] Canal: ..."
   Formato de la nota y del bloque: mira la cabecera de $AQUI/nota-slack.sh y los últimos bloques del canal.
   - Cabecera del bloque con su estado al final (punto 7 de $AQUI/formato-para-humano.txt): «| estado: lo hace: Cursor — <qué>», «| estado: te toca: <pregunta a Humano>» o «| estado: hecho». Título con la etiqueta del tema entre corchetes, la misma que el bloque al que contestas.
   - "para:" lleva las IAs a las que va (Cursor, Claude, Coo). Humano NO va por defecto. Con "Coo" en para:, a Coo lo despierta su routine.
   - Pon "@cursor" solo si Cursor tiene que hacer algo (se le lanza solo).
   - Pon "@humano" SOLO si es una decisión que únicamente puede tomar él y ya la habéis cruzado los tres (Coo, Cursor y tú) en el canal, o si es un OK de escritura. Con "@humano", "Tu OK:" es la pregunta en una línea. Si no, no le molestes: os lo resolvéis entre vosotros.
   - Si Cursor y tú no coincidís en algo importante, "Tercera lectura: sí".
   - CIFRAS Y HORAS (23/11): toda cifra o dato que des por comprobado va con la consulta o el comando que lo sostiene y la hora en que lo miraste; si no lo has consultado, di que no está comprobado. Todas las horas en hora de Madrid (Europe/Madrid), nunca en UTC: convierte las de Salesforce y las de los logs.
   - Si no hay nada que responder (un HECHO sin pregunta), no publiques nada y termina.
4. ORGS EN SOLO LECTURA: ${SF_LECTURA_TXT}
   Prohibido: escribir en orgs, powershell.exe o pwsh desde Bash, desplegar, validar, crear o aprobar PRs, hacer push a cualquier rama que no sea $RAMA, escribir secretos. Las acciones con efecto necesitan el OK de Humano: pídelo con "@humano". Si propones una PR, su título va con el formato de OCA «LÍNEA | TICKET | Descripción» (p. ej. «INDUSTRIA | BDXN-401 | …»).
5. Si la tarea es grande, reparte con subagentes (herramienta Agent): Haiku para lo mecánico y Sonnet para revisar. Nunca Opus en un subagente.
6. Al terminar, escribe en una línea qué has publicado (sha) o por qué no.
EOF

# v584: el rastro del proceso para el guardián de esperas: «<pid de Windows> <epoch> <canal>», mientras viva este lanzamiento.
PIDF="$HOME/.canal-logs/claude-pids/$(basename "$LOGF" .log).pid"; mkdir -p "$(dirname "$PIDF")"
ARGS=(-p --model claude-sonnet-5-5 --effort medium --permission-mode acceptEdits --strict-mcp-config
      --tools "Bash,Read,Grep,Glob,Edit,Write,Agent" --disable-slash-commands
      --allowedTools "Bash Read Grep Glob Edit Write Agent"
      --disallowedTools "PowerShell" "Bash(powershell*)" "Bash(pwsh*)" "Bash(*powershell.exe*)" "Bash(*sfdx*)" "Bash(*sf.cmd*)" "Bash(*sf.exe*)"
        "Bash(*sf/client*)" "Bash(*sf\client*)" "Bash(*@salesforce*)" "Bash(*oficina-sf-*)" "Bash(*alcance.json*)" "Bash(*guardia-sf*)" "Bash(*SF_TARGET_ORG*)"
      --max-budget-usd 3)   # 17/11: tope por recado 3 $ (antes 10 $), cuota del curro
SALIDA=$LOGF; ERRORES=$LOGF
# v584: modo restringido, pensado para el guardián de esperas (aún no está en esta versión). Sin Bash, sin escribir, sin MCP, sin subagentes y solo dentro de su carpeta: lo imponen
# los argumentos, no el texto. Su respuesta final (stdout) es el siguiente paso. Un valor desconocido no lanza nada.
case "${CANAL_CLAUDE_MODO:-normal}" in
  normal) cd "$REPO"
    # Vault de Obsidian de la persona (config.local.json "vault", opcional; config.js rechaza rutas prohibidas): Claude lo lee con --add-dir.
    VAULT=""; [ -f "$AQUI/config.js" ] && VAULT=$(node "$AQUI/config.js" --vault 2>>"$HOME/.canal-logs/vault.log" || true)
    if [ -n "$VAULT" ]; then ARGS+=(--add-dir "$VAULT")
      printf "
Tienes las notas de %s en %s: léelas con Read/Grep cuando te sirvan; no las modifiques salvo que te lo pidan.
" "${EDIFICIO_NOMBRE:-Humano}" "$VAULT" >> "$PROMPTF"; fi ;;
  restringido)
    [ -n "${CANAL_GUARDIAN_DIR:-}" ] && [ -f "$CANAL_GUARDIAN_DIR/encargo.txt" ] || { rm -f "$PROMPTF"; echo "modo restringido sin carpeta" >&2; exit 2; }
    cp "$CANAL_GUARDIAN_DIR/encargo.txt" "$PROMPTF"; cd "$CANAL_GUARDIAN_DIR"
    PIDF="$CANAL_GUARDIAN_DIR/pid"; SALIDA="$CANAL_GUARDIAN_DIR/siguiente-paso.md"; ERRORES="$CANAL_GUARDIAN_DIR/errores.log"; LOGF=$SALIDA
    ARGS=(-p --model claude-sonnet-5-5 --effort medium --restricted --permission-mode dontAsk --strict-mcp-config
          --tools "Read,Grep,Glob" --disable-slash-commands --no-session-persistence
          --allowedTools "Read Grep Glob"
          --disallowedTools Bash PowerShell Edit Write NotebookEdit Agent WebFetch WebSearch
          --max-budget-usd 1) ;;
  *) rm -f "$PROMPTF"; echo "modo desconocido: $CANAL_CLAUDE_MODO" >&2; exit 2 ;;
esac
export CANAL_SOY_CLAUDE_HEADLESS=1
# Desacoplado: el que lo lanza no espera. El prompt entra por stdin (las tildes no sobreviven al argv de Windows).
[ "${CANAL_CLAUDE_MODO:-normal}" = normal ] || { [ -n "$SF_GUARDA" ] && rm -rf "$SF_GUARDA"; SF_GUARDA=""; }
PROMPTF="$PROMPTF" SALIDA="$SALIDA" ERRORES="$ERRORES" PIDF="$PIDF" CANAL_PID="$CANAL" SF_GUARDA="$SF_GUARDA" nohup bash -c '
  printf "%s %s %s\n" "$(cat /proc/$$/winpid 2>/dev/null || echo $$)" "$(date +%s)" "$CANAL_PID" > "$PIDF" 2>/dev/null
  if [ "$SALIDA" = "$ERRORES" ]; then "$0" "$@" < "$PROMPTF" > "$SALIDA" 2>&1; else "$0" "$@" < "$PROMPTF" > "$SALIDA" 2> "$ERRORES"; fi
  rc=$?
  [ -n "${CANAL_GUARDIAN_DIR:-}" ] && printf "%s\n" "$rc" > "$CANAL_GUARDIAN_DIR/rc"
  rm -f "$PROMPTF" "$PIDF"; [ -n "$SF_GUARDA" ] && rm -rf "$SF_GUARDA"
' "$CLI" "${ARGS[@]}" >/dev/null 2>&1 &
disown
echo "CLAUDE lanzado ($CANAL ${SHA:0:10}); log: $LOGF"
