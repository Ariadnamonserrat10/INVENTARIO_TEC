-- Ajustes de Etapa 4: distinción entre unidad reservada y entregada en préstamo.

ALTER TABLE prestamo_detalle_unidades
  DROP CONSTRAINT IF EXISTS prestamo_detalle_unidades_estado_check;
ALTER TABLE prestamo_detalle_unidades
  ADD CONSTRAINT prestamo_detalle_unidades_estado_check
  CHECK (estado IN ('reservada', 'activo', 'devuelto', 'danado', 'extraviado', 'liberado'));

ALTER TABLE prestamo_detalle_unidades
  ADD COLUMN IF NOT EXISTS entregada boolean NOT NULL DEFAULT false;

DROP INDEX IF EXISTS uq_unidad_en_prestamo_activa;
CREATE UNIQUE INDEX uq_unidad_en_prestamo_vigente
  ON prestamo_detalle_unidades (unidad_id)
  WHERE estado IN ('reservada', 'activo');

CREATE INDEX ix_prestamo_detalle_unidades_estado
  ON prestamo_detalle_unidades (estado, creado_en DESC);
