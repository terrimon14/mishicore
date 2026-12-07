# Web oficial · Fase 3 — Experiencia cinematográfica y portafolio

Implementada directamente por Claude Code (sin Codex).

## Nitidez del logo
- Original: `public/logo.png`, 1261×1247 px, PNG RGBA de 8 bits, sRGB. Basta hasta unos 630 px CSS a 2× DPR; el hero lo muestra a 594 px. No hizo falta reescalarlo. Sigue idéntico byte a byte (`cmp`).
- El logo formado era una textura WebGL, y eso lo emborronaba de varias formas a la vez:
  - minificación con mipmaps;
  - DPR del canvas reducido hasta 0,65× por la calidad adaptativa;
  - el plano rotaba y flotaba sin parar, así que se remuestreaba en cada fotograma;
  - pasaba por el buffer HalfFloat del postprocesado;
  - tenía alfa premultiplicado sobre una textura que no lo estaba.
- Solución: el logo formado es un `<img>` HTML con el PNG original, sin optimizar, colocado en su hueco del DOM.
  - La escena controla su opacidad en cada fotograma.
  - El movimiento ambiente (flotación y atracción hacia el cursor) se aplica como `translate3d` al hueco. El grupo de partículas lee ese mismo rectángulo, así que ambos siguen alineados y el relevo no se nota.
  - `data-scene` en `<html>` (`pending`, `live` u `off`) decide cuándo el PNG se ve solo: sin WebGL, con movimiento reducido o si la escena falla.

## Fallo crítico encontrado y corregido
React Three Fiber 9.8 **copia** la prop `uniforms` en objetos nuevos. Todo lo que el código actualizaba en cada fotograma (entrada, opacidad, disolución con el scroll, luz) nunca llegaba a la GPU.
- Ahora los uniforms se pasan por el constructor: `args={[{ uniforms }]}`.
- La entrada se mide con reloj real (`performance.now`) y no con tiempo de fotograma limitado, para que dure lo mismo en un equipo lento.

## Partículas (48 000 en escritorio, 18 000 en móvil; una geometría y dos draw calls)
- Entrada: el logo se forma desde una nube. Primero aterriza el interior y al final el contorno; dura unos 2,3 s.
- Logo formado: el PNG nítido toma el relevo. Unas chispas (el 4,5 % de las partículas) salen y vuelven, y reaccionan al cursor.
- Recorrido con el scroll:
  1. se desprende desde los bordes;
  2. corriente de energía;
  3. halo alrededor de la escultura;
  4. polvo en Proyectos, atenuado para leer;
  5. red en Tecnologías;
  6. reconstrucción del logo en Contacto.
- Máscara de lectura: el bloque de texto que más ocupa la pantalla aparta las partículas de su rectángulo.

## Ambiente
- 950 motas de polvo en planos de profundidad (420 en móvil), con paralaje por scroll y cursor.
- Luz volumétrica ámbar (premultiplicada, para no tapar el fondo) que sigue el foco y el cursor.
- Luces de estudio que siguen al cursor. Bloom suave.

## Objetos de obsidiana
- 14 cristales convexos fusionados en un solo draw call, con puntas descentradas y hombros astillados.
- Fisuras: planos de fractura deformados con ruido y una rama secundaria; el núcleo ámbar brilla más hacia el centro.
- Escalas mayores; balanceo y leve inclinación hacia el cursor; sombra de contacto en las secciones claras.

## Portafolio
- Datos en `web/src/content/projects.ts` (tipo `Project`): `id`, `slug`, `name`, `category`, `summary`, `description`, `cover`, `gallery`, `technologies`, `status`, `demoUrl?`, `productUrl?`, `caseStudy?`, `accent?`, `brand?`, `features?`, `mockup?`, `placeholder?`.
- MishiStock es el único proyecto real:
  - su interfaz es una demo HTML rotulada «Vista demostrativa»;
  - su stack sale como «por publicar», porque no está documentado.
- Hay dos espacios reservados («Caso 02» y «Caso 03»), rotulados como tales y sin página propia. Se ocultan con `SHOW_RESERVED_SLOTS = false`.
- Carrusel (`Showcase.tsx`):
  - track nativo con scroll-snap horizontal que sangra hasta el borde derecho;
  - flechas, marcadores, teclado (←, →, Inicio, Fin), arrastre con ratón y gesto rápido, táctil nativo;
  - región ARIA «carrusel» y un anuncio `aria-live`;
  - profundidad de las diapositivas vecinas con `animation-timeline: view(inline)` (con clase de respaldo);
  - cambio de texto sincronizado mediante máscaras;
  - sin autoplay y sin interceptar el scroll vertical;
  - funciona con un solo proyecto (oculta los controles).
