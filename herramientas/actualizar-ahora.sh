#!/usr/bin/env bash
# actualizar-ahora.sh - v780: el ÚNICO que reinicia PROD (escucha y oficina). Lo lanza el botón «Actualizar ahora» de la oficina
# (POST /api/actualizar {que:"ahora"}) cuando sube.sh dejó la versión preparada en .evidencia/version-preparada.json.
# Pasos (sacados de sube.sh): f2/f3 antes, e) reinicio, f) humo, f2) «toca», f3) cierres; g) si fallan, vuelta atrás automática.
set -u
AQUI="${SUBE_AQUI:-$(cd "$(dirname "$0")" && pwd)}"
# el ff cambia este mismo fichero mientras corre: bash lo lee a trozos, así que se corre desde una copia
if [ -z "${SUBE_COPIA:-}" ]; then t="$(mktemp)"; cp "$0" "$t"; SUBE_COPIA=1 SUBE_AQUI="$AQUI" exec bash "$t" "$@"; fi
REPO="${SUBE_REPO:-$(cd "$AQUI/.." && pwd)}"; REPO="$(cygpath -m "$REPO" 2>/dev/null || echo "$REPO")"
# B1: rutas por equipo. Orden: variable de entorno > ${SUBE_CONFIG:-~/.config/oficina/sube.env} > lo de casa SOLO si existe aquí.
# La config no se ejecuta (no es «source»): solo se leen SUBE_PUERTA, SUBE_RELEVO y SUBE_PY. Ejemplo: herramientas/sube.env.ejemplo
CONF="${SUBE_CONFIG:-$HOME/.config/oficina/sube.env}"
if [ -f "$CONF" ]; then
  CR=$'\r'
  while IFS= read -r l || [ -n "$l" ]; do
    l="${l%"$CR"}"; k="${l%%=*}"; v="${l#*=}"; [ "$k" != "$l" ] || continue
    case "$k" in SUBE_PUERTA|SUBE_RELEVO|SUBE_PY) ;; *) continue;; esac
    v="${v#\"}"; v="${v%\"}"; v="${v#'}"; v="${v%'}"
    declare -p "$k" >/dev/null 2>&1 || export "$k=$v"
  done < "$CONF"
fi
PUERTA_CASA="${SUBE_PUERTA_DEFECTO:-$HOME/.claude/puerta/puerta_main.py}"
RELEVO_CASA="${SUBE_RELEVO_DEFECTO:-$HOME/.claude/handoffs/oficina/coordinador.md}"
if [ -n "${SUBE_PUERTA:-}" ]; then PUERTA="$SUBE_PUERTA"; elif [ -f "$PUERTA_CASA" ]; then PUERTA="$PUERTA_CASA"; elif [ -f "${SUBE_PUERTA_REPO:-$AQUI/puerta_main.py}" ]; then PUERTA="${SUBE_PUERTA_REPO:-$AQUI/puerta_main.py}"; else PUERTA=""; fi   # logs-portatil: copia que viaja con el repo
if [ -n "${SUBE_RELEVO+x}" ]; then RELEVO="$SUBE_RELEVO"; elif [ -d "$(dirname "$RELEVO_CASA")" ]; then RELEVO="$RELEVO_CASA"; else RELEVO=""; fi
LOG="${SUBE_LOG:-$REPO/.evidencia/subidas.log}"
HUMO_URL="${SUBE_HUMO_URL:-http://127.0.0.1:4317}"; HUMO_SEG="${SUBE_HUMO_SEG:-60}"   # sin responder o con error HTTP: como mucho HUMO_SEG
# v791: responde (200 y /api/estado) pero aún arrancando (listo:false o 0 hilos): se espera hasta HUMO_MAX, mirando cada HUMO_CADA s
HUMO_MAX="${SUBE_HUMO_MAX_SEG:-180}"; HUMO_CADA="${SUBE_HUMO_CADA:-5}"
CERROJO="${SUBE_CERROJO:-$REPO/.evidencia/actualizar-ahora.pid}"   # v791: uno a la vez (pid del que está; si ya no vive, se limpia)
REMOTO="${SUBE_REMOTO:-origin}"
TOCA_MAX="${SUBE_TOCA_MAX:-3}"; TOCA_SEG="${SUBE_TOCA_SEG:-90}"; TOCA_ANTES="-"; TOCA_DESPUES="-"
PY="${SUBE_PY:-$(command -v python || command -v python3 || command -v py)}"
puerta_ok() {  # B1: sin puerta no se sube (nunca se salta en silencio)
  if [ -z "$PUERTA" ]; then echo "falta la puerta (puerta_main.py) en este equipo ($(hostname)): no está $PUERTA_CASA. Pon SUBE_PUERTA=<ruta a puerta_main.py> en $CONF (ejemplo: herramientas/sube.env.ejemplo) o en el entorno. No se sube sin puerta."; return 1; fi
  [ -f "$PUERTA" ] || { echo "falta la puerta: $PUERTA no existe (SUBE_PUERTA del entorno o de $CONF). No se sube sin puerta."; return 1; }
  [ -n "$PY" ] || { echo "falta python para la puerta: pon SUBE_PY=<ruta a python> en $CONF. No se sube sin puerta."; return 1; }
}
mkdir -p "$(dirname "$LOG")"
g() { git -C "$REPO" "$@"; }
T0=$(date +%s); TP=$T0; TIEMPOS=""
paso() { local n=$(date +%s); TIEMPOS="$TIEMPOS $1=$((n - TP))"; TP=$n; }
RAMA="-"; ANTES="-"; NUEVO="-"; TESTS="-"; VIG="-"
linea() {  # h) una línea por subida
  echo "$(date '+%Y-%m-%d %H:%M:%S') | rama=$RAMA | commit=$NUEVO antes=$ANTES | t:$TIEMPOS total=$(( $(date +%s) - T0 )) | tests=$TESTS | vigila=$VIG | toca_antes=$TOCA_ANTES toca_despues=$TOCA_DESPUES | equipo=$(hostname) | $1" >> "$LOG"
}
aviso() { echo "⚠ sube.sh: $1"; [ -n "$RELEVO" ] && echo "- $(date '+%d/%m %H:%M') ⚠ sube.sh: $1" >> "$RELEVO" 2>/dev/null; }
para() { echo "✘ sube.sh: $1"; linea "PARADA: $1"; exit 1; }

