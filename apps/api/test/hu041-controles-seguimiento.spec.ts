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
const MASCOTA_ID = '77777777-7777-4777-8777-777777777777';
const ALIADO_ID = '44444444-4444-4444-8444-444444444441';
const CONSULTA_CERRADA_ID = '55555555-5555-4555-8555-555555555553';
const CONTROL_ID = '99999999-9999-4999-8999-999999999999';
const BLOQUEO_ID = '88888888-8888-4888-8888-888888888888';
const BLOQUEO_NUEVO_ID = '88888888-8888-4888-8888-888888888889';

const perfilVeterinario = {
  id: VETERINARIO_ID,
  aliado_id: ALIADO_ID,
  aliado_nombre: 'Clínica Patitas',
  aliado_tipo: 'CLINICA',
  estado_aliado: 'ACTIVO',
  foto_url: null,
  descripcion: null,
  activo: true,
};

const fechaFutura = (dias = 1) => new Date(Date.now() + dias * 24 * 60 * 60 * 1_000).toISOString();
const finDe = (inicio: string) => new Date(Date.parse(inicio) + 60 * 60 * 1_000).toISOString();

function respuestaBase(sql: string, estado = 'ABIERTA') {
  if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
  if (sql.includes('FROM consulta q') && sql.includes('JOIN cita c')) {
    return { rows: [{ aliado_id: ALIADO_ID, mascota_id: MASCOTA_ID, estado }] };
  }
  if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
    return { rows: [{ ok: true }] };
  }
  if (sql.includes('FROM horario h')) return { rows: [{ disponible: true }] };
  if (sql.includes('SELECT id, inicio, fin, estado FROM cita')) return { rows: [] };
}

