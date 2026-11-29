SET search_path TO veto, public;

-- Corrige la validación de consultas especificando explícitamente
-- el esquema de las tablas utilizadas por la función.

CREATE OR REPLACE FUNCTION veto.fn_consulta_validar()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM veto.cita c
        JOIN veto.veterinario v
            ON v.aliado_id = c.aliado_id
        WHERE c.id = NEW.cita_id
          AND v.id = NEW.veterinario_id
    ) THEN
        RAISE EXCEPTION
            'El veterinario responsable debe pertenecer al aliado de la cita'
            USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM veto.cita
        WHERE id = NEW.cita_id
          AND estado = 'PENDIENTE'
    ) THEN
        RAISE EXCEPTION
            'La cita está pendiente de aceptación'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$function$;