CREATE TABLE IF NOT EXISTS citas (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha_hora TIMESTAMPTZ NOT NULL UNIQUE,
    cliente_nombre VARCHAR(80) NOT NULL,
    cliente_apellido VARCHAR(80) NOT NULL,
    cliente_telefono VARCHAR(25) NOT NULL,
    cliente_correo VARCHAR(254) NOT NULL,
    cliente_direccion VARCHAR(200) NOT NULL,
    mascota_nombre VARCHAR(80) NOT NULL,
    mascota_raza VARCHAR(80) NOT NULL,
    mascota_edad SMALLINT NOT NULL CHECK (mascota_edad BETWEEN 0 AND 32767)
);
