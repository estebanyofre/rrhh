# ADR 0014: Logs detallados de error en servidor, con destino configurable

- Estado: aceptado (TK-32, issue #32)
- Fecha: 2026-12-11

## Contexto

Hoy ningún error del servidor deja rastro reproducible: las acciones traducen el `DomainError` a un mensaje de formulario o relanzan, y el error inesperado llega al límite genérico de Next.js sin registro. Para diagnosticar un fallo hacen falta el stack, la cadena de causas y las variables de entrada con las que se invocó la función, pero el sistema maneja sueldos y datos sensibles (contraseñas, CUIT/CUIL, DNI, CBU), así que el volcado literal no sirve.

## Decisión

- El registro de errores del servidor pasa por un puerto `Logger` en `src/application/shared/Logger.ts`, implementado en `src/infrastructure/logging/` y cableado en `src/lib/container.ts` (composition root). `application` y `app` no importan infraestructura (RN-ARQ-02/03).
- Cada registro es **una línea JSON** con `nivel`, `hora`, `operacion`, `requestId`, `ruta`, actor resumido (`id`, `perfil`, `permisos`, `alcance`, `empleadoId`, sin email ni nombre), `entrada` redactada y `error` con `stack` y cadena de `cause` acotadas. No se serializan `detail`/`hint`/`query` de Postgres/Drizzle; el mensaje se trunca a ~500 caracteres.
- **Redacción por campo** (antes de escribir, en el adaptador): se reemplazan por clave —sin distinguir mayúsculas ni tildes— `password`, contraseña/contrasenia, `token`, `secret`, `authorization`, `cookie`, `cuit`, `cuil`, `dni`, `email`, `cbu` y `alias`, en objetos anidados, arrays, `Map`/`Set` y `FormData` (como mapa de claves). Los archivos quedan como `{tipo, tamano}`. Se acotan textos (>200), arreglos (>20), profundidad (>5) y tamaño serializado (~8 KB).
- Niveles: `DomainError` esperado → `warn` (con `codigoDominio` y `parametros`, también con stack); cualquier otro error → `error`. Las validaciones de formulario que no lanzan excepción no se registran.
- Cobertura solo servidor, en dos capas que no duplican: el wrapper `conRegistro` envuelve toda la superficie del contenedor y relanza la misma instancia; `onRequestError` (`src/instrumentation.ts`) es la red para lo que llega a Next.js por fuera del contenedor. Un `WeakSet` de instancias ya registradas evita el doble registro entre ambas capas.
- Correlación: `src/proxy.ts` genera o conserva el `x-request-id` (UUID), lo reenvía como header de la petición y lo devuelve en la respuesta (también en redirects). Ese `requestId` identifica la petición en el log; las pantallas `error.tsx`/`global-error.tsx` muestran el `digest` de Next.js. Como el wrapper registra antes de que Next.js asigne ese digest, el serializador lo calcula con el mismo algoritmo (string-hash de mensaje+stack, verificado contra una corrida real) y lo incluye en la única línea, correlacionable con lo que ve el usuario.
- Destino configurable por `LOG_DESTINO` detrás del puerto, sin recompilar: `consola` (stdout JSON, default), `base` (tabla `logs_aplicacion`, INSERT solo para `rrhh_app` por una conexión separada fuera de la transacción de negocio, sin lectura desde la aplicación) o `externo` (POST webhook a `LOG_WEBHOOK_URL`, `LOG_WEBHOOK_TOKEN` opcional, timeout ~2 s). `LOG_NIVEL` filtra por nivel mínimo. Si el destino falla, el logger nunca lanza: descarta el fallo y deja una línea de fallback en consola.
- Sin dependencia nueva: JSON nativo por stdout (`console.warn`/`console.error`) en vez de `pino`, porque es lo que capturan Vercel y cualquier colector, y el formato ya va acotado por el redactor.

## Alternativas descartadas

- **Tabla en PostgreSQL como único destino**: si la base es justamente lo que falló, el log se pierde; y cada error compite con la transacción de negocio. Queda como destino opcional.
- **SDK de Sentry u otro error tracker**: requiere cuenta, DSN y tratar datos personales con un tercero. El destino `externo` deja el mismo payload por webhook genérico; adoptarlo se decide aparte.
- **`pino` frente a JSON nativo**: `pino` agrega pretty-print y transportes que acá no se usan; el serializador propio ya garantiza redacción y topes.
- **Registrar el `FormData` crudo u objetos completos**: filtraría credenciales y contenido de archivos. Siempre entra el valor ya validado y redactado por campo.
- **Logs desde el navegador**: queda fuera de alcance; el cliente solo muestra el `digest`, sin enviar nada.

## Consecuencias

- En producción los logs viven donde capture el stdout (Vercel) salvo que se configure `base` u `externo`; en `base`, la consulta es de diagnóstico del dueño fuera de la app y la tabla crece sin retención automática.
- El stack en producción puede venir minificado: cada deploy debe quedar correlacionado con su commit/build (queda asentado en el comentario de cierre del ticket) para reproducir el origen.
- El volumen de `warn` por `DomainError` frecuentes se contiene con `LOG_NIVEL` y con el tope de tamaño por registro.
- La auditoría de negocio (`auditoria_eventos`) no cambia: es el registro de hechos del dominio, no el log técnico de errores.
