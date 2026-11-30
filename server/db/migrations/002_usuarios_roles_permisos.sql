-- Etapa 1: identidad, roles y permisos.

CREATE TABLE roles (
  id          bigserial PRIMARY KEY,
  codigo      text NOT NULL CHECK (length(btrim(codigo)) BETWEEN 3 AND 60),
  nombre      text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 3 AND 100),
  descripcion text,
  activo      boolean NOT NULL DEFAULT true,
  creado_en   timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_roles_codigo UNIQUE (codigo),
  CONSTRAINT uq_roles_nombre UNIQUE (nombre)
);

CREATE TABLE permisos (
  id          bigserial PRIMARY KEY,
  codigo      text NOT NULL CHECK (codigo ~ '^[a-z_]+(\.[a-z_]+)$'),
  nombre      text NOT NULL,
  modulo      text NOT NULL,
  descripcion text,
  CONSTRAINT uq_permisos_codigo UNIQUE (codigo)
);

CREATE TABLE rol_permisos (
  rol_id      bigint NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permiso_id  bigint NOT NULL REFERENCES permisos(id) ON DELETE CASCADE,
  PRIMARY KEY (rol_id, permiso_id)
);

CREATE TABLE usuarios (
  id                      bigserial PRIMARY KEY,
  nombre                  text NOT NULL CHECK (length(btrim(nombre)) >= 2),
  apellidos               text NOT NULL CHECK (length(btrim(apellidos)) >= 2),
  nombre_usuario          text NOT NULL CHECK (length(btrim(nombre_usuario)) BETWEEN 3 AND 60),
  correo                  text NOT NULL CHECK (correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  password_hash           text NOT NULL,
  password_actualizado_en timestamptz NOT NULL DEFAULT now(),
  rol_id                  bigint NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  activo                  boolean NOT NULL DEFAULT true,
  debe_cambiar_password   boolean NOT NULL DEFAULT true,
  ultimo_acceso           timestamptz,
  intentos_fallidos       integer NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta         timestamptz,
  creado_en               timestamptz NOT NULL DEFAULT now(),
  actualizado_en          timestamptz NOT NULL DEFAULT now(),
  eliminado_en            timestamptz
);

CREATE UNIQUE INDEX uq_usuarios_nombre_usuario
  ON usuarios (lower(nombre_usuario)) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_usuarios_correo
  ON usuarios (lower(correo)) WHERE eliminado_en IS NULL;
CREATE INDEX ix_usuarios_rol ON usuarios (rol_id) WHERE eliminado_en IS NULL;
CREATE INDEX ix_rol_permisos_permiso ON rol_permisos (permiso_id);

CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON roles FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();
CREATE TRIGGER trg_usuarios_updated_at
  BEFORE UPDATE ON usuarios FOR EACH ROW EXECUTE FUNCTION sigai_set_updated_at();
