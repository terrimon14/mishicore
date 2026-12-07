# Web oficial — Internacionalización ES / EN

La web existe en español (`/es`) y en inglés (`/en`) con **un solo juego de componentes**: los textos están en dos archivos de mensajes y las páginas los leen según el idioma de la ruta.

## Cómo funciona
- **Librería:** `next-intl` 4.16, compatible con Next 16.5 y con Cache Components.
  - El idioma se lee del segmento raíz `app/[locale]` mediante `next/root-params`.
  - No se leen cabeceras ni cookies al renderizar, así que `/es` y `/en` se generan como páginas estáticas.
- **Rutas:**
  - `/es` y `/en`: página principal.
  - `/es/proyectos/mishistock` y `/en/projects/mishistock`: página de proyecto (una sola página, `app/[locale]/proyectos/[slug]`).
  - Una dirección sin idioma (`/`, `/proyectos/mishistock`) se redirige al idioma guardado o, si no hay ninguno, al español.
  - Una carpeta en el otro idioma (`/en/proyectos/…`, `/es/projects/…`) se redirige a la buena.
  - Todo esto vive en `src/proxy.ts`.
- **Idioma por defecto:** español. No se adivina por el navegador: manda la elección del visitante.
- **Persistencia:** al pulsar ES/EN se guarda la cookie `NEXT_LOCALE` durante un año.
- **Anclas de sección:** `#servicios`, `#contacto`, etc. son las mismas en los dos idiomas. Son identificadores técnicos, no texto visible, y así el cambio de idioma conserva la sección.

## Selector de idioma (`components/LangSwitch.tsx`)
- **Dónde está:** en la barra, justo antes de «Iniciar un proyecto», con un globo pequeño y las opciones ES / EN. El idioma activo lleva una píldora ámbar. No hay banderas.
- **En tablet y móvil** queda junto al botón de menú; en pantallas muy estrechas el globo se oculta.
- **En la página de proyecto** está junto a «Volver a proyectos».
- **Al pulsar:**
  1. se guarda la cookie;
  2. se anota la sección visible y a qué altura de ella está el lector;
  3. la píldora se desliza y la página se funde en 170 ms;
  4. carga el otro idioma, que vuelve exactamente a la misma posición antes de mostrarse y aparece con un fundido corto. No hay salto al principio ni parpadeo.
- **Sin JavaScript** son enlaces normales.
- **Accesibilidad:**
  - Cada enlace lleva `hreflang`, `lang` y su nombre completo («Español», «English»).
  - El activo lleva `aria-current`.
  - Se maneja con el teclado y su área táctil es de 40×36 px.
- **Movimiento reducido:** sin deslizamiento ni fundido.

## SEO
- `<html lang>` cambia según el idioma.
- **Cada página tiene:**
  - título y descripción propios;
  - `canonical`;
  - `hreflang` para `es`, `en` y `x-default` (español);
  - Open Graph con `og:locale` `es_ES` o `en_US`, y la alternativa.
- `sitemap.xml` incluye las cuatro direcciones, cada una con sus alternativas de idioma.
- **Dominio:** no se ha inventado ninguno. Las URL absolutas usan la variable `SITE_URL`; mientras esté vacía, `http://localhost:3000`. Cuando haya dominio, ponlo en `SITE_URL` en `web/.env.local` o en el panel del hosting.

## Rendimiento
- Las traducciones se resuelven en el servidor. A cada componente interactivo solo le llega el trozo de textos que usa.
- El navegador no descarga los archivos de mensajes ni el código de next-intl.
- No hay traducción automática ni servicios externos.
- **Medido en la build de producción:**
  - JS de 192 KB en 8 archivos, igual que antes;
  - 0 fotogramas de más de 20 ms y 0 tareas largas, en los dos idiomas.

## Cómo añadir o cambiar textos
1. **Cambiar un texto:** edita la misma clave en `web/messages/es.json` y en `web/messages/en.json`.
2. **Añadir un texto nuevo:**
   1. Crea la clave en `es.json`. Ese archivo define la forma de los mensajes, y TypeScript avisa si un componente pide una clave que no existe.
   2. Añade la misma clave en `en.json`.
   3. Úsala así:
      - en un componente de servidor: `const t = await getTranslations("Bloque"); t("clave")`;
      - para listas: `t.raw("clave")`;
      - en un componente de cliente: recibe el texto como prop desde la página (ver `Services`, `Showcase` o `ContactForm`).
3. **Añadir un servicio:**
   1. Añade su id en `serviceIds` (`src/content/site.ts`).
   2. Añade su bloque en `Services.items` de los dos archivos.
   3. Si quieres que aparezca en el formulario, añádelo también en `Contact.form.types`.
4. **Publicar un proyecto:**
   1. Añade la entrada en `src/content/projects.ts` (id, slug, estado, imágenes).
   2. Añade sus textos en `Projects.items.<id>` de los dos archivos: `name`, `category`, `summary`, `description`, `features` y, si existe, `caseStudy`.
5. **Añadir un idioma:**
   1. Añade el código en `locales` (`src/i18n/routing.ts`) y su carpeta de proyectos en `projectsSegment`.
   2. Crea `messages/<código>.json` con las mismas claves.
   3. Añade su código Open Graph en `ogLocale`.
   4. Añade su nombre en `Language.names` de todos los archivos.
6. **Comprobar:** ejecuta `npx tsc --noEmit`, `npm run lint` y `npm run build`.

## Archivos
- **Nuevos:**
  - `web/messages/es.json` y `web/messages/en.json`;
  - `src/i18n/routing.ts`, `request.ts`, `dictionary.ts`, `projects.ts`, `seo.ts` y `fill.ts`;
  - `src/proxy.ts`;
  - `src/global.d.ts`;
  - `src/components/LangSwitch.tsx`;
  - `src/app/sitemap.ts`.
- **Movidos a `src/app/[locale]/`:** `layout.tsx`, `page.tsx` y `proyectos/[slug]/page.tsx`.
- **Sin textos, solo estructura:** `src/content/site.ts`, `projects.ts` y `contact.ts`.
- **Adaptados:**
  - Navigation, Services, Technology, Architecture, Showcase y ProjectMockup;
  - ContactForm, WhatsAppFloat y Channels;
  - HeroTitle y ModularCore;
  - Icon (globo), `globals.css` y `next.config.ts` (plugin de next-intl).

## Comprobado
- `tsc`, `lint` y `build` pasan. `/es` y `/en` se prerenderizan.
- **Página inglesa:** el análisis del HTML no encuentra texto en español, salvo «Español» en el selector, que es intencionado.
- **En 1440, 820 y 390, en los dos idiomas:** sin desbordes horizontales y sin errores de consola.
- **Cambio de idioma a mitad de página** (escritorio y móvil): misma sección y misma altura (−200 px antes y después), el fundido termina, la cookie queda guardada y `/` redirige al idioma elegido.
- **Formulario en inglés:** etiquetas, opciones, errores y confirmación.
- **WhatsApp** (probado con un número ficticio en una build temporal, ya retirada): cada idioma abre su propio mensaje predefinido.
- El carrusel, la arquitectura y las animaciones siguen funcionando igual.
