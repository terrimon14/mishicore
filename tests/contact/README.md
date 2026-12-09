# Pruebas del formulario de contacto

```bash
node tests/contact/run.mjs            # compila con una clave de sitio de prueba y ejecuta todo
node tests/contact/run.mjs --no-build # reutiliza la última compilación de prueba
node tests/contact/input.mjs          # filtro en vivo del formulario (sin compilar, Node 22.18+)
```

- Arranca la app compilada (`next start`, puerto 3107) varias veces, una por fase, con servidores
  simulados en `127.0.0.1`: Siteverify (3108), SMTP con TLS válido (3109) y SMTP con certificado
  autofirmado (3110). **No sale nada del equipo ni se envían correos reales.**
- Necesita `openssl` en el PATH (Git for Windows lo incluye) para crear certificados temporales.
- Al terminar, vuelve a ejecutar `npm run build`: la compilación de prueba lleva una clave de
  Turnstile ficticia.

Fases: A validaciones y peticiones (las 35 originales más Unicode, conteo y las reglas R1–R32 de
caracteres, correo, símbolos y repeticiones), B Turnstile,
confirmación y duplicados, C IP de confianza y saturación, D cuota global, E fallos SMTP,
F tiempos de espera, G/H certificados, I configuración.

`input.mjs` (38 pruebas, T1–T38) carga `src/lib/contact/input.ts` y `schema.ts` tal cual, con la
eliminación de tipos de Node: escritura carácter a carácter, pegado (también en medio del texto,
con la posición del cursor), autocompletado, sugerencias del teclado móvil, letras de otros
alfabetos y acentos descompuestos, correos válidos e inválidos y mensajes solo de símbolos.
