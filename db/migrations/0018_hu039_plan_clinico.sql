SET search_path TO veto, public;

CREATE TABLE consulta_plan_clinico (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    consulta_id              uuid NOT NULL UNIQUE REFERENCES consulta(id),
    lista_problemas          text NOT NULL CHECK (length(btrim(lista_problemas)) > 0),
    diagnostico_presuntivo   text NOT NULL CHECK (length(btrim(diagnostico_presuntivo)) > 0),
    tratamiento              text,
    examenes                 text,
    observaciones            text,
    creado_en                timestamptz NOT NULL DEFAULT now(),
    actualizado_en           timestamptz NOT NULL DEFAULT now()
);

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
