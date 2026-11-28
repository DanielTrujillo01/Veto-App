import request from 'supertest';
import { ClinicaModule } from '../src/modules/clinica/clinica.module';
import {
  ALIADO,
  COOKIE,
  TUTOR,
  crearApp,
  crearBdFalsa,
  type Fila,
  type UsuarioPrueba,
} from './utilidades';

const ALIADO_ID = '44444444-4444-4444-8444-444444444444';
const CITA_ID = '55555555-5555-4555-8555-555555555555';
const MASCOTA_ID = '66666666-6666-4666-8666-666666666666';
const VET_ID = '77777777-7777-4777-8777-777777777777';
const OTRO_VET_ID = '88888888-8888-4888-8888-888888888888';
const VET_AJENO_ID = '99999999-9999-4999-8999-999999999999';

const VETERINARIO: UsuarioPrueba = {
  id: '33333333-3333-4333-8333-333333333333',
  nombre: 'Dra. Vet',
  correo: 'vet@mail.com',
  celular: '3003334455',
  rol: 'VETERINARIO',
};
const OTRO_VETERINARIO: UsuarioPrueba = {
  ...VETERINARIO,
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

type Escenario = {
  estadoCita?: string;
  yaOcurrio?: boolean;
  registro?: Fila | null;
  /** Veterinario de la cuenta autenticada (null si no es veterinario). */
  vetSesion?: { id: string; aliado_id: string; activo: boolean } | null;
  tutorDeLaMascota?: boolean;
  atiende?: boolean;
};

const registroFila = (extra: Fila = {}): Fila => ({
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  cita_id: CITA_ID,
  mascota_id: MASCOTA_ID,
  estado: 'ABIERTA',
  motivo_consulta: 'Vómito',
  descripcion_propietario: null,
  estado_mental: null,
  condicion_corporal: null,
  comportamiento: null,
  estado_general: null,
  veterinario_id: VET_ID,
  veterinario_nombre: 'Dra. Vet',
  aliado_id: ALIADO_ID,
  aliado_nombre: 'Clínica Patitas',
  cita_inicio: '2026-11-28T15:00:00.000Z',
  cita_fin: '2026-11-28T15:30:00.000Z',
  cita_estado: 'AGENDADA',
  servicio: 'Consulta general',
  creado_en: '2026-11-28T15:05:00.000Z',
  creado_por: VETERINARIO.id,
  actualizado_en: null,
  cerrada_en: null,
  cerrada_por: null,
  ...extra,
});

/** Base simulada: responde según el escenario y guarda el registro creado en memoria. */
function bd(usuario: UsuarioPrueba, e: Escenario = {}) {
  let registro: Fila | null = e.registro === undefined ? null : e.registro;
  const vetSesion =
    e.vetSesion === undefined
      ? usuario.id === VETERINARIO.id
        ? { id: VET_ID, aliado_id: ALIADO_ID, activo: true }
        : null
      : e.vetSesion;
  return crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM cita WHERE id = $1')) {
      return {
        rows: [
          {
            id: CITA_ID,
            aliado_id: ALIADO_ID,
            mascota_id: MASCOTA_ID,
            veterinario_id: VET_ID,
            estado: e.estadoCita ?? 'AGENDADA',
            ya_ocurrio: e.yaOcurrio ?? true,
          },
        ],
      };
    }
    if (sql.includes('FROM aliado WHERE id = $1 AND usuario_id = $2')) {
      return { rows: [{ ok: valores[1] === ALIADO.id }] };
    }
    if (sql.includes('FROM veterinario v') && sql.includes('WHERE v.usuario_id = $1')) {
      return {
        rows: vetSesion
          ? [
              {
                ...vetSesion,
                aliado_nombre: 'Clínica Patitas',
                aliado_tipo: 'CLINICA',
                estado_aliado: 'ACTIVO',
                foto_url: null,
                descripcion: null,
              },
            ]
          : [],
      };
    }
    if (sql.includes('FROM veterinario v JOIN usuario u')) {
      const todos = [
        { id: VET_ID, nombre: 'Dra. Vet' },
        { id: OTRO_VET_ID, nombre: 'Dr. Otro' },
      ];
      return { rows: valores[1] ? todos.filter((v) => v.id === valores[1]) : todos };
    }
    if (sql.includes('INSERT INTO consulta')) {
      registro = registroFila({ veterinario_id: valores[2], motivo_consulta: valores[3] });
      return { rows: [] };
    }
    if (sql.includes("SET estado = 'CERRADA'")) {
      registro = { ...registro, estado: 'CERRADA', cerrada_por: valores[1], cerrada_en: 'ahora' };
      return { rows: [] };
    }
    if (sql.includes('UPDATE consulta')) {
      registro = { ...registro, veterinario_id: valores[1], motivo_consulta: valores[2] };
      return { rows: [] };
    }
    if (sql.includes('FROM v_consulta_detalle WHERE cita_id = $1')) {
      return { rows: registro ? [registro] : [] };
    }
    if (sql.includes('FROM v_consulta_detalle WHERE mascota_id = $1')) {
      return { rows: registro ? [registro] : [] };
    }
    if (sql.includes('SELECT 1 FROM cita c')) return { rows: [{ ok: e.atiende ?? false }] };
    if (sql.includes('FROM mascota m') && sql.includes('m.tutor_id = $2')) {
      return {
        rows: e.tutorDeLaMascota
          ? [{ id: MASCOTA_ID, peso_kg: null, fotos: [], creado_en: '2026-01-01T00:00:00Z' }]
          : [],
      };
    }
    if (sql.includes('FROM v_historia_clinica_encabezado')) {
      return {
        rows: [
          {
            mascota_id: MASCOTA_ID,
            nombre: 'Luna',
            especie: 'Perro',
            sexo: 'HEMBRA',
            raza: null,
            fecha_nacimiento: null,
            edad_meses: 24,
            color: null,
            peso_kg: '12.50',
            chip: null,
            tutor_id: TUTOR.id,
            tutor_nombre: 'Ana Tutor',
            tutor_tipo_documento: 'CC',
            tutor_numero_documento: '1020304050',
            tutor_celular: '3001112233',
            tutor_correo: 'ana@mail.com',
          },
        ],
      };
    }
    if (sql.includes('FROM v_historial_mascota')) {
      return {
        rows: [
          {
            cita_id: CITA_ID,
            fecha: '2026-11-28T15:00:00.000Z',
            servicio: 'Consulta general',
            aliado: 'Clínica Patitas',
            veterinario: 'Dra. Vet',
            recomendaciones: 'Dieta blanda',
          },
        ],
      };
    }
    return undefined;
  }, usuario);
}

