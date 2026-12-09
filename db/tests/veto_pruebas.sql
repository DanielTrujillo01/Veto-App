-- =============================================================================
-- VETO · Pruebas de humo del modelo de datos (historias esenciales)
-- Ejecutar DESPUÉS de aplicar las migraciones:
--     pnpm db:migrate && pnpm db:test
-- Todo corre en una transacción que termina en ROLLBACK: no deja datos.
-- =============================================================================
SET search_path TO veto, public;
BEGIN;

CREATE FUNCTION pg_temp.debe_fallar(p_nombre text, p_sql text, p_sqlstate text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = p_sqlstate THEN
            RAISE NOTICE 'OK   rechazado  | %  (%)', p_nombre, SQLSTATE;
            RETURN;
        END IF;
        RAISE EXCEPTION 'PRUEBA FALLIDA | %: se esperaba %, llegó % (%)', p_nombre, p_sqlstate, SQLSTATE, SQLERRM;
    END;
    RAISE EXCEPTION 'PRUEBA FALLIDA | %: la operación NO fue rechazada', p_nombre;
END $$;

CREATE FUNCTION pg_temp.debe_pasar(p_nombre text, p_condicion boolean) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    IF p_condicion IS NOT TRUE THEN RAISE EXCEPTION 'PRUEBA FALLIDA | %', p_nombre; END IF;
    RAISE NOTICE 'OK   verificado | %', p_nombre;
END $$;

DO $$
DECLARE
    perro smallint := (SELECT id FROM especie WHERE nombre = 'Perro');
    gato  smallint := (SELECT id FROM especie WHERE nombre = 'Gato');
    t_cons smallint := (SELECT id FROM tipo_servicio WHERE nombre = 'Consulta general');
    cat    smallint := (SELECT id FROM categoria_producto WHERE nombre = 'Alimentos');

    u_tutor uuid; u_tutor2 uuid; u_clinica uuid; u_clinica2 uuid; u_vet uuid; u_vet2 uuid;
    u_tienda uuid; u_fund uuid; u_fund2 uuid; u_admin uuid;
    a_clinica uuid; a_clinica2 uuid; a_tienda uuid; a_fund uuid; a_fund_pend uuid;
    sede1 uuid; sede2 uuid; vet1 uuid; vet2 uuid; srv uuid; masc uuid; masc_gato uuid;
    masc_limite uuid;
    cita1 uuid; cita2 uuid; cons uuid; prod uuid; ped uuid; ped2 uuid; mad uuid;
    media_foto_oculta uuid; media_foto_visible uuid; media_video uuid;
    dia smallint;
BEGIN
    -- ---------- Usuarios ----------
    INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Tutor Uno','3001112233','tutor@mail.com','h') RETURNING id INTO u_tutor;
    INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Tutor Dos','3001112244','tutor2@mail.com','h') RETURNING id INTO u_tutor2;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Admin Clínica','3002223344','clinica@mail.com','h','ALIADO') RETURNING id INTO u_clinica;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Admin Clínica 2','3002223355','clinica2@mail.com','h','ALIADO') RETURNING id INTO u_clinica2;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Dra. Vet','3003334455','vet@mail.com','h','VETERINARIO') RETURNING id INTO u_vet;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Dr. Vet 2','3003334466','vet2@mail.com','h','VETERINARIO') RETURNING id INTO u_vet2;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Tienda','3004445566','tienda@mail.com','h','ALIADO') RETURNING id INTO u_tienda;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Fundación','3005556677','fund@mail.com','h','ALIADO') RETURNING id INTO u_fund;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Fundación 2','3005556688','fund2@mail.com','h','ALIADO') RETURNING id INTO u_fund2;
    INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Equipo Veto','3006667788','admin@veto.co','h','EQUIPO_VETO') RETURNING id INTO u_admin;

    PERFORM pg_temp.debe_fallar('correo duplicado (sin importar mayúsculas)',
        $q$INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('X','3001112299','TUTOR@mail.com','h')$q$, '23505');
    PERFORM pg_temp.debe_fallar('celular con menos de 10 dígitos',
        $q$INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('X','300123','x@mail.com','h')$q$, '23514');
    PERFORM pg_temp.debe_fallar('correo con formato inválido',
        $q$INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('X','3001112299','no-es-correo','h')$q$, '23514');
    PERFORM pg_temp.debe_fallar('falta el nombre',
        $q$INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES (NULL,'3001112299','y@mail.com','h')$q$, '23502');

    -- ---------- Aliados ----------
    INSERT INTO aliado (usuario_id, tipo, nombre, estado) VALUES (u_clinica,'CLINICA','Clínica Patitas','ACTIVO') RETURNING id INTO a_clinica;
    INSERT INTO aliado (usuario_id, tipo, nombre, estado) VALUES (u_clinica2,'CLINICA','Clínica Otra','ACTIVO') RETURNING id INTO a_clinica2;
    INSERT INTO aliado (usuario_id, tipo, nombre, estado) VALUES (u_tienda,'TIENDA','PetShop','ACTIVO') RETURNING id INTO a_tienda;
    INSERT INTO aliado (usuario_id, tipo, nombre, estado, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
        VALUES (u_fund,'FUNDACION','Fundación Huellas','ACTIVO','Rescate','contacto@huellas.org','Bogotá','Calle 100 (privada)',2015) RETURNING id INTO a_fund;
    PERFORM pg_temp.debe_fallar('fundación sin los datos obligatorios',
        format($q$INSERT INTO aliado (usuario_id, tipo, nombre) VALUES (%L,'FUNDACION','Sin datos')$q$, u_fund2), '23514');
    INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
        VALUES (u_fund2,'FUNDACION','Fundación Nueva','x','c','Bogotá','u',2020) RETURNING id INTO a_fund_pend;
    PERFORM pg_temp.debe_pasar('un aliado nuevo queda PENDIENTE', (SELECT estado FROM aliado WHERE id = a_fund_pend) = 'PENDIENTE');

    INSERT INTO veterinario (aliado_id, usuario_id) VALUES (a_clinica,  u_vet)  RETURNING id INTO vet1;
    INSERT INTO veterinario (aliado_id, usuario_id) VALUES (a_clinica2, u_vet2) RETURNING id INTO vet2;
    INSERT INTO sede (aliado_id, nombre, direccion, ciudad) VALUES (a_clinica,  'Sede Norte','Cra 7 # 60-10','Bogotá') RETURNING id INTO sede1;
    INSERT INTO sede (aliado_id, nombre, direccion, ciudad) VALUES (a_clinica2, 'Sede Sur','Av 1 # 2-3','Bogotá') RETURNING id INTO sede2;
    INSERT INTO aliado_especie VALUES (a_clinica, perro);
    PERFORM pg_temp.debe_fallar('la tienda no puede tener veterinarios',
        format($q$INSERT INTO veterinario (aliado_id, usuario_id) VALUES (%L,%L)$q$, a_tienda, u_tutor), '23514');
    PERFORM pg_temp.debe_fallar('un usuario no tiene dos perfiles de veterinario',
        format($q$INSERT INTO veterinario (aliado_id, usuario_id) VALUES (%L,%L)$q$, a_clinica, u_vet), '23505');

    -- ---------- Servicios y precio variable ----------
    INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, sede_id, precio_base)
        VALUES (a_clinica, t_cons, 'Consulta general', 'EN_SEDE', sede1, 60000) RETURNING id INTO srv;
    PERFORM pg_temp.debe_fallar('la tienda no ofrece servicios',
        format($q$INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, precio_base) VALUES (%L,%L,'x','A_DOMICILIO',1)$q$, a_tienda, t_cons), '23514');
    PERFORM pg_temp.debe_fallar('servicio en sede sin ubicación',
        format($q$INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, precio_base) VALUES (%L,%L,'x','EN_SEDE',1)$q$, a_clinica, t_cons), '23514');
    PERFORM pg_temp.debe_fallar('servicio con la sede de otro aliado',
        format($q$INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, sede_id, precio_base) VALUES (%L,%L,'x','EN_SEDE',%L,1)$q$, a_clinica, t_cons, sede2), '23503');
    PERFORM pg_temp.debe_fallar('precio negativo',
        format($q$UPDATE servicio SET precio_base = -5 WHERE id = %L$q$, srv), '23514');

    INSERT INTO mascota (tutor_id, nombre, especie_id, sexo, peso_kg, edad_meses) VALUES (u_tutor,'Firulais',perro,'MACHO',28,60) RETURNING id INTO masc;
    INSERT INTO mascota (tutor_id, nombre, especie_id, sexo) VALUES (u_tutor,'Misu',gato,'HEMBRA') RETURNING id INTO masc_gato;
    INSERT INTO mascota (tutor_id, nombre, especie_id, sexo, peso_kg, edad_meses)
        VALUES (u_tutor,'Borde',perro,'MACHO',20,60) RETURNING id INTO masc_limite;
    PERFORM pg_temp.debe_fallar('mascota sin sexo',
        format($q$INSERT INTO mascota (tutor_id, nombre, especie_id) VALUES (%L,'X',%L)$q$, u_tutor, perro), '23502');
    INSERT INTO servicio_regla_precio (servicio_id, peso_min_kg, precio, prioridad) VALUES (srv, 20, 90000, 1);
    PERFORM pg_temp.debe_pasar('perro de 28 kg paga la tarifa por peso (90000)', fn_precio_servicio(srv, masc) = 90000);
    PERFORM pg_temp.debe_pasar('el límite inferior de peso es inclusivo', fn_precio_servicio(srv, masc_limite) = 90000);
    PERFORM pg_temp.debe_pasar('mascota sin peso cae en el precio base (60000)', fn_precio_servicio(srv, masc_gato) = 60000);
    INSERT INTO servicio_regla_precio (servicio_id, especie_id, precio, prioridad)
        VALUES (srv, perro, 100000, 2);
    PERFORM pg_temp.debe_pasar('la regla de especie aplica a la especie exacta', fn_precio_servicio(srv, masc) = 100000);
    INSERT INTO servicio_regla_precio
        (servicio_id, edad_min_meses, edad_max_meses, precio, prioridad)
        VALUES (srv, 60, 60, 110000, 3);
    PERFORM pg_temp.debe_pasar('los límites de edad son inclusivos y la prioridad mayor gana', fn_precio_servicio(srv, masc) = 110000);
    INSERT INTO servicio_regla_precio
        (servicio_id, edad_min_meses, edad_max_meses, precio, prioridad)
        VALUES (srv, 60, 60, 120000, 3);
    PERFORM pg_temp.debe_pasar('a igual prioridad gana el precio más alto', fn_precio_servicio(srv, masc) = 120000);
    DELETE FROM servicio_regla_precio WHERE servicio_id = srv;
    INSERT INTO servicio_regla_precio
        (servicio_id, edad_min_meses, edad_max_meses, precio, prioridad)
        VALUES (srv, 0, 12, 50000, 1);
    PERFORM pg_temp.debe_pasar('si falta la edad necesaria no aplica la regla', fn_precio_servicio(srv, masc_gato) = 60000);
    DELETE FROM servicio_regla_precio WHERE servicio_id = srv;
    PERFORM pg_temp.debe_pasar('sin reglas aplicables se usa el precio base', fn_precio_servicio(srv, masc) = 60000);

    -- ---------- Horarios ----------
    INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin) VALUES (a_clinica, vet1, 1, '00:00', '24:00');
    PERFORM pg_temp.debe_fallar('horarios solapados del mismo veterinario',
        format($q$INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin) VALUES (%L,%L,1,'11:00','14:00')$q$, a_clinica, vet1), '23P01');
    PERFORM pg_temp.debe_fallar('hora de fin antes del inicio',
        format($q$INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin) VALUES (%L,%L,2,'12:00','08:00')$q$, a_clinica, vet1), '22000');
    PERFORM pg_temp.debe_fallar('horario de un veterinario que es de otro aliado',
        format($q$INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin) VALUES (%L,%L,3,'08:00','12:00')$q$, a_clinica, vet2), '23503');
    FOR dia IN 2..7 LOOP
        INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin)
        VALUES (a_clinica, vet1, dia, '00:00', '24:00');
    END LOOP;

    -- ---------- Citas ----------
    PERFORM set_config('app.usuario_id', u_tutor::text, true);
    INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
        VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '2 days', now() + interval '2 days 30 minutes', 90000) RETURNING id INTO cita1;
    INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
        VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '6 days', now() + interval '6 days 30 minutes', 60000) RETURNING id INTO cita2;
    UPDATE sede SET activa = false WHERE id = sede1;
    PERFORM pg_temp.debe_fallar('no se agenda en una sede desactivada',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L,%L, now() + interval '4 days', now() + interval '4 days 30 minutes',1)$q$,
                u_tutor, masc, a_clinica, srv, vet1), '23514');
    UPDATE sede SET activa = true WHERE id = sede1;
    PERFORM pg_temp.debe_fallar('cita solapada con la del mismo veterinario',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L,%L, now() + interval '2 days 10 minutes', now() + interval '2 days 40 minutes',1)$q$,
                u_tutor, masc, a_clinica, srv, vet1), '23P01');
    PERFORM pg_temp.debe_fallar('cita duplicada por doble clic',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                  SELECT tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio FROM cita WHERE id = %L$q$, cita1), '23505');
    PERFORM pg_temp.debe_fallar('cita en el pasado',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L, now() - interval '1 day', now() - interval '1 day' + interval '30 minutes',1)$q$, u_tutor, masc, a_clinica, srv), '23514');
    PERFORM pg_temp.debe_fallar('el aliado no atiende gatos',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L, now() + interval '3 days', now() + interval '3 days 30 minutes',1)$q$, u_tutor, masc_gato, a_clinica, srv), '23514');
    PERFORM pg_temp.debe_fallar('mascota de otro tutor',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L, now() + interval '3 days', now() + interval '3 days 30 minutes',1)$q$, u_tutor2, masc, a_clinica, srv), '23503');
    PERFORM pg_temp.debe_fallar('veterinario de otro aliado',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L,%L, now() + interval '3 days', now() + interval '3 days 30 minutes',1)$q$, u_tutor, masc, a_clinica, srv, vet2), '23503');

    PERFORM pg_temp.debe_fallar('el tutor no puede finalizar la cita',
        format($q$UPDATE cita SET estado='FINALIZADA' WHERE id=%L$q$, cita1), '42501');
    UPDATE cita SET inicio = now() + interval '5 days', fin = now() + interval '5 days 30 minutes' WHERE id = cita1;   -- reprogramar
    PERFORM pg_temp.debe_pasar('reprogramar deja rastro de la fecha anterior',
        (SELECT count(*) FROM historial_estado WHERE entidad='cita' AND entidad_id=cita1 AND motivo LIKE 'Reprogramada:%') = 1);

    -- ---------- Consulta clínica ----------
    PERFORM set_config('app.usuario_id', u_vet::text, true);
    INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta, estado_mental, condicion_corporal)
        VALUES (cita1, masc, vet1, 'Vómito y decaimiento', 'Alerta', 'Ideal') RETURNING id INTO cons;
    PERFORM pg_temp.debe_fallar('consulta sin motivo',
        format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id) VALUES (%L,%L,%L)$q$, cita1, masc, vet1), '23502');
    PERFORM pg_temp.debe_fallar('una cita tiene una sola consulta',
        format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta) VALUES (%L,%L,%L,'otra')$q$, cita1, masc, vet1), '23505');
    PERFORM pg_temp.debe_fallar('veterinario de otro aliado como responsable',
        format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta) VALUES (%L,%L,%L,'x')$q$, cita2, masc, vet2), '23514');
    UPDATE consulta SET comportamiento = 'Tranquilo' WHERE id = cons;            -- abierta: editable
    INSERT INTO consulta_signos_clinicos (consulta_id, peso_kg) VALUES (cons, 28);
    PERFORM pg_temp.debe_fallar('no se anotan correcciones en consulta abierta',
        format($q$INSERT INTO consulta_anotacion (consulta_id, autor_id, campo, texto) VALUES (%L,%L,'comportamiento','x')$q$, cons, u_vet), '23514');
    PERFORM pg_temp.debe_fallar('cerrar sin fecha y responsable',
        format($q$UPDATE consulta SET estado='CERRADA' WHERE id=%L$q$, cons), '23514');
    UPDATE consulta SET estado='CERRADA', cerrada_en=now(), cerrada_por=u_vet WHERE id = cons;
    PERFORM pg_temp.debe_fallar('consulta cerrada no se edita',
        format($q$UPDATE consulta SET comportamiento='otro' WHERE id=%L$q$, cons), '55000');
    PERFORM pg_temp.debe_fallar('consulta cerrada no se borra',
        format($q$DELETE FROM consulta WHERE id=%L$q$, cons), '55000');
    PERFORM pg_temp.debe_fallar('los signos de consulta cerrada no se editan',
        format($q$UPDATE consulta_signos_clinicos SET peso_kg=27 WHERE consulta_id=%L$q$, cons), '55000');
    PERFORM set_config('app.usuario_id', u_tutor::text, true);
    PERFORM pg_temp.debe_fallar('solo el veterinario responsable puede anotar correcciones',
        format($q$INSERT INTO consulta_anotacion (consulta_id, autor_id, campo, texto) VALUES (%L,%L,'comportamiento','x')$q$, cons, u_tutor), '23514');
    PERFORM set_config('app.usuario_id', u_vet::text, true);
    INSERT INTO consulta_anotacion (consulta_id, autor_id, campo, texto) VALUES (cons, u_vet, 'comportamiento', 'Era inquieto, no tranquilo');
    PERFORM pg_temp.debe_fallar('las anotaciones no se editan',
        $q$UPDATE consulta_anotacion SET texto='x'$q$, '55000');

    -- Finalizar: el veterinario del aliado sí puede
    UPDATE cita SET estado='FINALIZADA', recomendaciones='Dieta blanda 3 días' WHERE id = cita1;
    PERFORM pg_temp.debe_fallar('cita finalizada ya no cambia de estado',
        format($q$UPDATE cita SET estado='CANCELADA' WHERE id=%L$q$, cita1), '55000');
    PERFORM pg_temp.debe_pasar('la cita finalizada aparece en el historial de la mascota con su consulta',
        (SELECT count(*) FROM v_historial_mascota WHERE mascota_id = masc AND consulta_id = cons AND recomendaciones IS NOT NULL) = 1);
    PERFORM pg_temp.debe_pasar('el historial de estados guardó quién finalizó',
        (SELECT count(*) FROM historial_estado WHERE entidad='cita' AND entidad_id=cita1
            AND estado_nuevo='FINALIZADA' AND cambiado_por=u_vet) = 1);
    -- HU-014: vista de consultas del veterinario
    PERFORM pg_temp.debe_pasar('v_consulta_detalle: el veterinario ve su consulta con cita, servicio y mascota',
        (SELECT count(*) FROM v_consulta_detalle
          WHERE veterinario_id = vet1 AND id = cons AND servicio = 'Consulta general'
            AND mascota_nombre = 'Firulais' AND especie = 'Perro') = 1);
    PERFORM pg_temp.debe_pasar('v_consulta_detalle: otro veterinario no tiene esa consulta',
        (SELECT count(*) FROM v_consulta_detalle WHERE veterinario_id = vet2) = 0);
    PERFORM pg_temp.debe_fallar('el historial de estados no se puede alterar',
        $q$UPDATE historial_estado SET estado_nuevo='X'$q$, '55000');

    PERFORM set_config('app.usuario_id', u_vet2::text, true);
    PERFORM pg_temp.debe_fallar('un veterinario de otra clínica no puede finalizar citas ajenas',
        format($q$UPDATE cita SET estado='FINALIZADA' WHERE id=%L$q$, cita2), '42501');
    PERFORM set_config('app.usuario_id', u_clinica::text, true);
    UPDATE cita SET estado='NO_ASISTIO' WHERE id = cita2;     -- el administrador del aliado sí puede
    PERFORM pg_temp.debe_pasar('el administrador del aliado marca "no asistió"', (SELECT estado FROM cita WHERE id = cita2) = 'NO_ASISTIO');

    -- ---------- HU-035 · La cita finalizada queda en el historial de la mascota ----------
    PERFORM pg_temp.debe_pasar('la cita finalizada tiene una sola entrada en el historial, como finalizada',
        (SELECT count(*) FROM v_historial_mascota WHERE cita_id = cita1 AND estado = 'FINALIZADA') = 1
        AND (SELECT count(*) FROM v_historial_mascota WHERE cita_id = cita1) = 1);
    PERFORM pg_temp.debe_pasar('la entrada trae el registro clínico, el responsable de la cita y las recomendaciones',
        (SELECT count(*) FROM v_historial_mascota WHERE cita_id = cita1 AND consulta_id = cons
            AND recomendaciones = 'Dieta blanda 3 días') = 1);
    PERFORM pg_temp.debe_pasar('una cita a la que no asistió aparece con ese estado, no como finalizada',
        (SELECT estado FROM v_historial_mascota WHERE cita_id = cita2) = 'NO_ASISTIO');
    PERFORM pg_temp.debe_pasar('las citas agendadas o pendientes no están en el historial',
        NOT EXISTS (SELECT 1 FROM v_historial_mascota h JOIN cita c ON c.id = h.cita_id
                     WHERE c.estado IN ('AGENDADA', 'PENDIENTE')));
    UPDATE cita SET recomendaciones = recomendaciones WHERE id = cita1;   -- reintento sin cambios
    PERFORM pg_temp.debe_fallar('finalizar de nuevo no es posible (no se duplica)',
        format($q$UPDATE cita SET estado='FINALIZADA' WHERE id=%L$q$, cita2), '55000');

    -- ---------- HU-017 · Historia clínica (registro clínico de la cita) ----------
    PERFORM pg_temp.debe_pasar('el registro clínico guarda quién lo generó',
        (SELECT creado_por FROM consulta WHERE id = cons) = u_vet);
    PERFORM pg_temp.debe_pasar('cada modificación guarda quién y cuándo',
        (SELECT actualizado_por IS NOT NULL AND actualizado_en IS NOT NULL FROM consulta WHERE id = cons));
    PERFORM pg_temp.debe_fallar('no hay historia clínica de una cita en la que la mascota no asistió',
        format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta) VALUES (%L,%L,%L,'x')$q$, cita2, masc, vet1), '23514');
    PERFORM pg_temp.debe_fallar('el motivo de consulta no puede quedar vacío',
        format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta) VALUES (%L,%L,%L,'')$q$, cita1, masc, vet1), '23514');
    PERFORM pg_temp.debe_pasar('v_consulta_detalle muestra responsable, aliado y estado de la cita',
        (SELECT count(*) FROM v_consulta_detalle WHERE id = cons AND veterinario_nombre = 'Dra. Vet'
            AND aliado_nombre = 'Clínica Patitas' AND cerrada_por = u_vet) = 1);
    PERFORM pg_temp.debe_pasar('el encabezado de la historia clínica trae la mascota y su tutor',
        (SELECT count(*) FROM v_historia_clinica_encabezado
          WHERE mascota_id = masc AND nombre = 'Firulais' AND tutor_nombre = 'Tutor Uno') = 1);

    -- ---------- Productos y pedidos ----------
    PERFORM set_config('app.usuario_id', u_tutor::text, true);
    INSERT INTO producto (aliado_id, categoria_id, nombre, precio, stock) VALUES (a_tienda, cat, 'Concentrado 10kg', 100000, 5) RETURNING id INTO prod;
    PERFORM pg_temp.debe_fallar('stock negativo',
        format($q$UPDATE producto SET stock = -1 WHERE id=%L$q$, prod), '23514');
    PERFORM pg_temp.debe_fallar('una clínica no vende productos',
        format($q$INSERT INTO producto (aliado_id, categoria_id, nombre, precio) VALUES (%L,%L,'x',1)$q$, a_clinica, cat), '23514');

    INSERT INTO pedido (tutor_id, aliado_id, total) VALUES (u_tutor, a_tienda, 200000) RETURNING id INTO ped;
    INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario) VALUES (ped, prod, 2, 100000);
    PERFORM pg_temp.debe_pasar('pedir descuenta stock (5 → 3)', (SELECT stock FROM producto WHERE id = prod) = 3);

    INSERT INTO pedido (tutor_id, aliado_id, total) VALUES (u_tutor, a_tienda, 700000) RETURNING id INTO ped2;
    PERFORM pg_temp.debe_fallar('pedir más unidades que el stock',
        format($q$INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario) VALUES (%L,%L,7,100000)$q$, ped2, prod), '23514');

    UPDATE pedido SET estado = 'CANCELADO' WHERE id = ped;
    PERFORM pg_temp.debe_pasar('cancelar antes del despacho devuelve el stock (→ 5)', (SELECT stock FROM producto WHERE id = prod) = 5);
    PERFORM pg_temp.debe_pasar('la cancelación registra estado, actor y fecha en el historial',
        EXISTS (SELECT 1 FROM historial_estado
                 WHERE entidad = 'pedido' AND entidad_id = ped
                   AND estado_anterior = 'PENDIENTE' AND estado_nuevo = 'CANCELADO'
                   AND cambiado_por = u_tutor AND cambiado_en IS NOT NULL));
    PERFORM pg_temp.debe_fallar('un pedido cancelado no se reactiva',
        format($q$UPDATE pedido SET estado='CONFIRMADO' WHERE id=%L$q$, ped), '23514');

    INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario) VALUES (ped2, prod, 3, 100000);
    PERFORM pg_temp.debe_fallar('el pedido no salta de PENDIENTE a ENTREGADO',
        format($q$UPDATE pedido SET estado='ENTREGADO' WHERE id=%L$q$, ped2), '23514');
    UPDATE pedido SET estado = 'CONFIRMADO' WHERE id = ped2;
    UPDATE pedido SET estado = 'DESPACHADO' WHERE id = ped2;
    PERFORM pg_temp.debe_fallar('no se cancela un pedido ya despachado',
        format($q$UPDATE pedido SET estado='CANCELADO' WHERE id=%L$q$, ped2), '23514');
    PERFORM pg_temp.debe_pasar('el historial del pedido registra cada cambio',
        (SELECT count(*) FROM historial_estado WHERE entidad = 'pedido' AND entidad_id = ped2) = 3);

    UPDATE producto SET activo = false WHERE id = prod;
    PERFORM pg_temp.debe_fallar('no se pide un producto desactivado',
        format($q$INSERT INTO pedido_item (pedido_id, producto_id, cantidad, precio_unitario)
                  VALUES ((SELECT id FROM pedido WHERE id = %L), %L, 1, 1)$q$, ped, prod), '23514');

    -- ---------- HU-044 · Gestión de productos ----------
    PERFORM pg_temp.debe_fallar('un producto no cuesta 0',
        format($q$INSERT INTO producto (aliado_id, categoria_id, nombre, precio) VALUES (%L,%L,'Arena',0)$q$, a_tienda, cat), '23514');
    PERFORM pg_temp.debe_fallar('el precio de un producto no lleva decimales',
        format($q$INSERT INTO producto (aliado_id, categoria_id, nombre, precio) VALUES (%L,%L,'Arena',1500.50)$q$, a_tienda, cat), '23514');
    PERFORM pg_temp.debe_fallar('el nombre del producto tiene al menos 2 caracteres',
        format($q$INSERT INTO producto (aliado_id, categoria_id, nombre, precio) VALUES (%L,%L,'A',1500)$q$, a_tienda, cat), '23514');
    INSERT INTO producto_foto (producto_id, url, posicion) VALUES (prod, 'https://i.postimg.cc/a.jpg', 1);
    INSERT INTO producto_foto (producto_id, url, posicion) VALUES (prod, 'https://i.postimg.cc/b.jpg', 2);
    PERFORM pg_temp.debe_fallar('dos fotos no ocupan la misma posición',
        format($q$INSERT INTO producto_foto (producto_id, url, posicion) VALUES (%L,'https://x.co/c.jpg',2)$q$, prod), '23505');
    PERFORM pg_temp.debe_fallar('un producto tiene máximo 5 fotos',
        format($q$INSERT INTO producto_foto (producto_id, url, posicion) VALUES (%L,'https://x.co/c.jpg',6)$q$, prod), '23514');
    PERFORM pg_temp.debe_fallar('la foto del producto es un enlace web',
        format($q$INSERT INTO producto_foto (producto_id, url, posicion) VALUES (%L,'javascript:alert(1)',3)$q$, prod), '23514');
    UPDATE producto SET precio = 120000 WHERE id = prod;
    PERFORM pg_temp.debe_pasar('cambiar el precio no altera los pedidos anteriores',
        (SELECT precio_unitario FROM pedido_item WHERE pedido_id = ped2 AND producto_id = prod) = 100000);

    -- ---------- Adopción ----------
    PERFORM pg_temp.debe_fallar('fundación PENDIENTE no puede publicar mascotas',
        format($q$INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion)
                  VALUES (%L,'Rocky',%L,12,'MACHO','MEDIANO','Suba')$q$, a_fund_pend, perro), '23514');
    UPDATE aliado SET estado = 'ACTIVO' WHERE id = a_fund_pend;
    INSERT INTO accion_admin (admin_id, objetivo_tipo, objetivo_id, accion)
        VALUES (u_admin, 'aliado', a_fund_pend, 'APROBAR_FUNDACION');
    INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion)
        VALUES (a_fund_pend, 'Nube', perro, 10, 'HEMBRA', 'PEQUENO', 'Suba');
    PERFORM pg_temp.debe_pasar('una fundación aprobada puede publicar mascotas',
        EXISTS (SELECT 1 FROM mascota_adopcion WHERE fundacion_id = a_fund_pend AND nombre = 'Nube'));
    UPDATE aliado SET estado = 'RECHAZADO' WHERE id = a_fund_pend;
    INSERT INTO accion_admin (admin_id, objetivo_tipo, objetivo_id, accion)
        VALUES (u_admin, 'aliado', a_fund_pend, 'RECHAZAR_FUNDACION');
    PERFORM pg_temp.debe_fallar('una fundación rechazada no puede publicar mascotas',
        format($q$INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion)
                  VALUES (%L,'Luna',%L,8,'HEMBRA','PEQUENO','Suba')$q$, a_fund_pend, perro), '23514');
    PERFORM pg_temp.debe_fallar('una clínica no publica mascotas en adopción',
        format($q$INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion)
                  VALUES (%L,'Rocky',%L,12,'MACHO','MEDIANO','Suba')$q$, a_clinica, perro), '23514');
    PERFORM pg_temp.debe_fallar('mascota en adopción sin ubicación',
        format($q$INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano)
                  VALUES (%L,'Rocky',%L,12,'MACHO','MEDIANO')$q$, a_fund, perro), '23502');
    INSERT INTO mascota_adopcion (fundacion_id, nombre, especie_id, edad_meses, sexo, tamano, ubicacion, foto_url)
        VALUES (a_fund, 'Rocky', perro, 12, 'MACHO', 'MEDIANO', 'Suba', 'https://cdn.veto.co/rocky.jpg') RETURNING id INTO mad;
    PERFORM pg_temp.debe_pasar('el catálogo muestra la mascota disponible', (SELECT count(*) FROM v_catalogo_adopcion WHERE id = mad) = 1);
    INSERT INTO mascota_adopcion_media (mascota_adopcion_id, tipo, url, posicion)
        VALUES (mad, 'FOTO', 'https://cdn.veto.co/rocky-oculta.jpg', 1) RETURNING id INTO media_foto_oculta;
    INSERT INTO mascota_adopcion_media (mascota_adopcion_id, tipo, url, posicion)
        VALUES (mad, 'FOTO', 'https://cdn.veto.co/rocky-visible.jpg', 2) RETURNING id INTO media_foto_visible;
    INSERT INTO mascota_adopcion_media (mascota_adopcion_id, tipo, url, posicion)
        VALUES (mad, 'VIDEO', 'https://cdn.veto.co/rocky-video.mp4', 11) RETURNING id INTO media_video;
    PERFORM pg_temp.debe_pasar('el catálogo muestra fotos y video publicados',
        (SELECT fotos = ARRAY['https://cdn.veto.co/rocky-oculta.jpg','https://cdn.veto.co/rocky-visible.jpg']
                AND video_url = 'https://cdn.veto.co/rocky-video.mp4'
           FROM v_catalogo_adopcion WHERE id = mad));
    UPDATE mascota_adopcion_media SET moderacion = 'OCULTO' WHERE id = media_foto_oculta;
    PERFORM pg_temp.debe_pasar('ocultar una foto no oculta otras fotos ni el video',
        (SELECT fotos = ARRAY['https://cdn.veto.co/rocky-visible.jpg']
                AND video_url = 'https://cdn.veto.co/rocky-video.mp4'
           FROM v_catalogo_adopcion WHERE id = mad));
    UPDATE mascota_adopcion_media SET moderacion = 'MARCADO' WHERE id = media_video;
    PERFORM pg_temp.debe_pasar('un video marcado no se expone en el catálogo',
        (SELECT video_url IS NULL FROM v_catalogo_adopcion WHERE id = mad));
    PERFORM pg_temp.debe_pasar('el catálogo NO expone a la fundación',
        NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'veto' AND table_name = 'v_catalogo_adopcion'
                      AND column_name IN ('fundacion_id','aliado_id','nombre_fundacion','contacto','ciudad','anio_fundacion')));
    UPDATE mascota_adopcion SET estado = 'PAUSADA' WHERE id = mad;
    PERFORM pg_temp.debe_pasar('una publicación pausada sale del catálogo', NOT EXISTS (SELECT 1 FROM v_catalogo_adopcion WHERE id = mad));
    UPDATE mascota_adopcion SET estado = 'DISPONIBLE' WHERE id = mad;

    INSERT INTO solicitud_adopcion_borrador (mascota_adopcion_id, tutor_id, datos_personales)
        VALUES (mad, u_tutor, '{"nombre":"Tutor Uno"}');
    UPDATE solicitud_adopcion_borrador
       SET hogar = '{"vivienda":"apartamento"}',
           experiencia = '{"mascotasAnteriores":true}',
           motivacion = 'Quiero ofrecer un hogar responsable'
     WHERE mascota_adopcion_id = mad AND tutor_id = u_tutor;
    PERFORM pg_temp.debe_pasar('el borrador conserva los datos de todos los pasos',
        (SELECT datos_personales->>'nombre' = 'Tutor Uno'
                AND hogar->>'vivienda' = 'apartamento'
                AND experiencia->>'mascotasAnteriores' = 'true'
                AND motivacion = 'Quiero ofrecer un hogar responsable'
           FROM solicitud_adopcion_borrador
          WHERE mascota_adopcion_id = mad AND tutor_id = u_tutor));
    DELETE FROM solicitud_adopcion_borrador WHERE mascota_adopcion_id = mad AND tutor_id = u_tutor;

    INSERT INTO solicitud_adopcion (mascota_adopcion_id, tutor_id, datos_personales, hogar, experiencia, motivacion)
        VALUES (mad, u_tutor, '{"nombre":"Tutor Uno"}', '{"tipoVivienda":"apartamento"}', '{"haTenidoMascotasAntes":true}', 'Quiero un compañero');
    PERFORM pg_temp.debe_fallar('solicitud activa duplicada para la misma mascota',
        format($q$INSERT INTO solicitud_adopcion (mascota_adopcion_id, tutor_id, datos_personales, hogar, experiencia, motivacion)
                  VALUES (%L,%L,'{}','{}','{}','otra vez')$q$, mad, u_tutor), '23505');
    PERFORM pg_temp.debe_fallar('rechazar una solicitud sin motivo',
        format($q$UPDATE solicitud_adopcion SET estado='RECHAZADA' WHERE mascota_adopcion_id=%L$q$, mad), '23514');
    PERFORM pg_temp.debe_fallar('calificación fuera de 1 a 5',
        format($q$UPDATE solicitud_adopcion SET calificacion = 9 WHERE mascota_adopcion_id=%L$q$, mad), '23514');
    UPDATE solicitud_adopcion SET estado = 'CANCELADA' WHERE mascota_adopcion_id = mad;
    INSERT INTO solicitud_adopcion (mascota_adopcion_id, tutor_id, datos_personales, hogar, experiencia, motivacion)
        VALUES (mad, u_tutor, '{}', '{}', '{}', 'ahora sí');
    PERFORM pg_temp.debe_pasar('tras cancelar se permite una nueva solicitud', true);

    -- ---------- Administración, notificaciones, reportes ----------
    INSERT INTO accion_admin (admin_id, objetivo_tipo, objetivo_id, accion, motivo)
        VALUES (u_admin, 'aliado', a_clinica, 'SUSPENDER', 'Incumplimientos reiterados');
    PERFORM pg_temp.debe_fallar('las acciones del Equipo Veto no se alteran',
        $q$DELETE FROM accion_admin$q$, '55000');
    UPDATE aliado SET estado = 'SUSPENDIDO' WHERE id = a_clinica;
    PERFORM pg_temp.debe_fallar('un aliado suspendido no recibe reservas',
        format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                  VALUES (%L,%L,%L,%L, now() + interval '9 days', now() + interval '9 days 30 minutes',1)$q$, u_tutor, masc, a_clinica, srv), '23514');
    INSERT INTO notificacion (usuario_id, tipo, mensaje, referencia_id, evento_clave)
        VALUES (u_tutor, 'CITA_FINALIZADA', 'Tu cita finalizó', cita1, 'prueba:reporte');

    PERFORM pg_temp.debe_pasar('v_citas_reporte devuelve las citas con sus dimensiones de filtro',
        (SELECT count(*) FROM v_citas_reporte WHERE aliado_id = a_clinica AND especie = 'Perro' AND estado = 'FINALIZADA') = 1);
    PERFORM pg_temp.debe_pasar('v_ventas_productos suma los pedidos',
        (SELECT sum(subtotal) FROM v_ventas_productos WHERE aliado_id = a_tienda AND estado = 'DESPACHADO') = 300000);

    -- ---------- HU-009 · Un tutor registra varias mascotas independientes ----------
    DECLARE
        m1 uuid; m2 uuid; antes record;
    BEGIN
        INSERT INTO mascota (tutor_id, nombre, especie_id, sexo, color) VALUES (u_tutor2,'Rocky',perro,'MACHO','Negro') RETURNING id INTO m1;
        INSERT INTO mascota (tutor_id, nombre, especie_id, sexo, color) VALUES (u_tutor2,'Rocky',gato,'HEMBRA','Blanco') RETURNING id INTO m2;
        INSERT INTO mascota_foto (mascota_id, url) VALUES (m1,'https://fotos.veto.co/1.jpg'), (m2,'https://fotos.veto.co/2.jpg');
        PERFORM pg_temp.debe_pasar('un tutor puede tener varias mascotas, incluso con el mismo nombre',
            (SELECT count(*) FROM mascota WHERE tutor_id = u_tutor2) = 2);
        SELECT nombre, especie_id, sexo, color INTO antes FROM mascota WHERE id = m2;
        -- Lo mismo que hace MascotasRepository al editar m1
        UPDATE mascota SET nombre = 'Rocky Jr', color = 'Café' WHERE id = m1 AND tutor_id = u_tutor2;
        DELETE FROM mascota_foto WHERE mascota_id = m1;
        INSERT INTO mascota_foto (mascota_id, url) VALUES (m1,'https://fotos.veto.co/1b.jpg');
        PERFORM pg_temp.debe_pasar('editar una mascota no cambia los datos de las demás',
            (SELECT (nombre, especie_id, sexo, color) = (antes.nombre, antes.especie_id, antes.sexo, antes.color) FROM mascota WHERE id = m2));
        PERFORM pg_temp.debe_pasar('editar las fotos de una mascota no toca las de las demás',
            (SELECT array_agg(url) FROM mascota_foto WHERE mascota_id = m2) = ARRAY['https://fotos.veto.co/2.jpg']);
        PERFORM pg_temp.debe_pasar('una mascota de otro tutor no se edita con el filtro por tutor',
            NOT EXISTS (SELECT 1 FROM mascota WHERE id = masc AND tutor_id = u_tutor2));
    END;

    -- ---------- HU-006 · Eliminar cuenta: anonimizar y conservar ----------
    DECLARE
        u_borrar uuid; masc_b uuid; srv_b uuid; cita_b uuid;
    BEGIN
        INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Tutor Borrar','3007778899','borrar@mail.com','h') RETURNING id INTO u_borrar;
        INSERT INTO mascota (tutor_id, nombre, especie_id, sexo) VALUES (u_borrar,'Toby',perro,'MACHO') RETURNING id INTO masc_b;
        INSERT INTO aliado_especie VALUES (a_clinica2, perro);
        INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, precio_base)
            VALUES (a_clinica2, t_cons, 'Consulta a domicilio', 'A_DOMICILIO', 50000) RETURNING id INTO srv_b;
        PERFORM set_config('app.usuario_id', u_borrar::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
            VALUES (u_borrar, masc_b, a_clinica2, srv_b, now() + interval '4 days', now() + interval '4 days 30 minutes', 50000) RETURNING id INTO cita_b;

        -- Lo mismo que hace IdentidadService.eliminarCuenta
        UPDATE cita SET estado = 'CANCELADA' WHERE tutor_id = u_borrar AND estado IN ('PENDIENTE','AGENDADA') AND inicio > now();
        UPDATE usuario SET estado = 'ELIMINADA', eliminado_en = now(), nombre = 'Usuario eliminado',
               celular = '0000000000', correo = 'eliminado+' || u_borrar || '@veto.invalid', password_hash = 'ELIMINADA'
         WHERE id = u_borrar;
        PERFORM pg_temp.debe_pasar('la cuenta eliminada queda anonimizada y cumple las reglas',
            (SELECT estado = 'ELIMINADA' AND eliminado_en IS NOT NULL AND correo <> 'borrar@mail.com' FROM usuario WHERE id = u_borrar));
        PERFORM pg_temp.debe_pasar('las citas futuras de la cuenta eliminada se cancelan con historial',
            (SELECT estado FROM cita WHERE id = cita_b) = 'CANCELADA'
            AND EXISTS (SELECT 1 FROM historial_estado WHERE entidad = 'cita' AND entidad_id = cita_b AND estado_nuevo = 'CANCELADA'));
        PERFORM pg_temp.debe_pasar('las mascotas de la cuenta eliminada se conservan', EXISTS (SELECT 1 FROM mascota WHERE id = masc_b));
        INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Nuevo','3007778800','borrar@mail.com','h');
        PERFORM pg_temp.debe_pasar('el correo de la cuenta eliminada se puede volver a registrar', true);

        -- ---------- HU-018 · Servicios desactivados y citas históricas ----------
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica2, srv_b, now() + interval '8 days', now() + interval '8 days 30 minutes', 50000) RETURNING id INTO cita_b;
        UPDATE servicio SET activo = false, precio_base = 70000, nombre = 'Consulta a domicilio (nueva)' WHERE id = srv_b;
        PERFORM pg_temp.debe_fallar('un servicio desactivado no recibe nuevas reservas',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L, now() + interval '10 days', now() + interval '10 days 30 minutes',1)$q$, u_tutor, masc, a_clinica2, srv_b), '23514');
        PERFORM pg_temp.debe_pasar('editar el servicio no cambia el precio de las citas ya reservadas',
            (SELECT precio FROM cita WHERE id = cita_b) = 50000);
        PERFORM set_config('app.usuario_id', u_clinica2::text, true);
        UPDATE cita SET estado = 'FINALIZADA' WHERE id = cita_b;
        PERFORM pg_temp.debe_pasar('una cita existente de un servicio desactivado se puede finalizar',
            (SELECT estado FROM cita WHERE id = cita_b) = 'FINALIZADA');
    END;

    -- ---------- HU-023 · Confirmación automática o manual de las citas ----------
    DECLARE
        c_auto uuid; c_man uuid; c_forzada uuid; c_rech uuid; c_tutor uuid; c_pend uuid; c_vet uuid;
    BEGIN
        PERFORM pg_temp.debe_pasar('por defecto la confirmación es automática',
            (SELECT modo_confirmacion FROM aliado WHERE id = a_clinica) = 'AUTOMATICA');
        UPDATE aliado SET estado = 'ACTIVO' WHERE id = a_clinica;   -- las pruebas anteriores la suspendieron
        PERFORM set_config('app.usuario_id', u_tutor::text, true);

        -- Automática: la reserva válida queda confirmada (AGENDADA)
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '20 days', now() + interval '20 days 30 minutes', 60000) RETURNING id INTO c_auto;
        PERFORM pg_temp.debe_pasar('automática: la reserva válida queda AGENDADA',
            (SELECT estado FROM cita WHERE id = c_auto) = 'AGENDADA');

        -- Manual: la reserva válida queda pendiente de aceptación
        UPDATE aliado SET modo_confirmacion = 'MANUAL' WHERE id = a_clinica;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '21 days', now() + interval '21 days 30 minutes', 60000) RETURNING id INTO c_man;
        PERFORM pg_temp.debe_pasar('manual: la reserva válida queda PENDIENTE',
            (SELECT estado FROM cita WHERE id = c_man) = 'PENDIENTE');
        PERFORM pg_temp.debe_pasar('el historial registra la cita nueva como PENDIENTE',
            EXISTS (SELECT 1 FROM historial_estado WHERE entidad = 'cita' AND entidad_id = c_man
                      AND estado_anterior IS NULL AND estado_nuevo = 'PENDIENTE'));
        PERFORM pg_temp.debe_pasar('la configuración es por aliado (la otra clínica sigue automática)',
            (SELECT modo_confirmacion FROM aliado WHERE id = a_clinica2) = 'AUTOMATICA');

        -- Quien reserva no elige el estado: lo decide la configuración
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, estado)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '22 days', now() + interval '22 days 30 minutes', 60000, 'AGENDADA') RETURNING id INTO c_forzada;
        PERFORM pg_temp.debe_pasar('en modo manual no se puede reservar ya confirmada',
            (SELECT estado FROM cita WHERE id = c_forzada) = 'PENDIENTE');
        PERFORM pg_temp.debe_fallar('una cita nueva no puede nacer finalizada',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, estado)
                      VALUES (%L,%L,%L,%L,%L, now() + interval '23 days', now() + interval '23 days 30 minutes', 1, 'FINALIZADA')$q$,
                   u_tutor, masc, a_clinica, srv, vet1), '23514');

        -- Sin reservas duplicadas para el mismo espacio: la cita pendiente también lo ocupa
        PERFORM pg_temp.debe_fallar('una cita pendiente ocupa el espacio del veterinario',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L,%L, now() + interval '21 days 10 minutes', now() + interval '21 days 40 minutes', 1)$q$,
                   u_tutor, masc, a_clinica, srv, vet1), '23P01');
        PERFORM pg_temp.debe_fallar('doble clic: la solicitud pendiente no se duplica',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio)
                      SELECT tutor_id, mascota_id, aliado_id, servicio_id, inicio, fin, precio FROM cita WHERE id = %L$q$, c_man), '23505');

        -- Aceptar: solo el aliado; el tutor no puede confirmar su propia cita
        PERFORM pg_temp.debe_fallar('el tutor no puede aceptar su propia cita',
            format($q$UPDATE cita SET estado = 'AGENDADA' WHERE id = %L$q$, c_man), '42501');
        PERFORM set_config('app.usuario_id', u_clinica::text, true);
        PERFORM pg_temp.debe_fallar('una cita pendiente no se finaliza sin aceptarla antes',
            format($q$UPDATE cita SET estado = 'FINALIZADA' WHERE id = %L$q$, c_man), '23514');
        PERFORM pg_temp.debe_fallar('una cita pendiente no admite consulta clínica',
            format($q$INSERT INTO consulta (cita_id, mascota_id, veterinario_id, motivo_consulta) VALUES (%L,%L,%L,'x')$q$, c_man, masc, vet1), '23514');
        UPDATE cita SET estado = 'AGENDADA' WHERE id = c_man;
        PERFORM pg_temp.debe_pasar('el aliado acepta la cita pendiente y queda AGENDADA con historial',
            (SELECT estado FROM cita WHERE id = c_man) = 'AGENDADA'
            AND EXISTS (SELECT 1 FROM historial_estado WHERE entidad = 'cita' AND entidad_id = c_man
                          AND estado_anterior = 'PENDIENTE' AND estado_nuevo = 'AGENDADA' AND cambiado_por = u_clinica));
        PERFORM pg_temp.debe_fallar('una cita confirmada no vuelve a pendiente',
            format($q$UPDATE cita SET estado = 'PENDIENTE' WHERE id = %L$q$, c_man), '23514');

        -- Rechazar: el aliado la cancela y el espacio queda libre
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '24 days', now() + interval '24 days 30 minutes', 60000) RETURNING id INTO c_rech;
        PERFORM set_config('app.usuario_id', u_clinica::text, true);
        PERFORM set_config('app.motivo', 'Sin disponibilidad', true);
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_rech;
        PERFORM set_config('app.motivo', '', true);
        PERFORM pg_temp.debe_pasar('el aliado rechaza la cita pendiente (CANCELADA) y queda el motivo',
            (SELECT estado FROM cita WHERE id = c_rech) = 'CANCELADA'
            AND EXISTS (SELECT 1 FROM historial_estado WHERE entidad = 'cita' AND entidad_id = c_rech
                          AND estado_anterior = 'PENDIENTE' AND estado_nuevo = 'CANCELADA' AND motivo = 'Sin disponibilidad'));
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '24 days', now() + interval '24 days 30 minutes', 60000);
        PERFORM pg_temp.debe_pasar('al rechazarse una cita pendiente su espacio se puede volver a reservar', true);

        -- El tutor puede cancelar mientras espera
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '25 days', now() + interval '25 days 30 minutes', 60000) RETURNING id INTO c_tutor;
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_tutor;
        PERFORM pg_temp.debe_pasar('el tutor cancela una cita mientras espera la aceptación',
            (SELECT estado FROM cita WHERE id = c_tutor) = 'CANCELADA');

        -- El veterinario del aliado también puede aceptar
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '26 days', now() + interval '26 days 30 minutes', 60000) RETURNING id INTO c_vet;
        PERFORM set_config('app.usuario_id', u_vet::text, true);
        UPDATE cita SET estado = 'AGENDADA' WHERE id = c_vet;
        PERFORM pg_temp.debe_pasar('el veterinario del aliado acepta la cita',
            (SELECT estado FROM cita WHERE id = c_vet) = 'AGENDADA');
        PERFORM set_config('app.usuario_id', u_vet2::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '27 days', now() + interval '27 days 30 minutes', 60000) RETURNING id INTO c_pend;
        PERFORM pg_temp.debe_fallar('un veterinario de otra clínica no acepta citas ajenas',
            format($q$UPDATE cita SET estado = 'AGENDADA' WHERE id = %L$q$, c_pend), '42501');

        -- Volver a automática solo afecta a las reservas nuevas
        UPDATE aliado SET modo_confirmacion = 'AUTOMATICA' WHERE id = a_clinica;
        PERFORM pg_temp.debe_pasar('al pasar a automática, la cita pendiente sigue pendiente',
            (SELECT estado FROM cita WHERE id = c_pend) = 'PENDIENTE');
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, now() + interval '28 days', now() + interval '28 days 30 minutes', 60000) RETURNING id INTO c_auto;
        PERFORM pg_temp.debe_pasar('al pasar a automática, las reservas nuevas quedan AGENDADA',
            (SELECT estado FROM cita WHERE id = c_auto) = 'AGENDADA');
    END;

    -- ---------- HU-022 · Horario de atención y calendario de disponibilidad ----------
    DECLARE
        u_iv uuid; a_iv uuid; v_iv uuid; s_iv uuid;
        dia_cita timestamptz := date_trunc('day', now()) + interval '40 days';   -- 00:00 de ese día, en la zona de la sesión
        dow smallint := extract(isodow FROM date_trunc('day', now()) + interval '40 days')::smallint;
        c_iv uuid; c_nueva uuid; c_pend2 uuid; b1 uuid;
    BEGIN
        -- Un veterinario independiente: aliado + perfil de veterinario con la misma cuenta
        INSERT INTO usuario (nombre, celular, correo, password_hash, rol) VALUES ('Vet Independiente','3007778899','iv@mail.com','h','ALIADO') RETURNING id INTO u_iv;
        INSERT INTO aliado (usuario_id, tipo, nombre, estado) VALUES (u_iv,'VET_INDEPENDIENTE','Dra. Independiente','ACTIVO') RETURNING id INTO a_iv;
        INSERT INTO veterinario (aliado_id, usuario_id) VALUES (a_iv, u_iv) RETURNING id INTO v_iv;
        INSERT INTO aliado_especie VALUES (a_iv, perro);
        INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, precio_base)
            VALUES (a_iv, t_cons, 'Consulta a domicilio', 'A_DOMICILIO', 80000) RETURNING id INTO s_iv;
        -- Atiende ese día de 08:00 a 12:00
        INSERT INTO horario (aliado_id, veterinario_id, dia_semana, hora_inicio, hora_fin) VALUES (a_iv, v_iv, dow, '08:00', '12:00');
        PERFORM set_config('app.usuario_id', u_tutor::text, true);

        -- Reservas dentro y fuera del horario
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '10 hours', dia_cita + interval '10 hours 30 minutes', 80000) RETURNING id INTO c_iv;
        PERFORM pg_temp.debe_fallar('no se reserva fuera del horario de atención',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1)$q$, u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '13 hours', dia_cita + interval '13 hours 30 minutes'), '23514');

        -- No se puede recortar el horario por debajo de una cita vigente
        EXECUTE 'SET CONSTRAINTS trg_horario_cubre_citas IMMEDIATE';
        PERFORM pg_temp.debe_fallar('no se recorta el horario dejando una cita vigente fuera',
            format($q$UPDATE horario SET hora_fin = '10:15' WHERE veterinario_id = %L$q$, v_iv), '23514');
        PERFORM pg_temp.debe_fallar('no se borra el horario que cubre una cita vigente',
            format($q$DELETE FROM horario WHERE veterinario_id = %L$q$, v_iv), '23514');
        PERFORM pg_temp.debe_fallar('no se mueve el horario a otro día dejando la cita sin cubrir',
            format($q$UPDATE horario SET dia_semana = %s WHERE veterinario_id = %L$q$, (dow % 7) + 1, v_iv), '23514');
        UPDATE horario SET hora_inicio = '09:00', hora_fin = '11:00' WHERE veterinario_id = v_iv;
        PERFORM pg_temp.debe_pasar('se puede recortar el horario si la cita sigue cubierta',
            (SELECT hora_fin FROM horario WHERE veterinario_id = v_iv) = '11:00');
        -- Una cita ya cancelada no frena los cambios de horario
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_iv;
        UPDATE horario SET hora_inicio = '14:00', hora_fin = '16:00' WHERE veterinario_id = v_iv;
        PERFORM pg_temp.debe_pasar('con la cita cancelada el horario se puede cambiar libremente',
            (SELECT hora_inicio FROM horario WHERE veterinario_id = v_iv) = '14:00');
        EXECUTE 'SET CONSTRAINTS trg_horario_cubre_citas DEFERRED';
        UPDATE horario SET hora_inicio = '08:00', hora_fin = '12:00' WHERE veterinario_id = v_iv;

        -- Bloqueos del calendario
        INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin, motivo)
            VALUES (a_iv, v_iv, dia_cita + interval '9 hours', dia_cita + interval '11 hours', 'Congreso') RETURNING id INTO b1;
        PERFORM pg_temp.debe_fallar('bloqueo con el fin antes del inicio',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '15 hours', dia_cita + interval '14 hours'), '23514');
        PERFORM pg_temp.debe_fallar('bloqueo vacío (inicio = fin)',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '15 hours', dia_cita + interval '15 hours'), '23514');
        PERFORM pg_temp.debe_fallar('bloqueos solapados del mismo veterinario',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '10 hours', dia_cita + interval '12 hours'), '23P01');
        INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin)
            VALUES (a_iv, v_iv, dia_cita + interval '11 hours', dia_cita + interval '12 hours');   -- contiguo: sí se permite
        PERFORM pg_temp.debe_pasar('bloqueos contiguos no se consideran solapados',
            (SELECT count(*) FROM bloqueo_agenda WHERE veterinario_id = v_iv) = 2);
        PERFORM pg_temp.debe_fallar('no se bloquea un intervalo que ya terminó',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,now() - interval '3 days', now() - interval '2 days')$q$,
                   a_iv, v_iv), '23514');
        PERFORM pg_temp.debe_fallar('bloqueo de un veterinario que es de otro aliado',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_clinica, v_iv, dia_cita + interval '1 day 9 hours', dia_cita + interval '1 day 10 hours'), '23503');
        PERFORM pg_temp.debe_fallar('motivo de más de 200 caracteres',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin, motivo) VALUES (%L,%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '2 days', dia_cita + interval '2 days 1 hour', repeat('x', 201)), '23514');

        -- Una cita no cae en un bloqueo, aunque esté dentro del horario
        PERFORM pg_temp.debe_fallar('no se reserva dentro de un bloqueo',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1)$q$, u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '10 hours 30 minutes', dia_cita + interval '11 hours'), '23514');
        PERFORM pg_temp.debe_fallar('no se reserva si la cita solo roza el bloqueo',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1)$q$, u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '8 hours 45 minutes', dia_cita + interval '9 hours 15 minutes'), '23514');
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '8 hours 30 minutes', dia_cita + interval '9 hours', 80000) RETURNING id INTO c_nueva;
        PERFORM pg_temp.debe_pasar('una cita que termina justo cuando empieza el bloqueo sí se reserva',
            (SELECT estado FROM cita WHERE id = c_nueva) = 'AGENDADA');
        PERFORM pg_temp.debe_fallar('no se reprograma una cita dentro de un bloqueo',
            format($q$UPDATE cita SET inicio = %L, fin = %L WHERE id = %L$q$, dia_cita + interval '10 hours', dia_cita + interval '10 hours 30 minutes', c_nueva), '23514');

        -- No se bloquea un intervalo con citas vigentes
        PERFORM pg_temp.debe_fallar('no se bloquea un intervalo con una cita vigente',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '8 hours', dia_cita + interval '8 hours 45 minutes'), '23514');
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_nueva;
        INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin)
            VALUES (a_iv, v_iv, dia_cita + interval '8 hours', dia_cita + interval '8 hours 45 minutes');
        PERFORM pg_temp.debe_pasar('con la cita cancelada ya se puede bloquear ese intervalo',
            EXISTS (SELECT 1 FROM bloqueo_agenda WHERE veterinario_id = v_iv AND inicio = dia_cita + interval '8 hours'));

        -- Quitar el bloqueo vuelve a abrir el espacio
        DELETE FROM bloqueo_agenda WHERE id = b1;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '9 hours 30 minutes', dia_cita + interval '10 hours', 80000);
        PERFORM pg_temp.debe_pasar('al quitar el bloqueo se puede volver a reservar ese espacio',
            EXISTS (SELECT 1 FROM cita WHERE veterinario_id = v_iv AND estado = 'AGENDADA' AND inicio = dia_cita + interval '9 hours 30 minutes'));

        -- Una cita pendiente de aceptación también protege su espacio
        UPDATE aliado SET modo_confirmacion = 'MANUAL' WHERE id = a_iv;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_iv, s_iv, v_iv, dia_cita + interval '10 hours', dia_cita + interval '10 hours 30 minutes', 80000) RETURNING id INTO c_pend2;
        PERFORM pg_temp.debe_pasar('la reserva en modo manual queda PENDIENTE',
            (SELECT estado FROM cita WHERE id = c_pend2) = 'PENDIENTE');
        PERFORM pg_temp.debe_fallar('no se bloquea un intervalo con una cita pendiente',
            format($q$INSERT INTO bloqueo_agenda (aliado_id, veterinario_id, inicio, fin) VALUES (%L,%L,%L,%L)$q$,
                   a_iv, v_iv, dia_cita + interval '10 hours', dia_cita + interval '10 hours 30 minutes'), '23514');
        EXECUTE 'SET CONSTRAINTS trg_horario_cubre_citas IMMEDIATE';
        PERFORM pg_temp.debe_fallar('no se recorta el horario dejando una cita pendiente fuera',
            format($q$UPDATE horario SET hora_fin = '10:15' WHERE veterinario_id = %L$q$, v_iv), '23514');
        EXECUTE 'SET CONSTRAINTS trg_horario_cubre_citas DEFERRED';
        UPDATE aliado SET modo_confirmacion = 'AUTOMATICA' WHERE id = a_iv;
    END;

    -- ---------- HU-029 · Selección de fecha y hora del calendario ----------
    DECLARE
        srv_borrar uuid;
    BEGIN
        INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
            VALUES (u_tutor, a_clinica, srv, vet1, now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '1 hour');
        PERFORM pg_temp.debe_pasar('se guarda la fecha y hora elegida',
            EXISTS (SELECT 1 FROM seleccion_horario WHERE tutor_id = u_tutor AND veterinario_id = vet1));
        PERFORM pg_temp.debe_fallar('un tutor tiene una sola selección a la vez',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
                      VALUES (%L,%L,%L,%L, now() + interval '3 days', now() + interval '3 days 30 minutes', now() + interval '1 hour')$q$,
                   u_tutor, a_clinica, srv, vet1), '23505');
        -- Elegir otra fecha reemplaza la anterior (así lo hace la API con ON CONFLICT)
        INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
            VALUES (u_tutor, a_clinica, srv, vet1, now() + interval '3 days', now() + interval '3 days 30 minutes', now() + interval '1 hour')
            ON CONFLICT (tutor_id) DO UPDATE SET inicio = EXCLUDED.inicio, fin = EXCLUDED.fin, expira_en = EXCLUDED.expira_en;
        PERFORM pg_temp.debe_pasar('elegir otra fecha reemplaza la anterior',
            (SELECT count(*) FROM seleccion_horario WHERE tutor_id = u_tutor) = 1
            AND (SELECT inicio FROM seleccion_horario WHERE tutor_id = u_tutor) > now() + interval '2 days 12 hours');

        PERFORM pg_temp.debe_fallar('el fin debe ser posterior al inicio',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
                      VALUES (%L,%L,%L,%L, now() + interval '2 days', now() + interval '2 days', now() + interval '1 hour')$q$,
                   u_tutor2, a_clinica, srv, vet1), '23514');
        PERFORM pg_temp.debe_fallar('la selección debe vencer después de guardarse',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, actualizado_en, expira_en)
                      VALUES (%L,%L,%L,%L, now() + interval '2 days', now() + interval '2 days 30 minutes', now(), now() - interval '1 minute')$q$,
                   u_tutor2, a_clinica, srv, vet1), '23514');
        PERFORM pg_temp.debe_fallar('el servicio debe ser del aliado elegido',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
                      VALUES (%L,%L,%L,%L, now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '1 hour')$q$,
                   u_tutor2, a_clinica2, srv, vet2), '23503');
        PERFORM pg_temp.debe_fallar('el veterinario debe ser del aliado elegido',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
                      VALUES (%L,%L,%L,%L, now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '1 hour')$q$,
                   u_tutor2, a_clinica, srv, vet2), '23503');
        PERFORM pg_temp.debe_fallar('la selección es de una cuenta real',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
                      VALUES (gen_random_uuid(),%L,%L,%L, now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '1 hour')$q$,
                   a_clinica, srv, vet1), '23503');

        -- Elegir un espacio no lo reserva: otro tutor puede tener elegido el mismo
        INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en)
            SELECT u_tutor2, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en
              FROM seleccion_horario WHERE tutor_id = u_tutor;
        PERFORM pg_temp.debe_pasar('dos tutores pueden tener elegido el mismo espacio (no se reserva)',
            (SELECT count(DISTINCT tutor_id) FROM seleccion_horario WHERE inicio = (SELECT inicio FROM seleccion_horario WHERE tutor_id = u_tutor)) = 2);

        -- Si el servicio se borra, la elección desaparece con él
        INSERT INTO servicio (aliado_id, tipo_servicio_id, nombre, modalidad, sede_id, precio_base)
            VALUES (a_clinica, t_cons, 'Servicio temporal', 'EN_SEDE', sede1, 1000) RETURNING id INTO srv_borrar;
        UPDATE seleccion_horario SET servicio_id = srv_borrar WHERE tutor_id = u_tutor2;
        DELETE FROM servicio WHERE id = srv_borrar;
        PERFORM pg_temp.debe_pasar('al borrar el servicio se descarta la selección que lo usaba',
            NOT EXISTS (SELECT 1 FROM seleccion_horario WHERE tutor_id = u_tutor2)
            AND EXISTS (SELECT 1 FROM seleccion_horario WHERE tutor_id = u_tutor));
    END;

    -- ---------- HU-030 y HU-031 · Motivo de la cita y reserva ----------
    DECLARE
        c_motivo uuid; c_vacia uuid; m_tmp uuid;
        slot timestamptz := date_trunc('hour', now()) + interval '300 days';
    BEGIN
        PERFORM set_config('app.usuario_id', u_tutor::text, true);

        -- Motivo de la cita: de 1 a 500 caracteres (se cuentan caracteres, no bytes)
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, slot, slot + interval '30 minutes', 60000, repeat('a', 500))
            RETURNING id INTO c_motivo;
        PERFORM pg_temp.debe_pasar('una cita guarda un motivo de 500 caracteres',
            (SELECT char_length(motivo) FROM cita WHERE id = c_motivo) = 500);
        PERFORM pg_temp.debe_fallar('un motivo de 501 caracteres se rechaza',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1,repeat('a', 501))$q$,
                   u_tutor, masc, a_clinica, srv, vet1, slot + interval '1 day', slot + interval '1 day 30 minutes'), '23514');
        PERFORM pg_temp.debe_fallar('un motivo vacío se rechaza (sin motivo es NULL)',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1,'')$q$,
                   u_tutor, masc, a_clinica, srv, vet1, slot + interval '1 day', slot + interval '1 day 30 minutes'), '23514');
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio, motivo)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, slot + interval '1 day', slot + interval '1 day 30 minutes', 60000, repeat(chr(128512), 500))
            RETURNING id INTO c_vacia;
        PERFORM pg_temp.debe_pasar('los caracteres se cuentan como los ve la persona: 500 emojis caben',
            (SELECT char_length(motivo) FROM cita WHERE id = c_vacia) = 500);
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_vacia;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, slot + interval '2 days', slot + interval '2 days 30 minutes', 60000)
            RETURNING id INTO c_vacia;
        PERFORM pg_temp.debe_pasar('una cita sin motivo guarda NULL',
            (SELECT motivo IS NULL FROM cita WHERE id = c_vacia));

        -- La reserva no se duplica: la misma mascota, servicio y hora vigentes no se repiten
        PERFORM pg_temp.debe_fallar('la misma reserva dos veces no se duplica',
            format($q$INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
                      VALUES (%L,%L,%L,%L,%L,%L,%L,1)$q$, u_tutor, masc, a_clinica, srv, vet1, slot, slot + interval '30 minutes'), '23P01');
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_vacia;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, slot + interval '2 days', slot + interval '2 days 30 minutes', 60000);
        PERFORM pg_temp.debe_pasar('una cita cancelada no impide reservar de nuevo el mismo horario',
            (SELECT count(*) FROM cita WHERE tutor_id = u_tutor AND inicio = slot + interval '2 days'
                AND estado IN ('PENDIENTE','AGENDADA')) = 1);

        -- Detalle de la cita para quien tiene permiso de verla
        PERFORM pg_temp.debe_pasar('v_cita_detalle trae los nombres y el motivo',
            (SELECT count(*) FROM v_cita_detalle
              WHERE id = c_motivo AND motivo = repeat('a', 500) AND tutor_id = u_tutor AND mascota_nombre = 'Firulais'
                AND especie = 'Perro' AND aliado_id = a_clinica AND aliado_usuario_id = u_clinica
                AND servicio_nombre = 'Consulta general' AND veterinario_nombre = 'Dra. Vet') = 1);

        -- El borrador de la reserva (HU-029) guarda mascota, motivo y la cita en que terminó
        DELETE FROM seleccion_horario;
        INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en, mascota_id, motivo)
            VALUES (u_tutor, a_clinica, srv, vet1, slot + interval '3 days', slot + interval '3 days 30 minutes', now() + interval '1 hour', masc, 'Vómito desde ayer');
        PERFORM pg_temp.debe_pasar('el borrador guarda la mascota y el motivo',
            (SELECT motivo FROM seleccion_horario WHERE tutor_id = u_tutor) = 'Vómito desde ayer'
            AND (SELECT mascota_id FROM seleccion_horario WHERE tutor_id = u_tutor) = masc);
        PERFORM pg_temp.debe_fallar('el motivo del borrador también admite máximo 500 caracteres',
            $q$UPDATE seleccion_horario SET motivo = repeat('a', 501)$q$, '23514');
        PERFORM pg_temp.debe_fallar('la mascota del borrador debe ser del mismo tutor',
            format($q$INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en, mascota_id)
                      VALUES (%L,%L,%L,%L, now() + interval '2 days', now() + interval '2 days 30 minutes', now() + interval '1 hour', %L)$q$,
                   u_tutor2, a_clinica, srv, vet1, masc), '23503');
        UPDATE seleccion_horario SET cita_id = c_motivo WHERE tutor_id = u_tutor;
        PERFORM pg_temp.debe_pasar('el borrador queda apuntando a la cita que creó',
            (SELECT cita_id FROM seleccion_horario WHERE tutor_id = u_tutor) = c_motivo);

        -- Si la mascota se borra, el borrador se queda y solo la suelta
        INSERT INTO mascota (tutor_id, nombre, especie_id, sexo) VALUES (u_tutor2, 'Temporal', perro, 'MACHO') RETURNING id INTO m_tmp;
        INSERT INTO seleccion_horario (tutor_id, aliado_id, servicio_id, veterinario_id, inicio, fin, expira_en, mascota_id)
            VALUES (u_tutor2, a_clinica, srv, vet1, slot + interval '4 days', slot + interval '4 days 30 minutes', now() + interval '1 hour', m_tmp);
        DELETE FROM mascota WHERE id = m_tmp;
        PERFORM pg_temp.debe_pasar('al borrar la mascota el borrador se conserva sin ella',
            (SELECT mascota_id IS NULL FROM seleccion_horario WHERE tutor_id = u_tutor2));
    END;

    -- ---------- HU-032 y HU-033 · Cerrar la cita: finalizada o no asistió, con recomendaciones ----------
    DECLARE
        c_fin uuid; c_noasistio uuid; c_pend uuid; c_otra uuid;
        clave_fin text; clave_noasistio text;
        base_cierre timestamptz := date_trunc('hour', now()) + interval '320 days';
    BEGIN
        -- Citas agendadas de la clínica (la hora de cierre la comprueba la API, no la base)
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, base_cierre, base_cierre + interval '30 minutes', 60000) RETURNING id INTO c_fin;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, base_cierre + interval '1 hour', base_cierre + interval '1 hour 30 minutes', 60000) RETURNING id INTO c_noasistio;
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, base_cierre + interval '2 hours', base_cierre + interval '2 hours 30 minutes', 60000) RETURNING id INTO c_otra;

        -- Recomendaciones: de 1 a 2000 caracteres, o NULL
        PERFORM pg_temp.debe_fallar('unas recomendaciones vacías se rechazan (sin ellas es NULL)',
            format($q$UPDATE cita SET recomendaciones = '' WHERE id = %L$q$, c_fin), '23514');
        PERFORM pg_temp.debe_fallar('unas recomendaciones de 2001 caracteres se rechazan',
            format($q$UPDATE cita SET recomendaciones = repeat('a', 2001) WHERE id = %L$q$, c_fin), '23514');

        -- Un veterinario de otro aliado no puede cerrarla
        PERFORM set_config('app.usuario_id', u_vet2::text, true);
        PERFORM pg_temp.debe_fallar('el veterinario de otro aliado no puede finalizar la cita',
            format($q$UPDATE cita SET estado = 'FINALIZADA' WHERE id = %L$q$, c_fin), '42501');
        PERFORM pg_temp.debe_fallar('ni marcarla como no asistió',
            format($q$UPDATE cita SET estado = 'NO_ASISTIO' WHERE id = %L$q$, c_fin), '42501');
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        PERFORM pg_temp.debe_fallar('el tutor no puede marcar su propia cita como no asistió',
            format($q$UPDATE cita SET estado = 'NO_ASISTIO' WHERE id = %L$q$, c_fin), '42501');

        -- Finalizar: el veterinario del aliado, con recomendaciones (sin observación)
        PERFORM set_config('app.usuario_id', u_vet::text, true);
        UPDATE cita SET estado = 'FINALIZADA', recomendaciones = 'Dieta blanda por 3 días y control en una semana'
            WHERE id = c_fin;
        PERFORM pg_temp.debe_pasar('finalizar guarda las recomendaciones en la cita',
            (SELECT recomendaciones FROM cita WHERE id = c_fin) = 'Dieta blanda por 3 días y control en una semana');
        PERFORM pg_temp.debe_pasar('el historial guarda estado anterior, nuevo y responsable; sin observación al finalizar',
            (SELECT count(*) FROM historial_estado
              WHERE entidad = 'cita' AND entidad_id = c_fin AND estado_anterior = 'AGENDADA' AND estado_nuevo = 'FINALIZADA'
                AND cambiado_por = u_vet AND motivo IS NULL AND cambiado_en IS NOT NULL) = 1);
        PERFORM pg_temp.debe_pasar('las recomendaciones llegan al detalle de la cita',
            (SELECT recomendaciones FROM v_cita_detalle WHERE id = c_fin) = 'Dieta blanda por 3 días y control en una semana');
        PERFORM pg_temp.debe_fallar('una cita finalizada no vuelve a cambiar de estado',
            format($q$UPDATE cita SET estado = 'NO_ASISTIO' WHERE id = %L$q$, c_fin), '55000');
        PERFORM pg_temp.debe_fallar('ni a agendada',
            format($q$UPDATE cita SET estado = 'AGENDADA' WHERE id = %L$q$, c_fin), '55000');

        -- No asistió: el administrador del aliado; el estado es definitivo
        PERFORM set_config('app.usuario_id', u_clinica::text, true);
        PERFORM set_config('app.motivo', 'El tutor no se presentó', true);
        UPDATE cita SET estado = 'NO_ASISTIO' WHERE id = c_noasistio;
        PERFORM set_config('app.motivo', '', true);
        PERFORM pg_temp.debe_pasar('no asistió queda en el historial con quién y por qué',
            (SELECT count(*) FROM historial_estado
              WHERE entidad = 'cita' AND entidad_id = c_noasistio AND estado_anterior = 'AGENDADA' AND estado_nuevo = 'NO_ASISTIO'
                AND cambiado_por = u_clinica AND motivo = 'El tutor no se presentó') = 1);
        PERFORM pg_temp.debe_fallar('una cita marcada como no asistió ya no cambia (estado final)',
            format($q$UPDATE cita SET estado = 'FINALIZADA' WHERE id = %L$q$, c_noasistio), '55000');

        -- Una cita pendiente de aceptación no se cierra
        UPDATE aliado SET modo_confirmacion = 'MANUAL' WHERE id = a_clinica;
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        INSERT INTO cita (tutor_id, mascota_id, aliado_id, servicio_id, veterinario_id, inicio, fin, precio)
            VALUES (u_tutor, masc, a_clinica, srv, vet1, base_cierre + interval '3 hours', base_cierre + interval '3 hours 30 minutes', 60000) RETURNING id INTO c_pend;
        PERFORM pg_temp.debe_pasar('con confirmación manual la cita nace pendiente', (SELECT estado FROM cita WHERE id = c_pend) = 'PENDIENTE');
        PERFORM set_config('app.usuario_id', u_vet::text, true);
        PERFORM pg_temp.debe_fallar('una cita pendiente no se puede finalizar',
            format($q$UPDATE cita SET estado = 'FINALIZADA' WHERE id = %L$q$, c_pend), '23514');
        PERFORM pg_temp.debe_fallar('ni marcar como no asistió',
            format($q$UPDATE cita SET estado = 'NO_ASISTIO' WHERE id = %L$q$, c_pend), '23514');
        UPDATE aliado SET modo_confirmacion = 'AUTOMATICA' WHERE id = a_clinica;

        -- Una cita cancelada no se cierra
        PERFORM set_config('app.usuario_id', u_tutor::text, true);
        UPDATE cita SET estado = 'CANCELADA' WHERE id = c_otra;
        PERFORM set_config('app.usuario_id', u_vet::text, true);
        PERFORM pg_temp.debe_fallar('una cita cancelada no se puede finalizar',
            format($q$UPDATE cita SET estado = 'FINALIZADA' WHERE id = %L$q$, c_otra), '55000');

        -- El historial es de solo inserción
        PERFORM pg_temp.debe_fallar('el historial de la cita no se edita',
            format($q$UPDATE historial_estado SET motivo = 'otra cosa' WHERE entidad = 'cita' AND entidad_id = %L$q$, c_fin), '55000');
        PERFORM pg_temp.debe_fallar('el historial de la cita no se borra',
            format($q$DELETE FROM historial_estado WHERE entidad = 'cita' AND entidad_id = %L$q$, c_fin), '55000');

        -- Notificaciones al tutor (estructura existente de la tabla)
        SELECT 'historial_estado:' || id::text INTO clave_fin
          FROM historial_estado
         WHERE entidad = 'cita' AND entidad_id = c_fin
         ORDER BY id DESC LIMIT 1;
        SELECT 'historial_estado:' || id::text INTO clave_noasistio
          FROM historial_estado
         WHERE entidad = 'cita' AND entidad_id = c_noasistio
         ORDER BY id DESC LIMIT 1;
        INSERT INTO notificacion (usuario_id, tipo, mensaje, referencia_id, evento_clave)
            VALUES (u_tutor, 'CITA_FINALIZADA', 'Tu cita fue marcada como finalizada.', c_fin, clave_fin);
        INSERT INTO notificacion (usuario_id, tipo, mensaje, referencia_id, evento_clave)
            VALUES (u_tutor, 'CITA_NO_ASISTIO', 'Tu cita fue marcada como no asistió.', c_noasistio, clave_noasistio);
        PERFORM pg_temp.debe_pasar('las notificaciones del tutor quedan sin leer y ligadas a la cita',
            (SELECT count(*) FROM notificacion WHERE usuario_id = u_tutor AND referencia_id IN (c_fin, c_noasistio) AND leida_en IS NULL) = 2);
        PERFORM pg_temp.debe_fallar('una transición no crea avisos duplicados para el mismo destinatario',
            format($q$INSERT INTO notificacion (usuario_id, tipo, mensaje, referencia_id, evento_clave)
                       VALUES (%L, 'CITA_FINALIZADA', 'reintento', %L, %L)$q$,
                   u_tutor, c_fin, clave_fin), '23505');
        PERFORM pg_temp.debe_fallar('una notificación necesita un usuario real',
            format($q$INSERT INTO notificacion (usuario_id, tipo, mensaje, evento_clave)
                       VALUES (gen_random_uuid(), 'CITA_FINALIZADA', 'x', 'prueba:usuario-invalido')$q$), '23503');
        PERFORM pg_temp.debe_fallar('una notificación necesita mensaje',
            format($q$INSERT INTO notificacion (usuario_id, tipo, evento_clave)
                       VALUES (%L, 'CITA_FINALIZADA', 'prueba:mensaje-ausente')$q$, u_tutor), '23502');
    END;

    -- ---------- HU-078: registro de fundaciones ----------
    DECLARE
        u_f uuid; a_f uuid;
        anio_actual int := EXTRACT(YEAR FROM (now() AT TIME ZONE 'UTC'))::int;
    BEGIN
        INSERT INTO usuario (nombre, celular, correo, password_hash, rol)
            VALUES ('Fundación Tres','3005556699','fund3@mail.com','h','ALIADO') RETURNING id INTO u_f;

        -- Cada dato obligatorio en blanco se rechaza (antes solo se exigía que no fuera NULL)
        PERFORM pg_temp.debe_fallar('fundación con el nombre en blanco',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','   ','d','c','Cali','u',2015)$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('fundación con la ciudad en blanco',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F','d','c','  ','u',2015)$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('fundación con la ubicación en blanco',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F','d','c','Cali','','2015')$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('fundación con el contacto en blanco',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F','d',' ','Cali','u',2015)$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('fundación con la descripción en blanco',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F',' ','c','Cali','u',2015)$q$, u_f), '23514');

        -- Año de fundación: ni anterior a 1900 ni posterior al año actual
        PERFORM pg_temp.debe_fallar('fundación fundada antes de 1900',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F','d','c','Cali','u',1899)$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('fundación fundada en el futuro',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
                      VALUES (%L,'FUNDACION','F','d','c','Cali','u',%s)$q$, u_f, anio_actual + 1), '23514');

        -- El logo es opcional, pero si viene debe ser una URL http(s)
        PERFORM pg_temp.debe_fallar('logo que no es una URL web',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion, logo_url)
                      VALUES (%L,'FUNDACION','F','d','c','Cali','u',2015,'javascript:alert(1)')$q$, u_f), '23514');
        PERFORM pg_temp.debe_fallar('logo sin esquema',
            format($q$INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion, logo_url)
                      VALUES (%L,'FUNDACION','F','d','c','Cali','u',2015,'logo.png')$q$, u_f), '23514');

        -- Registro correcto: sin logo, nace PENDIENTE
        INSERT INTO aliado (usuario_id, tipo, nombre, descripcion, contacto, ciudad, ubicacion, anio_fundacion)
            VALUES (u_f, 'FUNDACION', 'Fundación Tres', 'Rescate', 'tres@mail.com', 'Cali', 'Calle 5', anio_actual)
            RETURNING id INTO a_f;
        PERFORM pg_temp.debe_pasar('una fundación sin logo se registra como PENDIENTE',
            (SELECT estado = 'PENDIENTE' AND logo_url IS NULL AND tipo = 'FUNDACION' FROM aliado WHERE id = a_f));
        UPDATE aliado SET logo_url = 'https://cdn.veto.co/tres.png' WHERE id = a_f;
        PERFORM pg_temp.debe_pasar('el logo http(s) se acepta',
            (SELECT logo_url FROM aliado WHERE id = a_f) = 'https://cdn.veto.co/tres.png');
        PERFORM pg_temp.debe_fallar('no se puede editar el año hacia el futuro',
            format($q$UPDATE aliado SET anio_fundacion = %s WHERE id = %L$q$, anio_actual + 1, a_f), '23514');
        PERFORM pg_temp.debe_fallar('no se puede dejar la ciudad en blanco al editar',
            format($q$UPDATE aliado SET ciudad = ' ' WHERE id = %L$q$, a_f), '23514');

        -- Las reglas de texto solo aplican a fundaciones; el logo, a todos los aliados
        PERFORM pg_temp.debe_fallar('una clínica tampoco acepta un logo que no es URL web',
            format($q$UPDATE aliado SET logo_url = 'ftp://x.co/a.png' WHERE id = %L$q$, a_clinica), '23514');
    END;

    -- ---------- HU-003: inicio de sesión con Google ----------
    DECLARE
        u_g1 uuid; u_g2 uuid; u_g3 uuid;
    BEGIN
        INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Google Uno','3007770001','g1@mail.com','GOOGLE') RETURNING id INTO u_g1;
        INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Google Dos','3007770002','g2@mail.com','h') RETURNING id INTO u_g2;
        INSERT INTO usuario (nombre, celular, correo, password_hash) VALUES ('Google Tres','3007770003','g3@mail.com','h') RETURNING id INTO u_g3;

        INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('sub-1', u_g1, 'g1@mail.com');
        PERFORM pg_temp.debe_pasar('una cuenta de Google se vincula a una cuenta de Veto',
            EXISTS (SELECT 1 FROM cuenta_google WHERE google_sub = 'sub-1' AND usuario_id = u_g1));
        PERFORM pg_temp.debe_fallar('la misma cuenta de Google no se vincula a dos usuarios',
            format($q$INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('sub-1',%L,'g2@mail.com')$q$, u_g2), '23505');
        PERFORM pg_temp.debe_fallar('un usuario no tiene dos cuentas de Google',
            format($q$INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('sub-2',%L,'g1@mail.com')$q$, u_g1), '23505');
        PERFORM pg_temp.debe_fallar('el identificador de Google no puede estar vacío',
            format($q$INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('',%L,'g2@mail.com')$q$, u_g2), '23514');
        PERFORM pg_temp.debe_fallar('no se vincula a un usuario que no existe',
            $q$INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('sub-3', gen_random_uuid(), 'x@mail.com')$q$, '23503');

        -- Solicitudes pendientes: vincular exige cuenta de Veto; registrar no puede tenerla
        INSERT INTO google_pendiente (token_hash, tipo, google_sub, correo, nombre, usuario_id, expira_en)
            VALUES ('p1', 'VINCULAR', 'sub-2', 'g2@mail.com', 'Google Dos', u_g2, now() + interval '10 minutes');
        INSERT INTO google_pendiente (token_hash, tipo, google_sub, correo, nombre, expira_en)
            VALUES ('p2', 'REGISTRO', 'sub-9', 'nuevo@mail.com', 'Nuevo', now() + interval '10 minutes');
        PERFORM pg_temp.debe_pasar('se guardan las solicitudes de vincular y de registro',
            (SELECT count(*) FROM google_pendiente WHERE token_hash IN ('p1','p2')) = 2);
        PERFORM pg_temp.debe_fallar('vincular sin cuenta de Veto',
            $q$INSERT INTO google_pendiente (token_hash, tipo, google_sub, correo, nombre, expira_en)
               VALUES ('p3','VINCULAR','sub-4','a@mail.com','A', now() + interval '10 minutes')$q$, '23514');
        PERFORM pg_temp.debe_fallar('registro con una cuenta de Veto asignada',
            format($q$INSERT INTO google_pendiente (token_hash, tipo, google_sub, correo, nombre, usuario_id, expira_en)
                      VALUES ('p4','REGISTRO','sub-5','a@mail.com','A',%L, now() + interval '10 minutes')$q$, u_g3), '23514');
        PERFORM pg_temp.debe_fallar('tipo de solicitud desconocido',
            $q$INSERT INTO google_pendiente (token_hash, tipo, google_sub, correo, nombre, expira_en)
               VALUES ('p5','OTRO','sub-6','a@mail.com','A', now() + interval '10 minutes')$q$, '23514');

        -- Intentos de OAuth: el state es único
        INSERT INTO google_estado_oauth (state_hash, nonce, code_verifier, expira_en)
            VALUES ('s1', 'n', 'v', now() + interval '10 minutes');
        PERFORM pg_temp.debe_fallar('un state no se puede repetir',
            $q$INSERT INTO google_estado_oauth (state_hash, nonce, code_verifier, expira_en)
               VALUES ('s1','n2','v2', now() + interval '10 minutes')$q$, '23505');

        -- Suspender no suelta la cuenta de Google; eliminar la cuenta sí (y limpia lo pendiente)
        UPDATE usuario SET estado = 'SUSPENDIDA' WHERE id = u_g1;
        PERFORM pg_temp.debe_pasar('suspender la cuenta conserva el vínculo con Google',
            EXISTS (SELECT 1 FROM cuenta_google WHERE usuario_id = u_g1));
        UPDATE usuario SET estado = 'ACTIVA' WHERE id = u_g1;
        UPDATE usuario SET estado = 'ELIMINADA', eliminado_en = now() WHERE id = u_g1;
        PERFORM pg_temp.debe_pasar('al eliminar la cuenta se suelta la cuenta de Google',
            NOT EXISTS (SELECT 1 FROM cuenta_google WHERE usuario_id = u_g1));
        INSERT INTO cuenta_google (google_sub, usuario_id, correo) VALUES ('sub-1', u_g3, 'g1@mail.com');
        PERFORM pg_temp.debe_pasar('esa cuenta de Google puede vincularse a una cuenta nueva',
            EXISTS (SELECT 1 FROM cuenta_google WHERE google_sub = 'sub-1' AND usuario_id = u_g3));
        UPDATE usuario SET estado = 'ELIMINADA', eliminado_en = now() WHERE id = u_g2;
        PERFORM pg_temp.debe_pasar('al eliminar la cuenta se descartan sus solicitudes pendientes',
            NOT EXISTS (SELECT 1 FROM google_pendiente WHERE usuario_id = u_g2));
        PERFORM pg_temp.debe_pasar('las solicitudes de otras cuentas no se tocan',
            EXISTS (SELECT 1 FROM google_pendiente WHERE token_hash = 'p2'));

        -- Reautenticación con Google (acciones delicadas de quien no tiene contraseña)
        INSERT INTO google_estado_oauth (state_hash, nonce, code_verifier, usuario_id, expira_en)
            VALUES ('s2', 'n', 'v', u_g3, now() + interval '10 minutes');
        PERFORM pg_temp.debe_fallar('un intento de reautenticación necesita un usuario real',
            $q$INSERT INTO google_estado_oauth (state_hash, nonce, code_verifier, usuario_id, expira_en)
               VALUES ('s3','n','v', gen_random_uuid(), now() + interval '10 minutes')$q$, '23503');
        INSERT INTO google_reautenticacion (token_hash, usuario_id, expira_en)
            VALUES ('r1', u_g3, now() + interval '5 minutes');
        PERFORM pg_temp.debe_pasar('se guarda la constancia de reautenticación',
            EXISTS (SELECT 1 FROM google_reautenticacion WHERE token_hash = 'r1' AND usuario_id = u_g3));
        PERFORM pg_temp.debe_fallar('una constancia no se puede repetir',
            format($q$INSERT INTO google_reautenticacion (token_hash, usuario_id, expira_en)
                      VALUES ('r1',%L, now() + interval '5 minutes')$q$, u_g3), '23505');
        PERFORM pg_temp.debe_fallar('una constancia necesita un usuario real',
            $q$INSERT INTO google_reautenticacion (token_hash, usuario_id, expira_en)
               VALUES ('r2', gen_random_uuid(), now() + interval '5 minutes')$q$, '23503');
    END;

    RAISE NOTICE '=== TODAS LAS PRUEBAS PASARON ===';
END $$;
ROLLBACK;
