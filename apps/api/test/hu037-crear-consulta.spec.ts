import request from 'supertest';
import { ClinicaModule } from '../src/modules/clinica/clinica.module';
import { COOKIE, crearApp, crearBdFalsa, errorPg, type UsuarioPrueba } from './utilidades';

const VETERINARIO: UsuarioPrueba = {
  id: 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
  nombre: 'Dra. Vet Uno',
  correo: 'vet1@mail.com',
  celular: '3003334455',
  rol: 'VETERINARIO',
};
const VETERINARIO_ID = '33333333-3333-4333-8333-333333333331';
const CITA_ID = '66666666-6666-4666-8666-666666666666';
const CONSULTA_ID = '55555555-5555-4555-8555-555555555551';
const MASCOTA_ID = '77777777-7777-4777-8777-777777777777';

function baseDeDatos(estadoCita = 'AGENDADA', propia = true, duplicada = false) {
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM veterinario v')) {
      return {
        rows: [
          {
            id: VETERINARIO_ID,
            aliado_id: '44444444-4444-4444-8444-444444444441',
            aliado_nombre: 'Clínica Patitas',
            aliado_tipo: 'CLINICA',
            estado_aliado: 'ACTIVO',
            foto_url: null,
            descripcion: null,
            activo: true,
          },
        ],
      };
    }
    if (sql.includes('FROM cita') && sql.includes('veterinario_id = $2')) {
      return {
        rows: propia ? [{ mascota_id: MASCOTA_ID, estado: estadoCita }] : [],
      };
    }
    if (sql.includes('INSERT INTO consulta\n')) {
      if (duplicada) throw errorPg('23505');
      expect(valores).toEqual([
        CITA_ID,
        MASCOTA_ID,
        VETERINARIO_ID,
        'Vómito y decaimiento',
        'Lleva dos días sin comer',
        null,
        null,
        null,
        null,
      ]);
      return { rows: [{ id: CONSULTA_ID }] };
    }
    if (sql.includes('FROM v_consulta_detalle')) {
      return {
        rows: [
          {
            id: CONSULTA_ID,
            cita_id: CITA_ID,
            cita_inicio: new Date('2026-03-02T15:00:00Z'),
            cita_fin: new Date('2026-03-02T15:30:00Z'),
            servicio: 'Consulta general',
            mascota_id: MASCOTA_ID,
            mascota_nombre: 'Firulais',
            especie: 'Perro',
            motivo_consulta: 'Vómito y decaimiento',
            descripcion_propietario: 'Lleva dos días sin comer',
            estado_mental: null,
            condicion_corporal: null,
            comportamiento: null,
            estado_general: null,
            estado: 'ABIERTA',
            cerrada_en: null,
            creado_en: new Date('2026-03-02T15:05:00Z'),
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
          },
        ],
      };
    }
  }, VETERINARIO);
  return { db, consultas };
}

describe('HU-037 · crear consulta clínica', () => {
  it('crea la consulta vinculada a la cita, mascota y veterinario de sesión', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([ClinicaModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({
        citaId: CITA_ID,
        motivoConsulta: 'Vómito y decaimiento',
        descripcionPropietario: 'Lleva dos días sin comer',
      })
      .expect(201);

    expect(respuesta.body).toMatchObject({
      id: CONSULTA_ID,
      citaId: CITA_ID,
      motivoConsulta: 'Vómito y decaimiento',
      mascota: { id: MASCOTA_ID, nombre: 'Firulais' },
      estado: 'ABIERTA',
    });
    expect(
      escenario.consultas.find((consulta) => consulta.sql.includes('INSERT INTO consulta'))
        ?.usuarioTx,
    ).toBe(VETERINARIO.id);
    await app.close();
  });

  it('rechaza una cita que pertenece a otro veterinario', async () => {
    const app = await crearApp([ClinicaModule], baseDeDatos('AGENDADA', false).db);

    await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({ citaId: CITA_ID, motivoConsulta: 'Control' })
      .expect(404);
    await app.close();
  });

  it('no crea consultas para citas canceladas o sin asistencia', async () => {
    const app = await crearApp([ClinicaModule], baseDeDatos('NO_ASISTIO').db);

    await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({ citaId: CITA_ID, motivoConsulta: 'Control' })
      .expect(422);
    await app.close();
  });

  it('responde conflicto si ya existe consulta para la cita', async () => {
    const app = await crearApp([ClinicaModule], baseDeDatos('AGENDADA', true, true).db);

    await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({ citaId: CITA_ID, motivoConsulta: 'Control' })
      .expect(409);
    await app.close();
  });

  it('valida el UUID de cita y el motivo obligatorio', async () => {
    const app = await crearApp([ClinicaModule], baseDeDatos().db);

    await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({ citaId: 'no-es-uuid', motivoConsulta: '' })
      .expect(400);
    await app.close();
  });

  it('rechaza signos clínicos que pertenecen al endpoint de anamnesis', async () => {
    const app = await crearApp([ClinicaModule], baseDeDatos().db);

    await request(app.getHttpServer())
      .post('/api/veterinarios/me/consultas')
      .set('Cookie', COOKIE)
      .send({ citaId: CITA_ID, motivoConsulta: 'Control', pesoKg: 12.5 })
      .expect(400);
    await app.close();
  });
});