reinicio() {  # e) mata SOLO los node de escucha y oficina de este repo (por su línea de comandos) y lanza las dos tareas
  if [ -n "${SUBE_REINICIO+x}" ]; then bash -c "$SUBE_REINICIO"; return $?; fi
  powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -w "$AQUI/reinicia-oficina.ps1")" -Repo "$(cygpath -w "$REPO")"
}
humo_mira() {  # v791: «ok N» (200 y /api/estado listo:true con N hilos), «arrancando …» (responde, pero listo:false o 0 hilos) o «malo …»
  local c
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$HUMO_URL/" 2>/dev/null)
  [ "$c" = "200" ] || { echo "malo $HUMO_URL da «${c:-nada}»"; return 0; }
  curl -s -w '\n%{http_code}' --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{
    const i=s.lastIndexOf("\n"),c=s.slice(i+1).trim(),b=s.slice(0,i);if(c!=="200"){console.log("malo /api/estado da "+(c||"nada"));return}
    let j;try{j=JSON.parse(b)}catch(e){console.log("malo /api/estado no es JSON");return}
    const n=j&&Array.isArray(j.hilos)?j.hilos.length:0;console.log(j&&j.listo===true&&n>0?"ok "+n:"arrancando listo="+(j&&j.listo)+" y "+n+" hilos")})' 2>/dev/null \
    || echo "malo /api/estado sin leer"
}
humo() {  # f) v791: sin responder o con error HTTP, FALLA tras HUMO_SEG; respondiendo pero arrancando, espera hasta HUMO_MAX
  local t0 n r visto=""; t0=$(date +%s)
  while :; do
    r=$(humo_mira); n=$(( $(date +%s) - t0 ))
    case "$r" in
      ok\ *) echo "humo: $HUMO_URL lista en $n s (200 y /api/estado con ${r#ok } hilos)"; return 0;;
      arrancando*) [ -n "$visto" ] || echo "humo: responde pero aún arrancando (${r#arrancando }): espero hasta ${HUMO_MAX} s"; visto=1
        [ "$n" -lt "$HUMO_MAX" ] || { echo "humo: FALLA (/api/estado sin hilos tras $n s: ${r#arrancando })"; return 1; };;
      *) [ "$n" -lt "$HUMO_SEG" ] || { echo "humo: FALLA (${r#malo } tras $n s)"; return 1; };;
    esac
    sleep "$HUMO_CADA"
  done
}
toca_mide() {  # v759: nº de hilos con caja «toca» en /api/estado; vacío si no responde, no es JSON o aún no está listo
  # v797 #24: también los que te tocan y están aparcados fuera de horario («🌙 te lo enseño mañana»): de noche la caja «toca» da 0
  curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{try{const j=JSON.parse(s);
    if(j&&j.listo===true&&!j.heredado&&Array.isArray(j.hilos))console.log(j.hilos.filter((h)=>h&&(h.caja==="toca"||(h.aparcado&&h.aparcado.caja==="toca"))).length)}catch(e){}})' 2>/dev/null
}
toca_espera() {  # v759: tras el humo, espera a listo:true (como mucho TOCA_SEG s) y cuenta
  local fin=$(( $(date +%s) + TOCA_SEG )) n
  while :; do n=$(toca_mide); [ -n "$n" ] && { echo "$n"; return 0; }; [ "$(date +%s)" -lt "$fin" ] || return 1; sleep 2; done
}
revertir() {  # git revert (nunca reset) de los commits de main entre $1 (excluido) y HEAD, por la primera línea de padres
  local c
  for c in $(g rev-list --first-parent "$1..HEAD"); do
    if [ "$(g rev-list --parents -n 1 "$c" | wc -w)" -gt 2 ]; then g revert --no-edit -m 1 "$c" >/dev/null || { g revert --abort; return 1; }
    else g revert --no-edit "$c" >/dev/null || { g revert --abort; return 1; }; fi
  done
}
AUDITOR="-"
audita_ya() {  # v808: el auditor de «Te toca» justo tras estrenar un
  # deshecho o una vuelta atrás, como proceso aparte (si el deshecho quita la regla del servidor, él sigue): apunta en fuera-de-ti.json y
  # espera a que el servidor lo saque de «Te toca» antes de medir «toca». SUBE_AUDITOR (pruebas) en vez del de herramientas/.
  local r
  if [ -n "${SUBE_AUDITOR+x}" ]; then r=$(bash -c "$SUBE_AUDITOR" 2>&1)
  else r=$(OFICINA_URL="$HUMO_URL/api/estado" node "$AQUI/auditor-toca.js" --aplica --espera "${SUBE_AUDITOR_SEG:-30}" 2>&1); fi
  AUDITOR=$(printf '%s\n' "$r" | sed -n 's/^apuntadas: \([0-9]*\).*/\1/p' | tail -1); AUDITOR="${AUDITOR:-?}"
  echo "auditor de «Te toca» tras $1: $(printf '%s' "$r" | tr '\n' ' ' | cut -c1-300)"
}
atras() {  # g) y --atras: revert, push, reinicio, humo
  revertir "$1" || { aviso "el revert de $1..main tiene conflicto: main se queda como está, hay que mirarlo a mano"; return 1; }
  g push "$REMOTO" main >/dev/null 2>&1 || aviso "push del revert a $REMOTO falló"
  reinicio; humo || return 1; audita_ya "la vuelta atrás"
}
toma_cerrojo() {  # v791: noclobber = creación atómica. Pid que ya no vive, o cerrojo de hace > 30 min, se limpia
  local p="" i
  mkdir -p "$(dirname "$CERROJO")"
  for i in 1 2 3 4 5; do
    ( set -o noclobber; echo "$$" > "$CERROJO" ) 2>/dev/null && return 0
    p=$(tr -dc '0-9' < "$CERROJO" 2>/dev/null)
    if [ -n "$(find "$CERROJO" -mmin +30 2>/dev/null)" ]; then :   # viejo: de uno que murió con él puesto
    elif [ -n "$p" ]; then kill -0 "$p" 2>/dev/null && { OTRO="$p"; return 1; }
    else sleep 1; continue; fi   # recién creado por el otro y aún sin pid
    rm -f "$CERROJO"
  done
  OTRO="${p:-?}"; return 1
}
suelta_cerrojo() { [ "$(tr -dc '0-9' < "$CERROJO" 2>/dev/null)" = "$$" ] && rm -f "$CERROJO"; }
OTRO=""
if ! toma_cerrojo; then echo "actualizar-ahora: ya hay otra actualización en marcha (pid $OTRO): esta no hace nada"; exit 0; fi
trap suelta_cerrojo EXIT
MARCA="$REPO/.evidencia/version-preparada.json"
mk() { node -e 'try{const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log(j[process.argv[2]]||"")}catch(e){}' "$MARCA" "$1" 2>/dev/null; }
RAMA="$(mk rama)"; RAMA="${RAMA:--}"; ANTES="$(mk antes)"; ANTES="${ANTES:--}"; NUEVO="$(g rev-parse --short HEAD)"
# v802: el tope de «toca» que dejó sube.sh en la marca (toca_max); SUBE_TOCA_MAX del entorno manda; sin ninguno, 3
DE_TOPE="por defecto"; if [ -n "${SUBE_TOCA_MAX:-}" ]; then DE_TOPE="del entorno"; else t="$(mk toca_max)"; case "$t" in ''|*[!0-9]*) ;; *) TOCA_MAX="$t"; DE_TOPE="de la marca";; esac; fi
echo "actualizar-ahora: estreno de main $NUEVO (preparada: rama $RAMA, antes $ANTES; tope de «toca» +$TOCA_MAX, $DE_TOPE)"; rm -f "$MARCA"
TOCA_ANTES=$(toca_mide); [ -n "$TOCA_ANTES" ] || TOCA_ANTES="-"; echo "f2) «toca» antes del reinicio: $TOCA_ANTES"
CIERRES_F=$(mktemp 2>/dev/null || echo "${TMPDIR:-/tmp}/sube-cierres.$$")   # f3) v765 guardia de cierres: hilos abiertos antes (solo si listo)
curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node "$AQUI/guardia-cierres.js" abiertos > "$CIERRES_F" 2>/dev/null
CIERRES_N=$(node -e 'try{console.log(Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))).length)}catch(e){console.log(0)}' "$CIERRES_F" 2>/dev/null)
echo "f3) cierres: ${CIERRES_N:-0} temas abiertos antes del reinicio"
reinicio; paso reinicio
MOTIVO=""
if humo; then HUMO_OK=1; else HUMO_OK=0; fi; paso humo   # v791: humo=NN en subidas.log = lo que tardó en estar lista (o en rendirse)
case "$RAMA" in --deshacer|--atras) [ "$HUMO_OK" = 1 ] && { audita_ya "el deshecho ($RAMA)"; paso auditor; };; esac   # v808: antes de medir «toca»
if [ "$HUMO_OK" = 1 ]; then
  if [ "$TOCA_ANTES" != "-" ]; then   # f2) v759 guardia de «toca»
    if TOCA_DESPUES=$(toca_espera); then echo "f2) «toca» $TOCA_ANTES→$TOCA_DESPUES (máximo +$TOCA_MAX)"
      [ $(( TOCA_DESPUES - TOCA_ANTES )) -gt "$TOCA_MAX" ] && MOTIVO="toca $TOCA_ANTES→$TOCA_DESPUES (sube más de $TOCA_MAX)"
    else TOCA_DESPUES="?"; echo "f2) /api/estado sin listo:true tras ${TOCA_SEG} s: sin medida de «toca» (no bloquea)"; fi
  fi
