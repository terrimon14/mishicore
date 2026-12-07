# Web oficial — Fase 5: Dynamic Typography & Interactive Experience

Objetivo: dar vida a la tipografía y a la interacción sin volver a pagar en rendimiento. Todo es SVG, CSS y Web Animations API. No hay WebGL, ni partículas, ni vídeo, ni librerías nuevas.

## 1. Hero
- **Título dinámico** (`components/visuals/HeroTitle.tsx`): «Ingeniería que transforma ideas en» más una palabra en ámbar que rota: software, innovación, inteligencia y soluciones.
  - **Transición:** cada letra sube dentro de una máscara (`overflow: clip`), escalonada 24 ms, y sale hacia arriba. Un subrayado ámbar se dibuja bajo cada palabra y se retira hacia la derecha.
  - **Tiempos:** 3,6 s por palabra (ciclo de 14,4 s). Es CSS puro, sin JavaScript.
  - **Sin saltos de maquetación:** las cuatro palabras comparten una celda de grid, así que la línea mide siempre lo mismo.
  - **Accesibilidad:** el `h1` es estable. Contiene una frase completa solo para lectores de pantalla («…en software, innovación, inteligencia y soluciones.»), y el rotador va con `aria-hidden`.
  - **Movimiento reducido:** solo se ve «software.», quieta.
- **Amber Flow** (`components/visuals/AmberFlow.tsx`): el fondo del hero, detrás del logo.
  - **Composición:** tres auroras (gradientes radiales que derivan despacio), una capa de seda gris con 7 líneas y una de seda ámbar con 16 líneas.
  - **Bucle sin cortes:** las ondas son periódicas (periodo de 800 unidades) y el SVG se desplaza un tercio de su ancho. Los degradados también son periódicos, así que la costura no se ve.
  - **Sin aspecto de rectángulo:** una máscara radial centrada en el logo funde los bordes.
  - **Profundidad:** parallax moderado con el cursor (`data-depth`) y un leve desplazamiento al hacer scroll (`animation-timeline: scroll()`).
  - **El logo** sigue siendo el PNG original, nítido y sin transformar.
- **Composición:** dos columnas centradas en vertical, márgenes ajustados y «Desliza» abajo en el centro. En tablet vertical y en móvil, el logo va arriba y el texto debajo.

## 2. Revelado de textos
- Los títulos de cada sección entran una sola vez, palabra a palabra con máscara, al llegar a pantalla (`data-reveal="words"`). No hay ningún título animándose de forma constante.
- El pie tiene su propio revelado tipográfico. Las listas y controles entran escalonados.
- La flecha de los servicios se desplaza al pasar el cursor. Se mantienen los botones magnéticos y los subrayados que se dibujan.

## 3. Arquitectura interactiva (sustituye a «Ingeniería por capas» circular)
`components/visuals/Architecture.tsx` es un SVG con proyección isométrica de seis plataformas separadas: Infraestructura, Datos, Backend, Automatización, IA, y Frontend y móvil.
- **Cada plataforma:** caras negras y grafito, borde ámbar, un icono propio y un LED de actividad. El icono depende de la capa: pantallas, servidores, red neuronal, cilindros de datos, bloques con flechas o contenedores.
- **Relaciones:** son seis carriles a la derecha. Las de la capa seleccionada se iluminan y llevan un pulso ámbar.
- **Hover:** la capa sube 16 px.
- **Selección:** se sincroniza con la lista de la izquierda. Atenúa las capas no relacionadas (solo la plataforma, el rótulo sigue legible) y muestra la descripción en una leyenda `aria-live`.
- **Teclado:** tabulador itinerante, flechas para moverse, y Enter o Espacio para seleccionar (`aria-pressed`).
- **Movimiento:** ensamblado escalonado al entrar en pantalla, flotación suave, y todo en pausa fuera de pantalla.
- El `TechMap` anterior está archivado en `archive/fase4/`.

## 4. Carrusel infinito de proyectos (`components/sections/Showcase.tsx`)
- **Motor:** una sola animación WAAPI (`translateX` de 0 a −ancho de un juego de tarjetas), lineal e infinita, a 34 px/s. Corre en el compositor y no usa intervalos.
- **Bucle sin saltos:** el carril lleva dos copias de las tarjetas. La copia es `aria-hidden` e `inert`.
- **Pausas:** al pasar el cursor, con el foco de teclado, al seleccionar una tarjeta, al arrastrar, con el botón de pausa, fuera de pantalla y con la pestaña oculta.
  - Al reanudar, sigue desde el punto exacto y acelera suavemente en 600 ms.
- **Flechas:** mueven exactamente una tarjeta (541 px medidos) con una curva de salida. Solo se reajusta la velocidad de la animación en cada fotograma, nunca su posición, así que no hay tirones.
- **Arrastre:** ratón, lápiz y táctil. El carril sigue al puntero. Soltar no selecciona una tarjeta por accidente.
- **Teclado:** flechas sobre una tarjeta, Escape para soltar la selección.
- **Botón de pausa:** `aria-pressed` y un estado visible («En movimiento» / «En pausa»), con anuncio por una región `role=status`.
- **Movimiento reducido:** el carrusel empieza en pausa.
- **Honestidad:**
  - Solo hay un proyecto real, MishiStock. Las otras dos tarjetas son «Espacio reservado / Caso 02 y 03», sin capturas ni datos, con la nota «Un producto propio en desarrollo y espacios reservados para los próximos casos publicados».
  - Si el juego de tarjetas no llena la pantalla, el carril no hace bucle, para no mostrar el mismo proyecto dos veces a la vez.