const base = `/api/citas/${CITA_ID}/registro-clinico`;
const datos = { motivoConsulta: 'Vómito y decaimiento', estadoMental: 'Alerta' };

async function app(usuario: UsuarioPrueba, e: Escenario = {}) {
  const falsa = bd(usuario, e);
  return { ...falsa, app: await crearApp([ClinicaModule], falsa.db) };
}

describe('HU-017 · generar el registro clínico de una cita', () => {
  it('el veterinario del aliado lo genera y queda como responsable', async () => {
    const { app: a, consultas } = await app(VETERINARIO);
    const res = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send(datos)
      .expect(201);
    expect(res.body).toMatchObject({ estado: 'ABIERTA', responsable: { id: VET_ID } });
    const insert = consultas.find((c) => c.sql.includes('INSERT INTO consulta'));
    expect(insert?.valores.slice(0, 4)).toEqual([
      CITA_ID,
      MASCOTA_ID,
      VET_ID,
      datos.motivoConsulta,
    ]);
    expect(insert?.usuarioTx).toBe(VETERINARIO.id);
    await a.close();
  });

  it('un reintento devuelve el mismo registro (200) sin crear otro', async () => {
    const { app: a, consultas } = await app(VETERINARIO, { registro: registroFila() });
    await request(a.getHttpServer()).post(base).set('Cookie', COOKIE).send(datos).expect(200);
    expect(consultas.some((c) => c.sql.includes('INSERT INTO consulta'))).toBe(false);
    await a.close();
  });

  it('el administrador debe elegir al responsable entre los veterinarios del aliado', async () => {
    const { app: a } = await app(ALIADO);
    const sin = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send(datos)
      .expect(400);
    expect(sin.body.errores).toEqual({ veterinarioId: 'Elige al veterinario responsable' });

    const ajeno = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send({ ...datos, veterinarioId: VET_AJENO_ID })
      .expect(400);
    expect(ajeno.body.errores).toEqual({
      veterinarioId: 'Elige un veterinario activo de este aliado',
    });

    const ok = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send({ ...datos, veterinarioId: OTRO_VET_ID })
      .expect(201);
    expect(ok.body.responsable.id).toBe(OTRO_VET_ID);
    await a.close();
  });

  it('un veterinario no elige a otro responsable', async () => {
    const { app: a } = await app(VETERINARIO);
    const res = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send({ ...datos, veterinarioId: OTRO_VET_ID })
      .expect(403);
    expect(res.body.codigo).toBe('SIN_PERMISOS_REGISTRO');
    await a.close();
  });

  it('el motivo de consulta es obligatorio', async () => {
    const { app: a } = await app(VETERINARIO);
    const res = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send({})
      .expect(400);
    expect(res.body.errores.motivoConsulta).toBe('El motivo de consulta es obligatorio');
    await a.close();
  });

  it.each([
    [{ yaOcurrio: false }, 422, 'CITA_NO_INICIADA'],
    [{ estadoCita: 'NO_ASISTIO' }, 409, 'ESTADO_CITA_INVALIDO'],
    [{ estadoCita: 'CANCELADA' }, 409, 'ESTADO_CITA_INVALIDO'],
    [{ estadoCita: 'PENDIENTE' }, 409, 'ESTADO_CITA_INVALIDO'],
  ])('no se genera si la cita está así: %j', async (escenario, status, codigo) => {
    const { app: a, consultas } = await app(VETERINARIO, escenario);
    const res = await request(a.getHttpServer())
      .post(base)
      .set('Cookie', COOKIE)
      .send(datos)
      .expect(status);
    expect(res.body.codigo).toBe(codigo);
    expect(consultas.some((c) => c.sql.includes('INSERT INTO consulta'))).toBe(false);
    await a.close();
  });

  it('un veterinario de otro aliado no ve la cita (404)', async () => {
    const { app: a } = await app(VETERINARIO, {
      vetSesion: { id: VET_AJENO_ID, aliado_id: 'otro-aliado', activo: true },
    });
    await request(a.getHttpServer()).post(base).set('Cookie', COOKIE).send(datos).expect(404);
    await request(a.getHttpServer()).get(base).set('Cookie', COOKIE).expect(404);
    await a.close();
  });

  it('el tutor no genera registros clínicos', async () => {
    const { app: a } = await app(TUTOR);
    await request(a.getHttpServer()).post(base).set('Cookie', COOKIE).send(datos).expect(403);
    await a.close();
  });
});