fi
if [ "$HUMO_OK" = 1 ] && [ -z "$MOTIVO" ] && [ "${CIERRES_N:-0}" -gt 0 ]; then   # f3) v765: ¿alguno pasó a cerrado sin [hecho] válido?
  toca_espera >/dev/null 2>&1
  CIERRES_MAL=$(curl -s --max-time 10 "$HUMO_URL/api/estado" 2>/dev/null | node "$AQUI/guardia-cierres.js" revisa "$CIERRES_F" 2>/dev/null)
  rm -f "$CIERRES_F"
  if [ -n "$CIERRES_MAL" ]; then paso guardias; CIERRES_UNA=$(printf '%s' "$CIERRES_MAL" | tr '\n' ';' | sed 's/;$//; s/;/; /g')
    echo "✘ cierres sin [hecho] válido: $CIERRES_UNA"; linea "CIERRES sin [hecho] válido: $CIERRES_UNA (sin vuelta atrás)"
    aviso "$RAMA subida ($NUEVO) pero cerró temas sin [hecho] válido: $CIERRES_UNA. No se revierte: mirar a mano."; exit 3; fi
  echo "f3) cierres: ninguno sin [hecho] válido"
fi
if [ "$HUMO_OK" = 1 ] && [ -z "$MOTIVO" ]; then paso guardias; linea "ACTUALIZADO con el botón: OK"; echo "✔ main $NUEVO en producción en $(( $(date +%s) - T0 )) s"
  [ -z "${SUBE_REPO:-}" ] && [ -f "$REPO/herramientas/contexto-trabajo.js" ] && node "$REPO/herramientas/contexto-trabajo.js" >/dev/null 2>&1   # v680: CONTEXTO-TRABAJO.md al día
  exit 0; fi
