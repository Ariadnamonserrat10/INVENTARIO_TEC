-- Etapa 2: catálogos configurables, inventario, unidades individualizadas y movimientos.

CREATE TABLE areas (
  id          bigserial PRIMARY KEY,
  codigo      text NOT NULL CHECK (length(btrim(codigo)) BETWEEN 2 AND 30),
  nombre      text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  descripcion text,
  activo      boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_areas_codigo UNIQUE (codigo),
  CONSTRAINT uq_areas_nombre UNIQUE (nombre)
);

CREATE TABLE unidades_medida (
  id      bigserial PRIMARY KEY,
  codigo  text NOT NULL UNIQUE CHECK (length(btrim(codigo)) BETWEEN 1 AND 20),
  nombre  text NOT NULL UNIQUE,
  activo  boolean NOT NULL DEFAULT true
);

CREATE TABLE categorias (
  id            bigserial PRIMARY KEY,
  codigo        text NOT NULL CHECK (length(btrim(codigo)) BETWEEN 2 AND 30),
  nombre        text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  descripcion   text,
  prefijo_folio text NOT NULL DEFAULT 'INV' CHECK (prefijo_folio ~ '^[A-Z]{2,8}$'),
  activo        boolean NOT NULL DEFAULT true,
  creado_en     timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_categorias_codigo UNIQUE (codigo),
  CONSTRAINT uq_categorias_nombre UNIQUE (nombre)
);

CREATE TABLE subcategorias (
  id          bigserial PRIMARY KEY,
  categoria_id bigint NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  codigo      text NOT NULL CHECK (length(btrim(codigo)) BETWEEN 2 AND 30),
  nombre      text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  activo      boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_subcategorias_codigo UNIQUE (codigo),
  CONSTRAINT uq_subcategorias_por_categoria UNIQUE (categoria_id, nombre)
);
CREATE INDEX ix_subcategorias_categoria ON subcategorias (categoria_id);

CREATE TABLE ubicaciones (
  id                  bigserial PRIMARY KEY,
  area_id             bigint REFERENCES areas(id) ON DELETE SET NULL,
  edificio            text,
  oficina             text,
  almacen             text,
  salon               text,
  ubicacion_especifica text,
  descripcion         text,
  activo              boolean NOT NULL DEFAULT true,
  creado_en           timestamptz NOT NULL DEFAULT now(),
  actualizado_en      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ubicaciones_area ON ubicaciones (area_id);

CREATE TABLE proveedores (
  id        bigserial PRIMARY KEY,
  nombre    text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 160),
  rfc       text,
  telefono  text,
  correo    text CHECK (correo IS NULL OR correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  direccion text,
  activo    boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_proveedores_nombre UNIQUE (nombre)
);

CREATE TABLE inventario (
  id                    bigserial PRIMARY KEY,
  codigo_inventario     text NOT NULL,
  nombre_articulo       text NOT NULL CHECK (length(btrim(nombre_articulo)) BETWEEN 2 AND 200),
  descripcion           text,
  categoria_id          bigint NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  subcategoria_id       bigint REFERENCES subcategorias(id) ON DELETE SET NULL,
  area_id               bigint NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  ubicacion_id          bigint REFERENCES ubicaciones(id) ON DELETE SET NULL,
  proveedor_id          bigint REFERENCES proveedores(id) ON DELETE SET NULL,
  responsable_resguardo text,
  tipo_control          text NOT NULL DEFAULT 'existencia' CHECK (tipo_control IN ('unidad', 'existencia')),
  marca                 text,
  modelo                text,
  numero_serie          text,
  unidad_medida_id      bigint REFERENCES unidades_medida(id) ON DELETE SET NULL,
  cantidad_total        integer NOT NULL DEFAULT 0 CHECK (cantidad_total >= 0),
  cantidad_disponible   integer NOT NULL DEFAULT 0 CHECK (cantidad_disponible >= 0),
  cantidad_apartada     integer NOT NULL DEFAULT 0 CHECK (cantidad_apartada >= 0),
  cantidad_prestada     integer NOT NULL DEFAULT 0 CHECK (cantidad_prestada >= 0),
  cantidad_danada       integer NOT NULL DEFAULT 0 CHECK (cantidad_danada >= 0),
  cantidad_extraviada   integer NOT NULL DEFAULT 0 CHECK (cantidad_extraviada >= 0),
  cantidad_mantenimiento integer NOT NULL DEFAULT 0 CHECK (cantidad_mantenimiento >= 0),
  cantidad_baja         integer NOT NULL DEFAULT 0 CHECK (cantidad_baja >= 0),
  estado                text NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'mantenimiento', 'baja', 'inactivo')),
  fecha_adquisicion     date,
  valor_adquisicion     numeric(14,2) CHECK (valor_adquisicion >= 0),
  imagen_url            text,
  observaciones         text,
  creado_por            bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en             timestamptz NOT NULL DEFAULT now(),
  actualizado_en        timestamptz NOT NULL DEFAULT now(),
  eliminado_en          timestamptz,
  CONSTRAINT uq_inventario_codigo UNIQUE (codigo_inventario)
);

