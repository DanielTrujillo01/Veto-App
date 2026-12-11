-- HU-061: una reseña por cita finalizada y la identidad ligada a la cita de origen.
SET search_path TO veto, public;

CREATE UNIQUE INDEX cita_id_tutor_aliado_unique
    ON cita (id, tutor_id, aliado_id);

CREATE TABLE resena (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cita_id      uuid NOT NULL UNIQUE,
    tutor_id     uuid NOT NULL,
    aliado_id    uuid NOT NULL,
    calificacion smallint NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
    comentario   varchar(500),
    moderacion   estado_moderacion NOT NULL DEFAULT 'PUBLICADO',
    creada_en    timestamptz NOT NULL DEFAULT now(),
    actualizada_en timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT resena_cita_tutor_aliado_fk
        FOREIGN KEY (cita_id, tutor_id, aliado_id)
        REFERENCES cita (id, tutor_id, aliado_id)
        ON DELETE CASCADE,
    CONSTRAINT resena_comentario_no_vacio CHECK (comentario IS NULL OR length(btrim(comentario)) > 0)
);

CREATE INDEX resena_aliado_moderacion_idx ON resena (aliado_id, moderacion);
