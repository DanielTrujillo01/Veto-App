-- Datos deterministas para desarrollo local. Ejecutados solo por db/seed-local.mjs,
-- que rechaza cualquier host distinto al servicio Compose db.
-- Un segundo arranque no duplica filas ni reinicia cambios hechos manualmente.

INSERT INTO usuario (id, nombre, celular, correo, password_hash, rol, estado)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'Tutor Demo', '3000000001', 'tutor@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'TUTOR', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000002', 'Clínica Demo', '3000000002', 'clinica@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'ALIADO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000003', 'Veterinaria Demo', '3000000003', 'veterinario@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'VETERINARIO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000004', 'Veterinario Independiente Demo', '3000000004', 'vet.independiente@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'ALIADO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000005', 'Tienda Demo', '3000000005', 'tienda@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'ALIADO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000006', 'Fundación Demo', '3000000006', 'fundacion@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'ALIADO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000007', 'Equipo Veto Demo', '3000000007', 'equipo@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'EQUIPO_VETO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000008', 'Fundación Pendiente Demo', '3000000008', 'fundacion.pendiente@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'ALIADO', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000009', 'Lucía Gómez', '3000000009', 'lucia@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'TUTOR', 'ACTIVA'),
  ('00000000-0000-4000-8000-000000000010', 'Mateo Ruiz', '3000000010', 'mateo@veto.local', 'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA', 'TUTOR', 'ACTIVA')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota (id, tutor_id, nombre, especie_id, sexo, raza, edad_meses, color, peso_kg)
SELECT x.id, x.tutor_id, x.nombre, e.id, x.sexo, x.raza, x.edad_meses, x.color, x.peso
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000503'::uuid, '00000000-0000-4000-8000-000000000009'::uuid, 'Toby', 'Perro', 'MACHO'::sexo_animal, 'Beagle', 48::smallint, 'Tricolor', 13.0::numeric),
    ('00000000-0000-4000-8000-000000000504'::uuid, '00000000-0000-4000-8000-000000000010'::uuid, 'Menta', 'Gato', 'HEMBRA'::sexo_animal, 'Criolla', 24::smallint, 'Gris', 4.0::numeric)
  ) AS x(id, tutor_id, nombre, especie, sexo, raza, edad_meses, color, peso)
  JOIN especie e ON e.nombre = x.especie
ON CONFLICT (id) DO NOTHING;

INSERT INTO aliado (id, usuario_id, tipo, nombre, descripcion, contacto, estado, ciudad, ubicacion, anio_fundacion)
VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000002', 'CLINICA', 'Clínica Demo', 'Atención veterinaria general para perros y gatos.', '6010000001', 'ACTIVO', 'Bogotá', 'Chapinero', NULL),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000004', 'VET_INDEPENDIENTE', 'Veterinario Independiente Demo', 'Consulta veterinaria independiente.', '3000000004', 'ACTIVO', 'Bogotá', 'Teusaquillo', NULL),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000005', 'TIENDA', 'Tienda Demo', 'Productos para mascotas.', '6010000003', 'ACTIVO', 'Bogotá', 'Usaquén', NULL),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000006', 'FUNDACION', 'Fundación Demo', 'Fundación local para pruebas de adopción.', '6010000004', 'ACTIVO', 'Bogotá', 'Suba', 2010),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000008', 'FUNDACION', 'Fundación Pendiente Demo', 'Registro pendiente para revisión administrativa.', '6010000005', 'PENDIENTE', 'Bogotá', 'Fontibón', 2018)
ON CONFLICT (id) DO NOTHING;

INSERT INTO veterinario (id, aliado_id, usuario_id, descripcion, activo)
VALUES
  ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000003', 'Veterinario de la clínica demo.', true),
  ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000004', 'Perfil del veterinario independiente demo.', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO sede (id, aliado_id, nombre, direccion, ciudad, activa)
VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101', 'Sede Principal', 'Carrera 7 # 60-10', 'Bogotá', true),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000102', 'Consultorio Demo', 'Calle 45 # 15-20', 'Bogotá', true),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000101', 'Sede inactiva Demo', 'Carrera 8 # 61-10', 'Bogotá', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO aliado_especie (aliado_id, especie_id)
SELECT a.id, e.id
FROM aliado a
CROSS JOIN especie e
WHERE a.id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102')
  AND e.nombre IN ('Perro', 'Gato')
ON CONFLICT DO NOTHING;

