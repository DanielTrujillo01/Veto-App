import request from 'supertest';
import { AdminModule } from '../src/modules/admin/admin.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const ADMIN: UsuarioPrueba = {
  id: 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4',
  nombre: 'Equipo Veto',
  correo: 'admin@veto.co',
  celular: '3006667788',
  rol: 'EQUIPO_VETO',
};
const RESENA_ID = '77777777-7777-4777-8777-777777777779';
const RUTA = '/api/admin/moderacion/resenas';

function escenario({
  usuario = ADMIN,
  existe = true,
  fallaAuditoria = false,
}: {
  usuario?: UsuarioPrueba | null;
  existe?: boolean;
  fallaAuditoria?: boolean;
} = {}) {
  const auditorias: unknown[][] = [];
  const cambios: { valores: unknown[]; usuarioTx: string | null }[] = [];
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('FROM resena r') && sql.includes('JOIN aliado')) {
      return {
        rows: [
          {
            id: RESENA_ID,
            aliado_nombre: 'Clínica Demo',
            calificacion: 4,
            comentario: 'Buena atención',
            moderacion: 'MARCADO',
            creada_en: '2026-12-01T15:00:00.000Z',
          },
        ],
      };
    }
    if (sql.includes('UPDATE resena') && sql.includes('SET moderacion')) {
      cambios.push({ valores, usuarioTx: consultas.at(-1)?.usuarioTx ?? null });
      return { rows: existe ? [{ id: valores[0], moderacion: valores[1] }] : [] };
    }
    if (sql.includes('INSERT INTO accion_admin')) {
      if (fallaAuditoria) throw new Error('No se pudo guardar la auditoría');
      auditorias.push(valores);
      return { rows: [] };
    }
    return undefined;
  }, usuario);
  return { db, consultas, auditorias, cambios };
}

