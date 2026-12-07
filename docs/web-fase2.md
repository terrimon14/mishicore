# Web oficial · Fase 2 — Evolución cinematográfica

Implementada directamente por Claude Code (sin Codex).

## Desplazamiento
- Antes: pins de GSAP en Hero (+2,5 pantallas) y Servicios (+2,8) y Lenis. Scroll total a 1440×900: **10 463 px** (12,6 pantallas).
- Ahora: scroll nativo, sin pins, sin Lenis y sin interceptar la rueda. Cada sección mide exactamente una pantalla en escritorio. Scroll total: **4 552 px** (−56 %). En móvil, 390 px: unos 9 500 px antes y 7 124 px ahora.
- La escena 3D lee `sceneState.stage` (0–5): cada frontera entre secciones lo avanza mientras la sección siguiente recorre del 85 % al 25 % del viewport (un 60 % de su altura). En cada fotograma se amortigua (τ ≈ 0,11 s, unos 0,3 s hasta asentarse), así que la navegación directa y el scroll rápido o inverso llegan al estado correcto.

## Tipografía
- Sora (titulares) + Geist (texto) + Geist Mono solo para código y datos. Se eliminaron Archivo e Instrument Serif: ya no hay cursivas.
- Escala fluida con `clamp()`. El h1 tiene un máximo de 4,75 rem (3 líneas). Tracking ≥ −0,035 em, `text-wrap: balance/pretty` y `font-size-adjust`.

## Escena 3D (un único canvas fijo, `z-index: 1`, debajo del contenido)
Logo → partículas que se sueltan desde los bordes → corriente de energía → escultura de obsidiana (Nosotros) → módulos alrededor del panel de servicio activo → fragmentos en los márgenes (Proyectos) → red conectada (Tecnologías) → disolución y reconstrucción del logo (Contacto).
- 14 cristales convexos fusionados en una sola geometría (1 draw call), con MeshPhysicalMaterial, clearcoat, entorno PMREM (RoomEnvironment), vetas ámbar emisivas, disolución por ruido y luz de contorno ámbar.
- 48 000 partículas en escritorio y 18 000 en móvil. El PNG nítido y las partículas comparten plano y transformación.
- Los anclajes en el DOM (`[data-anchor]`) colocan cada estado, así la composición sigue al layout responsive.

## Gate design-taste-frontend (3 rondas, OPEN)
Exenciones justificadas en `web/.taste-skill/waivers.json`. FAIL abiertos aceptados:
- `container-edges`: el split interno de Proyectos (demo y textos en tarjeta) y las etiquetas del formulario.
- `section-height`: Contacto/footer con poco relleno inferior.
- Proyectos 4 px por encima de una pantalla (luego se recortó la placa).
- `neighbour` en móvil (secciones más largas que una pantalla).
- `focus-visible` en tres controles: era un falso positivo por el scroll suave, porque el anillo se comprobó en el navegador.
