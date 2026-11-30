-- Imagen de perfil opcional para cuentas y procedencia de los bienes de inventario.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS imagen_url text;

ALTER TABLE inventario
  ADD COLUMN IF NOT EXISTS origen_bien text NOT NULL DEFAULT 'compra'
    CHECK (origen_bien IN ('compra', 'donacion', 'reposicion_alumno', 'otro')),
  ADD COLUMN IF NOT EXISTS origen_detalle text;

CREATE INDEX IF NOT EXISTS ix_inventario_origen
  ON inventario (origen_bien) WHERE eliminado_en IS NULL;
