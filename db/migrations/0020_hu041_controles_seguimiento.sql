SET search_path TO veto, public;

CREATE TABLE consulta_control (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    consulta_id    uuid NOT NULL REFERENCES consulta(id),
    bloqueo_id    uuid NOT NULL UNIQUE REFERENCES bloqueo_agenda(id),
    creado_en     timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX consulta_control_consulta_idx ON consulta_control (consulta_id);

CREATE FUNCTION fn_consulta_control_validar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_veterinario_consulta uuid;
    v_aliado_consulta      uuid;
    v_veterinario_bloqueo  uuid;
    v_aliado_bloqueo       uuid;
    v_inicio               timestamptz;
    v_fin                  timestamptz;
    v_estado               estado_consulta;
BEGIN
    SELECT q.veterinario_id, c.aliado_id, q.estado
      INTO v_veterinario_consulta, v_aliado_consulta, v_estado
      FROM consulta q JOIN cita c ON c.id = q.cita_id
     WHERE q.id = NEW.consulta_id;

    SELECT veterinario_id, aliado_id, inicio, fin
      INTO v_veterinario_bloqueo, v_aliado_bloqueo, v_inicio, v_fin
      FROM bloqueo_agenda WHERE id = NEW.bloqueo_id;

    IF v_veterinario_consulta IS NULL OR v_veterinario_consulta <> v_veterinario_bloqueo
       OR v_aliado_consulta <> v_aliado_bloqueo THEN
        RAISE EXCEPTION 'El control y su horario deben pertenecer al veterinario de la consulta'
            USING ERRCODE = '23514';
    END IF;
    IF v_estado <> 'ABIERTA' THEN
        RAISE EXCEPTION 'No se pueden programar controles en una consulta cerrada'
            USING ERRCODE = '23514';
    END IF;
    IF v_inicio <= now() OR v_fin - v_inicio <> interval '1 hour' THEN
        RAISE EXCEPTION 'El control debe ser futuro y ocupar exactamente una hora'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_consulta_control_validar
    BEFORE INSERT OR UPDATE ON consulta_control
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_control_validar();
