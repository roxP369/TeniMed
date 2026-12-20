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