## 5. Redes sociales y WhatsApp
La configuración está centralizada en `web/src/content/contact.ts` y se documenta en `web/.env.example`. Se rellena en `web/.env.local`, que no se publica:

```
NEXT_PUBLIC_WHATSAPP_NUMBER=   # solo dígitos con prefijo de país, sin + ni espacios
NEXT_PUBLIC_SOCIAL_LINKEDIN=   # URL https completa
NEXT_PUBLIC_SOCIAL_GITHUB=
NEXT_PUBLIC_SOCIAL_INSTAGRAM=
NEXT_PUBLIC_SOCIAL_FACEBOOK=
NEXT_PUBLIC_SOCIAL_TIKTOK=
NEXT_PUBLIC_SOCIAL_YOUTUBE=
```

- **Validación:** solo se muestra una red si su valor es una URL `https://` válida. WhatsApp solo aparece si el número tiene entre 8 y 15 dígitos. Si no hay nada configurado, no se pinta nada: ni enlaces rotos ni huecos.
- **Mensaje de WhatsApp:** va codificado en el enlace `wa.me`: «Hola, MishiCore. Estoy interesado en desarrollar un proyecto de software y me gustaría recibir más información.»
- **Dónde aparece:**
  - **Botón flotante** abajo a la derecha: entra una vez, muestra el aviso «Hablemos de tu proyecto» al pasar el cursor o con el foco, y no late de forma continua. Se retira al llegar al pie (donde está el botón de Contacto) y cuando hay un diálogo abierto. En móvil no tapa los controles del carrusel.
  - **Botón «Escríbenos por WhatsApp»** y los iconos sociales en Contacto.
  - **Iconos sociales en el pie.** La barra de navegación no lleva iconos.
- **Prueba:** se hizo una build temporal con valores ficticios (`10000000000`, `https://example.com/...` y una URL inválida para Instagram). Enlace, codificación, filtrado y ocultación fueron correctos. Después se reconstruyó sin ellos y se comprobó que no aparece nada.

## 6. Rendimiento (Chrome con la GPU real, build de producción)
| Medida | Fase 4 | Fase 5 |
|---|---|---|
| JS descargado | 191 KB (8 archivos) | 193 KB (8 archivos) |
| Peso total | 1601 KB | 1596 KB |
| Heap | 4 MB | 5 MB |
| 1440: hero en reposo p95 / máx | 4,3 / 7,8 ms | 5,9 / 9,4 ms |
| 1440: scroll p95 | 5,9 ms | 6,1 ms |
| 1440: carrusel p95 / máx | 6,8 / 13,4 ms | 4,8 / 9,1 ms |
| 390@3x: carrusel p95 / máx | 4,0 / 12,7 ms | 1,7 / 5,3 ms |
| Fotogramas > 20 ms | 0 | 0 |
| Tareas largas en reposo | 0 | 0 |

- **Coste del hero:** el reposo sube unos 1,5 ms. Es el precio de las ondas de seda, y queda muy por debajo del presupuesto de 16,7 ms.
- **Carrusel:** es más fluido que antes.
- **Flechas:** la primera versión escribía la posición en cada fotograma y daba picos de 60 ms. Se corrigió para que solo cambie la velocidad.
- **Pausas:** todos los bucles se paran fuera de pantalla (`data-visible`), con la pestaña oculta (`html[data-hidden]`), en equipos modestos (`data-lite`) y con movimiento reducido.
- **Datos en bruto:** `web/.check/p5/after.txt`.

## 7. Comprobaciones
- `npx tsc --noEmit`, `npm run lint` y `npm run build`: sin errores.
- Revisión visual en 1440×900, 820×1180 y 390×844. No hay scroll horizontal en ninguna.
- Pruebas automatizadas:
  - el rotador;
  - el teclado y el hover de la arquitectura;
  - el carrusel: avance, hover, selección, botón, flechas, arrastre y movimiento reducido;
  - los canales con y sin configuración;
  - la página `/proyectos/mishistock`;
  - la pausa fuera de pantalla.
- Sin errores de consola.

## 8. Correcciones hechas durante la validación
- El subrayado del rotador medía lo mismo que la palabra más larga. Ahora se ajusta a cada palabra (`justify-self: start`).
- **Arquitectura:**
  - En tablet los rótulos quedaban a unos 9 px; ahora usan cuerpo 20 en el SVG.
  - En las capas atenuadas solo se atenúa la plataforma, no el texto.
- **Carrusel:**
  - Tras un arrastre, el clic final seleccionaba una tarjeta; ahora se ignora.
  - `setPointerCapture` queda protegido.
  - La flecha ahora va por el compositor.
- La columna del carrusel desbordaba (`min-width: 0`).

## 9. Pendiente o limitaciones
- **21st.dev Magic MCP** no está conectado, porque necesita la clave de API del usuario. No se ha usado ningún componente suyo.
- **Datos de contacto:** el número de WhatsApp y las URLs de redes los tiene que poner el cliente en `.env.local`. Hasta entonces no se muestran.
- **Proyectos:** Caso 02 y Caso 03 son espacios reservados. Se sustituyen en `web/src/content/projects.ts` cuando haya proyectos publicados reales.
- **Medición:** se hizo en Chrome de escritorio con GPU integrada Intel. Falta probar en un móvil físico de gama media.
- **Navegadores:** `animation-timeline: scroll()` no existe en Firefox. Allí el fondo simplemente no se desplaza con el scroll; el resto funciona igual.
