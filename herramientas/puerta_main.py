"""Puerta antes de integrar a main. SIN IA, solo Python estandar, SOLO LECTURA sobre el repo (git log / git show / lectura de ficheros).
Uso:  python puerta_main.py <repo> <rama> [--desde <sha ultimo integrado>]
Salida: una linea por requisito, `OK evidencia: ...` o `FALTA <que>`.
Codigo de salida: 0 = todo presente, 1 = falta algo, 2 = error de uso (repo/rama/base inexistente).

Solo cuenta lo NUEVO (27/11, caso t68: un commit viejo con evidencia hacia pasar la rama para siempre):
  - sin --desde, el rango es el ultimo commit de la rama; con --desde <sha>, <sha>..<rama> (<sha> = ultimo integrado);
  - mensajes de commit de ese rango;
  - `evidencia.md` o `.evidencia/<rama>.md` (la `/` tambien como `-`) solo si cambiaron en el rango (git show <rama>:ruta),
    o en el arbol de trabajo si difieren del inicio del rango y son posteriores al ultimo commit. No se hace checkout.
  - "antes" y "despues" tienen que estar en el MISMO origen (un commit o un fichero).

Formato aceptado (mayusculas/acentos da igual; una linea cada cosa basta):
  1) Test que falla antes y pasa despues. Hacen falta las DOS mitades:
       antes:   "falla antes" | "fallaba antes" | "rojo antes" | "antes: rojo" | "antes: falla/fail/ko"
       despues: "pasa despues" | "pasaba despues" | "verde despues" | "despues: verde" | "despues: pasa/ok/pass"
     Ejemplo:  "test_login.py::test_token_caducado  antes: rojo  despues: verde"
  2) Arranque real de la app (no solo la suite): una linea con "arranque" ("Arranque real: app arrancada, pantalla X ok")
     o "arrancada/arranque la app|el servidor". Se ignora "sin arranque" / "no hay arranque".
  3) Equipo donde se comprobo, con nombre de maquina:  "equipo: DESKTOP-ABC"  (tambien "maquina:", "host:", "pc:").
     Valores vacios o de relleno (?, tbd, pendiente, xxx, -, n/a) no valen.
"""
import os, re, subprocess, sys, unicodedata


def _norm(t, bajas=True):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    return t.lower() if bajas else t


def _git(repo, *args):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True, check=False)
    return r.returncode, r.stdout.decode("utf-8", "replace")


def _existe(repo, ref):
    return _git(repo, "rev-parse", "--verify", "--quiet", ref + "^{commit}")[0] == 0


def resolver(repo, nombre):
    """Rama local o origin/<rama>; None si no existe."""
    for c in (nombre, "origin/" + nombre):
        if _existe(repo, c):
            return c
    return None


def detectar_base(repo, rama):
    for b in ("main", "master", "develop"):
        ref = resolver(repo, b)
        if ref:
            return ref
    return None


def _lf(t):
    return t.replace("\r\n", "\n")


def textos_evidencia(repo, rama, ref, desde=None):
    """Devuelve [(origen, texto)] solo del rango nuevo: desde..ref, o el ultimo commit si no hay desde."""
    out = []
    base = detectar_base(repo, rama)
    if desde is None:
        desde = ref + "^" if _existe(repo, ref + "^") else None
        rango = ["-1", ref]
        if base and _git(repo, "rev-list", "--count", base + ".." + ref)[1].strip() == "0":
            rango = [base + ".." + ref]  # nada nuevo sobre la base
    else:
        rango = [desde + ".." + ref]
    rc, log = _git(repo, "log", "--format=%B%x00", *rango)
    for m in (x for x in log.split("\x00") if x.strip()):
        out.append(("commit", m))
    ct = int(_git(repo, "log", "-1", "--format=%ct", ref)[1].strip())
    seg = rama.replace("\\", "/")
    rutas = ["evidencia.md", ".evidencia/" + seg + ".md", ".evidencia/" + seg.replace("/", "-") + ".md"]
    for r in dict.fromkeys(rutas):
        rc0, previo = _git(repo, "show", desde + ":" + r) if desde else (1, "")
        previo = _lf(previo) if rc0 == 0 else None
        rc, txt = _git(repo, "show", ref + ":" + r)
        if rc == 0 and _lf(txt) != previo:
            out.append((r + " (rama)", txt))
        p = os.path.join(repo, *r.split("/"))
        if os.path.isfile(p) and os.path.getmtime(p) >= ct - 2:
            with open(p, encoding="utf-8", errors="replace") as f:
                arbol = f.read()
            if _lf(arbol) != previo:
                out.append((r + " (arbol)", arbol))
    return base, out


