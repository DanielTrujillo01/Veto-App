SET search_path TO veto, public;

CREATE TABLE consulta_media (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    consulta_id    uuid NOT NULL REFERENCES consulta(id),
    url            text NOT NULL CHECK (url ~ '^https://')
);
