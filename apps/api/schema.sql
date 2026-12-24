CREATE TABLE IF NOT EXISTS personal (
 id int PRIMARY KEY CHECK(id=1), salt text NOT NULL, clave text NOT NULL
);
CREATE TABLE IF NOT EXISTS turnos (
 id serial PRIMARY KEY, fecha varchar(10) NOT NULL, sede text NOT NULL CHECK(sede IN ('Actopan','Pachuca')),
 inicio int NOT NULL CHECK(inicio>=0 AND inicio<1440 AND inicio%30=0),
 paciente text NOT NULL,
 estado text NOT NULL CHECK(estado IN ('pendiente','confirmada','cancelada','rechazada')),
 creado timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS horario_unico ON turnos(fecha,inicio)
 WHERE estado IN ('pendiente','confirmada');
CREATE UNIQUE INDEX IF NOT EXISTS paciente_activo ON turnos(lower(paciente))
 WHERE estado IN ('pendiente','confirmada');
CREATE TABLE IF NOT EXISTS bloqueos (
 id serial PRIMARY KEY, fecha varchar(10) NOT NULL,
 inicio int NOT NULL CHECK(inicio>=0), fin int NOT NULL CHECK(fin>inicio AND fin<=1440),
 origen text NOT NULL CHECK(origen IN ('interno','externo')),
 UNIQUE(fecha,inicio,fin,origen)
);

CREATE TABLE IF NOT EXISTS reglas_agenda (
 id int PRIMARY KEY CHECK (id=1),
 plazo int NOT NULL DEFAULT 24 CHECK (plazo BETWEEN 1 AND 168),
 anticipacion int NOT NULL DEFAULT 2 CHECK (anticipacion BETWEEN 1 AND 168)
);
INSERT INTO reglas_agenda(id) VALUES (1) ON CONFLICT DO NOTHING;

-- Las solicitudes anteriores al cambio conservan su fecha de creación.
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS plazo int NOT NULL DEFAULT 24;
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS origen_id int UNIQUE REFERENCES turnos(id);
ALTER TABLE turnos DROP CONSTRAINT IF EXISTS turnos_estado_check;
ALTER TABLE turnos ADD CONSTRAINT turnos_estado_check
 CHECK (estado IN ('pendiente','confirmada','cancelada','rechazada','expirada'));

CREATE OR REPLACE VIEW agenda_turnos AS
 SELECT t.*, CASE WHEN estado IN ('pendiente','expirada') THEN
  LEAST(creado + plazo * interval '1 hour',
    ((fecha::date + (inicio - 30) * interval '1 minute') AT TIME ZONE 'America/Mexico_City'))
 END AS vence
 FROM turnos t;
