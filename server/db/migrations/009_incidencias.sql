-- Etapa 6: incidencias sobre bienes, con resolución auditable y sin eliminación de artículos.

CREATE TABLE incidencias (
  id              bigserial PRIMARY KEY,
  folio           text NOT NULL UNIQUE,
  tipo            text NOT NULL CHECK (tipo IN
    ('danado', 'extraviado', 'incompleto', 'mantenimiento', 'otro')),
  estado          text NOT NULL DEFAULT 'registrada' CHECK (estado IN
    ('registrada', 'en_atencion', 'resuelta')),
  gravedad        text NOT NULL DEFAULT 'media' CHECK (gravedad IN ('baja', 'media', 'alta')),
  cantidad        integer NOT NULL CHECK (cantidad > 0),
  inventario_id   bigint NOT NULL REFERENCES inventario(id) ON DELETE RESTRICT,
  unidad_id       bigint REFERENCES inventario_unidades(id) ON DELETE RESTRICT,
  prestamo_id     bigint REFERENCES prestamos(id) ON DELETE RESTRICT,
  devolucion_id   bigint REFERENCES devoluciones(id) ON DELETE RESTRICT,
  descripcion     text NOT NULL CHECK (length(btrim(descripcion)) >= 10),
  evidencia_url   text,
  reportado_por   bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  atendido_por    bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  atendido_en     timestamptz,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_incidencias_unidad CHECK (
    (unidad_id IS NULL AND cantidad >= 1)
    OR (unidad_id IS NOT NULL AND cantidad = 1)
  )
);
CREATE INDEX ix_incidencias_inventario ON incidencias (inventario_id, creado_en DESC);
CREATE INDEX ix_incidencias_prestamo ON incidencias (prestamo_id) WHERE prestamo_id IS NOT NULL;
CREATE INDEX ix_incidencias_estado ON incidencias (estado, creado_en DESC);
CREATE INDEX ix_incidencias_tipo ON incidencias (tipo, creado_en DESC);
CREATE TRIGGER trg_incidencias_updated_at
  BEFORE UPDATE ON incidencias FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE TABLE incidencia_resoluciones (
  id              bigserial PRIMARY KEY,
  incidencia_id   bigint NOT NULL REFERENCES incidencias(id) ON DELETE RESTRICT,
  decision        text NOT NULL CHECK (decision IN
    ('reparacion', 'reposicion', 'baja', 'sin_movimiento')),
  resolucion      text NOT NULL CHECK (length(btrim(resolucion)) >= 10),
  responsable_id  bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  fecha           timestamptz NOT NULL DEFAULT now(),
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_incidencia_resoluciones_incidencia
  ON incidencia_resoluciones (incidencia_id, fecha DESC);
CREATE TRIGGER trg_incidencia_resoluciones_inmutables
  BEFORE UPDATE OR DELETE ON incidencia_resoluciones
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();
