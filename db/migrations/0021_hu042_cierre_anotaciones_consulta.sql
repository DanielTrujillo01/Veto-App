SET search_path TO veto, public;

CREATE OR REPLACE VIEW v_consulta_detalle AS
SELECT k.id,
       k.cita_id,
       k.veterinario_id,
       k.mascota_id,
       k.motivo_consulta,
       k.descripcion_propietario,
       k.estado_mental,
       k.condicion_corporal,
       k.comportamiento,
       k.estado_general,
       k.estado,
       k.cerrada_en,
       k.creado_en,
       sc.id AS signos_clinicos_id,
       sc.peso_kg,
       sc.temperatura_c,
       sc.frecuencia_cardiaca,
       sc.frecuencia_respiratoria,
       sc.pulso,
       sc.mucosas,
       sc.llenado_capilar_seg,
       sc.glucemia_mg_dl,
       sc.presion_arterial,
       sc.creado_en AS signos_clinicos_creado_en,
       c.aliado_id,
       c.inicio AS cita_inicio,
       c.fin    AS cita_fin,
       s.nombre AS servicio,
       m.nombre AS mascota_nombre,
       e.nombre AS especie,
       k.cerrada_por,
       uv.nombre AS veterinario_nombre,
       a.nombre  AS aliado_nombre,
       c.estado  AS cita_estado,
       c.recomendaciones,
       k.creado_por,
       k.actualizado_en,
       k.actualizado_por,
       pc.id AS plan_clinico_id,
       pc.lista_problemas,
       pc.diagnostico_presuntivo,
       pc.tratamiento,
       pc.examenes,
       pc.observaciones,
       pc.creado_en AS plan_clinico_creado_en,
       pc.actualizado_en AS plan_clinico_actualizado_en
  FROM consulta k
  JOIN cita c     ON c.id = k.cita_id
  JOIN servicio s ON s.id = c.servicio_id
  JOIN mascota m  ON m.id = k.mascota_id
  JOIN especie e  ON e.id = m.especie_id
  LEFT JOIN consulta_signos_clinicos sc ON sc.consulta_id = k.id
  LEFT JOIN consulta_plan_clinico pc ON pc.consulta_id = k.id
  JOIN veterinario v ON v.id = k.veterinario_id
  JOIN usuario uv ON uv.id = v.usuario_id
  JOIN aliado a ON a.id = c.aliado_id;

CREATE FUNCTION fn_consulta_cierre_validar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_usuario uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
BEGIN
    IF OLD.estado = 'CERRADA' THEN
        RAISE EXCEPTION 'La consulta está cerrada: registre una anotación de corrección'
            USING ERRCODE = '55000';
    END IF;
    IF NEW.estado = 'CERRADA' THEN
        IF NEW.cerrada_en IS NULL OR NEW.cerrada_por IS NULL OR NEW.cerrada_por <> v_usuario
           OR NOT EXISTS (
               SELECT 1 FROM veterinario v
                WHERE v.id = NEW.veterinario_id AND v.usuario_id = v_usuario AND v.activo
           ) THEN
            RAISE EXCEPTION 'Solo el veterinario responsable puede cerrar la consulta'
                USING ERRCODE = '23514';
        END IF;
    ELSIF NEW.cerrada_en IS NOT NULL OR NEW.cerrada_por IS NOT NULL THEN
        RAISE EXCEPTION 'Una consulta abierta no puede tener datos de cierre'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_consulta_cierre_validar
    BEFORE UPDATE OF estado, cerrada_en, cerrada_por ON consulta
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_cierre_validar();

CREATE FUNCTION fn_consulta_hija_abierta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_consulta_id uuid;
    v_estado estado_consulta;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.consulta_id IS DISTINCT FROM OLD.consulta_id THEN
        RAISE EXCEPTION 'No se puede trasladar información clínica entre consultas'
            USING ERRCODE = '55000';
    END IF;
    v_consulta_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.consulta_id ELSE NEW.consulta_id END;
    SELECT estado INTO v_estado FROM consulta WHERE id = v_consulta_id FOR UPDATE;
    IF v_estado IS DISTINCT FROM 'ABIERTA'::estado_consulta THEN
        RAISE EXCEPTION 'La consulta está cerrada: registre una anotación de corrección'
            USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_signos_consulta_abierta
    BEFORE INSERT OR UPDATE OR DELETE ON consulta_signos_clinicos
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_hija_abierta();
CREATE TRIGGER trg_plan_consulta_abierta
    BEFORE INSERT OR UPDATE OR DELETE ON consulta_plan_clinico
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_hija_abierta();
CREATE TRIGGER trg_media_consulta_abierta
    BEFORE INSERT OR UPDATE OR DELETE ON consulta_media
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_hija_abierta();
CREATE TRIGGER trg_control_consulta_abierta
    BEFORE UPDATE OR DELETE ON consulta_control
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_hija_abierta();

CREATE FUNCTION fn_consulta_anotacion_validar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_estado estado_consulta;
    v_usuario_veterinario uuid;
    v_usuario uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
    v_activo boolean;
BEGIN
    SELECT q.estado, v.usuario_id, v.activo
      INTO v_estado, v_usuario_veterinario, v_activo
      FROM consulta q
      JOIN veterinario v ON v.id = q.veterinario_id
     WHERE q.id = NEW.consulta_id
     FOR UPDATE OF q;

    IF v_estado IS DISTINCT FROM 'CERRADA'::estado_consulta THEN
        RAISE EXCEPTION 'Solo se pueden anotar correcciones en consultas cerradas'
            USING ERRCODE = '23514';
    END IF;
    IF NEW.autor_id <> v_usuario OR v_usuario_veterinario <> v_usuario OR NOT v_activo THEN
        RAISE EXCEPTION 'Solo el veterinario responsable puede anotar correcciones'
            USING ERRCODE = '23514';
    END IF;
    IF NEW.campo IS NULL OR length(btrim(NEW.campo)) = 0 OR length(NEW.campo) > 120
       OR length(btrim(NEW.texto)) = 0 OR length(NEW.texto) > 4000 THEN
        RAISE EXCEPTION 'La corrección requiere un campo y texto válidos'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_consulta_anotacion_validar
    BEFORE INSERT ON consulta_anotacion
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_anotacion_validar();
