SET search_path TO veto, public;

-- HU-017 (generar la historia clínica de una mascota), que incluye la anamnesis de HU-037.
--
-- La historia clínica NO es una tabla: es el encabezado (tutor y mascota) más las atenciones de la
-- mascota, unidas por el id de cada cita. El registro clínico de cada atención es la fila de
-- `consulta` de esa cita (una por cita).
--
-- Ya existe y NO se vuelve a implementar aquí:
--   * consulta.veterinario_id (el responsable) y los campos de anamnesis (0001).
--   * Una consulta por cita, cerrada = inmutable y sin borrado (trg_consulta_inmutable, 0001).
--   * Cerrar exige cerrada_en y cerrada_por (CHECK de 0001).
--   * No hay consulta sobre una cita PENDIENTE (fn_consulta_validar, 0005).
-- La hora de la cita (que ya haya empezado) la comprueba la API, por la misma razón que en 0014.

-- 1. Quién generó el registro (el veterinario o el administrador que eligió al responsable) y
--    quién lo modificó por última vez. creado_por toma el usuario de la transacción (app.usuario_id).
ALTER TABLE consulta
    ADD COLUMN creado_por     uuid REFERENCES usuario(id)
        DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
    ADD COLUMN actualizado_en timestamptz,
    ADD COLUMN actualizado_por uuid REFERENCES usuario(id);

-- 2. Largo de los textos (mismas reglas que @veto/shared): el motivo es obligatorio y todos
--    admiten hasta 2000 caracteres. NOT VALID: se exige desde ahora sin revisar filas antiguas.
ALTER TABLE consulta
    ADD CONSTRAINT consulta_motivo_largo
        CHECK (char_length(motivo_consulta) BETWEEN 1 AND 2000) NOT VALID,
    ADD CONSTRAINT consulta_textos_largo CHECK (
        (descripcion_propietario IS NULL OR char_length(descripcion_propietario) BETWEEN 1 AND 2000)
        AND (estado_mental IS NULL OR char_length(estado_mental) BETWEEN 1 AND 2000)
        AND (condicion_corporal IS NULL OR char_length(condicion_corporal) BETWEEN 1 AND 2000)
        AND (comportamiento IS NULL OR char_length(comportamiento) BETWEEN 1 AND 2000)
        AND (estado_general IS NULL OR char_length(estado_general) BETWEEN 1 AND 2000)) NOT VALID;

-- 3. El responsable debe ser un veterinario ACTIVO del aliado de la cita, también cuando se
--    cambia mientras el registro está abierto. Solo se registra sobre una cita AGENDADA (en curso)
--    o FINALIZADA: no sobre una pendiente, cancelada o en la que la mascota no asistió.
CREATE OR REPLACE FUNCTION fn_consulta_validar() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_estado estado_cita;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM cita c JOIN veterinario v ON v.aliado_id = c.aliado_id
                    WHERE c.id = NEW.cita_id AND v.id = NEW.veterinario_id AND v.activo) THEN
        RAISE EXCEPTION 'El veterinario responsable debe ser un veterinario activo del aliado de la cita'
            USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'INSERT' THEN
        SELECT estado INTO v_estado FROM cita WHERE id = NEW.cita_id;
        IF v_estado = 'PENDIENTE' THEN
            RAISE EXCEPTION 'La cita está pendiente de aceptación' USING ERRCODE = '23514';
        END IF;
        IF v_estado NOT IN ('AGENDADA', 'FINALIZADA') THEN
            RAISE EXCEPTION 'No se registra historia clínica de una cita %', v_estado USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER trg_consulta_validar ON consulta;
CREATE TRIGGER trg_consulta_validar BEFORE INSERT OR UPDATE OF veterinario_id ON consulta
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_validar();

-- 4. Cada modificación de un registro abierto guarda cuándo y quién (app.usuario_id).
CREATE FUNCTION fn_consulta_auditar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.actualizado_en  := now();
    NEW.actualizado_por := nullif(current_setting('app.usuario_id', true), '')::uuid;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_consulta_auditar BEFORE UPDATE ON consulta
    FOR EACH ROW EXECUTE FUNCTION fn_consulta_auditar();