INSERT INTO servicio (id, aliado_id, tipo_servicio_id, nombre, descripcion, modalidad, sede_id, duracion_min, precio_base, activo, moderacion)
SELECT x.id, x.aliado_id, ts.id, x.nombre, x.descripcion, 'EN_SEDE', x.sede_id, 45, x.precio, true, 'PUBLICADO'
FROM (VALUES
  ('00000000-0000-4000-8000-000000000401'::uuid, '00000000-0000-4000-8000-000000000101'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Consulta general demo', 'Consulta para probar agenda y reservas.', 65000::numeric),
  ('00000000-0000-4000-8000-000000000402'::uuid, '00000000-0000-4000-8000-000000000102'::uuid, '00000000-0000-4000-8000-000000000302'::uuid, 'Consulta independiente demo', 'Consulta con veterinario independiente.', 55000::numeric)
) AS x(id, aliado_id, sede_id, nombre, descripcion, precio)
JOIN tipo_servicio ts ON ts.nombre = 'Consulta general'
ON CONFLICT (id) DO NOTHING;

-- HU-026: casos locales para verificar modalidad y exclusión de servicios no disponibles.
INSERT INTO servicio (id, aliado_id, tipo_servicio_id, nombre, descripcion, modalidad, sede_id, duracion_min, precio_base, activo, moderacion)
SELECT x.id, x.aliado_id, ts.id, x.nombre, x.descripcion, x.modalidad, x.sede_id, 30, x.precio, x.activo, x.moderacion
FROM (VALUES
  ('00000000-0000-4000-8000-000000000411'::uuid, '00000000-0000-4000-8000-000000000101'::uuid, NULL::uuid, 'Baño y peluquería demo', 'Servicio demo a domicilio para validar filtros HU-026.', 'A_DOMICILIO'::modalidad_servicio, 'Baño y peluquería', 40000::numeric, true, 'PUBLICADO'::estado_moderacion),
  ('00000000-0000-4000-8000-000000000412'::uuid, '00000000-0000-4000-8000-000000000101'::uuid, '00000000-0000-4000-8000-000000000301'::uuid, 'Servicio inactivo QA HU-026', 'Fixture local inactivo para verificar disponibilidad.', 'EN_SEDE'::modalidad_servicio, 'Consulta general', 20000::numeric, false, 'PUBLICADO'::estado_moderacion),
  ('00000000-0000-4000-8000-000000000413'::uuid, '00000000-0000-4000-8000-000000000101'::uuid, NULL::uuid, 'Servicio oculto QA HU-026', 'Fixture local oculto para verificar disponibilidad.', 'A_DOMICILIO'::modalidad_servicio, 'Consulta general', 20000::numeric, true, 'OCULTO'::estado_moderacion),
  ('00000000-0000-4000-8000-000000000414'::uuid, '00000000-0000-4000-8000-000000000101'::uuid, '00000000-0000-4000-8000-000000000303'::uuid, 'Servicio sede inactiva QA HU-026', 'Fixture local con sede inactiva para verificar disponibilidad.', 'EN_SEDE'::modalidad_servicio, 'Consulta general', 20000::numeric, true, 'PUBLICADO'::estado_moderacion)
) AS x(id, aliado_id, sede_id, nombre, descripcion, modalidad, tipo, precio, activo, moderacion)
JOIN tipo_servicio ts ON ts.nombre = x.tipo
ON CONFLICT (id) DO NOTHING;

INSERT INTO servicio (
id, aliado_id, tipo_servicio_id, nombre, descripcion, modalidad, sede_id,
duracion_min, precio_base, activo, moderacion
)
SELECT md5(x.clave)::uuid, x.aliado_id, tipo.id, x.nombre, x.descripcion,
     x.modalidad, x.sede_id, 45, x.precio, true, 'PUBLICADO'
FROM (VALUES
  ('hu072-servicio-clinica-control', '00000000-0000-4000-8000-000000000101'::uuid,
   '00000000-0000-4000-8000-000000000301'::uuid, 'Consulta general',
   'HU-072: control preventivo de demostración.', 'Control preventivo clínica', 78000::numeric,
   'EN_SEDE'::modalidad_servicio),
  ('hu072-servicio-clinica-vacunacion', '00000000-0000-4000-8000-000000000101'::uuid,
   '00000000-0000-4000-8000-000000000301'::uuid, 'Consulta general',
   'HU-072: vacunación de demostración.', 'Vacunación clínica', 52000::numeric,
   'EN_SEDE'::modalidad_servicio),
  ('hu072-servicio-vet-control', '00000000-0000-4000-8000-000000000102'::uuid,
   '00000000-0000-4000-8000-000000000302'::uuid, 'Consulta general',
   'HU-072: control preventivo de demostración.', 'Control preventivo independiente', 68000::numeric,
   'EN_SEDE'::modalidad_servicio),
  ('hu072-servicio-vet-peluqueria', '00000000-0000-4000-8000-000000000102'::uuid,
   NULL::uuid, 'Baño y peluquería',
   'HU-072: baño y peluquería de demostración a domicilio.', 'Peluquería independiente', 46000::numeric,
   'A_DOMICILIO'::modalidad_servicio)
) AS x(clave, aliado_id, sede_id, tipo, descripcion, nombre, precio, modalidad)
JOIN tipo_servicio tipo ON tipo.nombre = x.tipo
ON CONFLICT (id) DO NOTHING;

INSERT INTO servicio_regla_precio (id, servicio_id, especie_id, peso_min_kg, precio, prioridad)
SELECT '00000000-0000-4000-8000-000000000403'::uuid, '00000000-0000-4000-8000-000000000401'::uuid, e.id, 20, 85000, 1
FROM especie e
WHERE e.nombre = 'Perro'
ON CONFLICT (id) DO NOTHING;

INSERT INTO producto (id, aliado_id, categoria_id, nombre, descripcion, precio, stock, activo, moderacion)
SELECT x.id, a.id, c.id, x.nombre, x.descripcion, x.precio, x.stock, true, 'PUBLICADO'
FROM (VALUES
  ('00000000-0000-4000-8000-000000000601'::uuid, 'Alimento balanceado demo', 'Concentrado de prueba para perros.', 95000::numeric, 20, 'Alimentos'),
  ('00000000-0000-4000-8000-000000000602'::uuid, 'Juguete para mascotas demo', 'Juguete de prueba para el catálogo.', 18000::numeric, 35, 'Accesorios'),
  ('00000000-0000-4000-8000-000000000603'::uuid, 'Croquetas Árbol Norte', 'Fixture local para validar búsqueda parcial sin acentos y con espacios normalizados.', 45000::numeric, 0, 'Alimentos')
) AS x(id, nombre, descripcion, precio, stock, categoria)
JOIN aliado a ON a.id = '00000000-0000-4000-8000-000000000103'
JOIN categoria_producto c ON c.nombre = x.categoria
ON CONFLICT (id) DO NOTHING;

-- HU-025: 11 resultados locales para comprobar el límite independiente de 10 por categoría.
INSERT INTO producto (id, aliado_id, categoria_id, nombre, descripcion, precio, stock, activo, moderacion)
SELECT md5('hu025-producto-' || n::text)::uuid,
       '00000000-0000-4000-8000-000000000103'::uuid,
       c.id,
       'HU025 Límite Producto ' || lpad(n::text, 2, '0'),
       'Dato local para validar búsqueda por nombre y límite por categoría.',
       1000,
       10,
       true,
       'PUBLICADO'
  FROM generate_series(1, 11) AS n
  JOIN categoria_producto c ON c.nombre = 'Accesorios'
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota (id, tutor_id, nombre, especie_id, sexo, raza, edad_meses, color, peso_kg)
SELECT x.id, '00000000-0000-4000-8000-000000000001'::uuid, x.nombre, e.id, x.sexo, x.raza, x.edad_meses, x.color, x.peso
FROM (VALUES
  ('00000000-0000-4000-8000-000000000501'::uuid, 'Luna', 'Perro', 'HEMBRA'::sexo_animal, 'Criolla', 36::smallint, 'Canela', 22.5::numeric),
  ('00000000-0000-4000-8000-000000000502'::uuid, 'Milo', 'Gato', 'MACHO'::sexo_animal, 'Criollo', 18::smallint, 'Atigrado', 4.2::numeric)
) AS x(id, nombre, especie, sexo, raza, edad_meses, color, peso)
JOIN especie e ON e.nombre = x.especie
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota_foto (id, mascota_id, url)
VALUES
  ('00000000-0000-4000-8000-000000000511', '00000000-0000-4000-8000-000000000501', 'https://example.com/luna-demo.jpg'),
  ('00000000-0000-4000-8000-000000000512', '00000000-0000-4000-8000-000000000502', 'https://example.com/milo-demo.jpg')
ON CONFLICT (id) DO NOTHING;

INSERT INTO horario (id, aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin)
SELECT
  (substr(md5(v.id::text || ':' || d.dia::text), 1, 8) || '-' ||
   substr(md5(v.id::text || ':' || d.dia::text), 9, 4) || '-' ||
   substr(md5(v.id::text || ':' || d.dia::text), 13, 4) || '-' ||
   substr(md5(v.id::text || ':' || d.dia::text), 17, 4) || '-' ||
   substr(md5(v.id::text || ':' || d.dia::text), 21, 12))::uuid,
  v.aliado_id, v.id, d.dia, '08:00', '18:00'
FROM veterinario v
CROSS JOIN generate_series(1, 7) AS d(dia)
WHERE v.id IN ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000202')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota_adopcion (id, fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, descripcion, estado)
SELECT x.id, '00000000-0000-4000-8000-000000000104'::uuid, x.nombre, e.id, x.edad, x.sexo, x.tamano, 'Bogotá', x.descripcion, 'DISPONIBLE'
FROM (VALUES
  ('00000000-0000-4000-8000-000000000701'::uuid, 'Nube', 'Perro', 8::smallint, 'HEMBRA'::sexo_animal, 'MEDIANO'::tamano_mascota, 'Perrita sociable para probar el catálogo de adopción.'),
  ('00000000-0000-4000-8000-000000000702'::uuid, 'Copo', 'Gato', 5::smallint, 'MACHO'::sexo_animal, 'PEQUENO'::tamano_mascota, 'Gatito tranquilo para probar filtros y detalle.')
) AS x(id, nombre, especie, edad, sexo, tamano, descripcion)
JOIN especie e ON e.nombre = x.especie
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota_adopcion_media (id, mascota_adopcion_id, tipo, url, posicion)
VALUES
  ('00000000-0000-4000-8000-000000000711', '00000000-0000-4000-8000-000000000701', 'FOTO', 'https://example.com/nube-demo.jpg', 1),
  ('00000000-0000-4000-8000-000000000712', '00000000-0000-4000-8000-000000000702', 'FOTO', 'https://example.com/copo-demo.jpg', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
VALUES
  ('00000000-0000-4000-8000-000000000801',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000501',
   '00000000-0000-4000-8000-000000000101',
   '00000000-0000-4000-8000-000000000401',
   '00000000-0000-4000-8000-000000000201',
   date_trunc('day', now()) + interval '2 days 10 hours',
   date_trunc('day', now()) + interval '2 days 10 hours 45 minutes',
   65000,
   'Cita de demostración para probar agenda y detalle')
ON CONFLICT (id) DO NOTHING;

-- HU-061: cita finalizada para probar creación y edición de una reseña con tutor@veto.local.
-- Se crea primero en el estado normal de reserva y el aliado demo la finaliza por el flujo
-- autorizado de la base; el UUID es estable y el seed se puede volver a ejecutar.
INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
VALUES
  ('00000000-0000-4000-8000-000000000802',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000501',
   '00000000-0000-4000-8000-000000000101',
   '00000000-0000-4000-8000-000000000401',
   '00000000-0000-4000-8000-000000000201',
   date_trunc('day', now()) + interval '4 days 10 hours',
   date_trunc('day', now()) + interval '4 days 10 hours 45 minutes',
   65000,
   'Cita finalizada de demostración para HU-061')
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE id = '00000000-0000-4000-8000-000000000802'
   AND estado = 'AGENDADA';

-- Experiencias iniciales para que el directorio muestre reseñas desde el primer uso.
INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
VALUES
  ('00000000-0000-4000-8000-000000000803', '00000000-0000-4000-8000-000000000009',
   '00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000101',
   '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000201',
   date_trunc('day', now()) + interval '5 days 11 hours',
   date_trunc('day', now()) + interval '5 days 11 hours 45 minutes', 65000, 'Atención demo para reseña pública'),
  ('00000000-0000-4000-8000-000000000804', '00000000-0000-4000-8000-000000000010',
   '00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000102',
   '00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000202',
   date_trunc('day', now()) + interval '6 days 11 hours',
   date_trunc('day', now()) + interval '6 days 11 hours 45 minutes', 55000, 'Atención demo para reseña pública')
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
UPDATE cita SET estado = 'FINALIZADA'
 WHERE id = '00000000-0000-4000-8000-000000000803' AND estado = 'AGENDADA';
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000004', true);
UPDATE cita SET estado = 'FINALIZADA'
 WHERE id = '00000000-0000-4000-8000-000000000804' AND estado = 'AGENDADA';

INSERT INTO resena (cita_id, tutor_id, aliado_id, calificacion, comentario)
VALUES
  ('00000000-0000-4000-8000-000000000803', '00000000-0000-4000-8000-000000000009',
   '00000000-0000-4000-8000-000000000101', 5,
   'Muy buena atención, explicaron todo con paciencia y cuidaron mucho a Toby.'),
  ('00000000-0000-4000-8000-000000000804', '00000000-0000-4000-8000-000000000010',
   '00000000-0000-4000-8000-000000000102', 4,
   'Consulta clara y amable. Menta estuvo tranquila durante toda la visita.')
ON CONFLICT (cita_id) DO NOTHING;

-- HU-061: quince citas finalizadas sin reseña para ejercitar crear/editar con el tutor principal.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000001', true);
INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
SELECT md5('hu061-cita-pendiente-resena-' || n::text)::uuid,
       '00000000-0000-4000-8000-000000000001'::uuid,
       '00000000-0000-4000-8000-000000000501'::uuid,
       '00000000-0000-4000-8000-000000000101'::uuid,
       '00000000-0000-4000-8000-000000000401'::uuid,
       '00000000-0000-4000-8000-000000000201'::uuid,
       date_trunc('day', now()) + (8 + n) * interval '1 day' + interval '10 hours',
       date_trunc('day', now()) + (8 + n) * interval '1 day' + interval '10 hours 45 minutes',
       65000,
       'Cita local finalizada sin reseña para probar HU-061 #' || lpad(n::text, 2, '0')
  FROM generate_series(1, 15) AS n
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE id IN (
   SELECT md5('hu061-cita-pendiente-resena-' || n::text)::uuid
     FROM generate_series(1, 15) AS n
 )
   AND estado = 'AGENDADA';

-- HU-062: quince cuentas/tutores de muestra, cada uno con experiencias para clínica y veterinario.
INSERT INTO usuario (id, nombre, celular, correo, password_hash, rol, estado)
SELECT md5('hu062-tutor-' || n::text)::uuid,
       'Tutor Demo HU-062 ' || lpad(n::text, 2, '0'),
       (3210000000 + n)::text,
       'hu062.tutor.' || lpad(n::text, 2, '0') || '@veto.local',
       'scrypt$dmV0by1sb2NhbC1kZW1vLXNhbHQ$DHkzIrtn20LBT_jF5hNB63opQ3ORfZfsicDkrOpruAPfPeoXGInD9ibaPBAl5UUpXPQMR7zas1qJ63tfGZgdeA',
       'TUTOR',
       'ACTIVA'
  FROM generate_series(1, 15) AS n
ON CONFLICT (id) DO NOTHING;

INSERT INTO mascota (id, tutor_id, nombre, especie_id, sexo, raza, edad_meses, color, peso_kg)
SELECT md5('hu062-mascota-' || n::text)::uuid,
       md5('hu062-tutor-' || n::text)::uuid,
       'Mascota Demo HU-062 ' || lpad(n::text, 2, '0'),
       e.id,
       CASE WHEN n % 2 = 0 THEN 'HEMBRA'::sexo_animal ELSE 'MACHO'::sexo_animal END,
       CASE WHEN n % 2 = 0 THEN 'Criolla' ELSE 'Mestizo' END,
       (12 + n)::smallint,
       'Color demo',
       (5 + n)::numeric
  FROM generate_series(1, 15) AS n
  JOIN especie e ON e.nombre = 'Perro'
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000009', true);
INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
SELECT md5('hu062-cita-' || n::text || '-' || aliado.id::text)::uuid,
       md5('hu062-tutor-' || n::text)::uuid,
       md5('hu062-mascota-' || n::text)::uuid,
       aliado.id,
       servicio.id,
       veterinario.id,
       date_trunc('day', now()) + (20 + n) * interval '1 day' + interval '11 hours',
       date_trunc('day', now()) + (20 + n) * interval '1 day' + interval '11 hours 45 minutes',
       servicio.precio_base,
       'Cita local para reseña HU-062 #' || lpad(n::text, 2, '0')
  FROM generate_series(1, 15) AS n
  JOIN aliado ON aliado.id IN (
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000102'
  )
  JOIN servicio ON servicio.aliado_id = aliado.id
  JOIN veterinario ON veterinario.aliado_id = aliado.id
 WHERE servicio.id IN (
   '00000000-0000-4000-8000-000000000401',
   '00000000-0000-4000-8000-000000000402'
 )
   AND veterinario.id IN (
     '00000000-0000-4000-8000-000000000201',
     '00000000-0000-4000-8000-000000000202'
   )
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE aliado_id = '00000000-0000-4000-8000-000000000101'
   AND id IN (
     SELECT md5('hu062-cita-' || n::text || '-00000000-0000-4000-8000-000000000101')::uuid
       FROM generate_series(1, 15) AS n
   )
   AND estado = 'AGENDADA';

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000004', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE aliado_id = '00000000-0000-4000-8000-000000000102'
   AND id IN (
     SELECT md5('hu062-cita-' || n::text || '-00000000-0000-4000-8000-000000000102')::uuid
       FROM generate_series(1, 15) AS n
   )
   AND estado = 'AGENDADA';

INSERT INTO resena (cita_id, tutor_id, aliado_id, calificacion, comentario, moderacion, creada_en, actualizada_en)
SELECT cita.id,
       md5('hu062-tutor-' || n::text)::uuid,
       cita.aliado_id,
       ((n - 1) % 5 + 1)::smallint,
       'Experiencia de demostración HU-062 #' || lpad(n::text, 2, '0'),
       CASE
         WHEN n <= 11 THEN 'PUBLICADO'::estado_moderacion
         WHEN n <= 13 THEN 'MARCADO'::estado_moderacion
         ELSE 'OCULTO'::estado_moderacion
       END,
       now() - (16 - n) * interval '1 day',
       now() - (16 - n) * interval '1 day'
  FROM generate_series(1, 15) AS n
  JOIN cita ON cita.id IN (
    md5('hu062-cita-' || n::text || '-00000000-0000-4000-8000-000000000101')::uuid,
    md5('hu062-cita-' || n::text || '-00000000-0000-4000-8000-000000000102')::uuid
  )
ON CONFLICT (cita_id) DO NOTHING;

-- HU-072: actividad de venta para que la tienda tenga productos entregados,
-- despachados, pendientes y cancelados al explorar los períodos del dashboard.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000005', true);
INSERT INTO producto (id, aliado_id, categoria_id, nombre, descripcion, precio, stock, activo, moderacion)
SELECT x.id, '00000000-0000-4000-8000-000000000103'::uuid, categoria.id,
       x.nombre, x.descripcion, x.precio, 100, true, 'PUBLICADO'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000604'::uuid, 'HU072 Alimento demo entregas',
     'Producto local para comprobar ventas entregadas.', 25000::numeric, 'Alimentos'),
    ('00000000-0000-4000-8000-000000000605'::uuid, 'HU072 Juguete demo entregas',
     'Producto local para comprobar ranking y ventas entregadas.', 12000::numeric, 'Accesorios')
  ) AS x(id, nombre, descripcion, precio, categoria)
  JOIN categoria_producto categoria ON categoria.nombre = x.categoria
