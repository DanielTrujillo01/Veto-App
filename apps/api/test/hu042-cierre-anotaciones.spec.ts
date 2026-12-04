import request from 'supertest';
import { ClinicaModule } from '../src/modules/clinica/clinica.module';
import { COOKIE, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const VETERINARIO: UsuarioPrueba = {
  id: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
  nombre: 'Dra. Vet Uno',
  correo: 'vet1@mail.com',
  celular: '3003334455',
  rol: 'VETERINARIO',
};
const VETERINARIO_ID = '33333333-3333-4333-8333-333333333331';
const CONSULTA_ID = '55555555-5555-4555-8555-555555555551';
const ANOTACION_ID = '99999999-9999-4999-8999-999999999999';

const perfilVeterinario = {
  id: VETERINARIO_ID,
  aliado_id: '44444444-4444-4444-8444-444444444441',
  aliado_nombre: 'Clínica Patitas',
  aliado_tipo: 'CLINICA',
  estado_aliado: 'ACTIVO',
  foto_url: null,
  descripcion: null,
  activo: true,
};

const consultaCerrada = {
  id: CONSULTA_ID,
  cita_id: '66666666-6666-4666-8666-666666666666',
  cita_inicio: new Date('2026-11-29T15:00:00Z'),
  cita_fin: new Date('2026-11-29T15:30:00Z'),
  servicio: 'Consulta general',
  mascota_id: '77777777-7777-4777-8777-777777777777',
  mascota_nombre: 'Firulais',
  especie: 'Perro',
  motivo_consulta: 'Vómito',
  descripcion_propietario: null,
  estado_mental: null,
  condicion_corporal: null,
  comportamiento: null,
  estado_general: null,
  estado: 'CERRADA',
  cerrada_en: new Date('2026-11-29T15:35:00Z'),
  cerrada_por: VETERINARIO.id,
  cerrada_por_nombre: VETERINARIO.nombre,
  creado_en: new Date('2026-11-29T15:31:00Z'),
  signos_clinicos_id: null,
  peso_kg: null,
  temperatura_c: null,
  frecuencia_cardiaca: null,
  frecuencia_respiratoria: null,
  pulso: null,
  mucosas: null,
  llenado_capilar_seg: null,
  glucemia_mg_dl: null,
  presion_arterial: null,
  signos_clinicos_creado_en: null,
  plan_clinico_id: null,
  lista_problemas: null,
  diagnostico_presuntivo: null,
  tratamiento: null,
  examenes: null,
  observaciones: null,
  plan_clinico_creado_en: null,
  plan_clinico_actualizado_en: null,
};

describe('HU-042 · cierre y anotaciones de consulta', () => {
  it('cierra la consulta y registra quién realizó el cierre', async () => {
    let cerrada = false;
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('UPDATE consulta') && sql.includes("estado = 'CERRADA'")) {
        expect(valores).toEqual([CONSULTA_ID, VETERINARIO_ID, VETERINARIO.id]);
        cerrada = true;
        return { rows: [{ id: CONSULTA_ID }], rowCount: 1 };
      }
      if (sql.includes('FROM v_consulta_detalle')) {
        return { rows: [cerrada ? consultaCerrada : { ...consultaCerrada, estado: 'ABIERTA' }] };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const respuesta = await request(app.getHttpServer())
      .patch(`/api/veterinarios/me/consultas/${CONSULTA_ID}/cerrar`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toMatchObject({
      id: CONSULTA_ID,
      estado: 'CERRADA',
      cerradaPor: VETERINARIO.id,
      cerradaPorNombre: VETERINARIO.nombre,
    });
    expect(consultas.find((consulta) => consulta.sql.includes('UPDATE consulta'))?.usuarioTx).toBe(
      VETERINARIO.id,
    );
    await app.close();
  });

  it('guarda una anotación con autor y fecha y la devuelve en el historial', async () => {
    const anotacion = {
      id: ANOTACION_ID,
      consulta_id: CONSULTA_ID,
      autor_id: VETERINARIO.id,
      autor_nombre: VETERINARIO.nombre,
      campo: 'estadoGeneral',
      texto: 'Corrección: el estado general era bueno al examen.',
      creado_en: new Date('2026-11-29T16:00:00Z'),
    };
    let anotaciones: (typeof anotacion)[] = [];
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('INSERT INTO consulta_anotacion')) {
        expect(valores).toEqual([
          CONSULTA_ID,
          VETERINARIO_ID,
          VETERINARIO.id,
          anotacion.campo,
          anotacion.texto,
        ]);
        anotaciones = [anotacion];
        return { rows: [anotacion], rowCount: 1 };
      }
      if (sql.includes('FROM consulta_anotacion a')) return { rows: anotaciones };
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const guardada = await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anotaciones`)
      .set('Cookie', COOKIE)
      .send({ campo: anotacion.campo, texto: anotacion.texto })
      .expect(201);
    expect(guardada.body).toMatchObject({
      id: ANOTACION_ID,
      consultaId: CONSULTA_ID,
      campo: anotacion.campo,
      texto: anotacion.texto,
      autorId: VETERINARIO.id,
      autorNombre: VETERINARIO.nombre,
    });

    const historial = await request(app.getHttpServer())
      .get(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anotaciones`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(historial.body).toHaveLength(1);
    expect(historial.body[0].creadoEn).toBe('2026-11-29T16:00:00.000Z');
    expect(historial.body[0].autorNombre).toBe(VETERINARIO.nombre);
    expect(
      consultas.find((consulta) => consulta.sql.includes('INSERT INTO consulta_anotacion'))
        ?.usuarioTx,
    ).toBe(VETERINARIO.id);
    await app.close();
  });

  it('rechaza cerrar consultas ajenas o ya cerradas', async () => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: false }] };
      }
      if (sql.includes('UPDATE consulta') && sql.includes("estado = 'CERRADA'")) {
        return { rows: [], rowCount: 0 };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .patch(`/api/veterinarios/me/consultas/${CONSULTA_ID}/cerrar`)
      .set('Cookie', COOKIE)
      .expect(404);
    await app.close();

    const cerrada = await crearApp(
      [ClinicaModule],
      crearBdFalsa((sql) => {
        if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
        if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
          return { rows: [{ ok: true }] };
        }
        if (sql.includes('UPDATE consulta') && sql.includes("estado = 'CERRADA'")) {
          return { rows: [], rowCount: 0 };
        }
      }, VETERINARIO).db,
    );
    await request(cerrada.getHttpServer())
      .patch(`/api/veterinarios/me/consultas/${CONSULTA_ID}/cerrar`)
      .set('Cookie', COOKIE)
      .expect(409);
    await cerrada.close();
  });

  it('requiere referencia y texto, y solo acepta anotaciones en consultas cerradas', async () => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('INSERT INTO consulta_anotacion')) return { rows: [], rowCount: 0 };
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anotaciones`)
      .set('Cookie', COOKIE)
      .send({ texto: 'Corrección sin campo' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anotaciones`)
      .set('Cookie', COOKIE)
      .send({ campo: 'estadoGeneral', texto: 'Corrección' })
      .expect(409);
    await app.close();
  });
});
