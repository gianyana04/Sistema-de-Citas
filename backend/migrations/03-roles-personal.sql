ALTER TABLE personal ADD COLUMN IF NOT EXISTS rol TEXT NOT NULL DEFAULT 'personal'
    CHECK (rol IN ('personal', 'administrador'));
