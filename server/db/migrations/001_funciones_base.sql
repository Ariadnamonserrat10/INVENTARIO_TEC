-- Funciones compartidas por todas las migraciones.

CREATE OR REPLACE FUNCTION sigai_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION sigai_prevent_update_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Registro inmutable: % no permite UPDATE/DELETE', TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
