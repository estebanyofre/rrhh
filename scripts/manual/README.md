# Capturas del manual

Este procedimiento no prepara ni reinicia la base. Usá exclusivamente una instancia **local y descartable**, con datos ficticios; revisá cada imagen antes de compartirla. `npm run db:reset` elimina los datos de la base local: no lo ejecutes sobre una base que quieras conservar.

1. Prepará y arrancá la aplicación de demostración según el [README](../../README.md). Debe estar escuchando en `http://localhost:3000`.
2. Instalá Chromium para Playwright: `npm exec -- playwright install chromium`.
3. Ejecutá `node scripts/manual/capturar.mjs`. Genera las capturas públicas de acceso y recuperación en `docs/manual/img/`.

Por defecto las imágenes se guardan en `docs/manual/img/`. Para probar sin sobrescribir las existentes, definí `MANUAL_DESTINO` con otra carpeta relativa al proyecto (por ejemplo `capturas-prueba`): el script la crea y escribe ahí todas las capturas, públicas y autenticadas, y muestra el destino elegido al empezar. Rechaza rutas absolutas o que salgan del proyecto; si la variable no se define o está vacía, usa el destino por defecto.

Para capturas autenticadas, creá un archivo JSON **fuera del repositorio** con las rutas concretas de tu base ficticia. Los identificadores deben existir y la pantalla debe estar disponible para el perfil elegido:

```json
[
  {
    "ruta": "/personal/empleados",
    "archivo": "empleados.png",
    "usuarioEnv": "MANUAL_CORREO_RRHH",
    "claveEnv": "MANUAL_CLAVE_RRHH"
  }
]
```

Definí `MANUAL_RUTAS` con la ruta del JSON y las variables de entorno indicadas para cada perfil; no las guardes en el archivo JSON ni las publiques. Luego ejecutá el mismo comando. El script inicia una sesión aislada por captura y rechaza destinos no locales, redirecciones y respuestas fallidas. **Inspeccioná cada imagen:** una página vacía o con datos insuficientes también puede responder correctamente. Para invitaciones y recuperación es necesario un enlace válido; las rutas dinámicas requieren datos ficticios que existan en la base. El script no crea registros ni garantiza por sí mismo que se hayan capturado todas las pantallas.

Comprobá el índice de cobertura con `node scripts/manual/verificar.mjs`: exige una fila por página, entradas y acciones no vacías y una sección de referencia existente. Esta comprobación estructural no demuestra que los textos sean correctos o completos, ni verifica capturas o recorridos; contrastá las fichas con la interfaz y sus componentes cuando cambien.
