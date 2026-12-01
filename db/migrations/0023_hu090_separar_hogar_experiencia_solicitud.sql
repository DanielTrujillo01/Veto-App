SET search_path TO veto, public;

ALTER TABLE solicitud_adopcion
    ADD COLUMN hogar jsonb,
    ADD COLUMN experiencia jsonb;

-- Migra el JSON combinado usado por HU-090; si los datos antiguos no tenían la forma anidada,
-- conserva el objeto como respuestas de hogar y deja experiencia vacía.
UPDATE solicitud_adopcion
   SET hogar = CASE
         WHEN jsonb_typeof(hogar_experiencia->'hogar') = 'object'
           THEN hogar_experiencia->'hogar'
         WHEN jsonb_typeof(hogar_experiencia) = 'object'
           THEN hogar_experiencia
         ELSE '{}'::jsonb
       END,
       experiencia = CASE
         WHEN jsonb_typeof(hogar_experiencia->'experiencia') = 'object'
           THEN hogar_experiencia->'experiencia'
         ELSE '{}'::jsonb
       END;

ALTER TABLE solicitud_adopcion
    ALTER COLUMN hogar SET NOT NULL,
    ALTER COLUMN experiencia SET NOT NULL,
    ADD CONSTRAINT solicitud_hogar_objeto CHECK (jsonb_typeof(hogar) = 'object'),
    ADD CONSTRAINT solicitud_experiencia_objeto CHECK (jsonb_typeof(experiencia) = 'object'),
    DROP COLUMN hogar_experiencia;