- Ruta `/proyectos/[slug]`: estática, generada con `generateStaticParams`; un slug desconocido o reservado devuelve 404.

## Motion
- Hero: el título sube palabra a palabra desde su máscara; el texto y los botones entran en 0,26–0,32 s y se pueden usar desde el primer momento.
- Cada sección tiene su entrada, que se reproduce una sola vez (IntersectionObserver):
  - **Nosotros:** el texto se asienta y se dibujan las líneas de los principios.
  - **Servicios:** la lista entra desde el borde y el escenario se abre hacia arriba.
  - **Proyectos:** la galería entra desde la derecha.
  - **Tecnologías:** los dominios caen en cascada y el nodo activo da un pulso.
  - **Contacto:** el titular se revela y los campos suben en orden.
- El foco de teclado cancela la entrada de su sección.
- Con movimiento reducido no se activa nada: solo quedan fundidos de opacidad.

## Pruebas
- `tsc`, `lint` y `build` en verde.
- Capturas headless (SwiftShader) a 1440, 820 y 390:
  - entrada y formación del logo, relevo nítido (PNG de 1261 px mostrado a 594 px, opacidad 1);
  - disolución y transformaciones en todas las secciones;
  - reconstrucción en Contacto;
  - movimiento reducido;
  - página de proyecto.
- Carrusel probado con eventos reales: flecha, ArrowRight, Home y arrastre. El scroll vertical no cambia.
- Scroll total a 1440×900: 4500 px. Todas las secciones miden 900 px.
- Detector de Impeccable: un solo aviso, falso positivo (el logo de Contacto empieza a opacidad 0 y aparece al reconstruirse).
- Gate design-taste-frontend: FAIL en la ronda 2 de 3. La mayoría de los FAIL chocan con lo que pide el brief:
  - la galería prohíbe carruseles y animaciones de entrada con el scroll;
  - marca como error los shaders internos de three.js y postprocessing.
  
  Exenciones justificadas en `web/.taste-skill/waivers.json`.

## Rendimiento medido (7 dic 2026)
Condiciones de la medición:
- Build de producción (`next start`).
- Chrome headless sobre la GPU real del equipo: Intel UHD Graphics, Direct3D 11.
- Sin vsync, así que los FPS pasan de 60; lo que cuenta es el tiempo por fotograma, con un presupuesto de 16,7 ms a 60 Hz.

**Fallo encontrado:** al llegar a Nosotros por primera vez, la página se congelaba entre 4,7 y 6,4 s.
- Causa: la GPU compilaba el shader de la obsidiana justo en ese momento. Lo confirmaron un perfil de CPU (`getProgramInfoLog` bloqueado) y un registro de `linkProgram`.
- Solución, en tres partes:
  1. compilar todos los materiales al cargar con `compileAsync`;
  2. hacerlo con un render target activo, porque el postprocesado dibuja en uno y eso genera otra variante del programa;
  3. desactivar `checkShaderErrors` en producción.
- Resultado: ningún programa se compila durante el scroll.

| Prueba (perfil limpio) | 1440×900 | 390×844 @3x |
|---|---|---|
| Hero en reposo: p95 / máx. | 6,2 / 7,5 ms | 3,1 / 4,7 ms |
| Scroll completo, ida y vuelta: p95 / máx. | 7,2–7,4 / 11–14 ms | 3,7 / 7,6 ms |
| Salto directo a Proyectos y vuelta: p95 / máx. | 5,6 / 8,9 ms | 3,2 / 4,9 ms |
| Carrusel (2 × siguiente + volver al inicio): p95 / máx. | 8,6–11,8 / 34–44 ms | 6,4 / 16,3 ms |
| Fotogramas de más de 40 ms en toda la página, primera visita | 0 (un pico aislado de 250 ms en una de tres pasadas) | 0 |

- En el carrusel se quitó el `blur` animado del cambio de texto: los fotogramas de más de 20 ms bajaron de 12 a entre 1 y 5.
- En esta GPU, la calidad adaptativa baja el canvas al 85 % del DPR (1224×765 a 1440). En móvil el canvas va a DPR ≈ 1. El logo no pierde nitidez porque es el PNG en HTML.

## Limitaciones
- Las cifras son de una GPU integrada en modo headless. En un móvil real, con su propia GPU, conviene confirmarlas con el depurador remoto.
- Aviso de R3F: `THREE.Clock` está obsoleto; viene de la librería.
- Next muestra un aviso en desarrollo por leer `params` fuera de `<Suspense>` en la página de proyecto. No afecta a la ruta estática.
- 21st.dev Magic MCP no está conectado: no se usó ningún componente suyo.