[ "$HUMO_OK" = 1 ] && paso guardias   # f2 «toca» (la vuelta atrás por «toca»)
# ---------- g) el humo falla: vuelta atrás ----------
if [ -n "$MOTIVO" ]; then QUE="TOCA $TOCA_ANTES→$TOCA_DESPUES"; POR="«$MOTIVO»"; echo "✘ actualizar-ahora: $MOTIVO: vuelta atrás"; else QUE="HUMO FALLA"; POR="el humo falló"; fi
if [ "$ANTES" = "-" ]; then linea "$QUE tras «Actualizar ahora» (sin versión de antes: sin vuelta atrás)"; aviso "«Actualizar ahora» de $NUEVO: $POR y no hay versión de antes para volver. Mirar a mano."; exit 1; fi
if atras "$ANTES"; then paso vuelta; NUEVO="$NUEVO→$(g rev-parse --short HEAD)"; linea "$QUE: revertido a $ANTES, humo OK"
  aviso "$RAMA subida y REVERTIDA: $POR tras subirla ($NUEVO). Producción vuelve a $ANTES y el humo pasa."
else paso vuelta; linea "$QUE: revert y humo de nuevo FALLA"; aviso "$RAMA: $POR, se revirtió a $ANTES y el humo SIGUE fallando. Mirar a mano."; fi
exit 1