ON CONFLICT (id) DO NOTHING;

-- Catálogo HU-072: variedad suficiente para mostrar un ranking de productos con varias barras.
INSERT INTO producto (id, aliado_id, categoria_id, nombre, descripcion, precio, stock, activo, moderacion)
SELECT md5('hu072-producto-' || x.numero::text)::uuid,
       '00000000-0000-4000-8000-000000000103'::uuid,
       categoria.id, x.nombre, x.descripcion, x.precio, 100, true, 'PUBLICADO'
  FROM (VALUES
    (1, 'HU072 Concentrado adulto pollo', 'Alimento completo para perros adultos.', 78000::numeric, 'Alimentos'),
    (2, 'HU072 Concentrado cachorro', 'Alimento de crecimiento para cachorros.', 82000::numeric, 'Alimentos'),
    (3, 'HU072 Comida húmeda salmón', 'Lata húmeda para perros y gatos.', 9500::numeric, 'Alimentos'),
    (4, 'HU072 Snacks de entrenamiento', 'Premios pequeños para entrenamiento.', 14500::numeric, 'Alimentos'),
    (5, 'HU072 Arena aglomerante', 'Arena sanitaria aglomerante para gatos.', 32000::numeric, 'Higiene'),
    (6, 'HU072 Shampoo piel sensible', 'Shampoo suave para mascotas.', 27000::numeric, 'Higiene'),
    (7, 'HU072 Cepillo quit pelo', 'Cepillo para cuidado diario del pelaje.', 22000::numeric, 'Higiene'),
    (8, 'HU072 Toallitas limpiadoras', 'Toallitas húmedas para limpieza rápida.', 12000::numeric, 'Higiene'),
    (9, 'HU072 Juguete cuerda resistente', 'Juguete de cuerda para perros.', 18000::numeric, 'Accesorios'),
    (10, 'HU072 Pelota interactiva', 'Pelota resistente para juego activo.', 16000::numeric, 'Accesorios'),
    (11, 'HU072 Rascador para gato', 'Rascador compacto para interiores.', 69000::numeric, 'Accesorios'),
    (12, 'HU072 Cama acolchada mediana', 'Cama lavable para descanso.', 89000::numeric, 'Accesorios'),
    (13, 'HU072 Correa reflectiva', 'Correa ajustable con detalles reflectivos.', 35000::numeric, 'Accesorios'),
    (14, 'HU072 Collar ajustable', 'Collar liviano con broche seguro.', 24000::numeric, 'Accesorios'),
    (15, 'HU072 Comedero acero', 'Comedero antideslizante de acero.', 29000::numeric, 'Accesorios'),
    (16, 'HU072 Bebedero portátil', 'Botella bebedero para paseos.', 26000::numeric, 'Accesorios'),
    (17, 'HU072 Transportadora pequeña', 'Transportadora ventilada para viajes.', 115000::numeric, 'Accesorios'),
    (18, 'HU072 Pañales reutilizables', 'Pañales lavables para mascotas.', 39000::numeric, 'Higiene'),
    (19, 'HU072 Guante de baño', 'Guante de silicona para baño y masaje.', 14000::numeric, 'Higiene'),
    (20, 'HU072 Galletas horneadas', 'Galletas de premio para perros.', 11000::numeric, 'Alimentos')
  ) AS x(numero, nombre, descripcion, precio, categoria)
  JOIN categoria_producto categoria ON categoria.nombre = x.categoria
