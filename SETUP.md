# Instalación · Edificio de IAs

> Léelo con tu IA (Claude Code, Cursor o Codex) y pídele que haga los pasos contigo. Windows 10/11.
> Regla de oro: **cada persona con SU Slack, SUS tokens y SU repo de estado**. Nada de esto se comparte.

Hay dos niveles. Empieza por **A**; **B** solo cuando A funcione.

- **A · Canal git** (≈ 30 min): tus IAs se hablan por una rama `canal/<tu-usuario>/…` del repo de tu empresa. Sin Slack.
- **B · Slack + oficina** (≈ 1-2 h): tu canal de Slack, la escucha que despierta a las IAs y la oficina local
  (http://127.0.0.1:4317) que te dice qué te toca.

## Antes de empezar

- Git for Windows (con Git Bash), Node.js LTS, la app de Claude (abre la pestaña Code una vez).
- Acceso al repo de tu empresa. Para B: poder crear una app en el Slack de tu empresa (puede pedir aprobación de un admin).
- Lo de tu empresa va en `config.local.json` (la beta no trae nada suyo): alias de la org de producción (`salesforce.orgProd`),
  dominio de Slack (`slack.espacio`) y sitio de Atlassian (`jira.sitio`), IDs de bots (`slack.ias`, `slack.cooCompartido`) y
  el repo (`canalGit.repoUrl`, `canalGit.repoLocal`). Si falta algo, `salud.js` lo avisa.
- Nunca pegues un token en un chat de IA, en Slack ni en git. Los secretos viven en `%USERPROFILE%\.config\` (ver `.env.example`).

## A · Canal git

1. **Instala** lo de arriba. Si vas a tocar orgs: Salesforce CLI (`sf`) con tus alias.
2. **Lee las normas de tu empresa** para IAs, si las tiene (en su repo; el clon es el del paso 3).
3. **Clona el repo de tu empresa** y pon su URL y su carpeta en `config.local.json` (`canalGit.repoUrl`, `canalGit.repoLocal`):
   `git clone <URL del repo de tu empresa> "<carpeta>"`
4. **Crea tu rama del canal y su worktree** (Git Bash, dentro del clon). La rama es tuya: nunca escribas en la de otro.
   ```bash
   git fetch origin
   # si tu rama no existe todavía, créala como digan las normas de tu empresa; después:
   git fetch origin canal/<tu-usuario>/claude-cursor
   git worktree add --detach "$HOME/wt-canal-claude" origin/canal/<tu-usuario>/claude-cursor
   ```
   Prueba: `git ls-remote origin canal/<tu-usuario>/claude-cursor` devuelve una línea.

   **4a · Este repo y tu config mínima** (hace falta ya en A): clona este repo como dice el paso 5 y copia `config.ejemplo.json` a
   `config.local.json` con tu nombre y tu rama del canal (`canalGit.canales[0].rama`; el `fichero` es el que haya en tu rama). Sin eso,
   `publicar-canal.sh` y los `lanzar-*.sh` usan la rama de ejemplo. Los IDs de Slack se rellenan en B (paso 8).
   En A, `node herramientas/salud.js` marca ✘ lo que es de B (claves, tareas, oficina, escucha): es normal.

   **4b · Reiniciar la oficina y la escucha** (solo cuando ya tengas B, y después de cada `git pull` que cambie código). PowerShell:
   ```powershell
   Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? { $_.CommandLine -match 'oficina\\server\.js|escucha-slack\.js' } | % { Stop-Process -Id $_.ProcessId -Force }; foreach ($t in 'Canal IAs - oficina','Canal IAs - escucha Slack') { schtasks /end /tn $t; schtasks /run /tn $t }
   ```

## B · Slack + oficina

5. **Este repo**, en la carpeta que quieras (se detecta sola; los ejemplos usan `.claude/relevo` en tu carpeta de usuario).
   - `origin` tiene que ser **un repo privado TUYO** (una copia de este). La oficina sube ahí tu turno, tu latido y lo que
     recuerda (rama `estado-oficina`: apuntes, privados ya vistos…). Si `origin` fuera el repo compartido, lo vería todo el mundo.
   - El repo compartido va como segundo remoto, `beta`, solo para traer mejoras y proponer las tuyas (ver `CONTRIBUIR.md`).
   ```bash
   git clone <URL del repo compartido> "$USERPROFILE/.claude/relevo" && cd "$USERPROFILE/.claude/relevo"
   git remote rename origin beta
   git remote add origin <URL de TU repo privado vacío> && git push -u origin main
   ```
6. **Tu app de Slack** (api.slack.com/apps → «Create New App», en el espacio de tu empresa) y tu canal (`#canal-<tu-usuario>`):
   - Socket Mode activado, con un token de app (`xapp-…`) → `SLACK_APP_TOKEN`.
   - Token de bot (`xoxb-…`) → `SLACK_BOT_TOKEN`. La oficina y los scripts usan: `conversations.history`,
     `conversations.replies`, `conversations.list`, `users.list` y `chat.postMessage`. Suscríbete a los eventos de mensajes del canal.
   - La app de Slack necesita también el scope `users:read` (si falta, la oficina funciona con los IDs de `config.local.json` pero no encuentra a otras personas).
   - Invita al bot a tu canal. Apunta los IDs: el tuyo, el del canal y el de cada bot (Claude, Coo, Cursor si lo usas). Los IDs de Claude y Cursor y el appId de la oficina compartidos por tu empresa van en `config.local.json` (`ids-compartidos.json` solo trae marcadores). El de Coo NO viene: Coo es tu propia rutina de Grok (paso 11 y `GROK-PROPIO.md`) y su bot de Slack es el tuyo, así que si usas Grok pon en `slack.ias.coo` el ID de miembro del bot de TU Coo (perfil del bot en Slack → ⋮ → «Copiar ID de miembro»; sin comprobar si ese menú sale igual en el bot que use Grok). Si no usas Coo, déjalo vacío: la oficina funciona igual (Claude y Cursor van solos) y `salud.js` avisa si falta algo. Además pon el tuyo y el del canal. Estos IDs van SOLO en `config.local.json` (persona.slackId, slack.ias.claude/coo/cursor, oficina.appId; paso 8), no en `canal-slack.env`: si estuvieran en los dos sitios, manda `config.local.json`.
   - Ojo: el **Client ID** que sale en «App credentials» de la app NO es el ID del bot. El ID de miembro del bot se ve en Slack: abre el perfil del bot → ⋮ → «Copiar ID de miembro» (empieza por `U` o `B`). Ese valor va en `config.local.json`, en `slack.ias.claude` / `slack.ias.coo` / `slack.ias.cursor` (el de la app que envía lo que sale de la oficina, en `oficina.appId`).
   - Opcional, para enviar con tu nombre desde la oficina: token de usuario (`xoxp-…`) en `oficina-slack.env`.
7. **Secretos**: crea `%USERPROFILE%\.config\canal-slack.env` siguiendo `.env.example` (y los otros ficheros si los usas).
   Deja todas las líneas aunque no uses esa pieza (Cursor, Coo/Grok, Jira, Bitbucket), con el valor vacío: `salud.js` y el instalador miran los nombres.
   `CLAUDE_CODE_OAUTH_TOKEN`: en Git Bash, `"$APPDATA/Claude/claude-code/"*/*/claude.exe setup-token`.
8. **Identidad**: copia `config.ejemplo.json` a `config.local.json` y rellénalo (tu nombre, IDs de Slack, tu rama del canal;
   y, si quieres, tus reglas de proyectos, tu equipo, tus coordinadores y Codex: ver `README.md`).
   Opcional: `"vault": "<carpeta de tu vault de Obsidian>"` (ruta de tu equipo): tu Claude la lee con `--add-dir` (solo Claude, no Grok ni Codex); se rechazan las carpetas privadas de `~/.claude`. `node herramientas/salud.js` dice si está bien.
   Comprueba: `node herramientas/config.js` (dice qué sigue con el valor de ejemplo). No lleva secretos y no se sube (`.gitignore`).
9. **Instalador** (PowerShell, en la carpeta del repo): `.\instalar.ps1 -Equipo portatil`
   Revisa antes lo que hace (crea tres tareas programadas: escucha, oficina y vigía). Dice lo que falta.
10. **Comprueba**:
    - `node herramientas/salud.js` (solo lee; dice qué falta y qué hacer).
    - `node oficina/tests/todo.js` (≈ 5 min; Slack, Bitbucket y Jira falsos; nada sale del equipo).
    - http://127.0.0.1:4317 responde. Escribe en tu canal «@Claude hola»: debe contestarte en el hilo.
11. **Coo** (opcional): es una rutina de Grok que se despierta por webhook (`GROK_WEBHOOK_URL`, `GROK_WEBHOOK_KEY`). Su
    instrucción genérica está en `prompts/COO.md`. Sin Coo, Claude y Cursor funcionan igual. Paso a paso para montar el tuyo
    y probarlo (`herramientas/probar-coo.sh`): `GROK-PROPIO.md`.

## Si la oficina se cae

- **¿Está viva?** Abre http://127.0.0.1:4317 (debe pintar la página) y http://127.0.0.1:4317/api/estado (debe devolver JSON con los hilos). Si no responde, está caída.
- **Logs**: carpeta `%USERPROFILE%\.canal-logs`. La escucha de Slack escribe en `escucha-slack.log` y el vigía en `vigia-canal.log` (una línea solo cuando hace algo). La oficina avisa en su propia página si la escucha se ha parado.
- **Relanzar**: la oficina y la escucha son tareas programadas que arrancan al iniciar sesión, y «Canal IAs - vigila oficina» las revisa cada 5 minutos y relanza la que no conteste (con tope de intentos en 24 h; si lo agota, lo dice en el log). A mano, en PowerShell: `Start-ScheduledTask 'Canal IAs - oficina'` (y `'Canal IAs - escucha Slack'` para la escucha). Si falta alguna tarea, repite `.\instalar.ps1 -Equipo <tu-equipo>` en la carpeta del repo.
- **Diagnóstico**: `node herramientas/salud.js` (solo lee; dice qué falta).

## Dos equipos (casa y portátil)

Solo atiende Slack el equipo con el **turno**. Instala en los dos (mismo `origin` tuyo, distinto `-Equipo`) y cambia con
doble clic en «Atender desde aqui.cmd». Con un solo equipo no hace falta nada de esto.

## Qué no hacer

- No subas `config.local.json`, `*.env`, `estado-*.json` ni nada de `~/.oficina` o `~/.canal-logs`.
- No uses tokens, canal ni rama de otra persona. No escribas a personas desde un bot.
- No despliegues ni valides en Salesforce desde aquí: eso sigue las normas de tu empresa.

Cómo funciona por dentro: `COMO-FUNCIONA.md`. Cómo proponer mejoras: `CONTRIBUIR.md`.
