SET search_path TO veto, public;

ALTER TABLE mascota_adopcion_media
    ADD COLUMN moderacion estado_moderacion NOT NULL DEFAULT 'PUBLICADO';

DROP VIEW v_catalogo_adopcion;
CREATE VIEW v_catalogo_adopcion AS
SELECT m.id, m.nombre, e.nombre AS especie, m.especie_id, m.edad_meses, m.sexo, m.tamano,
       m.ubicacion, m.descripcion,
       COALESCE(media.fotos, ARRAY[]::text[]) AS fotos,
       media.video_url
  FROM mascota_adopcion m
  JOIN especie e ON e.id = m.especie_id
  JOIN aliado f  ON f.id = m.fundacion_id
  LEFT JOIN LATERAL (
      SELECT array_agg(mm.url ORDER BY mm.posicion, mm.id)
                 FILTER (WHERE mm.tipo = 'FOTO' AND mm.moderacion = 'PUBLICADO') AS fotos,
             max(mm.url) FILTER (WHERE mm.tipo = 'VIDEO' AND mm.moderacion = 'PUBLICADO') AS video_url
        FROM mascota_adopcion_media mm
       WHERE mm.mascota_adopcion_id = m.id
  ) media ON true
 WHERE m.estado = 'DISPONIBLE' AND f.estado = 'ACTIVO';