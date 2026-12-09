-- Ejemplo autocontenido. Ejecutar en una base de pruebas.
-- Revisar permisos y esquema de instalación de extensiones antes de producción.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION normalize_text(input_text TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT lower(unaccent('unaccent', input_text));
$$;

CREATE TABLE IF NOT EXISTS clientes (
    id BIGSERIAL PRIMARY KEY,
    nombre VARCHAR(200),
    apellido VARCHAR(200),
    email VARCHAR(250)
);

CREATE INDEX IF NOT EXISTS idx_clientes_nombre_search
ON clientes USING GIN (normalize_text(nombre) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_clientes_apellido_search
ON clientes USING GIN (normalize_text(apellido) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_clientes_email_search
ON clientes USING GIN (normalize_text(email) gin_trgm_ops);

INSERT INTO clientes (nombre, apellido, email)
VALUES
    ('José', 'Pérez', 'jose@example.com'),
    ('Juan', 'Córdoba', 'juan.cordoba@example.com'),
    ('María', 'Gómez', 'maria@example.com');

-- Reemplazar $1 por un parámetro del driver.
PREPARE buscar_clientes(TEXT) AS
SELECT *
FROM clientes
WHERE normalize_text(nombre)   LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(apellido) LIKE '%' || normalize_text($1) || '%'
   OR normalize_text(email)    LIKE '%' || normalize_text($1) || '%';

EXECUTE buscar_clientes('CORDOBA');

EXPLAIN (ANALYZE, BUFFERS)
SELECT *
FROM clientes
WHERE normalize_text(nombre) LIKE '%' || normalize_text('cordoba') || '%';

-- Limpieza opcional del ejemplo:
-- DEALLOCATE buscar_clientes;
-- DROP TABLE clientes;
-- DROP FUNCTION normalize_text(TEXT);
-- DROP EXTENSION pg_trgm;
-- DROP EXTENSION unaccent;
