# Pruebas del formulario de contacto

```bash
node tests/contact/run.mjs            # compila con una clave de sitio de prueba y ejecuta todo
node tests/contact/run.mjs --no-build # reutiliza la última compilación de prueba
```

- Arranca la app compilada (`next start`, puerto 3107) varias veces, una por fase, con servidores
  simulados en `127.0.0.1`: Siteverify (3108), SMTP con TLS válido (3109) y SMTP con certificado
  autofirmado (3110). **No sale nada del equipo ni se envían correos reales.**
- Necesita `openssl` en el PATH (Git for Windows lo incluye) para crear certificados temporales.
- Al terminar, vuelve a ejecutar `npm run build`: la compilación de prueba lleva una clave de
  Turnstile ficticia.

Fases: A validaciones y peticiones (las 35 originales más Unicode y conteo), B Turnstile,
confirmación y duplicados, C IP de confianza y saturación, D cuota global, E fallos SMTP,
F tiempos de espera, G/H certificados, I configuración.
