# Formulario de contacto: envío por SMTP (Hostinger)

El formulario de la sección Contacto envía de verdad: el navegador manda los datos a
`POST /api/contact` y el servidor de Next.js (Node.js) los entrega por SMTP al buzón
`contacto@mishicore.com` con Nodemailer. Las credenciales nunca llegan al navegador.

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/lib/contact/schema.ts` | Reglas de cada campo (Zod), compartidas por el navegador y el servidor. |
| `src/app/api/contact/route.ts` | Endpoint: origen, tamaño, honeypot, límites, validación y envío. |
| `src/lib/contact/guard.ts` | Límite por IP, tope global por hora y detección de duplicados (en memoria). |
| `src/lib/contact/mail.ts` | Configuración SMTP, plantilla Obsidian Amber (HTML + texto) y envío. |
| `src/components/ContactForm.tsx` | Formulario: validación en vivo, contador, estados de envío y confirmación. |
| `messages/es.json`, `messages/en.json` | Textos de errores, contador y estados (`Contact.form`). |

## Variables de entorno

| Variable | Valor | Notas |
|---|---|---|
| `NEXT_PUBLIC_CONTACT_EMAIL` | `contacto@mishicore.com` | Se muestra en Contacto. Se fija al compilar: tras cambiarla, redespliega. |
| `SMTP_HOST` | `smtp.hostinger.com` | Solo servidor. |
| `SMTP_PORT` | `465` | 465 = SSL directo. Con 587 usa `SMTP_SECURE=false` (se exige STARTTLS). |
| `SMTP_SECURE` | `true` | |
| `SMTP_USER` | `contacto@mishicore.com` | Buzón autenticado: es el remitente (From). |
| `SMTP_PASSWORD` | *(la del buzón)* | Solo en Hostinger y en `.env.local`. Nunca en el repositorio. |
| `CONTACT_TO_EMAIL` | `contacto@mishicore.com` | Destinatario. Vacío: se usa `SMTP_USER`. |

Las variables `SMTP_*` y `CONTACT_TO_EMAIL` se leen en cada envío: cambiarlas en Hostinger solo
requiere reiniciar la app. Si falta `SMTP_HOST`, `SMTP_USER` o `SMTP_PASSWORD`, el formulario
**no simula** el envío: responde 503 y el visitante ve «El envío por correo todavía no está activo».

## El correo que llega

- **De:** `Web MishiCore <contacto@mishicore.com>` (el buzón autenticado; no se suplanta al cliente).
- **Responder a:** el nombre y correo del cliente. Al pulsar «Responder» se le escribe directamente.
- **Asunto:** `Nueva consulta: <tipo de proyecto> · <nombre>`.
- **Contenido:** nombre, correo, empresa, tipo de proyecto, fecha (hora de Bolivia), idioma de la
  web y el mensaje, en una plantilla oscura con acentos ámbar y su versión en texto plano.

## Seguridad

- **Validación en el servidor** con Zod, siempre, aunque el navegador ya haya validado.
- **Escape HTML** de todos los valores antes de la plantilla; el mensaje se escapa y solo después
  sus saltos de línea pasan a `<br>`.
- **Inyección de cabeceras:** el correo rechaza saltos de línea y caracteres de control; Nodemailer
  codifica las cabeceras; el cliente va solo en Reply-To.
- **Tamaño:** cuerpo máximo de 16 KB, leído por partes (no se carga más de eso en memoria).
- **Origen:** se rechazan peticiones de otros sitios (`Origin` / `Sec-Fetch-Site`) y tipos que no sean JSON.
- **Honeypot** (campo oculto) y **tiempo mínimo** de 3 s para rellenar: a los bots se les responde
  éxito sin enviar nada, así no aprenden a esquivarlo.
- **Límite por IP:** 5 intentos cada 10 minutos (429).
- **Tope global:** 60 correos enviados por hora, para que una avalancha no llene el buzón.
  Solo cuentan los mensajes válidos, así la basura no bloquea a visitantes reales.
- **Duplicados:** el mismo correo + el mismo mensaje en 30 minutos no se reenvía (409). En el
  navegador, el botón se bloquea mientras hay un envío en curso.
- **Errores:** el visitante ve mensajes genéricos; el registro del servidor guarda solo el tipo y
  código del error SMTP. Nunca la contraseña, el correo del cliente ni su mensaje. Las IP solo se
  guardan como hash y en memoria.

## Limitaciones conocidas

- **Límites en memoria.** Valen para un solo proceso `next start` (lo normal en Hostinger Node.js).
  Se reinician al reiniciar la app y no se comparten entre varias instancias. Para varias
  instancias haría falta un almacén compartido (Redis o base de datos).
- **IP del cliente.** Se toma de `X-Forwarded-For` (el proxy de Hostinger). Quien llame
  directamente al endpoint puede falsearla y saltarse el límite por IP; el tope global por hora
  sigue protegiendo el buzón.
- **Sin CAPTCHA.** No se ha añadido por decisión del proyecto. Si llega spam a pesar del honeypot,
  el siguiente paso sería un CAPTCHA sin coste (por ejemplo, Cloudflare Turnstile).
- **Entregabilidad.** Para que los correos no acaben en spam, el dominio debe tener SPF, DKIM y
  DMARC configurados en Hostinger (Correos › Autenticación / DNS).

## Primera prueba real

1. En Hostinger, crea el buzón `contacto@mishicore.com` y anota su contraseña.
2. En el sitio Node.js › Variables de entorno, añade las variables de la tabla (con la contraseña real).
3. Redespliega (o reinicia la app si solo cambiaste variables `SMTP_*`).
4. Abre https://mishicore.com/es#contacto, rellena el formulario con tu correo personal y envía.
5. Debe aparecer «Mensaje enviado.» y llegar el correo a `contacto@mishicore.com` (webmail de Hostinger).
6. Pulsa «Responder»: el destinatario debe ser tu correo personal (Reply-To).

Si aparece «No pudimos enviar tu mensaje», revisa el registro de la app en Hostinger: la línea
`[contact] SMTP send failed: … EAUTH` indica contraseña o usuario incorrectos; `ESOCKET` o
`ETIMEDOUT`, puerto o servidor incorrectos.

## Prueba en local

Pon la contraseña del buzón en `web/.env.local` (`SMTP_PASSWORD=…`), reinicia `npm run dev` y
envía desde http://localhost:3000/es#contacto. `.env.local` está ignorado por git.
