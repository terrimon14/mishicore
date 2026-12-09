# Formulario de contacto: SMTP (Hostinger) + Cloudflare Turnstile

El formulario de la sección Contacto envía de verdad: el navegador manda los datos y un token de
Cloudflare Turnstile a `POST /api/contact`; el servidor de Next.js (Node.js) comprueba el token
con Cloudflare (Siteverify) y entrega el mensaje por SMTP al buzón `contacto@mishicore.com` con
Nodemailer. Las credenciales SMTP y la clave secreta de Turnstile nunca llegan al navegador.

**«Mensaje enviado» solo aparece cuando el servidor SMTP ha aceptado el correo.** Ningún filtro
anti-bots devuelve un éxito falso.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/contact/schema.ts` | Reglas de cada campo (Zod), caracteres admitidos por campo (`CHARS`) y conteo de caracteres/palabras: una sola fuente para navegador y servidor. |
| `src/lib/contact/input.ts` | Filtro en vivo de cada edición (teclado, pegado, autocompletado, teclado móvil) y posición del cursor. |
| `src/app/api/contact/route.ts` | Endpoint: origen, tamaño, honeypot, límites, validación, Turnstile, duplicados, cuotas y envío. |
| `src/lib/contact/guard.ts` | Límites en memoria acotada: por visitante, por remitente, globales, concurrencia, duplicados e IP de confianza. |
| `src/lib/contact/turnstile.ts` | Verificación del token con Siteverify (servidor). |
| `src/lib/contact/turnstile-keys.ts` | Acción esperada y detección de las claves de prueba (compartido). |
| `src/lib/contact/mail.ts` | Configuración SMTP, plantilla Obsidian Amber, tiempos de espera y clasificación de errores. |
| `src/components/ContactForm.tsx` | Formulario: validación en vivo, contador, estados, alternativa por WhatsApp. |
| `src/components/TurnstileWidget.tsx` | Widget de Turnstile: carga diferida, tema, reinicio del token. |
| `messages/es.json`, `messages/en.json` | Textos (`Contact.form`). |

## Variables de entorno

| Variable | Valor en producción | Notas |
|---|---|---|
| `SITE_URL` | `https://mishicore.com` | Obligatoria: Turnstile solo acepta tokens emitidos en este dominio. Se fija al compilar. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | `contacto@mishicore.com` | Se muestra en Contacto. Se fija al compilar. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | `59172899791` | Alternativa que se ofrece cuando el formulario no puede enviar. Se fija al compilar. |
| `SMTP_HOST` | `smtp.hostinger.com` | Solo servidor. |
| `SMTP_PORT` | `465` | 465 = TLS directo. Con 587 usa `SMTP_SECURE=false` (se exige STARTTLS). |
| `SMTP_SECURE` | `true` | |
| `SMTP_USER` | `contacto@mishicore.com` | Buzón autenticado: es el remitente (From). |
| `SMTP_PASSWORD` | *(la del buzón)* | **Secreta.** Solo en Hostinger y en `.env.local`. |
| `CONTACT_TO_EMAIL` | `contacto@mishicore.com` | Destinatario. Vacío: se usa `SMTP_USER`. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | *(clave del sitio de Cloudflare)* | Pública. Se fija al compilar: tras cambiarla, redespliega. |
| `TURNSTILE_SECRET_KEY` | *(clave secreta de Cloudflare)* | **Secreta.** Solo servidor. |
| `TURNSTILE_HOSTNAMES` | vacío (o `www.mishicore.com`) | Dominios extra desde los que se acepta el widget. |
| `TRUST_PROXY` | vacío hasta comprobarlo | Ver «IP del visitante». |
| `CONTACT_DEBUG_PROXY` | vacío | `true` solo durante la comprobación del proxy. |

Si falta cualquier variable SMTP o de Turnstile, o si en producción se ponen las claves de prueba
de Cloudflare, o si `SITE_URL` está vacío, el formulario **no envía**: responde 503 y el visitante
ve que el servicio no está disponible junto con los enlaces de WhatsApp y correo. Cada problema de
configuración se registra **una sola vez** por arranque (`[contact] …`).

`TURNSTILE_VERIFY_URL` existe solo para las pruebas automáticas (un servidor simulado en el propio
equipo) y se ignora si no apunta a `127.0.0.1` o `localhost`.

## Cloudflare Turnstile: crear y configurar el widget

