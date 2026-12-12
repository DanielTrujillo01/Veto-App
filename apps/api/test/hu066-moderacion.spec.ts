import request from 'supertest';
import { AdminModule } from '../src/modules/admin/admin.module';
import { COOKIE, TUTOR, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const ADMIN: UsuarioPrueba = {
  id: 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4',
  nombre: 'Equipo Veto',
  correo: 'admin@veto.co',
  celular: '3006667788',
  rol: 'EQUIPO_VETO',
};
const CONTENIDO_ID = '77777777-7777-4777-8777-777777777779';
const RUTA = '/api/admin/moderacion';

function baseDeDatos(usuario: UsuarioPrueba = ADMIN, encontrar = true) {
  const auditoria: unknown[][] = [];
  const cambios: { tabla: string; id: unknown; estado: unknown; usuarioTx: string | null }[] = [];
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    const tabla = ['servicio', 'producto_foto', 'producto', 'mascota_adopcion_media'].find(
      (nombre) => sql.includes(`UPDATE ${nombre} SET moderacion`),
    );
    if (tabla) {
      if (!encontrar) return { rows: [] };
      cambios.push({
        tabla,
        id: valores[0],
        estado: valores[1],
        usuarioTx: consultas.at(-1)?.usuarioTx ?? null,
      });
      return { rows: [{ id: valores[0], moderacion: valores[1] }] };
    }
    if (sql.includes('INSERT INTO accion_admin')) {
      auditoria.push(valores);
      return { rows: [] };
    }
    return undefined;
  }, usuario);
  return { db, consultas, auditoria, cambios };
}

describe('HU-066 · moderación por Equipo Veto', () => {
  it.each([
    ['servicios', 'servicio', 'servicio', 'MARCADO', 'MARCAR'],
    ['productos', 'producto', 'producto', 'OCULTO', 'OCULTAR'],
    ['fotos', 'producto_foto', 'foto', 'PUBLICADO', 'PUBLICAR'],
    ['medios-adopcion', 'mascota_adopcion_media', 'medio', 'OCULTO', 'OCULTAR'],
  ] as const)(
    'modera %s, cambia su estado y registra al administrador',
    async (recurso, objetivo, propiedad, estado, accion) => {
      const escenario = baseDeDatos();
      const app = await crearApp([AdminModule], escenario.db);
      const motivo = estado === 'PUBLICADO' ? undefined : 'Revisión de contenido';
      const respuesta = await request(app.getHttpServer())
        .patch(`${RUTA}/${recurso}/${CONTENIDO_ID}`)
        .set('Cookie', COOKIE)
        .send({ estado, ...(motivo ? { motivo } : {}) })
        .expect(200);

      expect(respuesta.body).toEqual({
        [propiedad]: {
          id: CONTENIDO_ID,
          moderacion: estado,
        },
      });
      expect(escenario.cambios).toEqual([
        { tabla: objetivo, id: CONTENIDO_ID, estado, usuarioTx: ADMIN.id },
      ]);
      expect(escenario.auditoria).toEqual([
        [ADMIN.id, objetivo, CONTENIDO_ID, accion, motivo ?? null],
      ]);
      expect(
        escenario.consultas.find((consulta) => consulta.sql.includes('INSERT INTO accion_admin'))
          ?.usuarioTx,
      ).toBe(ADMIN.id);
      await app.close();
    },
  );

  it.each([
    ['servicios', 'servicios'],
    ['productos', 'productos'],
    ['fotos', 'fotos'],
    ['medios-adopcion', 'medios'],
  ] as const)('expone el listado filtrable de %s', async (recurso, propiedad) => {
    const escenario = baseDeDatos();
    const app = await crearApp([AdminModule], escenario.db);
    const respuesta = await request(app.getHttpServer())
      .get(`${RUTA}/${recurso}?estado=MARCADO`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(respuesta.body).toEqual({ [propiedad]: [] });
    expect(
      escenario.consultas.some(
        (consulta) => consulta.sql.includes('moderacion') && consulta.valores[0] === 'MARCADO',
      ),
    ).toBe(true);
    await app.close();
  });

  it('exige motivo para marcar u ocultar y no escribe cambios inválidos', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([AdminModule], escenario.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/servicios/${CONTENIDO_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'OCULTO' })
      .expect(400);
    expect(escenario.cambios).toHaveLength(0);
    expect(escenario.auditoria).toHaveLength(0);
    await app.close();
  });

  it('no permite a otros roles moderar', async () => {
    const escenario = baseDeDatos(TUTOR);
    const app = await crearApp([AdminModule], escenario.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/productos/${CONTENIDO_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'OCULTO', motivo: 'Revisión' })
      .expect(403);
    expect(escenario.cambios).toHaveLength(0);
    await app.close();
  });

  it('responde 404 y no audita cuando el contenido no existe', async () => {
    const escenario = baseDeDatos(ADMIN, false);
    const app = await crearApp([AdminModule], escenario.db);
    await request(app.getHttpServer())
      .patch(`${RUTA}/fotos/${CONTENIDO_ID}`)
      .set('Cookie', COOKIE)
      .send({ estado: 'MARCADO', motivo: 'Revisión' })
      .expect(404);
    expect(escenario.auditoria).toHaveLength(0);
    await app.close();
  });
});
