# Web oficial — Redes sociales y contacto directo

## Dónde se configuran los datos oficiales
1. Copia `web/.env.example` como **`web/.env.local`**.
2. Rellena solo los datos reales:

| Variable | Qué es | Formato |
|---|---|---|
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp empresarial | prefijo de país + número, solo dígitos (p. ej. 34XXXXXXXXX) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Correo empresarial | nombre@dominio |
| `NEXT_PUBLIC_SOCIAL_FACEBOOK` | Facebook | URL https completa |
| `NEXT_PUBLIC_SOCIAL_INSTAGRAM` | Instagram | URL https completa |
| `NEXT_PUBLIC_SOCIAL_TIKTOK` | TikTok | URL https completa |
| `NEXT_PUBLIC_SOCIAL_LINKEDIN` | LinkedIn | URL https completa |
| `NEXT_PUBLIC_SOCIAL_GITHUB` | GitHub | URL https completa |
| `NEXT_PUBLIC_SOCIAL_YOUTUBE` | YouTube | URL https completa |

3. Reinicia `npm run dev` o vuelve a ejecutar `npm run build`. Next.js incrusta estos valores al compilar.

En el hosting (Vercel u otro) crea las mismas variables en su panel. `.env.local` no se sube al repositorio.

La lógica que lee y valida los valores está en `web/src/content/contact.ts`. Los textos (mensaje predefinido de WhatsApp, descripción de cada red, avisos) están en `web/messages/es.json` y `web/messages/en.json`, en los bloques `WhatsApp` y `Channels`: cada idioma tiene el suyo. Ver `docs/web-i18n.md`.

## Comportamiento según el entorno
- **Desarrollo:** lo que falta se ve con la etiqueta «Pendiente de configurar», en gris o con borde discontinuo y sin enlace.
- **Producción:** lo que falta no se pinta. Si no hay ninguna red, la sección «Conecta con MishiCore» no aparece. Sin número de WhatsApp no hay botón flotante ni botón en Contacto, y sin correo no aparece la línea de correo.
- **Validación:** solo se aceptan URLs `https://`, correos con formato válido y números de 8 a 15 dígitos.

## Piezas
- **«Conecta con MishiCore»** (`SocialHub` en `components/Channels.tsx`): es una sección propia entre Contacto y el pie, con un bento de seis redes.
  - **Contenido de cada tarjeta:** icono oficial, nombre, descripción, dirección corta del perfil y flecha.
  - **Hover y foco:** el icono toma el color de la plataforma con un brillo suave, un arco ámbar recorre el borde (solo mientras dura el hover o el foco), la marca de fondo se desplaza y la flecha se mueve.
  - **Entrada:** escalonada al llegar a pantalla.
- **WhatsApp flotante** (`components/WhatsAppFloat.tsx`): está en todas las secciones, abajo a la derecha, en verde WhatsApp.
  - **Entrada:** una sola vez, con un anillo único.
  - **Invitación:** la primera visita muestra «¿Tienes un proyecto en mente? Hablemos.» durante 6 s y no vuelve a salir (se recuerda en `localStorage`).
  - **Tooltip:** «Hablemos de tu proyecto», con el cursor o el foco de teclado.
  - **Retirada:** se aparta si hay un diálogo abierto o mientras se escribe en el formulario en un móvil.
- **Contacto:** debajo del formulario hay un separador «o, si lo prefieres» y el botón «Contactar por WhatsApp», con su propio mensaje predefinido. El formulario se mantiene igual.
- **Pie:** fila de iconos oficiales que toman el color de cada red al pasar el cursor. La parte tipográfica del pie no cambia.

## Comprobado
- `tsc`, `lint` y `build` pasan.
- **Tamaños:** 1440, 820 y 390 sin desbordes ni errores de consola.
- **Build con valores de prueba:** enlaces y mensajes codificados correctamente.
- **Build sin valores:** no aparece nada.
- **Rendimiento:** 0 fotogramas de más de 20 ms; JS de 193 a 195 KB.
