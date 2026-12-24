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

CREATE TABLE IF NOT EXISTS pacientes (
 id serial PRIMARY KEY,
 nombre text NOT NULL,
 nacimiento date,
 telefono varchar(10),
 correo text,
 principal boolean NOT NULL DEFAULT false,
 CHECK (NOT principal OR telefono IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS titular_telefono ON pacientes(telefono) WHERE principal;
CREATE INDEX IF NOT EXISTS contacto_paciente ON pacientes(telefono);
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS paciente_id int REFERENCES pacientes(id);
-- Solo una recuperación demuestra que dos turnos anteriores pertenecen a la misma persona.
DO $migracion$
DECLARE turno record; folio int;
BEGIN
 FOR turno IN SELECT id,paciente,origen_id FROM turnos WHERE paciente_id IS NULL ORDER BY id LOOP
   SELECT paciente_id INTO folio FROM turnos WHERE id=turno.origen_id;
   IF folio IS NULL THEN
     INSERT INTO pacientes(nombre) VALUES (turno.paciente) RETURNING id INTO folio;
   END IF;
   UPDATE turnos SET paciente_id=folio WHERE id=turno.id;
 END LOOP;
END $migracion$;
ALTER TABLE turnos ALTER COLUMN paciente_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS turno_activo_por_paciente ON turnos(paciente_id)
 WHERE estado IN ('pendiente','confirmada');
DROP INDEX IF EXISTS paciente_activo;

CREATE OR REPLACE VIEW agenda_turnos AS
 SELECT t.id,t.fecha,t.sede,t.inicio,t.paciente,t.estado,t.creado,t.plazo,t.origen_id, CASE WHEN estado IN ('pendiente','expirada') THEN
  LEAST(creado + plazo * interval '1 hour',
    ((fecha::date + (inicio - 30) * interval '1 minute') AT TIME ZONE 'America/Mexico_City'))
 END AS vence,t.paciente_id
 FROM turnos t;

-- El horario inicial se instala una sola vez, incluso si después se cierran todos los días.
CREATE TABLE IF NOT EXISTS semana_consultorio (
 id int PRIMARY KEY CHECK(id=1),
 revision int NOT NULL DEFAULT 1,
 traslado int NOT NULL DEFAULT 0 CHECK(traslado BETWEEN 0 AND 1440),
 franjas jsonb NOT NULL CHECK(jsonb_typeof(franjas)='array')
);
INSERT INTO semana_consultorio(id,franjas)
 SELECT 1,jsonb_agg(jsonb_build_object('dia',dia,'sede',sede,'inicio',inicio,'fin',fin) ORDER BY dia,inicio)
 FROM (VALUES (1,'Pachuca',480,600),(3,'Pachuca',480,600),(5,'Pachuca',480,600),
 (1,'Actopan',810,1080),(2,'Actopan',810,1080),(3,'Actopan',810,1080),
 (4,'Actopan',810,1080),(5,'Actopan',810,1080)) AS base(dia,sede,inicio,fin)
 ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS excepciones_agenda (
 id serial PRIMARY KEY,
 tipo text NOT NULL CHECK(tipo IN ('extra','vacaciones')),
 sede text NOT NULL CHECK(sede IN ('Pachuca','Actopan','Ambas')),
 desde date NOT NULL, hasta date NOT NULL CHECK(hasta>=desde),
 inicio int NOT NULL, fin int NOT NULL,
 privado boolean NOT NULL DEFAULT true,
 CHECK(inicio>=0 AND inicio<fin AND fin<=1440 AND inicio%30=0 AND fin%30=0),
 CHECK((tipo='extra' AND desde=hasta AND sede<>'Ambas') OR
       (tipo='vacaciones' AND inicio=0 AND fin=1440))
);
