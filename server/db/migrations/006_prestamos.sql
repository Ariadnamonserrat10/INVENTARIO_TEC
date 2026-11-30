-- Etapa 4: préstamos, detalles de artículo, términos y aceptaciones inmutables.

CREATE TABLE prestamos (
  id                    bigserial PRIMARY KEY,
  folio                 text NOT NULL UNIQUE,
  apartado_id           bigint UNIQUE REFERENCES apartados(id) ON DELETE SET NULL,
  solicitante_id        bigint NOT NULL REFERENCES solicitantes(id) ON DELETE RESTRICT,
  area_id               bigint NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  motivo                text NOT NULL CHECK (length(btrim(motivo)) >= 4),
  actividad             text,
  fecha_solicitud       timestamptz NOT NULL DEFAULT now(),
  fecha_limite          timestamptz NOT NULL,
  estado                text NOT NULL DEFAULT 'pendiente_autorizacion'
                        CHECK (estado IN ('pendiente_autorizacion', 'autorizado', 'entregado',
                                          'en_prestamo', 'devuelto_parcialmente', 'devuelto',
                                          'vencido', 'cancelado', 'con_incidencia')),
  autorizado_por        bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_autorizacion    timestamptz,
  entregado_por         bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_entrega         timestamptz,
  cerrado_por           bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_cierre          timestamptz,
  cancelado_por         bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  cancelado_en          timestamptz,
  motivo_cancelacion    text,
  creado_por            bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  creado_en             timestamptz NOT NULL DEFAULT now(),
  actualizado_en        timestamptz NOT NULL DEFAULT now(),
  observaciones         text,
  CONSTRAINT chk_prestamos_fecha_limite CHECK (fecha_limite > fecha_solicitud)
);

CREATE INDEX ix_prestamos_estado ON prestamos (estado, fecha_limite);
CREATE INDEX ix_prestamos_solicitante ON prestamos (solicitante_id, creado_en DESC);
CREATE INDEX ix_prestamos_area ON prestamos (area_id, creado_en DESC);
CREATE INDEX ix_prestamos_vencimiento ON prestamos (fecha_limite)
  WHERE estado IN ('en_prestamo', 'devuelto_parcialmente', 'vencido', 'con_incidencia');
CREATE TRIGGER trg_prestamos_updated_at
  BEFORE UPDATE ON prestamos FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE FUNCTION sigai_validar_transicion_prestamo()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF (OLD.estado, NEW.estado) NOT IN (
      ('pendiente_autorizacion', 'autorizado'),
      ('pendiente_autorizacion', 'cancelado'),
      ('autorizado', 'entregado'),
      ('autorizado', 'cancelado'),
      ('entregado', 'en_prestamo'),
      ('en_prestamo', 'devuelto_parcialmente'),
      ('en_prestamo', 'devuelto'),
      ('en_prestamo', 'vencido'),
      ('en_prestamo', 'con_incidencia'),
      ('devuelto_parcialmente', 'devuelto'),
      ('devuelto_parcialmente', 'vencido'),
      ('devuelto_parcialmente', 'con_incidencia'),
      ('vencido', 'devuelto_parcialmente'),
      ('vencido', 'devuelto'),
      ('vencido', 'con_incidencia'),
      ('con_incidencia', 'devuelto_parcialmente'),
      ('con_incidencia', 'devuelto'),
      ('con_incidencia', 'vencido')
    ) THEN
      RAISE EXCEPTION 'Transición de préstamo no permitida: % → %', OLD.estado, NEW.estado
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prestamos_transiciones
  BEFORE UPDATE ON prestamos FOR EACH ROW EXECUTE FUNCTION sigai_validar_transicion_prestamo();

CREATE TABLE prestamo_detalles (
  id                bigserial PRIMARY KEY,
  prestamo_id       bigint NOT NULL REFERENCES prestamos(id) ON DELETE CASCADE,
  inventario_id     bigint NOT NULL REFERENCES inventario(id) ON DELETE RESTRICT,
  cantidad          integer NOT NULL CHECK (cantidad > 0),
  cantidad_devuelta integer NOT NULL DEFAULT 0 CHECK (cantidad_devuelta >= 0),
  estado            text NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'parcial', 'devuelto', 'danado', 'extraviado')),
  creado_en         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_prestamo_detalle_articulo UNIQUE (prestamo_id, inventario_id),
  CONSTRAINT chk_prestamo_detalle_devuelto CHECK (cantidad_devuelta <= cantidad)
);
CREATE INDEX ix_prestamo_detalles_prestamo ON prestamo_detalles (prestamo_id);
CREATE INDEX ix_prestamo_detalles_inventario ON prestamo_detalles (inventario_id);

CREATE TABLE prestamo_detalle_unidades (
  id          bigserial PRIMARY KEY,
  detalle_id  bigint NOT NULL REFERENCES prestamo_detalles(id) ON DELETE CASCADE,
  unidad_id   bigint NOT NULL REFERENCES inventario_unidades(id) ON DELETE RESTRICT,
  estado      text NOT NULL DEFAULT 'activo'
              CHECK (estado IN ('activo', 'devuelto', 'danado', 'extraviado')),
  creado_en   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_prestamo_unidad UNIQUE (detalle_id, unidad_id)
);
-- Una unidad individualizada solo puede estar en un préstamo activo.
CREATE UNIQUE INDEX uq_unidad_en_prestamo_activa
  ON prestamo_detalle_unidades (unidad_id) WHERE estado = 'activo';
CREATE INDEX ix_prestamo_detalle_unidades_detalle ON prestamo_detalle_unidades (detalle_id);

CREATE TABLE terminos_condiciones (
  id          bigserial PRIMARY KEY,
  version     integer NOT NULL UNIQUE CHECK (version > 0),
  contenido   text NOT NULL CHECK (length(btrim(contenido)) >= 20),
  activo      boolean NOT NULL DEFAULT false,
  creado_por  bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_termino_activo ON terminos_condiciones ((activo)) WHERE activo;

INSERT INTO terminos_condiciones (version, contenido, activo)
VALUES (
  1,
  'El solicitante se compromete a cuidar los bienes prestados, devolverlos en la fecha límite y reportar cualquier daño o extravío de inmediato.',
  true
);

CREATE TABLE aceptaciones_terminos (
  id                      bigserial PRIMARY KEY,
  prestamo_id             bigint NOT NULL REFERENCES prestamos(id) ON DELETE CASCADE,
  termino_id              bigint NOT NULL REFERENCES terminos_condiciones(id) ON DELETE RESTRICT,
  forma_aceptacion        text NOT NULL CHECK (forma_aceptacion IN ('click', 'firma', 'check_fisico')),
  identidad_solicitante   text NOT NULL CHECK (length(btrim(identidad_solicitante)) >= 3),
  fecha                   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_aceptacion_prestamo_termino UNIQUE (prestamo_id, termino_id)
);

CREATE TRIGGER trg_aceptaciones_inmutables
  BEFORE UPDATE OR DELETE ON aceptaciones_terminos
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();
