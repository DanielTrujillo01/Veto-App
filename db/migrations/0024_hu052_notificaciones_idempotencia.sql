SET search_path TO veto, public;

ALTER TABLE notificacion
    ADD COLUMN evento_clave text;

UPDATE notificacion
   SET evento_clave = 'legado:' || id::text;

ALTER TABLE notificacion
    ALTER COLUMN evento_clave SET NOT NULL;

CREATE UNIQUE INDEX notificacion_usuario_evento_unico
    ON notificacion (usuario_id, evento_clave);
