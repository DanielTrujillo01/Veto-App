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

const ANAMNESIS = {
  pesoKg: 12.5,
  temperaturaC: 38.4,
  frecuenciaCardiaca: 90,
  frecuenciaRespiratoria: 24,
  pulso: 'Fuerte',
  mucosas: 'Rosadas',
  llenadoCapilarSeg: 1.5,
  glucemiaMgDl: 95.25,
  presionArterial: '120/80',
};

describe('HU-037 · registro de anamnesis y signos clínicos', () => {
  it('guarda y devuelve los signos clínicos de una consulta propia', async () => {
    let signosGuardados = false;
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
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('INSERT INTO consulta_signos_clinicos')) {
        signosGuardados = true;
        expect(valores).toEqual([
          CONSULTA_ID,
          VETERINARIO_ID,
          ANAMNESIS.pesoKg,
          ANAMNESIS.temperaturaC,
          ANAMNESIS.frecuenciaCardiaca,
          ANAMNESIS.frecuenciaRespiratoria,
          ANAMNESIS.pulso,
          ANAMNESIS.mucosas,
          ANAMNESIS.llenadoCapilarSeg,
          ANAMNESIS.glucemiaMgDl,
          ANAMNESIS.presionArterial,
        ]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('FROM v_consulta_detalle')) {
        return {
          rows: [
            {
              id: CONSULTA_ID,
              cita_id: '66666666-6666-4666-8666-666666666666',
              cita_inicio: new Date('2026-03-02T15:00:00Z'),
              cita_fin: new Date('2026-03-02T15:30:00Z'),
              servicio: 'Consulta general',
              mascota_id: '77777777-7777-4777-8777-777777777777',
              mascota_nombre: 'Firulais',
              especie: 'Perro',
              motivo_consulta: 'Control de rutina',
              descripcion_propietario: null,
              estado_mental: null,
              condicion_corporal: null,
              comportamiento: null,
              estado_general: null,
              estado: 'ABIERTA',
              cerrada_en: null,
              creado_en: new Date('2026-03-02T15:05:00Z'),
              signos_clinicos_id: signosGuardados ? '99999999-9999-4999-8999-999999999999' : null,
              peso_kg: signosGuardados ? ANAMNESIS.pesoKg : null,
              temperatura_c: signosGuardados ? ANAMNESIS.temperaturaC : null,
              frecuencia_cardiaca: signosGuardados ? ANAMNESIS.frecuenciaCardiaca : null,
              frecuencia_respiratoria: signosGuardados ? ANAMNESIS.frecuenciaRespiratoria : null,
              pulso: signosGuardados ? ANAMNESIS.pulso : null,
              mucosas: signosGuardados ? ANAMNESIS.mucosas : null,
              llenado_capilar_seg: signosGuardados ? ANAMNESIS.llenadoCapilarSeg : null,
              glucemia_mg_dl: signosGuardados ? ANAMNESIS.glucemiaMgDl : null,
              presion_arterial: signosGuardados ? ANAMNESIS.presionArterial : null,
              signos_clinicos_creado_en: signosGuardados ? new Date('2026-03-02T15:10:00Z') : null,
            },
          ],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const respuesta = await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anamnesis`)
      .set('Cookie', COOKIE)
      .send(ANAMNESIS)
      .expect(200);

    expect(signosGuardados).toBe(true);
    expect(respuesta.body).toMatchObject({
      id: CONSULTA_ID,
      motivoConsulta: 'Control de rutina',
      descripcionPropietario: null,
      mascota: { id: '77777777-7777-4777-8777-777777777777', nombre: 'Firulais' },
      signosClinicos: {
        pesoKg: ANAMNESIS.pesoKg,
        temperaturaC: ANAMNESIS.temperaturaC,
        frecuenciaCardiaca: ANAMNESIS.frecuenciaCardiaca,
        glucemiaMgDl: ANAMNESIS.glucemiaMgDl,
      },
    });
    expect(
      consultas.find((consulta) => consulta.sql.includes('INSERT INTO consulta_signos_clinicos'))
        ?.usuarioTx,
    ).toBe(VETERINARIO.id);
    await app.close();
  });

  it('valida rangos y decimales de los signos clínicos y rechaza campos de consulta', async () => {
    const { db } = crearBdFalsa((sql) => {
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
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anamnesis`)
      .set('Cookie', COOKIE)
      .send({ pesoKg: -1 })
      .expect(400);

    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anamnesis`)
      .set('Cookie', COOKIE)
      .send({ temperaturaC: 38.456 })
      .expect(400);

    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anamnesis`)
      .set('Cookie', COOKIE)
      .send({ motivoConsulta: 'No corresponde' })
      .expect(400);
    await app.close();
  });

  it.each([
    ['ajena', false, 0, 404],
    ['cerrada', true, 0, 409],
  ] as const)(
    'rechaza el registro para una consulta %s',
    async (_caso, propia, filasActualizadas, estadoHttp) => {
      const { db } = crearBdFalsa((sql) => {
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
        if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
          return { rows: [{ ok: propia }] };
        }
        if (sql.includes('INSERT INTO consulta_signos_clinicos')) {
          return { rows: [], rowCount: filasActualizadas };
        }
      }, VETERINARIO);
      const app = await crearApp([ClinicaModule], db);

      await request(app.getHttpServer())
        .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/anamnesis`)
        .set('Cookie', COOKIE)
        .send(ANAMNESIS)
        .expect(estadoHttp);
      await app.close();
    },
  );
});