1. Entra en https://dash.cloudflare.com (una cuenta gratuita basta; no hace falta que el dominio
   use los DNS de Cloudflare).
2. Menú **Turnstile › Add widget**.
3. **Widget name:** `MishiCore contacto`. **Hostnames:** `mishicore.com` (y `www.mishicore.com`
   si la web también responde ahí; entonces añade ese nombre en `TURNSTILE_HOSTNAMES`).
4. **Widget mode:** **Managed**. Pre-clearance: no.
5. Crea el widget y copia la **Site Key** (pública) y la **Secret Key** (secreta).
6. Guarda la Secret Key solo en el panel de Hostinger (y en tu `.env.local` si quieres probar en
   local con claves reales). Nunca en GitHub, ni en un chat, ni en `.env.example`.

**Desarrollo y pruebas:** usa las claves oficiales de prueba de Cloudflare (ya están en
`.env.local`): `1x00000000000000000000AA` (sitio, siempre aprueba) y
`1x0000000000000000000000000000000AA` (secreta, siempre aprueba). Con estas claves el servidor no
comprueba dominio ni acción, porque Cloudflare responde con valores de relleno. En un build de
producción se rechazan siempre.

### Qué comprueba el servidor

- El token existe, tiene forma válida y no se ha presentado antes (un token es de un solo uso).
- Siteverify responde `success: true` en menos de 6 s. Errores de red, tiempo agotado o errores de
  Cloudflare → **se rechaza el envío** (503, «no pudimos comprobar la verificación»).
- `hostname` es el de `SITE_URL` (o de `TURNSTILE_HOSTNAMES`).
- `action` es `contact`.
- El token tiene menos de 5 minutos (`challenge_ts`); los vencidos o reutilizados
  (`timeout-or-duplicate`) se rechazan.
- `remoteip` solo se envía a Cloudflare si la IP viene de una cabecera de confianza (`TRUST_PROXY`).

En el navegador, el script de Cloudflare se descarga solo cuando el formulario se acerca a la
pantalla. El hueco del widget (65 px) está reservado desde el principio para que nada salte, su
tema sigue el esquema de color del formulario y se reinicia tras cada intento que consume el token.

## IP del visitante (proxy de Hostinger)

Cualquier cabecera la puede inventar quien envía la petición. Solo es fiable la que escribe o
sobrescribe el propio proxy de Hostinger, y eso **no se puede saber sin desplegar**. Por eso,
por defecto (`TRUST_PROXY` vacío) no se confía en ninguna:

- La primera IP de `X-Forwarded-For` (o `X-Real-IP`) se usa solo como límite orientativo por
  visitante (5 intentos cada 10 min). Quien la cambie obtiene un contador nuevo: **no es una
  garantía de seguridad**. La protección real es Turnstile más los topes globales.
- No se envía `remoteip` a Cloudflare.

Cómo comprobarlo en Hostinger (cuando autorices el despliegue):

1. Añade `CONTACT_DEBUG_PROXY=true` y reinicia la app.
2. Envía el formulario una vez desde tu navegador, y otra con una cabecera falsa:
   `curl -X POST https://mishicore.com/api/contact -H "content-type: application/json" -H "x-forwarded-for: 1.2.3.4" -d "{}"`.
3. Mira el registro: `[contact] proxy headers: {...}` (IPs enmascaradas).
   - Si en la petición falsa `x-forwarded-for` es `["1.2.x.x", "<tu IP>"]`: el proxy **añade**
     al final → `TRUST_PROXY=x-forwarded-for:1`.
   - Si `x-real-ip` muestra tu IP real aunque mandes otra: → `TRUST_PROXY=x-real-ip`.
   - Si `x-forwarded-for` es solo `["1.2.x.x"]`, el proxy no reescribe nada: deja `TRUST_PROXY` vacío.
4. Quita `CONTACT_DEBUG_PROXY` y reinicia.

## Límites y cuotas (memoria del proceso)

