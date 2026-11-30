-- Etapa 3: solicitantes, apartados y reserva de unidades individualizadas.

CREATE TABLE solicitantes (
  id              bigserial PRIMARY KEY,
  tipo            text NOT NULL CHECK (tipo IN ('estudiante', 'personal', 'externo')),
  nombre          text NOT NULL CHECK (length(btrim(nombre)) >= 2),
  apellidos       text,
  telefono        text,
  correo          text CHECK (correo IS NULL OR correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  numero_control  text,
  carrera         text,
  semestre        integer CHECK (semestre IS NULL OR semestre BETWEEN 1 AND 20),
  area_id         bigint REFERENCES areas(id) ON DELETE SET NULL,
  institucion     text,
  activo          boolean NOT NULL DEFAULT true,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  eliminado_en    timestamptz
);

CREATE UNIQUE INDEX uq_solicitantes_numero_control
  ON solicitantes (lower(numero_control))
  WHERE tipo = 'estudiante' AND numero_control IS NOT NULL AND eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_solicitantes_correo
  ON solicitantes (lower(correo))
  WHERE correo IS NOT NULL AND eliminado_en IS NULL;
CREATE INDEX ix_solicitantes_tipo ON solicitantes (tipo) WHERE eliminado_en IS NULL;
CREATE TRIGGER trg_solicitantes_updated_at
  BEFORE UPDATE ON solicitantes FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE TABLE apartados (
  id                    bigserial PRIMARY KEY,
  folio                 text NOT NULL UNIQUE,
  inventario_id         bigint NOT NULL REFERENCES inventario(id) ON DELETE RESTRICT,
  cantidad              integer NOT NULL CHECK (cantidad > 0),
  solicitante_id        bigint NOT NULL REFERENCES solicitantes(id) ON DELETE RESTRICT,
  area_id               bigint NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  fecha_solicitud       timestamptz NOT NULL DEFAULT now(),
  fecha_limite          timestamptz NOT NULL,
  estado                text NOT NULL DEFAULT 'pendiente_autorizacion'
                        CHECK (estado IN ('pendiente_autorizacion', 'autorizado', 'apartado',
                                          'entregado_prestamo', 'cancelado', 'vencido')),
  autorizado_por        bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  autorizado_en         timestamptz,
  confirmado_por        bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  confirmado_en         timestamptz,
  cancelado_por         bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  cancelado_en          timestamptz,
  motivo_cancelacion    text,
  creado_por            bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  creado_en             timestamptz NOT NULL DEFAULT now(),
  actualizado_en        timestamptz NOT NULL DEFAULT now(),
  observaciones         text,
  CONSTRAINT chk_apartados_fecha_limite CHECK (fecha_limite > fecha_solicitud)
);

CREATE INDEX ix_apartados_estado ON apartados (estado, fecha_limite);
CREATE INDEX ix_apartados_inventario ON apartados (inventario_id, creado_en DESC);
CREATE INDEX ix_apartados_solicitante ON apartados (solicitante_id, creado_en DESC);
CREATE INDEX ix_apartados_vencimiento ON apartados (fecha_limite)
  WHERE estado IN ('pendiente_autorizacion', 'autorizado', 'apartado');
CREATE TRIGGER trg_apartados_updated_at
  BEFORE UPDATE ON apartados FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE FUNCTION sigai_validar_transicion_apartado()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    IF (OLD.estado, NEW.estado) NOT IN (
      ('pendiente_autorizacion', 'autorizado'),
      ('pendiente_autorizacion', 'cancelado'),
      ('pendiente_autorizacion', 'vencido'),
      ('autorizado', 'apartado'),
      ('autorizado', 'cancelado'),
      ('autorizado', 'vencido'),
      ('apartado', 'entregado_prestamo'),
      ('apartado', 'cancelado'),
      ('apartado', 'vencido'),
      ('vencido', 'cancelado')
    ) THEN
      RAISE EXCEPTION 'Transición de apartado no permitida: % → %', OLD.estado, NEW.estado
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_apartados_transiciones
  BEFORE UPDATE ON apartados FOR EACH ROW EXECUTE FUNCTION sigai_validar_transicion_apartado();

CREATE TABLE apartado_unidades (
  id            bigserial PRIMARY KEY,
  apartado_id   bigint NOT NULL REFERENCES apartados(id) ON DELETE CASCADE,
  unidad_id     bigint NOT NULL REFERENCES inventario_unidades(id) ON DELETE RESTRICT,
  estado        text NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'liberado', 'entregado')),
  creado_en     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_apartado_unidad UNIQUE (apartado_id, unidad_id)
);

-- Una unidad individualizada solo puede estar reservada en un apartado activo a la vez.
CREATE UNIQUE INDEX uq_unidad_apartada_activa
  ON apartado_unidades (unidad_id) WHERE estado = 'activo';
CREATE INDEX ix_apartado_unidades_apartado ON apartado_unidades (apartado_id);
