SET search_path TO veto, public;

-- Las respuestas parciales no son solicitudes enviadas: se conservan por tutor y publicación
-- hasta que el tutor complete los tres pasos y cree solicitud_adopcion.
CREATE TABLE solicitud_adopcion_borrador (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mascota_adopcion_id  uuid NOT NULL REFERENCES mascota_adopcion(id) ON DELETE CASCADE,
    tutor_id             uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    datos_personales     jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(datos_personales) = 'object'),
    hogar                jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(hogar) = 'object'),
    experiencia          jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(experiencia) = 'object'),
    motivacion           text,
    actualizado_en       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (mascota_adopcion_id, tutor_id),
    CHECK (motivacion IS NULL OR length(btrim(motivacion)) BETWEEN 10 AND 2000)
);

CREATE INDEX solicitud_adopcion_borrador_tutor_idx ON solicitud_adopcion_borrador (tutor_id);