ON CONFLICT (id) DO NOTHING;

INSERT INTO producto (id, aliado_id, categoria_id, nombre, descripcion, precio, stock, activo, moderacion)
SELECT md5('hu072-producto-' || numero::text)::uuid,
       '00000000-0000-4000-8000-000000000103'::uuid,
       categoria.id,
       'HU072 Producto temporal ' || lpad(numero::text, 2, '0'),
       'Producto adicional para probar variedad y volumen en los reportes HU-072.',
       (12000 + ((numero * 7919) % 98000))::numeric,
       1000,
       true,
       'PUBLICADO'
  FROM generate_series(21, 60) AS productos(numero)
  JOIN categoria_producto categoria
    ON categoria.nombre = CASE numero % 3
         WHEN 0 THEN 'Alimentos'
         WHEN 1 THEN 'Accesorios'
         ELSE 'Higiene'
       END
ON CONFLICT (id) DO NOTHING;

INSERT INTO pedido (id, tutor_id, aliado_id, estado, total, creado_en)
SELECT md5('hu072-pedido-' || n::text)::uuid,
       CASE n % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000001'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000009'::uuid
         ELSE '00000000-0000-4000-8000-000000000010'::uuid
       END,
       '00000000-0000-4000-8000-000000000103'::uuid,
       'PENDIENTE',
       producto.precio * CASE WHEN n % 2 = 0 THEN 1 ELSE 2 END,
       now() - (n - 1) * interval '1 day'
  FROM generate_series(1, 24) AS serie(n)
  JOIN producto ON producto.id = CASE
    WHEN n % 2 = 0 THEN '00000000-0000-4000-8000-000000000604'::uuid
    ELSE '00000000-0000-4000-8000-000000000605'::uuid
  END
