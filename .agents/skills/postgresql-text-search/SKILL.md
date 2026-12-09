---
name: postgresql-text-search
description: Diseña, implementa, revisa y optimiza búsquedas de fragmentos de texto en PostgreSQL, incluyendo búsquedas case-insensitive y accent-insensitive con unaccent, pg_trgm, índices GIN y SQL parametrizado.
---

# PostgreSQL Text Search Skill

## Objetivo

Ayudar a implementar búsquedas parciales de texto en PostgreSQL (`substring search`) que:

- Encuentren coincidencias en cualquier posición del campo (`%texto%`).
- No distingan mayúsculas y minúsculas.
- Opcionalmente ignoren acentos y diacríticos.
- Aprovechen índices cuando resulte conveniente.
- Sean seguras, parametrizadas y mantenibles.

Esta skill está enfocada inicialmente en tablas pequeñas y medianas, pero debe considerar el crecimiento y medir antes de optimizar prematuramente.

## Comportamiento obligatorio

1. Antes de proponer cambios, identificar la versión de PostgreSQL, tabla/campos, volumen aproximado, frecuencia de búsqueda y si se deben ignorar acentos.
2. No asumir nombres de tablas ni columnas: usar los que proporcione el usuario o pedirlos si son imprescindibles.
3. Diferenciar claramente:
   - `LIKE`: sensible a mayúsculas/minúsculas.
   - `ILIKE`: no distingue mayúsculas/minúsculas según la configuración de PostgreSQL.
   - `unaccent`: elimina acentos.
   - `pg_trgm`: permite acelerar búsquedas `LIKE`/`ILIKE` con comodines iniciales o finales mediante índices trigram.
4. Para búsquedas parciales insensibles a mayúsculas y acentos, recomendar como patrón inicial `normalize_text(campo) LIKE '%' || normalize_text($1) || '%'`, con índice GIN trigram sobre la misma expresión.
5. Usar siempre parámetros SQL (`$1`, `@search`, `:search`, según el driver). Nunca concatenar directamente entrada del usuario en SQL.
6. No prometer que PostgreSQL usará un índice: comprobar con `EXPLAIN (ANALYZE, BUFFERS)`. En tablas pequeñas un `Seq Scan` puede ser la mejor decisión del planificador.
7. Explicar que `pg_trgm` necesita trigramas aprovechables. Búsquedas de uno o dos caracteres pueden no beneficiarse del índice y pueden requerir un recorrido secuencial.
8. No crear extensiones, funciones o índices en producción sin explicar permisos, impacto y necesidad de una migración.
9. Cuando se use una función envolvente `IMMUTABLE` sobre `unaccent`, advertir expresamente que la declaración es una promesa del desarrollador: si cambia el diccionario/reglas de `unaccent`, hay que reconstruir los índices dependientes. No presentar esta técnica como libre de riesgos.
10. Proporcionar SQL ejecutable, explicar dónde ejecutarlo y separar instalación, función, índices, consulta y verificación.

## Solución de referencia: búsqueda parcial sin distinguir acentos ni mayúsculas

### 1. Extensiones

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

Verificar disponibilidad y permisos antes de ejecutar en entornos administrados.

### 2. Función de normalización

```sql
CREATE OR REPLACE FUNCTION normalize_text(input_text TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT lower(unaccent('unaccent', input_text));
$$;
```

La función se declara `IMMUTABLE` para poder utilizarla en índices de expresión. Esto presupone que las reglas del diccionario `unaccent` no cambian. Si se modifican las reglas, reconstruir los índices que dependen de la función (por ejemplo, con `REINDEX INDEX ...` o recreándolos) y evaluar la consistencia de los datos.

La extensión suele instalarse en un esquema accesible por `search_path`; en instalaciones personalizadas, comprobar el esquema real y calificar la función `unaccent` correctamente.

### 3. Índices trigram

Ejemplo para una tabla `clientes`:

```sql
CREATE INDEX idx_clientes_nombre_search
ON clientes
USING GIN (normalize_text(nombre) gin_trgm_ops);

CREATE INDEX idx_clientes_apellido_search
ON clientes
USING GIN (normalize_text(apellido) gin_trgm_ops);

CREATE INDEX idx_clientes_email_search
ON clientes
USING GIN (normalize_text(email) gin_trgm_ops);
```