describe('HU-017 · editar y cerrar el registro', () => {
  it('el responsable lo edita mientras está abierto', async () => {
    const { app: a } = await app(VETERINARIO, { registro: registroFila() });
    const res = await request(a.getHttpServer())
      .put(base)
      .set('Cookie', COOKIE)
      .send({ motivoConsulta: 'Vómito con sangre' })
      .expect(200);
    expect(res.body.motivoConsulta).toBe('Vómito con sangre');
    await a.close();
  });

  it('otro veterinario del aliado que no es el responsable no lo edita', async () => {
    const { app: a } = await app(OTRO_VETERINARIO, {
      registro: registroFila(),
      vetSesion: { id: OTRO_VET_ID, aliado_id: ALIADO_ID, activo: true },
    });
    await request(a.getHttpServer())
      .put(base)
      .set('Cookie', COOKIE)
      .send({ motivoConsulta: 'x' })
      .expect(403);
    await a.close();
  });

  it('el administrador cambia al responsable', async () => {
    const { app: a } = await app(ALIADO, { registro: registroFila() });
    const res = await request(a.getHttpServer())
      .put(base)
      .set('Cookie', COOKIE)
      .send({ motivoConsulta: 'Vómito', veterinarioId: OTRO_VET_ID })
      .expect(200);
    expect(res.body.responsable.id).toBe(OTRO_VET_ID);
    await a.close();
  });

  it('al cerrar se conserva el responsable y queda quién lo cerró', async () => {
    const { app: a } = await app(VETERINARIO, { registro: registroFila() });
    const res = await request(a.getHttpServer())
      .patch(`${base}/cerrar`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(res.body).toMatchObject({
      estado: 'CERRADA',
      responsable: { id: VET_ID },
      cerradaPor: VETERINARIO.id,
    });
    await a.close();
  });

  it('un registro cerrado ya no se modifica', async () => {
    const { app: a } = await app(VETERINARIO, { registro: registroFila({ estado: 'CERRADA' }) });
    const res = await request(a.getHttpServer())
      .put(base)
      .set('Cookie', COOKIE)
      .send(datos)
      .expect(409);
    expect(res.body.codigo).toBe('REGISTRO_CERRADO');
    await a.close();
  });

  it('GET devuelve permisos según quién lo pide', async () => {
    const admin = await app(ALIADO, { registro: registroFila() });
    const r1 = await request(admin.app.getHttpServer()).get(base).set('Cookie', COOKIE).expect(200);
    expect(r1.body.permisos).toEqual({ crear: false, editar: true, elegirResponsable: true });
    expect(r1.body.veterinarios).toHaveLength(2);
    await admin.app.close();

    const vet = await app(VETERINARIO);
    const r2 = await request(vet.app.getHttpServer()).get(base).set('Cookie', COOKIE).expect(200);
    expect(r2.body).toMatchObject({
      registro: null,
      permisos: { crear: true, editar: false, elegirResponsable: false },
      veterinarios: [],
    });
    await vet.app.close();
  });
});

describe('HU-017 · historia clínica de la mascota', () => {
  const ruta = `/api/mascotas/${MASCOTA_ID}/historia-clinica`;

  it('quien atiende a la mascota ve encabezado y registros, también los abiertos', async () => {
    const { app: a } = await app(VETERINARIO, { atiende: true, registro: registroFila() });
    const res = await request(a.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200);
    expect(res.body.tutor).toMatchObject({ nombre: 'Ana Tutor', numeroDocumento: '1020304050' });
    expect(res.body.mascota).toMatchObject({ nombre: 'Luna', pesoKg: 12.5 });
    expect(res.body.atenciones[0]).toMatchObject({
      servicio: 'Consulta general',
      veterinario: 'Dra. Vet',
      registro: { estado: 'ABIERTA' },
    });
    await a.close();
  });

  it('el tutor solo ve los registros cerrados', async () => {
    const { app: a } = await app(TUTOR, { tutorDeLaMascota: true, registro: registroFila() });
    const res = await request(a.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200);
    expect(res.body.atenciones[0].registro).toBeNull();
    await a.close();
  });

  it('quien no es el tutor ni atiende a la mascota recibe 404', async () => {
    const { app: a } = await app(TUTOR);
    await request(a.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(404);
    await a.close();
  });
});