ANTES = re.compile(r"(falla(ba)?\s+antes|rojo\s+antes|antes\s*[:=-]?\s*(rojo|falla\w*|fail\w*|ko)\b)")
DESPUES = re.compile(r"(pasa(ba)?\s+despues|verde\s+despues|despues\s*[:=-]?\s*(verde|pasa\w*|pass\w*|ok)\b)")
ARRANQUE = re.compile(r"(arranque|arrancad[oa]\s+(la\s+)?(app|aplicacion|servidor)|app\s+arrancad)")
NO_ARRANQUE = re.compile(r"(sin|no\s+hay|falta)\s+arranque")
EQUIPO = re.compile(r"\b(equipo|maquina|host|pc)\s*[:=]\s*([^\s,;]+)")
RELLENO = {"", "?", "-", "--", "tbd", "pendiente", "xxx", "n/a", "na", "ninguno", "<nombre>", "nombre"}


NOMBRE_EQUIPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*[A-Za-z0-9]")


def nombre_equipo(linea_antes, valor):
    """Nombre de maquina limpio, o None. Solo se quita el ")" que cierra un "(" abierto antes en la linea."""
    v = valor.rstrip(".")
    if v.endswith(")") and linea_antes.count("(") > linea_antes.count(")"):
        v = v[:-1]
    v = v.strip("`'\"<>*").rstrip(".")
    return v if NOMBRE_EQUIPO.fullmatch(v) and v.lower() not in RELLENO else None


def evaluar(textos):
    """Devuelve lista de (ok, linea_de_salida)."""
    todo = [(o, _norm(t)) for o, t in textos]
    crudo = [(o, _norm(t, False)) for o, t in textos]
    res = []
    par = next((o for o, t in todo if ANTES.search(t) and DESPUES.search(t)), None)
    if par:
        res.append((True, "OK evidencia: test falla antes y pasa despues (%s)" % par))
    else:
        falta = " y ".join(x for x, r in (("falla antes", ANTES), ("pasa despues", DESPUES)) if not any(r.search(t) for _, t in todo))
        res.append((False, "FALTA test que falla antes y pasa despues (%s; ej.: 'antes: rojo / despues: verde')"
                    % ("sin '%s'" % falta if falta else "las dos mitades estan en origenes distintos")))
    arr = None
    for o, t in todo:
        t2 = NO_ARRANQUE.sub("", t)
        if ARRANQUE.search(t2):
            arr = o
            break
    res.append((True, "OK evidencia: arranque real de la app (%s)" % arr) if arr else
               (False, "FALTA arranque real de la app (no solo la suite; ej.: 'Arranque real: app arrancada y X ok')"))
    eq = None
    for o, t in crudo:
        for m in EQUIPO.finditer(t):
            nombre = nombre_equipo(t[:m.start()].rsplit("\n", 1)[-1], m.group(2))
            if nombre:
                eq = (nombre, o)
                break
        if eq:
            break
    res.append((True, "OK evidencia: equipo %s (%s)" % eq) if eq else
               (False, "FALTA equipo donde se comprobo (nombre de maquina; ej.: 'equipo: DESKTOP-ABC')"))
    return res


def main(argv):
    argv, desde = list(argv), None
    if "--desde" in argv:
        k = argv.index("--desde")
        desde = argv[k + 1] if k + 1 < len(argv) else ""
        del argv[k:k + 2]
    if len(argv) != 2:
        print("Uso: python puerta_main.py <repo> <rama> [--desde <sha>]", file=sys.stderr)
        return 2
    repo, rama = argv
    if not os.path.isdir(repo) or _git(repo, "rev-parse", "--git-dir")[0] != 0:
        print("ERROR de uso: '%s' no es un repo git" % repo, file=sys.stderr)
        return 2
    ref = resolver(repo, rama)
    if not ref:
        print("ERROR de uso: la rama '%s' no existe" % rama, file=sys.stderr)
        return 2
    if desde is not None and (not desde or not _existe(repo, desde)
                              or _git(repo, "merge-base", "--is-ancestor", desde, ref)[0] != 0):
        print("ERROR de uso: --desde '%s' no es un commit anterior de la rama" % desde, file=sys.stderr)
        return 2
    base, textos = textos_evidencia(repo, rama, ref, desde)
    if not base:
        print("ERROR de uso: no hay rama base (main/master/develop)", file=sys.stderr)
        return 2
    if ref in (base, rama) and rama in ("main", "master", "develop"):
        print("ERROR de uso: '%s' es la propia rama base" % rama, file=sys.stderr)
        return 2
    print("puerta_main: %s  rama=%s  base=%s  rango=%s" % (os.path.basename(os.path.abspath(repo)), rama, base,
                                                          desde + ".." + rama if desde else "ultimo commit"))
    res = evaluar(textos)
    for _, l in res:
        print(l)
    return 0 if all(ok for ok, _ in res) else 1


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    sys.exit(main(sys.argv[1:]))