describe('HU-063 · moderación de reseñas por Equipo Veto', () => {
  it('lista la cola filtrable sin exponer datos personales del tutor', async () => {
    const estado = escenario();
    const app = await crearApp([AdminModule], estado.db);
    const respuesta = await request(app.getHttpServer())
      .get(`${RUTA}?estado=MARCADO`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({
      resenas: [
        {
          id: RESENA_ID,
          aliadoNombre: 'Clínica Demo',
          calificacion: 4,
          comentario: 'Buena atención',
          moderacion: 'MARCADO',
          creadaEn: '2026-12-01T15:00:00.000Z',
        },
      ],
    });
    const consulta = estado.consultas.find((item) => item.sql.includes('FROM resena r'));
    expect(consulta?.valores).toEqual(['MARCADO']);
    expect(consulta?.usuarioTx).toBe(ADMIN.id);
    await app.close();
  });

  it.each([
    ['PUBLICADO', undefined, 'PUBLICAR', null],
    ['MARCADO', 'Lenguaje inapropiado', 'MARCAR', 'Lenguaje inapropiado'],
    ['OCULTO', 'Información sensible', 'OCULTAR', 'Información sensible'],
  ] as const)(
    'cambia a %s y registra estado, actor, acción y motivo en una transacción',
    async (estado, motivo, accion, motivoAuditado) => {
      const prueba = escenario();
      const app = await crearApp([AdminModule], prueba.db);
      const respuesta = await request(app.getHttpServer())
        .patch(`${RUTA}/${RESENA_ID}`)
        .set('Cookie', COOKIE)
        .send({ estado, ...(motivo ? { motivo } : {}) })
        .expect(200);

      expect(respuesta.body).toEqual({ resena: { id: RESENA_ID, moderacion: estado } });
      expect(prueba.cambios).toEqual([{ valores: [RESENA_ID, estado], usuarioTx: ADMIN.id }]);
      expect(prueba.auditorias).toEqual([[ADMIN.id, 'resena', RESENA_ID, accion, motivoAuditado]]);
      const cambioIndex = prueba.consultas.findIndex((item) => item.sql.includes('UPDATE resena'));
      const auditoriaIndex = prueba.consultas.findIndex((item) =>
        item.sql.includes('INSERT INTO accion_admin'),
      );
      expect(cambioIndex).toBeGreaterThan(-1);
      expect(auditoriaIndex).toBeGreaterThan(cambioIndex);
      expect(prueba.consultas[cambioIndex].usuarioTx).toBe(ADMIN.id);
      expect(prueba.consultas[auditoriaIndex].usuarioTx).toBe(ADMIN.id);
      // Moderar no es editar: la fecha de actualización del tutor no se toca.
      expect(prueba.consultas[cambioIndex].sql).not.toContain('actualizada_en');
      await app.close();
    },
  );

  it('permite revertir un ocultamiento mediante una nueva decisión auditada', async () => {
    const prueba = escenario();
    const app = await crearApp([AdminModule], prueba.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'OCULTO', motivo: 'Revisión inicial' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'PUBLICADO' })
      .expect(200);

    expect(prueba.cambios.map((cambio) => cambio.valores[1])).toEqual(['OCULTO', 'PUBLICADO']);
    expect(prueba.auditorias.map((auditoria) => auditoria[3])).toEqual(['OCULTAR', 'PUBLICAR']);
    await app.close();
  });

  it.each([
    [{ estado: 'MARCADO' }],
    [{ estado: 'OCULTO', motivo: '   ' }],
    [{ estado: 'OCULTO', motivo: 'x'.repeat(501) }],
    [{ estado: 'ELIMINADO' }],
  ])('rechaza una decisión inválida antes de escribir o auditar: %j', async (cuerpo) => {
    const prueba = escenario();
    const app = await crearApp([AdminModule], prueba.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send(cuerpo)
      .expect(400);
    expect(prueba.cambios).toHaveLength(0);
    expect(prueba.auditorias).toHaveLength(0);
    await app.close();
  });

  it('rechaza un motivo de más de 500 caracteres al marcar', async () => {
    const prueba = escenario();
    const app = await crearApp([AdminModule], prueba.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'MARCADO', motivo: 'x'.repeat(501) })
      .expect(400);
    expect(prueba.cambios).toHaveLength(0);
    await app.close();
  });

  it('no permite listar ni moderar con roles distintos de EQUIPO_VETO', async () => {
    for (const usuario of [TUTOR, ALIADO]) {
      const prueba = escenario({ usuario });
      const app = await crearApp([AdminModule], prueba.db);
      await request(app.getHttpServer()).get(RUTA).set('Cookie', COOKIE).expect(403);
      await request(app.getHttpServer())
        .patch(`${RUTA}/${RESENA_ID}`)
        .set('Cookie', COOKIE)
        .send({ estado: 'OCULTO', motivo: 'Revisión' })
        .expect(403);
      expect(prueba.cambios).toHaveLength(0);
      expect(prueba.auditorias).toHaveLength(0);
      await app.close();
    }
  });

  it('devuelve 401 sin sesión y 404 si la reseña no existe, sin auditoría', async () => {
    const sinSesion = escenario({ usuario: null });
    const appSinSesion = await crearApp([AdminModule], sinSesion.db);
    await request(appSinSesion.getHttpServer()).get(RUTA).expect(401);
    await appSinSesion.close();

    const inexistente = escenario({ existe: false });
    const appInexistente = await crearApp([AdminModule], inexistente.db);
    await request(appInexistente.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'OCULTO', motivo: 'Revisión' })
      .expect(404);
    expect(inexistente.auditorias).toHaveLength(0);
    await appInexistente.close();
  });

  it('no confirma la decisión si falla el registro de auditoría', async () => {
    const prueba = escenario({ fallaAuditoria: true });
    const app = await crearApp([AdminModule], prueba.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${RESENA_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'OCULTO', motivo: 'Revisión' })
      .expect(500);

    expect(prueba.cambios).toHaveLength(1);
    expect(prueba.auditorias).toHaveLength(0);
    expect(prueba.consultas.at(-1)?.usuarioTx).toBe(ADMIN.id);
    await app.close();
  });
});
