-- Etapa 1: sesiones revocables, auditoría inmutable y configuración institucional.

CREATE TABLE sesiones (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id          bigint NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash          text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  creado_en           timestamptz NOT NULL DEFAULT now(),
  expira_en           timestamptz NOT NULL CHECK (expira_en > creado_en),
  ultima_actividad_en timestamptz NOT NULL DEFAULT now(),
  cerrada_en          timestamptz,
  ip                  text,
  user_agent          text
);

CREATE INDEX ix_sesiones_usuario_activas
  ON sesiones (usuario_id) WHERE cerrada_en IS NULL;
CREATE INDEX ix_sesiones_expira ON sesiones (expira_en);

CREATE TABLE auditoria (
  id                bigserial PRIMARY KEY,
  usuario_id        bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  accion            text NOT NULL,
  modulo            text NOT NULL,
  entidad           text,
  entidad_id        text,
  descripcion       text NOT NULL,
  valores_anteriores jsonb,
  valores_nuevos    jsonb,
  ip                text,
  user_agent        text,
  creado_en         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_auditoria_creado ON auditoria (creado_en DESC);
CREATE INDEX ix_auditoria_usuario ON auditoria (usuario_id, creado_en DESC);
CREATE INDEX ix_auditoria_entidad ON auditoria (entidad, entidad_id);

CREATE TRIGGER trg_auditoria_inmutable
  BEFORE UPDATE OR DELETE ON auditoria
  FOR EACH ROW EXECUTE FUNCTION sigai_prevent_update_delete();

CREATE TABLE configuracion_institucion (
  clave           text PRIMARY KEY CHECK (length(btrim(clave)) > 0),
  valor           jsonb NOT NULL,
  actualizado_por bigint REFERENCES usuarios(id) ON DELETE SET NULL,
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO configuracion_institucion (clave, valor) VALUES
  ('nombre_institucion', '"Institución Educativa"'::jsonb),
  ('nombre_sistema', '"SIGAI · Sistema Integral de Gestión de Activos Institucionales"'::jsonb),
  ('nombre_departamento', '"Departamento de Recursos"'::jsonb),
  ('color_acento', '"#173A5E"'::jsonb),
  ('horas_sesion', '8'::jsonb),
  ('alerta_vencimiento_horas', '24'::jsonb),
  ('intentos_login_maximos', '5'::jsonb),
  ('minutos_bloqueo_login', '15'::jsonb)
ON CONFLICT (clave) DO NOTHING;