ON CONFLICT (id) DO NOTHING;

INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario)
SELECT md5('hu072-pedido-' || n::text)::uuid,
       producto.id,
       CASE WHEN n % 2 = 0 THEN 1 ELSE 2 END,
       producto.precio
  FROM generate_series(1, 24) AS serie(n)
  JOIN producto ON producto.id = CASE
    WHEN n % 2 = 0 THEN '00000000-0000-4000-8000-000000000604'::uuid
    ELSE '00000000-0000-4000-8000-000000000605'::uuid
  END
 WHERE NOT EXISTS (
   SELECT 1
     FROM pedido_item
    WHERE pedido_id = md5('hu072-pedido-' || n::text)::uuid
      AND producto_id = producto.id
 );

UPDATE pedido
   SET estado = 'CONFIRMADO'
 WHERE estado = 'PENDIENTE'
   AND id IN (
     SELECT md5('hu072-pedido-' || n::text)::uuid
       FROM generate_series(1, 24) AS serie(n)
      WHERE n % 4 IN (0, 1)
   );
UPDATE pedido
   SET estado = 'DESPACHADO'
 WHERE estado = 'CONFIRMADO'
   AND id IN (
     SELECT md5('hu072-pedido-' || n::text)::uuid
       FROM generate_series(1, 24) AS serie(n)
      WHERE n % 4 IN (0, 1)
   );
