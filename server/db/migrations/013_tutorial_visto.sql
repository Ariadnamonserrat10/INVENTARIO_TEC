-- Registro de onboarding por usuario, sin afectar la configuración institucional.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS tutorial_visto boolean NOT NULL DEFAULT false;
