# MishiCore — web oficial

Web corporativa de MishiCore en español (`/es`) e inglés (`/en`).

**Stack:**
- Next.js 16 (App Router, Cache Components);
- React 19, TypeScript y Tailwind 4;
- next-intl;
- GSAP.

## Requisitos
- Node.js **20.9 o superior** (probado con 20.20 y 24).
- npm.

## Trabajar en local
```bash
npm install
cp .env.example .env.local   # rellena solo los datos reales
npm run dev                  # http://localhost:3000
```

Antes de publicar:
```bash
npx tsc --noEmit
npm run lint
npm run build                # compila con Webpack (next build --webpack)
npm start                    # sirve la build en http://localhost:3000
```

## Variables de entorno
Todas están documentadas en `.env.example`. **Los valores reales no se suben al repositorio**: van en `.env.local` en tu equipo o en el panel del hosting. Las secretas son `SMTP_PASSWORD` y `TURNSTILE_SECRET_KEY`.

| Variable | Para qué |
|---|---|
| `SITE_URL` | Dominio público (`https://mishicore.com`). Se usa en canonical, hreflang, Open Graph y `sitemap.xml`. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp empresarial: prefijo de país y número, solo dígitos (`59172899791`). El mensaje de cada idioma está en `messages/`. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Correo de contacto (`contacto@mishicore.com`). |
| `NEXT_PUBLIC_SOCIAL_*` | URL `https://` de cada red: Facebook, Instagram, TikTok, LinkedIn, GitHub y YouTube. Una red vacía se oculta sola. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `CONTACT_TO_EMAIL` | Envío del formulario de contacto por SMTP de Hostinger. Solo servidor. Guía: [`docs/web-contacto-smtp.md`](docs/web-contacto-smtp.md). |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES` | Protección anti-bots Cloudflare Turnstile. La clave secreta es solo de servidor. Sin claves reales el formulario no envía. |
| `TRUST_PROXY`, `CONTACT_DEBUG_PROXY` | Qué cabecera del proxy de Hostinger identifica la IP del visitante (vacío: ninguna). Ver la guía del formulario. |

> Next.js incrusta las variables `NEXT_PUBLIC_*` y `SITE_URL` **al compilar**: si cambias una en el hosting, vuelve a desplegar. Las `SMTP_*`, `TURNSTILE_SECRET_KEY` y `TRUST_PROXY` se leen en cada envío: basta con reiniciar la app.

En producción, un canal sin valor no se muestra (ni botón de WhatsApp, ni red, ni correo).

## Despliegue en Hostinger (Node.js Web Apps)
Hace falta un plan con aplicaciones Node.js (Business o Cloud).

1. **En hPanel:** crea una aplicación Node.js e **importa desde GitHub** el repositorio `terrimon14/mishicore`, rama `main`. Hostinger pedirá autorizar su app de GitHub la primera vez.
2. **Configuración de compilación** (Hostinger detecta Next.js; revisa que quede así):
   - Framework: **Next.js**
   - Versión de Node: **20.x** o superior (mínimo 20.9)
   - Directorio raíz: `/` (la raíz del repositorio es la app)
   - Instalación: `npm install`
   - Compilación: `npm run build` (ya usa Webpack: `next build --webpack`)
   - Inicio: `npm start`
   - Directorio de salida: `.next`
3. **Variables de entorno:** añade las de la tabla anterior **antes** del primer despliegue. Como mínimo, `SITE_URL=https://mishicore.com`.
4. **Despliega.** Hostinger asigna el puerto con la variable `PORT`, que `next start` usa automáticamente.
5. **Dominio:** conecta tu dominio a la aplicación y activa el SSL.
6. **Comprueba:**
   - `https://tu-dominio/` redirige a `/es`;
   - `/en` carga en inglés;
   - `/sitemap.xml` muestra tus URL reales.

Con la conexión a GitHub, cada `git push` a `main` puede volver a desplegar la web, si activas el despliegue automático en Hostinger.

**Por qué no sirve un hosting compartido estático:** la web usa `src/proxy.ts`, que lleva a cada visitante a su idioma guardado y traduce la carpeta de proyectos (`/en/projects/...`). Eso necesita un servidor Node.

### Compilación: Webpack en producción, Turbopack en desarrollo
- **`npm run build` usa Webpack.** El panel de Hostinger solo acepta el nombre del script, así que el cambio está en `package.json`.
- **`npm run dev` sigue con Turbopack.**
- **La configuración es `next.config.mjs`, JavaScript puro.** Node la carga directamente. Antes era `next.config.ts`, que Next tiene que transpilar con su compilador nativo, y ese paso era el que fallaba en Hostinger («Failed to load next.config.ts»).
- **Tailwind 4 se procesa con PostCSS (`postcss.config.mjs`)** en los dos compiladores.

## Estructura
```
messages/        textos de la web: es.json y en.json (todas las palabras visibles)
public/          logo e imágenes de producto
src/app/         rutas: [locale]/ (página principal y proyectos) y sitemap.ts
src/components/  componentes (secciones, visuales, selector de idioma, contacto)
src/content/     estructura sin textos: secciones, servicios, proyectos y canales de contacto
src/i18n/        idiomas, carga de mensajes y SEO
src/proxy.ts     redirecciones de idioma
docs/            decisiones de diseño y guías (traducciones: docs/web-i18n.md)
```

## Traducciones
Cada texto tiene la misma clave en `messages/es.json` y en `messages/en.json`. La guía completa (añadir textos, servicios, proyectos o idiomas) está en [`docs/web-i18n.md`](docs/web-i18n.md).
