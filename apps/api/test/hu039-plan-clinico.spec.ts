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
const PLAN = {
  listaProblemas: 'Vómito recurrente; inapetencia',
  diagnosticoPresuntivo: 'Gastritis aguda',
  tratamiento: 'Dieta blanda e hidratación',
  examenes: 'Hemograma y coprológico',
  observaciones: 'Control en 48 horas',
};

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

describe('HU-039 · plan clínico', () => {
  it('guarda el plan en la consulta propia y lo devuelve completo al consultarla', async () => {
    let planGuardado = false;
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('INSERT INTO consulta_plan_clinico')) {
        expect(valores).toEqual([
          CONSULTA_ID,
          VETERINARIO_ID,
          PLAN.listaProblemas,
          PLAN.diagnosticoPresuntivo,
          PLAN.tratamiento,
          PLAN.examenes,
          PLAN.observaciones,
        ]);
        planGuardado = true;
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
              motivo_consulta: 'Vómito',
              descripcion_propietario: null,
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
              plan_clinico_id: planGuardado ? '99999999-9999-4999-8999-999999999999' : null,
              lista_problemas: planGuardado ? PLAN.listaProblemas : null,
              diagnostico_presuntivo: planGuardado ? PLAN.diagnosticoPresuntivo : null,
              tratamiento: planGuardado ? PLAN.tratamiento : null,
              examenes: planGuardado ? PLAN.examenes : null,
              observaciones: planGuardado ? PLAN.observaciones : null,
              plan_clinico_creado_en: planGuardado ? new Date('2026-03-02T15:10:00Z') : null,
              plan_clinico_actualizado_en: planGuardado ? new Date('2026-03-02T15:10:00Z') : null,
            },
          ],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const guardada = await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/plan-clinico`)
      .set('Cookie', COOKIE)
      .send(PLAN)
      .expect(200);

    expect(guardada.body.planClinico).toMatchObject(PLAN);
    expect(
      consultas.find((consulta) => consulta.sql.includes('INSERT INTO consulta_plan_clinico'))
        ?.usuarioTx,
    ).toBe(VETERINARIO.id);

    const recuperada = await request(app.getHttpServer())
      .get(`/api/veterinarios/me/consultas/${CONSULTA_ID}`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(recuperada.body.planClinico).toMatchObject(PLAN);
    await app.close();
  });

  it('requiere lista de problemas y diagnóstico presuntivo y limita cada texto', async () => {
    const { db } = crearBdFalsa(
      (sql) => (sql.includes('FROM veterinario v') ? { rows: [perfilVeterinario] } : undefined),
      VETERINARIO,
    );
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/plan-clinico`)
      .set('Cookie', COOKIE)
      .send({ diagnosticoPresuntivo: 'Gastritis' })
      .expect(400);
    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/plan-clinico`)
      .set('Cookie', COOKIE)
      .send({ ...PLAN, examenes: 'x'.repeat(4_001) })
      .expect(400);
    await app.close();
  });

  it.each([
    ['ajena', false, 404],
    ['cerrada', true, 409],
  ] as const)('rechaza escribir una consulta %s', async (_caso, propia, estadoHttp) => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: propia }] };
      }
      if (sql.includes('INSERT INTO consulta_plan_clinico')) return { rows: [], rowCount: 0 };
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/plan-clinico`)
      .set('Cookie', COOKIE)
      .send(PLAN)
      .expect(estadoHttp);
    await app.close();
  });
});
