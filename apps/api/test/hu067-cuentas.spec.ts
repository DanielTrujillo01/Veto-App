import request from 'supertest';
import { AdminModule } from '../src/modules/admin/admin.module';
import { COOKIE, crearApp, crearBdFalsa, type UsuarioPrueba } from './utilidades';

const ADMIN: UsuarioPrueba = {
  id: 'd4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d4d4',
  nombre: 'Equipo Veto',
  correo: 'admin@veto.co',
  celular: '3006667788',
  rol: 'EQUIPO_VETO',
};
const CUENTA_ID = '88888888-8888-4888-8888-888888888888';
const ALIADO_ID = '99999999-9999-4999-8999-999999999999';
const RUTA = '/api/admin/cuentas';

function baseDeDatos(
  cuentaEstado = 'ACTIVA',
  aliadoEstado: string | null = 'ACTIVO',
  reactivarAliado = true,
) {
  const auditoria: unknown[][] = [];
  const cambios: { tabla: string; valores: unknown[] }[] = [];
  const { db, consultas } = crearBdFalsa((sql, valores) => {
    if (sql.includes('SELECT id, nombre, rol, estado FROM usuario')) {
      return {
        rows: [{ id: CUENTA_ID, nombre: 'Aliado Demo', rol: 'ALIADO', estado: cuentaEstado }],
      };
    }
    if (sql.includes('SELECT id, tipo, nombre, estado FROM aliado')) {
      return {
        rows: aliadoEstado
          ? [{ id: ALIADO_ID, tipo: 'CLINICA', nombre: 'Clínica Demo', estado: aliadoEstado }]
          : [],
      };
    }
    if (sql.includes('UPDATE usuario SET estado')) {
      cambios.push({ tabla: 'usuario', valores });
      return { rows: [{ id: valores[0], estado: valores[1] }] };
    }
    if (sql.includes('UPDATE aliado SET estado')) {
      cambios.push({ tabla: 'aliado', valores });
      return { rows: [{ id: valores[0], estado: valores[1] }] };
    }
    if (sql.includes('SELECT EXISTS')) {
      return { rows: [{ puede_reactivar: reactivarAliado }] };
    }
    if (sql.includes('INSERT INTO accion_admin')) {
      auditoria.push(valores);
      return { rows: [] };
    }
    return undefined;
  }, ADMIN);
  return { db, consultas, auditoria, cambios };
}

describe('HU-067 · gestión de cuentas', () => {
  it('lista cuentas filtradas e incluye la extensión de aliado', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([AdminModule], escenario.db);

    await request(app.getHttpServer())
      .get(`${RUTA}?estado=SUSPENDIDA`)
      .set('Cookie', COOKIE)
      .expect(200);

    expect(
      escenario.consultas.some(
        (consulta) =>
          consulta.sql.includes('LEFT JOIN aliado') && consulta.valores[0] === 'SUSPENDIDA',
      ),
    ).toBe(true);
    await app.close();
  });

  it('suspende la cuenta y su aliado activo con auditoría transaccional', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([AdminModule], escenario.db);

    const respuesta = await request(app.getHttpServer())
      .patch(`${RUTA}/${CUENTA_ID}/estado`)
      .set('Cookie', COOKIE)
      .send({ estado: 'SUSPENDIDA', motivo: 'Incumplimiento verificado' })
      .expect(200);

    expect(respuesta.body).toEqual({
      cuenta: { id: CUENTA_ID, estado: 'SUSPENDIDA' },
      aliado: { id: ALIADO_ID, estado: 'SUSPENDIDO' },
    });
    expect(escenario.cambios).toEqual([
      { tabla: 'usuario', valores: [CUENTA_ID, 'SUSPENDIDA'] },
      { tabla: 'aliado', valores: [ALIADO_ID, 'SUSPENDIDO'] },
    ]);
    expect(escenario.auditoria).toEqual([
      [ADMIN.id, 'usuario', CUENTA_ID, 'SUSPENDER', 'Incumplimiento verificado'],
      [ADMIN.id, 'aliado', ALIADO_ID, 'SUSPENDER', 'Incumplimiento verificado'],
    ]);
    expect(
      escenario.consultas.filter((consulta) => consulta.sql.includes('INSERT INTO accion_admin')),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ usuarioTx: ADMIN.id })]));
    await app.close();
  });

  it('reactiva solo al aliado que fue suspendido junto con la cuenta', async () => {
    const escenario = baseDeDatos('SUSPENDIDA', 'SUSPENDIDO');
    const app = await crearApp([AdminModule], escenario.db);

    await request(app.getHttpServer())
      .patch(`${RUTA}/${CUENTA_ID}/estado`)
      .set('Cookie', COOKIE)
      .send({ estado: 'ACTIVA' })
      .expect(200);

    expect(escenario.cambios).toEqual([
      { tabla: 'usuario', valores: [CUENTA_ID, 'ACTIVA'] },
      { tabla: 'aliado', valores: [ALIADO_ID, 'ACTIVO'] },
    ]);
    expect(escenario.auditoria).toEqual([
      [ADMIN.id, 'usuario', CUENTA_ID, 'REACTIVAR', null],
      [ADMIN.id, 'aliado', ALIADO_ID, 'REACTIVAR', null],
    ]);
    await app.close();
  });

  it('exige motivo y no permite auto-suspensión', async () => {
    const escenario = baseDeDatos();
    const app = await crearApp([AdminModule], escenario.db);

    await request(app.getHttpServer())
      .patch(`${RUTA}/${CUENTA_ID}/estado`)
      .set('Cookie', COOKIE)
      .send({ estado: 'SUSPENDIDA' })
      .expect(400);
    await request(app.getHttpServer())
      .patch(`${RUTA}/${ADMIN.id}/estado`)
      .set('Cookie', COOKIE)
      .send({ estado: 'SUSPENDIDA', motivo: 'Prueba' })
      .expect(403);

    expect(escenario.auditoria).toHaveLength(0);
    expect(escenario.cambios).toHaveLength(0);
    await app.close();
  });
});
