#!/usr/bin/env bash
# zona-tests.sh - v678: qué ficheros de oficina/pruebas hay que pasar al subir <rama> (la «zona» de sube.sh, paso b).
# Uso: zona-tests.sh <repo> <rama> <worktree-de-la-rama>   → imprime los ficheros separados por espacio (vacío: ninguno)
# Regla de siempre: los ficheros de pruebas que cambian y los que nombran a cada fichero cambiado.
# v678 (27/11, Humano: «¿25 min? reduce a menos de 5»): un fichero central (server.js lo nombran 115 pruebas, index.html 53) no mete
# todas las que lo nombran, solo las que mencionan lo que el diff cambia de él: nombres que entran o salen (en + y no en −, o al
# revés), sin comentarios ni textos entre comillas, la función de cada @@ y lo que se define en una línea cambiada (function X, const X = (…) =>). Un nombre que sale en más de ZONA_MAX (15) pruebas es
# genérico y no cuenta; si así no sale ninguna, entran las de siempre. La red es la suite completa de la noche (noche.js, 02:00),
# que deshace sola lo que la ponga en rojo (v653). v677 en el portátil: 144 ficheros → 8.
set -u
REPO="$1"; RAMA="$2"; WT="$3"
g() { git -C "$REPO" "$@"; }
CAMB=$(g diff --name-only "main...$RAMA")
P="oficina/pruebas"; ZONA=""
add() { case " $ZONA " in *" $1 "*) ;; *) ZONA="$ZONA $1";; esac; }
while read -r f; do
  [ -z "$f" ] && continue; b=$(basename "$f")
  case "$f" in *.md|*.txt|.evidencia/*) continue;; esac
  case "$f" in
    $P/casos-hoy.js|$P/correr.js) add correr.js;;
    $P/en-vivo.js) ;;
    $P/*/*) ;;
    $P/*.js) add "$b";;
  esac
  s="${b%.*}"
  NOMB=$(cd "$WT/$P" && grep -lE "(${b//./\.}|[/\"']${s//./\.}[\"'])" -- *.js 2>/dev/null)
  # v678 (27/11, Humano: «¿25 min? reduce a menos de 5»): un fichero central (server.js lo nombran 107 pruebas, index.html 50) no mete
  # todas las que lo nombran: solo las que mencionan lo que el diff toca de él (nombres de las líneas cambiadas y del contexto @@).
  # Un nombre que sale en más de ZONA_MAX pruebas es genérico y no cuenta. Si así no sale ninguna, entran las de siempre.
  # La red es la suite completa de la noche (noche.js, 02:00), que deshace sola lo que la ponga en rojo (v653).
  if [ "$(wc -w <<< "$NOMB")" -gt "${ZONA_MAX:-15}" ] && case "$f" in $P/*) false;; *) true;; esac; then
    IDF=$(mktemp)
    # solo lo que cambia de verdad (sin comentarios ni textos entre comillas): nombres que entran o salen (están en + y no en −, o al revés) y la función de cada @@
    g diff -U0 "main...$RAMA" -- "$f" > "$IDF.d"
    grep -E '^\+[^+]' "$IDF.d" | sed -E 's#^[-+]##; s#(^|[[:space:]])//.*$##; s#<!--.*(-->|$)##; s#"[^"]*"##g; s#\x27[^\x27]*\x27##g; s#`[^`]*`##g' | grep -vE '^[[:space:]]*(\*|#|//|$)' | grep -oE '[A-Za-z_$][A-Za-z0-9_$]{5,}' | grep -vxE 'return|function|module|exports|undefined|require|length|typeof|string|number|object|String|Number|Object|Boolean|Promise|console|process|replace|filter|includes|push|slice|split|toString|JSON|stringify|parse|async|await|false|true|delete|instanceof|catch|finally|default|static|export|import|extends|super|switch|break|continue|while|throw' | sort -u > "$IDF.m"
    grep -E '^-[^-]' "$IDF.d" | sed -E 's#^[-+]##; s#(^|[[:space:]])//.*$##; s#<!--.*(-->|$)##; s#"[^"]*"##g; s#\x27[^\x27]*\x27##g; s#`[^`]*`##g' | grep -vE '^[[:space:]]*(\*|#|//|$)' | grep -oE '[A-Za-z_$][A-Za-z0-9_$]{5,}' | grep -vxE 'return|function|module|exports|undefined|require|length|typeof|string|number|object|String|Number|Object|Boolean|Promise|console|process|replace|filter|includes|push|slice|split|toString|JSON|stringify|parse|async|await|false|true|delete|instanceof|catch|finally|default|static|export|import|extends|super|switch|break|continue|while|throw' | sort -u > "$IDF.n"
    { comm -3 "$IDF.m" "$IDF.n" | tr -d '	'; grep -E '^[-+][^-+]' "$IDF.d" | grep -oE 'function +[A-Za-z_$][A-Za-z0-9_$]{3,}|(const|let) +[A-Za-z_$][A-Za-z0-9_$]{3,} *= *(async +)?(function|\([^)]*\) *=>|[A-Za-z_$][A-Za-z0-9_$]* *=>)' | sed -E 's/^(function|const|let) +//; s/[^A-Za-z0-9_$].*$//'; grep -E '^@@' "$IDF.d" | sed -E 's/^@@[^@]*@@//' | grep -oE '(function|const|let) +[A-Za-z_$][A-Za-z0-9_$]{3,}' | awk '{print $2}'; } | sort -u > "$IDF"
    rm -f "$IDF.d" "$IDF.m" "$IDF.n"
    # una sola pasada: «fichero:nombre» de cada aparición; se queda con los nombres que salen en 1..ZONA_MAX pruebas
    POR=$(cd "$WT/$P" && grep -owF -f "$IDF" -- $NOMB 2>/dev/null | sort -u | awk -F: -v max="${ZONA_MAX:-15}" '
      { n[$2]++; fs[$2] = fs[$2] " " $1 } END { for (k in n) if (n[k] <= max) print fs[k] }' | tr ' ' '\n' | sort -u | tr '\n' ' ')
    rm -f "$IDF"
    if [ -n "${POR// /}" ]; then echo "   zona fina de $f: $(wc -w <<< "$POR") de $(wc -w <<< "$NOMB") pruebas (por lo que toca el diff)" >&2; NOMB="$POR"; fi
  fi
  for t in $NOMB; do
    case "$t" in casos-hoy.js|en-vivo.js) add correr.js;; *) add "$t";; esac
  done
done <<< "$CAMB"
echo "${ZONA# }"
