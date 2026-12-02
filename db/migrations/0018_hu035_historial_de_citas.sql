SET search_path TO veto, public;

-- HU-035 (al finalizar una cita, queda registrada en el historial de la mascota).
--
-- El historial no es una tabla (no se duplican datos): es la vista v_historial_mascota, una fila
-- por cita. Por eso, al finalizar la cita (HU-032), su entrada aparece sola y siempre refleja los
-- datos vigentes (recomendaciones, registro clínico de HU-017). No puede duplicarse: hay una
-- fila por cita y como máximo una consulta por cita (consulta.cita_id es UNIQUE). Reintentar
-- la finalización responde 409 (la cita ya está FINALIZADA) y no cambia nada.
--
-- Hasta ahora la vista solo tenía las citas FINALIZADAS. Ahora tiene todas las citas ya cerradas
-- con su estado real (FINALIZADA, NO_ASISTIO o CANCELADA), para que el historial del tutor
-- (HU-011) muestre cada evento con su estado; una cita que no se finalizó nunca aparece como
-- finalizada. Las citas PENDIENTE o AGENDADA no están (siguen en "Mis citas").
-- Las columnas nuevas van al final para no cambiar las que ya se usan.
CREATE OR REPLACE VIEW v_historial_mascota AS
SELECT c.mascota_id, c.id AS cita_id, c.inicio AS fecha, s.nombre AS servicio,
       a.nombre AS aliado, c.recomendaciones, k.id AS consulta_id, k.estado AS estado_consulta,
       c.estado, c.fin, uv.nombre AS veterinario, c.aliado_id, c.tutor_id
  FROM cita c
  JOIN servicio s            ON s.id = c.servicio_id
  JOIN aliado a              ON a.id = c.aliado_id
  LEFT JOIN veterinario v    ON v.id = c.veterinario_id
  LEFT JOIN usuario uv       ON uv.id = v.usuario_id
  LEFT JOIN consulta k       ON k.cita_id = c.id
 WHERE c.estado IN ('FINALIZADA', 'NO_ASISTIO', 'CANCELADA');
