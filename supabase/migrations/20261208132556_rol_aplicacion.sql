-- El rol se crea sin acceso hasta que exista una identidad de confianza.
-- Los roles sobreviven a una recreación de la base: no alterar uno preexistente.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'rrhh_app') THEN
    CREATE ROLE rrhh_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  ELSIF EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname = 'rrhh_app'
      AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'El rol rrhh_app existente tiene atributos incompatibles con la configuración inicial';
  END IF;
END
$$;
