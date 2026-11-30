-- Etapa 5: devoluciones parciales, condiciones y cierre controlado de préstamos.

CREATE TABLE devoluciones (
  id              bigserial PRIMARY KEY,
  folio           text NOT NULL UNIQUE,
  prestamo_id     bigint NOT NULL REFERENCES prestamos(id) ON DELETE RESTRICT,
  estado          text NOT NULL DEFAULT 'registrada' CHECK (estado IN ('registrada', 'cerrada')),
  fecha           timestamptz NOT NULL DEFAULT now(),
  observaciones   text,
  registrado_por  bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  cerrado_por     bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_cierre    timestamptz,
  motivo_cierre   text,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_devoluciones_prestamo ON devoluciones (prestamo_id, fecha DESC);
CREATE INDEX ix_devoluciones_estado ON devoluciones (estado, fecha DESC);
CREATE TRIGGER trg_devoluciones_updated_at
  BEFORE UPDATE ON devoluciones FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE TABLE devolucion_detalles (
  id                    bigserial PRIMARY KEY,
  devolucion_id         bigint NOT NULL REFERENCES devoluciones(id) ON DELETE CASCADE,
  prestamo_detalle_id   bigint NOT NULL REFERENCES prestamo_detalles(id) ON DELETE RESTRICT,
  cantidad              integer NOT NULL CHECK (cantidad > 0),
  condicion             text NOT NULL CHECK (condicion IN
    ('bueno', 'desgaste', 'danado', 'incompleto', 'extraviado', 'revision')),
  evidencia_url         text,
  observaciones         text,
  creado_en             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_devolucion_detalles_devolucion ON devolucion_detalles (devolucion_id);
CREATE INDEX ix_devolucion_detalles_prestamo_detalle ON devolucion_detalles (prestamo_detalle_id);

CREATE FUNCTION sigai_validar_devolucion_detalle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_cantidad integer;
  v_devuelto integer;
BEGIN
  SELECT pd.cantidad INTO v_cantidad
    FROM prestamo_detalles pd WHERE pd.id = NEW.prestamo_detalle_id;
  SELECT COALESCE(sum(dd.cantidad), 0) INTO v_devuelto
    FROM devolucion_detalles dd
   WHERE dd.prestamo_detalle_id = NEW.prestamo_detalle_id
     AND dd.id IS DISTINCT FROM NEW.id;

  IF v_cantidad IS NULL THEN
    RAISE EXCEPTION 'El detalle de préstamo indicado no existe'
      USING ERRCODE = '23503';
  END IF;
  IF v_devuelto + NEW.cantidad > v_cantidad THEN
    RAISE EXCEPTION 'La devolución supera la cantidad pendiente del artículo'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_devolucion_detalles_validar
  BEFORE INSERT ON devolucion_detalles
  FOR EACH ROW EXECUTE FUNCTION sigai_validar_devolucion_detalle();
CREATE TRIGGER trg_devolucion_detalles_inmutables
  BEFORE UPDATE OR DELETE ON devolucion_detalles
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();

CREATE TABLE devolucion_unidades (
  id                      bigserial PRIMARY KEY,
  devolucion_detalle_id   bigint NOT NULL REFERENCES devolucion_detalles(id) ON DELETE CASCADE,
  unidad_id               bigint NOT NULL REFERENCES inventario_unidades(id) ON DELETE RESTRICT,
  condicion               text NOT NULL CHECK (condicion IN
    ('bueno', 'desgaste', 'danado', 'incompleto', 'extraviado', 'revision')),
  creado_en               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_devolucion_unidad UNIQUE (devolucion_detalle_id, unidad_id)
);
CREATE INDEX ix_devolucion_unidades_unidad ON devolucion_unidades (unidad_id);
CREATE TRIGGER trg_devolucion_unidades_inmutables
  BEFORE UPDATE OR DELETE ON devolucion_unidades
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();