UPDATE pedido
   SET estado = 'ENTREGADO'
 WHERE estado = 'DESPACHADO'
   AND id IN (
     SELECT md5('hu072-pedido-' || n::text)::uuid
       FROM generate_series(1, 24) AS serie(n)
      WHERE n % 4 = 0
   );
UPDATE pedido
   SET estado = 'CANCELADO'
 WHERE estado = 'PENDIENTE'
   AND id IN (
     SELECT md5('hu072-pedido-' || n::text)::uuid
       FROM generate_series(1, 24) AS serie(n)
      WHERE n % 4 = 2
   );

-- Dos pedidos entregados por producto para poblar cantidades y comparar varias barras.
INSERT INTO pedido (id, tutor_id, aliado_id, estado, total, creado_en)
SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid,
         CASE n % 3
           WHEN 0 THEN '00000000-0000-4000-8000-000000000001'::uuid
           WHEN 1 THEN '00000000-0000-4000-8000-000000000009'::uuid
           ELSE '00000000-0000-4000-8000-000000000010'::uuid
         END,
         '00000000-0000-4000-8000-000000000103'::uuid,
         'PENDIENTE',
         producto.precio * (1 + n % 7),
         now() - (n - 1) * interval '12 hours'
    FROM generate_series(1, 40) AS serie(n)
    JOIN producto ON producto.id =
         md5('hu072-producto-' || (((n - 1) / 2) + 1)::text)::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario)
SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid,
         producto.id,
         1 + n % 7,
         producto.precio
    FROM generate_series(1, 40) AS serie(n)
    JOIN producto ON producto.id =
         md5('hu072-producto-' || (((n - 1) / 2) + 1)::text)::uuid
   WHERE NOT EXISTS (
     SELECT 1
       FROM pedido_item
      WHERE pedido_id = md5('hu072-catalogo-pedido-' || n::text)::uuid
        AND producto_id = producto.id
   );

UPDATE pedido
     SET estado = 'CONFIRMADO'
   WHERE estado = 'PENDIENTE'
     AND id IN (
       SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid
         FROM generate_series(1, 40) AS serie(n)
     );
UPDATE pedido
     SET estado = 'DESPACHADO'
   WHERE estado = 'CONFIRMADO'
     AND id IN (
       SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid
         FROM generate_series(1, 40) AS serie(n)
     );
UPDATE pedido
     SET estado = 'ENTREGADO'
   WHERE estado = 'DESPACHADO'
     AND id IN (
       SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid
         FROM generate_series(1, 40) AS serie(n)
     );

-- HU-072: ocho pedidos entregados por día para mostrar la evolución de septiembre
-- al 11 de diciembre de 2026 con suficiente variación diaria.
INSERT INTO pedido (id, tutor_id, aliado_id, estado, total, creado_en)
SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
           || '-' || lpad(orden::text, 2, '0'))::uuid,
       CASE (dia + orden) % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000001'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000009'::uuid
         ELSE '00000000-0000-4000-8000-000000000010'::uuid
       END,
       '00000000-0000-4000-8000-000000000103'::uuid,
       'PENDIENTE',
       0,
       ((date '2026-09-01' + dia + time '08:00'
         + (orden - 1) * interval '90 minutes') AT TIME ZONE 'America/Bogota')
  FROM generate_series(0, 101) AS dias(dia)
 CROSS JOIN generate_series(1, 8) AS ordenes(orden)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario)
SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
           || '-' || lpad(orden::text, 2, '0'))::uuid,
       producto.id,
       1 + ((dia + orden + linea) % 4),
       producto.precio
  FROM generate_series(0, 101) AS dias(dia)
 CROSS JOIN generate_series(1, 8) AS ordenes(orden)
 CROSS JOIN LATERAL generate_series(1, 1 + ((dia + orden) % 3)) AS lineas(linea)
  JOIN producto
   ON producto.id = md5('hu072-producto-' || (((dia * 7 + orden * 3 + linea - 1) % 40) + 21)::text)::uuid
 WHERE NOT EXISTS (
   SELECT 1
     FROM pedido_item
    WHERE pedido_id = md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
                          || '-' || lpad(orden::text, 2, '0'))::uuid
      AND producto_id = producto.id
 );

UPDATE pedido pedido_timeline
   SET total = items.total
  FROM (
    SELECT pedido_item.pedido_id, sum(pedido_item.cantidad * pedido_item.precio_unitario) AS total
      FROM pedido_item
     WHERE pedido_item.pedido_id IN (
       SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
                  || '-' || lpad(orden::text, 2, '0'))::uuid
         FROM generate_series(0, 101) AS dias(dia)
        CROSS JOIN generate_series(1, 8) AS ordenes(orden)
     )
     GROUP BY pedido_item.pedido_id
  ) items
 WHERE pedido_timeline.id = items.pedido_id;