| Límite | Valor | Respuesta |
|---|---|---|
| Intentos por visitante (IP) | 5 cada 10 min | 429 + `Retry-After` |
| Correos aceptados por remitente (email) | 3 por hora | 429 + `Retry-After` |
| Verificaciones Siteverify (todo el sitio) | 300 por hora | 429 + `Retry-After` |
| Entregas a SMTP, con éxito o no (todo el sitio) | 90 por hora | 429 + `Retry-After` |
| Correos aceptados por SMTP (todo el sitio) | 60 por hora (los envíos en curso cuentan como reservados) | 429 + `Retry-After` |
| Verificaciones + envíos simultáneos | 4 | 503 `busy` + `Retry-After: 15` |
| Duplicado (mismo correo + mismo mensaje) | 30 min tras un envío aceptado | 409 |

- Nada consume la cuota de correos antes de que Turnstile haya aprobado.
- Un fallo SMTP no gasta la cuota de correos **aceptados**, pero sí la de **entregas** (90/h), así
  que los reintentos tampoco son ilimitados.
- Cada almacén tiene un máximo de 5.000 entradas y cada petición hace un trabajo constante (no se
  recorren todos los registros). Si se llena, se olvida la entrada más antigua: un ataque puede
  hacer que se «olvide» un contador por visitante, pero **nunca bloquea a todos los visitantes
  nuevos**. Los topes globales no dependen de esos almacenes y siempre se cumplen.

**Riesgo residual:** quien resuelva Turnstile muchas veces (por ejemplo, con personas pagadas o
servicios de resolución) puede agotar los 60 correos por hora y dejar el formulario en 429 hasta
una hora. El buzón nunca recibe más de 60 por hora y WhatsApp sigue disponible. Los contadores se
reinician si la app se reinicia y no se comparten entre varias instancias; para eso haría falta un
almacén compartido (Redis o base de datos), fuera del alcance actual.

## Duplicados y envíos inciertos

- Antes de enviar se bloquea la huella (correo + mensaje). Dos peticiones idénticas a la vez: la
  segunda recibe 409 «se está enviando».
- Tras un envío aceptado, la misma huella se rechaza 30 minutos (409 «ya recibimos este mensaje»).
- **No hay reintentos automáticos.**
- **Caso incierto:** si la conexión SMTP se corta o queda en silencio después de empezar (sin
  respuesta final), el servidor pudo haber aceptado el correo. Esa huella queda retenida 30 minutos
  (409 «se está enviando o ya pudo llegar») para no duplicarlo, y el visitante ve que es posible
  que se haya enviado y que antes de repetir espere o use WhatsApp.
- Si SMTP rechaza con un código (por ejemplo, 535 o 550) o la conexión/TLS/login nunca llegan a
  completarse, el correo seguro que **no** salió: se libera y el visitante puede reintentar.

## SMTP: seguridad y tiempos

- TLS 1.2 como mínimo, certificado verificado siempre (`rejectUnauthorized: true`) contra `SMTP_HOST`.
- Tiempos: DNS 5 s, conexión 8 s, saludo 8 s, silencio del socket 15 s, y un plazo total de 20 s
  para responder al visitante. Si el plazo vence, el envío sigue en segundo plano hasta terminar
  (no se cancela a ciegas) y su huella queda bloqueada mientras tanto.
- El navegador deja de esperar a los 35 s y lo trata como «puede que se haya enviado».
- El registro guarda solo el tipo y código del error (`EAUTH 535`, `ETIMEDOUT SOCKET_TIMEOUT`),
  nunca la contraseña, el correo del cliente ni su mensaje.

## Validaciones