-- 5. v_consulta_detalle (0003) suma, al final, lo que la historia clínica muestra de cada
--    atención: responsable, aliado, estado de la cita, recomendaciones y la trazabilidad.
DO $$
BEGIN
    -- Algunas bases ya tienen 0018/0021 aplicadas aunque 0017 se haya agregado después.
    -- En ese caso, conservar también las columnas del plan antes de anexar las nuevas.
    IF to_regclass('veto.consulta_plan_clinico') IS NOT NULL THEN
        EXECUTE $view$
            CREATE OR REPLACE VIEW v_consulta_detalle AS
            SELECT k.id, k.cita_id, k.veterinario_id, k.mascota_id,
                   k.motivo_consulta, k.descripcion_propietario, k.estado_mental,
                   k.condicion_corporal, k.comportamiento, k.estado_general,
                   k.estado, k.cerrada_en, k.creado_en,
                   sc.id AS signos_clinicos_id, sc.peso_kg, sc.temperatura_c,
                   sc.frecuencia_cardiaca, sc.frecuencia_respiratoria, sc.pulso,
                   sc.mucosas, sc.llenado_capilar_seg, sc.glucemia_mg_dl,
                   sc.presion_arterial, sc.creado_en AS signos_clinicos_creado_en,
                   c.aliado_id, c.inicio AS cita_inicio, c.fin AS cita_fin,
                   s.nombre AS servicio, m.nombre AS mascota_nombre, e.nombre AS especie,
                   pc.id AS plan_clinico_id, pc.lista_problemas, pc.diagnostico_presuntivo,
                   pc.tratamiento, pc.examenes, pc.observaciones,
                   pc.creado_en AS plan_clinico_creado_en,
                   pc.actualizado_en AS plan_clinico_actualizado_en,
                   k.cerrada_por,
                   uv.nombre AS veterinario_nombre, a.nombre AS aliado_nombre,
                   c.estado AS cita_estado, c.recomendaciones, k.creado_por,
                   k.actualizado_en, k.actualizado_por
              FROM consulta k
              JOIN cita c ON c.id = k.cita_id
              JOIN servicio s ON s.id = c.servicio_id
              JOIN mascota m ON m.id = k.mascota_id
              JOIN especie e ON e.id = m.especie_id
              LEFT JOIN consulta_signos_clinicos sc ON sc.consulta_id = k.id
              LEFT JOIN consulta_plan_clinico pc ON pc.consulta_id = k.id
              JOIN veterinario v ON v.id = k.veterinario_id
              JOIN usuario uv ON uv.id = v.usuario_id
              JOIN aliado a ON a.id = c.aliado_id
        $view$;
    ELSE
        EXECUTE $view$
            CREATE OR REPLACE VIEW v_consulta_detalle AS
            SELECT k.id, k.cita_id, k.veterinario_id, k.mascota_id,
                   k.motivo_consulta, k.descripcion_propietario, k.estado_mental,
                   k.condicion_corporal, k.comportamiento, k.estado_general,
                   k.estado, k.cerrada_en, k.creado_en,
                   sc.id AS signos_clinicos_id, sc.peso_kg, sc.temperatura_c,
                   sc.frecuencia_cardiaca, sc.frecuencia_respiratoria, sc.pulso,
                   sc.mucosas, sc.llenado_capilar_seg, sc.glucemia_mg_dl,
                   sc.presion_arterial, sc.creado_en AS signos_clinicos_creado_en,
                   c.aliado_id, c.inicio AS cita_inicio, c.fin AS cita_fin,
                   s.nombre AS servicio, m.nombre AS mascota_nombre, e.nombre AS especie,
                   k.cerrada_por, uv.nombre AS veterinario_nombre, a.nombre AS aliado_nombre,
                   c.estado AS cita_estado, c.recomendaciones, k.creado_por,
                   k.actualizado_en, k.actualizado_por
              FROM consulta k
              JOIN cita c ON c.id = k.cita_id
              JOIN servicio s ON s.id = c.servicio_id
              JOIN mascota m ON m.id = k.mascota_id
              JOIN especie e ON e.id = m.especie_id
              LEFT JOIN consulta_signos_clinicos sc ON sc.consulta_id = k.id
              JOIN veterinario v ON v.id = k.veterinario_id
              JOIN usuario uv ON uv.id = v.usuario_id
              JOIN aliado a ON a.id = c.aliado_id
        $view$;
    END IF;
END $$;

-- 6. Encabezado de la historia clínica: datos de la mascota y de su tutor (con el documento de
--    0016). Solo de lectura; la API filtra siempre por quien puede verla (el tutor o un aliado
--    que tiene o tuvo una cita con la mascota).
CREATE VIEW v_historia_clinica_encabezado AS
SELECT m.id AS mascota_id,
       m.nombre,
       m.especie_id,
       e.nombre AS especie,
       m.sexo,
       m.raza,
       m.fecha_nacimiento,
       m.edad_meses,
       m.color,
       m.peso_kg,
       m.chip,
       u.id AS tutor_id,
       u.nombre AS tutor_nombre,
       u.tipo_documento AS tutor_tipo_documento,
       u.numero_documento AS tutor_numero_documento,
       u.celular AS tutor_celular,
       u.correo::text AS tutor_correo
  FROM mascota m
  JOIN especie e ON e.id = m.especie_id
  JOIN usuario u ON u.id = m.tutor_id;