UPDATE pedido
   SET estado = 'CONFIRMADO'
 WHERE estado = 'PENDIENTE'
   AND id IN (
     SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
                || '-' || lpad(orden::text, 2, '0'))::uuid
       FROM generate_series(0, 101) AS dias(dia)
      CROSS JOIN generate_series(1, 8) AS ordenes(orden)
   );
UPDATE pedido
   SET estado = 'DESPACHADO'
 WHERE estado = 'CONFIRMADO'
   AND id IN (
     SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
                || '-' || lpad(orden::text, 2, '0'))::uuid
       FROM generate_series(0, 101) AS dias(dia)
      CROSS JOIN generate_series(1, 8) AS ordenes(orden)
   );
UPDATE pedido
   SET estado = 'ENTREGADO'
 WHERE estado = 'DESPACHADO'
   AND id IN (
     SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
                || '-' || lpad(orden::text, 2, '0'))::uuid
       FROM generate_series(0, 101) AS dias(dia)
      CROSS JOIN generate_series(1, 8) AS ordenes(orden)
   );

-- Las fechas de estos eventos son de demostración; el historial normal de estados sigue intacto.
WITH pedidos_timeline AS (
  SELECT md5('hu072-timeline-pedido-' || to_char(date '2026-09-01' + dia, 'YYYY-MM-DD')
             || '-' || lpad(orden::text, 2, '0'))::uuid AS pedido_id,
         date '2026-09-01' + dia AS fecha,
         time '10:00' + (orden - 1) * interval '1 hour' AS hora
    FROM generate_series(0, 101) AS dias(dia)
   CROSS JOIN generate_series(1, 8) AS ordenes(orden)
),
pedidos_anteriores AS (
  SELECT pedido.id AS pedido_id,
         (date '2026-09-01'
          + ((distribucion.posicion * 101) / (distribucion.total - 1))) AS fecha,
         time '11:00' + (distribucion.posicion % 8) * interval '70 minutes' AS hora
    FROM (
      SELECT pedidos.pedido_id,
             row_number() OVER (ORDER BY pedidos.pedido_id)::integer - 1 AS posicion,
             count(*) OVER ()::integer AS total
        FROM (
          SELECT md5('hu072-pedido-' || n::text)::uuid AS pedido_id
            FROM generate_series(1, 24) AS serie(n)
           WHERE n % 4 = 0
          UNION ALL
          SELECT md5('hu072-catalogo-pedido-' || n::text)::uuid
            FROM generate_series(1, 40) AS serie(n)
        ) pedidos
        JOIN pedido ON pedido.id = pedidos.pedido_id
       WHERE pedido.estado = 'ENTREGADO'
    ) distribucion
    JOIN pedido ON pedido.id = distribucion.pedido_id
),
eventos_demo AS (
  SELECT pedido_id, fecha, hora FROM pedidos_timeline
  UNION ALL
  SELECT pedido_id, fecha, hora FROM pedidos_anteriores
)
INSERT INTO historial_estado (
  entidad, entidad_id, estado_anterior, estado_nuevo, cambiado_por, motivo, cambiado_en
)
SELECT 'pedido',
       eventos_demo.pedido_id,
       'DESPACHADO',
       'ENTREGADO',
       '00000000-0000-4000-8000-000000000005'::uuid,
       'HU072-DEMO-TIMELINE',
       ((eventos_demo.fecha + eventos_demo.hora) AT TIME ZONE 'America/Bogota')
  FROM eventos_demo
  JOIN pedido ON pedido.id = eventos_demo.pedido_id AND pedido.estado = 'ENTREGADO'
 WHERE NOT EXISTS (
   SELECT 1
     FROM historial_estado historial
    WHERE historial.entidad = 'pedido'
      AND historial.entidad_id = eventos_demo.pedido_id
      AND historial.motivo = 'HU072-DEMO-TIMELINE'
 );

-- HU-072: citas finalizadas históricas para la serie de servicios de clínica y veterinario.
-- El trigger de creación rechaza fechas pasadas; se desactiva solo durante el INSERT local.
-- Las restricciones de integridad y horario siguen activas, y se restaura antes de finalizar citas.
SET LOCAL TIME ZONE 'America/Bogota';
UPDATE horario
   SET vigente_desde = LEAST(vigente_desde, date '2026-09-01')
 WHERE veterinario_id IN (
   '00000000-0000-4000-8000-000000000201',
   '00000000-0000-4000-8000-000000000202'
 );