Crear índices solamente para los campos realmente buscados. Para tablas pequeñas, medir si el índice compensa el costo adicional de almacenamiento y escritura.

### 4. Consulta parametrizada

```sql
SELECT *
FROM clientes
WHERE normalize_text(nombre)
      LIKE '%' || normalize_text($1) || '%';
```

Para buscar en varios campos:

```sql
SELECT *
FROM clientes
WHERE normalize_text(nombre)   LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(apellido) LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(email)    LIKE '%' || normalize_text($1) || '%';
```

El patrón se normaliza de la misma manera que la columna. La expresión de la consulta debe coincidir con la expresión indexada para que el índice de expresión pueda ser considerado.

### 5. Verificación del plan

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM clientes
WHERE normalize_text(nombre) LIKE '%' || normalize_text('cordoba') || '%';
```

Buscar operaciones como `Bitmap Index Scan` sobre el índice GIN. Un `Seq Scan` no demuestra por sí solo un problema: puede ser más barato para una tabla pequeña o una consulta poco selectiva.

## Función auxiliar opcional

Puede ofrecerse una función de conveniencia:

```sql
CREATE OR REPLACE FUNCTION text_contains(
    source_text TEXT,
    search_text TEXT
)
RETURNS BOOLEAN
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT normalize_text(source_text)
           LIKE '%' || normalize_text(search_text) || '%';
$$;
```

Advertir que encapsular la condición puede dificultar que el planificador aproveche el índice, según cómo se expanda/planifique la función. Para consultas críticas, preferir la condición explícita sobre `normalize_text(campo)`.

## Criterios para elegir la estrategia

- Solo ignorar mayúsculas/minúsculas, sin acentos: `ILIKE '%texto%'`; agregar `pg_trgm` si el volumen y las mediciones lo justifican.
- Ignorar mayúsculas y acentos: normalización con `unaccent` + `lower`, y `pg_trgm` si se necesita indexación.
- Búsqueda por prefijo (`texto%`): evaluar B-tree y collation/operator class apropiados; no asumir que `pg_trgm` es la mejor opción.
- Búsqueda aproximada/tolerante a errores: investigar operadores de similitud de `pg_trgm`; no confundirla con la búsqueda literal parcial.
- Búsqueda lingüística por lexemas, ranking o stemming: evaluar Full Text Search (`tsvector`, `tsquery`) en lugar de tratarlo como substring search.

## Seguridad y calidad

- Parametrizar todos los valores de búsqueda.
- No interpolar texto del usuario dentro del SQL.
- Si el usuario ingresa `%` o `_`, decidir si deben interpretarse como comodines o como caracteres literales. Si deben ser literales, escaparlos y declarar `ESCAPE` en la consulta.
- Considerar `NULL`: `normalize_text(NULL)` devuelve `NULL` por `STRICT`, y la condición no coincide.
- Definir el comportamiento para búsqueda vacía. Normalmente conviene rechazarla o no ejecutar el filtro, porque `LIKE '%%'` coincide con todos los valores no nulos.
- Considerar límites de longitud para evitar consultas accidentales demasiado amplias.
- No convertir toda la tabla en una columna normalizada persistida salvo que exista una razón medida para hacerlo.

## Entregables esperados al trabajar en un proyecto

Cuando el usuario solicite implementar esta solución, entregar:

1. Diagnóstico breve del esquema y requisitos conocidos.
2. SQL de extensiones y función, con notas de permisos y despliegue.
3. Migración para los índices de los campos concretos.
4. Consultas parametrizadas adaptadas al lenguaje/ORM del proyecto.
5. Pruebas funcionales con mayúsculas, minúsculas, acentos, coincidencias parciales, `NULL`, cadena vacía y caracteres comodín.
6. Pasos para verificar el plan con `EXPLAIN (ANALYZE, BUFFERS)`.
7. Consideraciones de rendimiento y rollback.

Si faltan datos esenciales, hacer una sola pregunta concreta antes de inventar detalles.
