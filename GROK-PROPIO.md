# Tu propio Coo (Grok)

Coo es el coordinador de las IAs: una rutina de Grok que la oficina despierta por webhook (`herramientas/avisar-coo.sh`).
Cada persona monta **el suyo**, en su cuenta. Es opcional: sin Coo la oficina funciona igual (paso 6).
Lo marcado «(sin comprobar)» depende de menús de Grok o Slack que no se han verificado desde este repo.

1. **Cuenta de Grok** con rutinas (o agentes) que se puedan disparar por webhook. Qué plan lo incluye y cómo se llaman
   los menús: (sin comprobar). Si tu plan no lo permite, salta al paso 6.
2. **Crea la rutina** y pega como instrucción el bloque de `prompts/COO.md`. Cambia lo que va entre `<…>`:
   - `<NOMBRE>`: tu nombre (o como quieras que te llame Coo).
   - `<canal/USUARIO/claude-cursor>`: tu rama del canal git (la de `config.local.json`, SETUP.md paso 4a).
   - El resto de `<…>` (`<pregunta exacta>`, `<qué>`, `<persona>`) son huecos de las etiquetas: déjalos tal cual.
   Cómo da Grok a la rutina acceso al canal git: (sin comprobar).
3. **Activa el disparo por webhook** de esa rutina (sin comprobar dónde está la opción) y copia su URL y su clave en
   `~/.config/canal-slack.env`:
   ```
   GROK_WEBHOOK_URL=<la URL del webhook>
   GROK_WEBHOOK_KEY=<la clave>
   ```
   `COO_WEBHOOK_URL/KEY` siguen valiendo como alias, pero manda `GROK_*`. **No pegues la URL ni la clave en ningún chat**
   (ni en Slack ni a una IA): quien las tenga puede despertar a tu Coo.
4. **Slack**: Coo contesta en tu canal como bot. Usa una app/bot de Slack **tuyo** para tu Coo (no el de otra persona: se
   mezclan hilos y claves) e invítalo a tu canal. Cómo se conecta la rutina de Grok con Slack (conector de Grok o token del
   bot): (sin comprobar). Pon el ID de miembro de ese bot en `config.local.json` → `slack.ias.coo` (cómo copiarlo: SETUP.md,
   paso 6).
5. **Comprueba**:
   - `node herramientas/salud.js`: avisa si hay webhook sin ID de Coo, ID sin webhook o el ID de un bot compartido.
   - `bash herramientas/probar-coo.sh`: dispara el webhook con un mensaje de prueba (sin Slack) y dice el código HTTP:
     2xx bien, 401/403 la clave, 404 la URL. Nunca enseña la URL ni la clave. `--seco` solo mira que estén puestas.
   - Abre un tema de prueba en tu canal dirigido a Coo: debe contestar en el hilo.
6. **Si no lo montas** (o se rompe): la oficina funciona igual; Claude y Cursor van solos y lo de Coo lo hace Claude.
   Para apagarlo sin borrar claves, crea el fichero vacío `herramientas/grok-apagado` (no se sube a git); bórralo para
   volver a encenderlo.