CREATE TEMP TABLE hu072_servicios_timeline ON COMMIT DROP AS
WITH proveedores AS (
  SELECT *
    FROM (VALUES
      ('clinica'::text, '00000000-0000-4000-8000-000000000101'::uuid,
       '00000000-0000-4000-8000-000000000002'::uuid, '00000000-0000-4000-8000-000000000201'::uuid,
       '00000000-0000-4000-8000-000000000401'::uuid,
       md5('hu072-servicio-clinica-control')::uuid,
       md5('hu072-servicio-clinica-vacunacion')::uuid),
      ('veterinario'::text, '00000000-0000-4000-8000-000000000102'::uuid,
       '00000000-0000-4000-8000-000000000004'::uuid, '00000000-0000-4000-8000-000000000202'::uuid,
       '00000000-0000-4000-8000-000000000402'::uuid,
       md5('hu072-servicio-vet-control')::uuid,
       md5('hu072-servicio-vet-peluqueria')::uuid)
    ) AS x(clave, aliado_id, usuario_aliado_id, veterinario_id, servicio_base_id, servicio_uno_id, servicio_dos_id)
),
agenda AS (
  SELECT proveedores.*,
         dias.dia,
         ordenes.orden,
         date '2026-09-01' + dias.dia AS fecha,
         CASE ordenes.orden
           WHEN 1 THEN time '08:00'
           ELSE time '10:30' + (ordenes.orden - 2) * interval '1 hour'
         END AS hora_inicio,
         CASE (dias.dia + ordenes.orden) % 3
           WHEN 0 THEN proveedores.servicio_base_id
           WHEN 1 THEN proveedores.servicio_uno_id
           ELSE proveedores.servicio_dos_id
         END AS servicio_id
    FROM generate_series(0, 101) AS dias(dia)
   CROSS JOIN generate_series(1, 8) AS ordenes(orden)
   CROSS JOIN proveedores
)
SELECT md5('hu072-cita-servicio-' || agenda.clave || '-'
           || to_char(agenda.fecha, 'YYYY-MM-DD') || '-'
           || lpad(agenda.orden::text, 2, '0'))::uuid AS cita_id,
       CASE (agenda.dia + agenda.orden) % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000001'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000009'::uuid
         ELSE '00000000-0000-4000-8000-000000000010'::uuid
       END AS tutor_id,
       CASE (agenda.dia + agenda.orden) % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000501'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000503'::uuid
         ELSE '00000000-0000-4000-8000-000000000504'::uuid
       END AS mascota_id,
       agenda.aliado_id,
       agenda.servicio_id,
       agenda.veterinario_id,
       ((agenda.fecha + agenda.hora_inicio) AT TIME ZONE 'America/Bogota') AS inicio,
       ((agenda.fecha + agenda.hora_inicio + interval '45 minutes')
         AT TIME ZONE 'America/Bogota') AS fin,
       servicio.precio_base + ((agenda.dia + agenda.orden) % 4) * 2500 AS precio,
       ((agenda.fecha + agenda.hora_inicio - interval '7 days')
         AT TIME ZONE 'America/Bogota') AS creado_en,
       ((agenda.fecha + agenda.hora_inicio + interval '45 minutes')
         AT TIME ZONE 'America/Bogota') AS finalizada_en,
       agenda.usuario_aliado_id
  FROM agenda
  JOIN servicio ON servicio.id = agenda.servicio_id;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000001', true);
ALTER TABLE cita DISABLE TRIGGER trg_cita_validar;
INSERT INTO cita (
  id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id,
  inicio, fin, estado, precio, motivo, creado_en
)
SELECT cita_id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id,
       inicio, fin, 'AGENDADA', precio, 'Cita local histórica de demostración HU-072', creado_en
  FROM hu072_servicios_timeline
ON CONFLICT (id) DO NOTHING;
ALTER TABLE cita ENABLE TRIGGER trg_cita_validar;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
SELECT set_config('app.motivo', 'Finalización demo HU-072', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE estado = 'AGENDADA'
   AND id IN (
     SELECT cita_id
       FROM hu072_servicios_timeline
      WHERE aliado_id = '00000000-0000-4000-8000-000000000101'
   );
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000004', true);
UPDATE cita
   SET estado = 'FINALIZADA'
 WHERE estado = 'AGENDADA'
   AND id IN (
     SELECT cita_id
       FROM hu072_servicios_timeline
      WHERE aliado_id = '00000000-0000-4000-8000-000000000102'
   );

INSERT INTO historial_estado (
  entidad, entidad_id, estado_anterior, estado_nuevo, cambiado_por, motivo, cambiado_en
)
SELECT 'cita',
       timeline.cita_id,
       'AGENDADA',
       'FINALIZADA',
       timeline.usuario_aliado_id,
       'HU072-SERVICE-DEMO-TIMELINE',
       timeline.finalizada_en
  FROM hu072_servicios_timeline timeline
  JOIN cita ON cita.id = timeline.cita_id AND cita.estado = 'FINALIZADA'
 WHERE NOT EXISTS (
   SELECT 1
     FROM historial_estado historial
    WHERE historial.entidad = 'cita'
      AND historial.entidad_id = timeline.cita_id
      AND historial.motivo = 'HU072-SERVICE-DEMO-TIMELINE'
 );

-- HU-073: tres citas por cada estado para contrastar el total y los conteos.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000001', true);
INSERT INTO cita (id, tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
SELECT md5('hu073-cita-' || n::text)::uuid,
       CASE n % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000001'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000009'::uuid
         ELSE '00000000-0000-4000-8000-000000000010'::uuid
       END,
       CASE n % 3
         WHEN 0 THEN '00000000-0000-4000-8000-000000000501'::uuid
         WHEN 1 THEN '00000000-0000-4000-8000-000000000503'::uuid
         ELSE '00000000-0000-4000-8000-000000000504'::uuid
       END,
       '00000000-0000-4000-8000-000000000101'::uuid,
       '00000000-0000-4000-8000-000000000401'::uuid,
       '00000000-0000-4000-8000-000000000201'::uuid,
       date_trunc('day', now()) + (1 + (n - 1) / 4) * interval '1 day'
         + (14 + (n - 1) % 4) * interval '1 hour',
       date_trunc('day', now()) + (1 + (n - 1) / 4) * interval '1 day'
         + (14 + (n - 1) % 4) * interval '1 hour' + interval '45 minutes',
       65000,
       'Cita local para reporte HU-073 #' || lpad(n::text, 2, '0')
  FROM generate_series(1, 12) AS serie(n)
ON CONFLICT (id) DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000002', true);
UPDATE cita cita_demo
   SET estado = (CASE n % 4
     WHEN 0 THEN 'FINALIZADA'
     WHEN 2 THEN 'CANCELADA'
     WHEN 3 THEN 'NO_ASISTIO'
   END)::estado_cita
  FROM generate_series(1, 12) AS serie(n)
 WHERE cita_demo.id = md5('hu073-cita-' || n::text)::uuid
   AND n % 4 <> 1
   AND cita_demo.estado = 'AGENDADA';

INSERT INTO notificacion (id, usuario_id, tipo, mensaje, referencia_id, evento_clave)
VALUES
  ('00000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000001', 'LOCAL_DEMO', 'Notificación local de demostración.', NULL, 'local-demo:00000000-0000-4000-8000-000000000901')
ON CONFLICT (id) DO NOTHING;