CREATE UNIQUE INDEX uq_inventario_serie
  ON inventario (lower(numero_serie))
  WHERE numero_serie IS NOT NULL AND eliminado_en IS NULL;
CREATE INDEX ix_inventario_categoria ON inventario (categoria_id) WHERE eliminado_en IS NULL;
CREATE INDEX ix_inventario_area ON inventario (area_id) WHERE eliminado_en IS NULL;
CREATE INDEX ix_inventario_estado ON inventario (estado) WHERE eliminado_en IS NULL;
CREATE INDEX ix_inventario_nombre ON inventario (lower(nombre_articulo)) WHERE eliminado_en IS NULL;

CREATE FUNCTION sigai_validar_cantidades_inventario()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.cantidad_disponible <> NEW.cantidad_total
       - NEW.cantidad_apartada
       - NEW.cantidad_prestada
       - NEW.cantidad_danada
       - NEW.cantidad_extraviada
       - NEW.cantidad_mantenimiento
       - NEW.cantidad_baja THEN
    RAISE EXCEPTION 'Disponibilidad incoherente para el artículo %', NEW.codigo_inventario
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_inventario_cantidades
  BEFORE INSERT OR UPDATE ON inventario
  FOR EACH ROW EXECUTE FUNCTION sigai_validar_cantidades_inventario();
CREATE TRIGGER trg_inventario_updated_at
  BEFORE UPDATE ON inventario FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();

CREATE TABLE inventario_unidades (
  id                bigserial PRIMARY KEY,
  inventario_id     bigint NOT NULL REFERENCES inventario(id) ON DELETE CASCADE,
  codigo_individual text NOT NULL,
  numero_serie      text,
  estado            text NOT NULL DEFAULT 'disponible'
                    CHECK (estado IN ('disponible', 'apartada', 'prestada', 'danada', 'extraviada', 'mantenimiento', 'baja')),
  ubicacion_actual  text,
  observaciones     text,
  creado_en         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_unidades_codigo UNIQUE (codigo_individual)
);
CREATE UNIQUE INDEX uq_unidades_serie
  ON inventario_unidades (lower(numero_serie))
  WHERE numero_serie IS NOT NULL;
CREATE INDEX ix_unidades_inventario ON inventario_unidades (inventario_id);

CREATE TABLE folios (
  prefijo       text NOT NULL,
  anio          integer NOT NULL,
  consecutivo   integer NOT NULL CHECK (consecutivo > 0),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prefijo, anio)
);

CREATE FUNCTION sigai_siguiente_folio(p_prefijo text)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_anio integer := EXTRACT(YEAR FROM now())::integer;
  v_consecutivo integer;
BEGIN
  INSERT INTO folios (prefijo, anio, consecutivo)
  VALUES (p_prefijo, v_anio, 1)
  ON CONFLICT (prefijo, anio)
  DO UPDATE SET consecutivo = folios.consecutivo + 1, actualizado_en = now()
  RETURNING consecutivo INTO v_consecutivo;

  RETURN p_prefijo || '-' || v_anio::text || '-' || lpad(v_consecutivo::text, 4, '0');
END;
$$;

CREATE TABLE movimientos_inventario (
  id                bigserial PRIMARY KEY,
  folio             text NOT NULL UNIQUE,
  inventario_id     bigint NOT NULL REFERENCES inventario(id) ON DELETE RESTRICT,
  unidad_id         bigint REFERENCES inventario_unidades(id) ON DELETE SET NULL,
  tipo_movimiento   text NOT NULL CHECK (tipo_movimiento IN
    ('entrada', 'salida', 'ajuste', 'apartado', 'liberacion_apartado',
     'prestamo', 'devolucion', 'dano', 'extravio', 'recuperacion',
     'baja', 'transferencia', 'reparacion', 'reposicion')),
  cantidad          integer NOT NULL CHECK (cantidad > 0),
  usuario_id        bigint NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  area_origen_id    bigint REFERENCES areas(id) ON DELETE SET NULL,
  area_destino_id   bigint REFERENCES areas(id) ON DELETE SET NULL,
  motivo            text NOT NULL CHECK (length(btrim(motivo)) >= 4),
  observaciones     text,
  referencia_tipo   text,
  referencia_id     text,
  creado_en         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_movimientos_inventario ON movimientos_inventario (inventario_id, creado_en DESC);
CREATE INDEX ix_movimientos_usuario ON movimientos_inventario (usuario_id, creado_en DESC);
CREATE INDEX ix_movimientos_tipo ON movimientos_inventario (tipo_movimiento, creado_en DESC);

CREATE TRIGGER trg_movimientos_inmutables
  BEFORE UPDATE OR DELETE ON movimientos_inventario
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();
