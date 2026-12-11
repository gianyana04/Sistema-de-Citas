BEGIN;

ALTER TABLE citas
    ADD COLUMN IF NOT EXISTS codigo UUID NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS cliente_dni VARCHAR(8) CHECK (cliente_dni ~ '^[0-9]{8}$'),
    ADD COLUMN IF NOT EXISTS cancelada BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE citas DROP CONSTRAINT IF EXISTS citas_fecha_hora_key;
CREATE UNIQUE INDEX IF NOT EXISTS citas_codigo_unico ON citas (codigo);
CREATE UNIQUE INDEX IF NOT EXISTS citas_horario_activo ON citas (fecha_hora) WHERE NOT cancelada;
CREATE INDEX IF NOT EXISTS citas_cliente_dni ON citas (cliente_dni);

CREATE TABLE IF NOT EXISTS personal (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario VARCHAR(64) NOT NULL UNIQUE,
    clave_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
    token_hash BYTEA PRIMARY KEY,
    personal_id BIGINT NOT NULL REFERENCES personal (id) ON DELETE CASCADE,
    expira_en TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS sesiones_personal ON sesiones (personal_id);

COMMIT;
