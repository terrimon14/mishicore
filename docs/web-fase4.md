# Web oficial — Fase 4: Cinematic Minimal Technology

Objetivo: cambiar los efectos caros y recargados (partículas, piedra de obsidiana, destellos) por un motion design sobrio y ligero, sin rehacer la web.

## Qué se ha quitado
- **Toda la escena WebGL.** Esto incluye el Canvas persistente de React Three Fiber, el sistema de partículas del logo, la escultura de obsidiana, el bloom/postprocesado, el warmup de shaders y el bucle de renderizado. No se ha escondido con CSS: el componente ya no existe y el código se ha archivado en `archive/fase3-webgl/` (scene/ y lib/).
- **Paquetes desinstalados:** three, @react-three/fiber, @react-three/drei, @react-three/postprocessing, postprocessing, @types/three, lenis y @gsap/react.
- **CSS asociado:** `data-scene`, `.logo-slot`, `.about-anchor`, `.tech-anchor` y las tarjetas negras antiguas de Servicios.
- **Contacto:** la explosión radial y las partículas.

## Qué lo sustituye (solo SVG y CSS, con transform/opacity)
| Sección | Pieza | Movimiento |
|---|---|---|
| Hero | `HeroCore`: el logo original (nunca transformado), anillos orbitales finos, cuatro segmentos de circuito y una luz localizada | Entrada única de las órbitas (1 s), circuitos que se dibujan, pulsos ámbar por los circuitos, rotación lenta (22–90 s), respiración de la luz e inclinación moderada hacia el cursor (solo puntero fino) |
| Nosotros | `ModularCore`: cinco capas (infraestructura, datos, backend, servicios, frontend) en CSS 3D con un núcleo común y una leyenda 2D legible | Ensamblado al entrar, separación lenta («respiración»), balanceo, módulos que se encienden y un pulso que sube por el eje |
| Servicios | Un diagrama por servicio: editor, navegador + vista adaptable + capas, dos móviles, flujo de IA, tubería de automatización y plataforma SaaS con organizaciones | Entrada al seleccionar, barrido de luz, pulsos por las conexiones, cambio de pantallas y registro de eventos |
| Tecnologías | `TechMap`: mapa por capas (Arquitectura en el centro) | El dominio que se lee se enciende y le llega una señal |
| Proyectos | El carrusel se mantiene | Un barrido de luz en el proyecto activo |
| Contacto | `ContactSignal`: tres líneas que convergen en el logo nítido y una órbita discreta | Pulsos por las líneas. Los campos tienen estados de foco, hover y validación |

## Rendimiento y accesibilidad
- Las animaciones en bucle llevan la clase `.loop` y se pausan cuando su sección no está en pantalla (IntersectionObserver → `data-visible`).
- En equipos de baja potencia (`hardwareConcurrency ≤ 4`, `deviceMemory ≤ 4` o ahorro de datos) se marca `html[data-lite]` y los bucles no se ejecutan.
- Con `prefers-reduced-motion` se desactivan todos los bucles y entradas. El contenido nunca queda oculto.
- No hay ningún rAF permanente. La inclinación del hero solo pide fotogramas mientras se asienta. El scroll es nativo, sin interceptar la rueda.

### Antes / después (Chrome headless con la GPU real, build de producción)
| Medida | Antes (Fase 3, WebGL) | Después (Fase 4) |
|---|---|---|
| JS descargado | 487 KB (12 archivos) | 191 KB (8 archivos) |
| Peso total | 4235 KB | 1601 KB |
| Memoria JS (heap) | 15 MB | 4 MB |
| Canvas WebGL | 1 | 0 |
| 1440: hero en reposo, p95 | 7.3 ms | 4.3 ms |
| 1440: scroll, p95 | 7.7 ms | 5.9 ms |
| 1440: carrusel p95 / máx | 9.0 / 63 ms (3 fotogramas > 20 ms) | 6.8 / 13.4 ms (0 > 20 ms) |
| 390@3x: carrusel p95 / máx | 6.2 / 32 ms | 4.0 / 12.7 ms |
| Tareas largas en reposo | 0 | 0 |

Datos en bruto: `web/.check/p4/before.txt` y `web/.check/p4/after.txt`.

## Correcciones de composición
- Nosotros: el objeto está centrado sobre el bloque de texto, más grande y con la leyenda legible. Los principios quedan en la tercera fila, sin hueco.
- Servicios: cada diagrama tiene tamaño propio, sin tarjetas negras gigantes.
- Tablet en vertical: el núcleo del hero se centra encima del texto, sin la franja vacía.
- Se ha corregido un desbordamiento horizontal en tablet (el paquete de la tubería salía de su pista).
- Contacto: «Construyamos» volvía a salir gris porque la regla que atenúa «lo que sigue.» afectaba a todas las palabras. Ahora tiene su propia clase.
- El correo de contacto no se inventa: `CONTACT_EMAIL = null` muestra «Pendiente de configurar».

## Pendiente
- Configurar el correo real en `src/content/site.ts` (`CONTACT_EMAIL`).
- Probar en un móvil físico de gama media; las mediciones se hicieron en escritorio con una GPU Intel integrada.
- 21st.dev Magic MCP sigue sin configurarse (hace falta la clave del usuario); no se ha usado ningún componente suyo.
