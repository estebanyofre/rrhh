# Recetas SQL

## A. Solo case-insensitive

```sql
SELECT *
FROM clientes
WHERE nombre ILIKE '%' || $1 || '%';
```

## B. Case-insensitive y accent-insensitive

Requiere la función `normalize_text` definida en `SKILL.md`:

```sql
SELECT *
FROM clientes
WHERE normalize_text(nombre) LIKE '%' || normalize_text($1) || '%';
```

## C. Varios campos

```sql
SELECT *
FROM clientes
WHERE normalize_text(nombre)   LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(apellido) LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(email)    LIKE '%' || normalize_text($1) || '%';
```

## D. Caracteres comodín literales

Si `%` y `_` deben buscarse literalmente, escaparlos en el parámetro antes de formar el patrón y usar `ESCAPE`. Ejemplo conceptual:

```sql
WHERE normalize_text(nombre) LIKE '%' || normalize_text($1) || '%' ESCAPE '\\'
```

La aplicación debe escapar primero el propio carácter de escape (`\\`) y luego `%` y `_`. Verificar el literal `ESCAPE` según el modo de strings y el driver utilizado.

## E. Índices

```sql
CREATE INDEX idx_clientes_nombre_search
ON clientes USING GIN (normalize_text(nombre) gin_trgm_ops);
```

No crear un índice por cada columna indiscriminadamente: elegir campos consultados con frecuencia y medir el beneficio.