describe('HU-041 · controles de seguimiento', () => {
  it('programa una hora, bloquea el calendario y permite recuperar el control ligado a consulta y mascota', async () => {
    const inicio = fechaFutura();
    let controlGuardado = false;
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      const base = respuestaBase(sql);
      if (base) return base;
      if (sql.includes('INSERT INTO bloqueo_agenda')) {
        expect(valores).toEqual([
          ALIADO_ID,
          VETERINARIO_ID,
          inicio,
          finDe(inicio),
          'Control de seguimiento',
        ]);
        return {
          rows: [
            {
              id: BLOQUEO_ID,
              veterinario_id: VETERINARIO_ID,
              inicio: valores[2],
              fin: valores[3],
              motivo: valores[4],
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO consulta_control')) {
        expect(valores).toEqual([CONSULTA_ID, BLOQUEO_ID]);
        controlGuardado = true;
        return { rows: [{ id: CONTROL_ID }] };
      }
      if (sql.includes('FROM consulta_control cc')) {
        return {
          rows: controlGuardado
            ? [
                {
                  id: CONTROL_ID,
                  consulta_id: CONSULTA_ID,
                  mascota_id: MASCOTA_ID,
                  inicio,
                  fin: finDe(inicio),
                  creado_en: new Date('2026-11-29T12:00:00Z'),
                  actualizado_en: new Date('2026-11-29T12:00:00Z'),
                },
              ]
            : [],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const creado = await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: inicio })
      .expect(201);

    expect(creado.body).toMatchObject({
      id: CONTROL_ID,
      consultaId: CONSULTA_ID,
      mascotaId: MASCOTA_ID,
      fechaControl: inicio,
      fin: finDe(inicio),
    });
    expect(
      consultas.find((consulta) => consulta.sql.includes('INSERT INTO bloqueo_agenda'))?.usuarioTx,
    ).toBe(VETERINARIO.id);

    const listado = await request(app.getHttpServer())
      .get(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(listado.body).toHaveLength(1);
    expect(listado.body[0]).toMatchObject({ consultaId: CONSULTA_ID, mascotaId: MASCOTA_ID });
    await app.close();
  });

  it('mueve un control existente y conserva su identificador', async () => {
    const inicioNuevo = fechaFutura(2);
    let bloqueoActual = BLOQUEO_ID;
    let inicioActual = fechaFutura();
    let controlCreado = new Date('2026-11-28T12:00:00Z');
    const { db } = crearBdFalsa((sql, valores) => {
      const base = respuestaBase(sql);
      if (base) return base;
      if (sql.includes('DELETE FROM consulta_control cc')) {
        bloqueoActual = BLOQUEO_NUEVO_ID;
        return {
          rows: [{ id: CONTROL_ID, bloqueo_id: BLOQUEO_ID, creado_en: controlCreado }],
        };
      }
      if (sql.includes('DELETE FROM bloqueo_agenda')) return { rows: [], rowCount: 1 };
      if (sql.includes('INSERT INTO bloqueo_agenda')) {
        inicioActual = valores[2] as string;
        return {
          rows: [
            {
              id: BLOQUEO_NUEVO_ID,
              veterinario_id: VETERINARIO_ID,
              inicio: valores[2],
              fin: valores[3],
              motivo: valores[4],
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO consulta_control')) {
        expect(valores).toEqual([CONTROL_ID, CONSULTA_ID, BLOQUEO_NUEVO_ID, controlCreado]);
        controlCreado = new Date('2026-11-28T12:00:00Z');
        return { rows: [{ id: CONTROL_ID }] };
      }
      if (sql.includes('FROM consulta_control cc')) {
        return {
          rows: [
            {
              id: CONTROL_ID,
              consulta_id: CONSULTA_ID,
              mascota_id: MASCOTA_ID,
              inicio: inicioActual,
              fin: finDe(inicioActual),
              creado_en: controlCreado,
              actualizado_en: new Date('2026-11-29T12:00:00Z'),
            },
          ],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const respuesta = await request(app.getHttpServer())
      .put(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles/${CONTROL_ID}`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: inicioNuevo })
      .expect(200);

    expect(respuesta.body).toMatchObject({
      id: CONTROL_ID,
      fechaControl: inicioNuevo,
      fin: finDe(inicioNuevo),
    });
    expect(bloqueoActual).toBe(BLOQUEO_NUEVO_ID);
    await app.close();
  });

  it('cancela un control, libera su bloqueo en la misma transacción y responde 204', async () => {
    const { db, consultas } = crearBdFalsa((sql) => {
      const base = respuestaBase(sql);
      if (base) return base;
      if (sql.includes('DELETE FROM consulta_control cc')) {
        return {
          rows: [{ id: CONTROL_ID, bloqueo_id: BLOQUEO_ID, creado_en: new Date() }],
        };
      }
      if (sql.includes('DELETE FROM bloqueo_agenda')) return { rows: [], rowCount: 1 };
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const respuesta = await request(app.getHttpServer())
      .delete(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles/${CONTROL_ID}`)
      .set('Cookie', COOKIE)
      .expect(204);
    expect(respuesta.body).toEqual({});

    const borrado = consultas.find((c) => c.sql.includes('DELETE FROM consulta_control cc'));
    const liberado = consultas.find((c) => c.sql.includes('DELETE FROM bloqueo_agenda'));
    expect(borrado?.valores).toEqual([CONTROL_ID, CONSULTA_ID, VETERINARIO_ID]);
    expect(liberado?.valores).toContain(BLOQUEO_ID);
    expect(borrado?.usuarioTx).toBe(VETERINARIO.id);
    expect(liberado?.usuarioTx).toBe(VETERINARIO.id);
    expect(consultas.indexOf(borrado!)).toBeLessThan(consultas.indexOf(liberado!));
    await app.close();
  });

  it('no cancela controles inexistentes, de consultas cerradas ni ajenas', async () => {
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('FROM consulta q') && sql.includes('JOIN cita c')) {
        if (valores[0] === CONSULTA_ID) {
          return { rows: [{ aliado_id: ALIADO_ID, mascota_id: MASCOTA_ID, estado: 'ABIERTA' }] };
        }
        if (valores[0] === CONSULTA_CERRADA_ID) {
          return { rows: [{ aliado_id: ALIADO_ID, mascota_id: MASCOTA_ID, estado: 'CERRADA' }] };
        }
        return { rows: [] };
      }
      if (sql.includes('DELETE FROM consulta_control cc')) {
        return { rows: [] };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);
    const ruta = (consulta: string, control = CONTROL_ID) =>
      `/api/veterinarios/me/consultas/${consulta}/controles/${control}`;

    await request(app.getHttpServer()).delete(ruta(CONSULTA_ID)).set('Cookie', COOKIE).expect(404);
    await request(app.getHttpServer())
      .delete(ruta(CONSULTA_CERRADA_ID))
      .set('Cookie', COOKIE)
      .expect(409);
    await request(app.getHttpServer())
      .delete(ruta('55555555-5555-4555-8555-555555555552'))
      .set('Cookie', COOKIE)
      .expect(404);
    await request(app.getHttpServer())
      .delete(ruta(CONSULTA_ID, 'no-es-uuid'))
      .set('Cookie', COOKIE)
      .expect(400);
    expect(consultas.some((c) => c.sql.includes('DELETE FROM bloqueo_agenda'))).toBe(false);
    expect(consultas.some((c) => c.sql.includes('DELETE FROM consulta_control cc'))).toBe(true);
    await app.close();
  });

  it('rechaza fechas pasadas, consultas cerradas y horarios ocupados', async () => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('FROM consulta q') && sql.includes('JOIN cita c')) {
        return { rows: [{ aliado_id: ALIADO_ID, mascota_id: MASCOTA_ID, estado: 'ABIERTA' }] };
      }
      if (sql.includes('FROM horario h')) return { rows: [{ disponible: true }] };
      if (sql.includes('SELECT id, inicio, fin, estado FROM cita')) {
        return {
          rows: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              inicio: fechaFutura(),
              fin: finDe(fechaFutura()),
              estado: 'AGENDADA',
            },
          ],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: new Date(Date.now() - 60_000).toISOString() })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: fechaFutura() })
      .expect(409);
    await app.close();
  });

  it('no permite programar controles para consultas cerradas ni ajenas', async () => {
    const { db } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('FROM consulta q') && sql.includes('JOIN cita c')) {
        return valores[0] === CONSULTA_ID
          ? { rows: [{ aliado_id: ALIADO_ID, mascota_id: MASCOTA_ID, estado: 'CERRADA' }] }
          : { rows: [] };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/controles`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: fechaFutura() })
      .expect(409);
    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/55555555-5555-4555-8555-555555555552/controles`)
      .set('Cookie', COOKIE)
      .send({ fechaControl: fechaFutura() })
      .expect(404);
    await app.close();
  });
});