| Campo | Reglas |
|---|---|
| Nombre | 2–60 caracteres. Letras de cualquier idioma con tildes y marcas, unidas por espacio, `'`, `’`, `-`, `·` o el punto de una inicial (`J. R. Martínez`). Sin números, emojis ni símbolos. |
| Correo | Máximo 254. Formato de Zod (letras y números ASCII, `. _ ' + -`, una sola `@`, dominio con punto) y etiquetas de dominio de 1–63 caracteres que no empiezan ni terminan en guion. Se rechaza cualquier salto de línea (inyección de cabeceras). |
| Empresa | Opcional, máximo 80. Letras, números, espacio y `. , - ' ’ & ( )`, con al menos una letra o número (`MishiCore S.R.L.`, `Empresa 360`, `García & Asociados`). |
| Tipo | Uno de los servicios de la web u «Otro». |
| Mensaje | 10–1500 caracteres y máximo 200 palabras. Letras, números, puntuación, monedas, signos matemáticos, `^ ` ° © ® ™ № ✓`, saltos de línea. Sin etiquetas HTML ni emojis. Al menos 3 letras (no solo números, símbolos o espacios). Sin repeticiones abusivas: un mismo carácter 6+ veces seguidas (`!!!!!!`, `aaaaaa`; los dígitos no cuentan, `1000000` vale), un trozo de 2–4 letras 6+ veces (`jajajajajaja`) o una palabra 5+ veces seguidas. |

- Todo se normaliza a Unicode NFC; los caracteres se cuentan como puntos de código, igual en el
  contador del navegador y en el servidor.
- Se rechazan caracteres de control e invisibles: anchura cero, marcas y aislamientos de
  dirección (U+202A–202E, U+2066–2069), BOM, guion blando. En el código están escritos como escapes.
- Nada se corta al pegar: si un campo supera su límite, se avisa en el acto y no se envía.

### Restricción en vivo (navegador)

- Cada edición pasa por `filterInput` (`src/lib/contact/input.ts`): al escribir, pegar, con
  teclados móviles y con el autocompletado. Nombre, empresa y mensaje **quitan** los caracteres
  que su campo no admite (los mismos conjuntos que comprueba el servidor) y avisan bajo el campo.
- El correo **nunca se reescribe**: quitar un carácter de una dirección pegada podría dejar otra
  dirección válida. Solo se quitan los espacios de alrededor; cualquier otra cosa no admitida
  rechaza la edición entera y se conserva lo que había, con aviso.
- El cursor queda justo detrás de lo escrito. Durante una composición IME (tildes con tecla
  muerta, chino, japonés…) no se filtra nada; se filtra al terminar la composición.
- Errores: los que más texto no puede arreglar (etiquetas HTML, repeticiones, pasarse del
  límite, una segunda `@`) salen al instante; el resto, al salir del campo, para no marcar como
  error algo que se está escribiendo (`Ana-` camino de `Ana-María`, `usuario@`).
- El botón de envío se desactiva mientras algún campo muestra un error.
- El servidor repite todas las comprobaciones: el filtro del navegador es comodidad, no seguridad.
- El HTML se escapa antes de la plantilla del correo; el visitante va solo en Reply-To.

## Honeypot

Un campo oculto e `inert` (no recibe foco ni autorrelleno). Si llega relleno, la respuesta es un
error visible (400), nunca un éxito falso, y el formulario conserva lo escrito. El tiempo mínimo
de rellenado se eliminó: era un dato del propio navegador y no protegía nada.

## Configurar Hostinger (cuando lo autorices)

1. **Correo:** crea el buzón `contacto@mishicore.com` y activa SPF, DKIM y DMARC del dominio.
2. **Cloudflare:** crea el widget (sección anterior) y copia las dos claves.
3. **Sitio Node.js › Variables de entorno:** añade `SITE_URL`, `NEXT_PUBLIC_*`, `SMTP_*`,
   `CONTACT_TO_EMAIL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY` con los valores
   reales. Deja `TRUST_PROXY` vacío de momento.
4. **Versión de Node:** 20.9 o superior (recomendado 22 LTS). Comando de build `npm run build`
   (usa Webpack), arranque `npm start`.
5. **Redespliega** (las `NEXT_PUBLIC_*` se fijan al compilar).
6. Haz la prueba real (abajo) y la comprobación del proxy («IP del visitante»).

## Primera prueba real

1. Abre https://mishicore.com/es#contacto. Debe cargarse la verificación de Cloudflare.
2. Rellena el formulario con tu correo personal y envía.
3. Debe aparecer «Mensaje enviado.» y llegar el correo a `contacto@mishicore.com`.
4. Pulsa «Responder»: el destinatario debe ser tu correo personal (Reply-To).
5. Repite el mismo mensaje: debe decir que ya lo recibimos (409).

En el registro de la app: `[contact] SMTP send failed: … EAUTH` = usuario o contraseña SMTP;
`ETIMEDOUT` o `ESOCKET` = puerto, servidor o salida SMTP bloqueada; `Turnstile Siteverify …` =
claves o conexión con Cloudflare.

## Pruebas automáticas

`node tests/contact/run.mjs` compila la app con una clave de prueba y la arranca con servidores
simulados de Turnstile y SMTP en `127.0.0.1`; no envía correos reales. `node tests/contact/input.mjs`
prueba el filtro en vivo (escritura, pegado, autocompletado, IME, cursor) con el código real del
proyecto. Ver `tests/contact/README.md`.
