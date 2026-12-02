import request from 'supertest';
import { ClinicaModule } from '../src/modules/clinica/clinica.module';
import { ALIADO, COOKIE, TUTOR, crearApp, crearBdFalsa, type Fila } from './utilidades';

const MASCOTA_ID = '66666666-6666-4666-8666-666666666666';
const C_FINALIZADA = '55555555-5555-4555-8555-555555555551';
const C_CERRADA = '55555555-5555-4555-8555-555555555552';
const C_NO_ASISTIO = '55555555-5555-4555-8555-555555555553';

const evento = (citaId: string, estado: string, extra: Fila = {}): Fila => ({
  cita_id: citaId,
  fecha: '2026-11-20T15:00:00.000Z',
  estado,
  servicio: 'Consulta general',
  aliado: 'Clínica Patitas',
  veterinario: 'Dra. Vet',
  recomendaciones: 'Dieta blanda',
  ...extra,
});

const registro = (citaId: string, estado: string): Fila => ({
  id: `bbbbbbbb-bbbb-4bbb-8bbb-${citaId.slice(-12)}`,
  cita_id: citaId,
  mascota_id: MASCOTA_ID,
  estado,
  motivo_consulta: 'Control',
  descripcion_propietario: null,
  estado_mental: null,
  condicion_corporal: null,
  comportamiento: null,
  estado_general: null,
  veterinario_id: '77777777-7777-4777-8777-777777777777',
  veterinario_nombre: 'Dra. Vet',
  aliado_id: '44444444-4444-4444-8444-444444444444',
  aliado_nombre: 'Clínica Patitas',
  cita_inicio: '2026-11-20T15:00:00.000Z',
  cita_fin: '2026-11-20T15:30:00.000Z',
  cita_estado: 'FINALIZADA',
  servicio: 'Consulta general',
  creado_en: '2026-11-20T15:05:00.000Z',
  creado_por: null,
  actualizado_en: null,
  cerrada_en: estado === 'CERRADA' ? '2026-11-20T16:00:00.000Z' : null,
  cerrada_por: null,
});

function bd(
  opciones: { esTutor?: boolean; eventos?: Fila[]; registros?: Fila[] },
  usuario = TUTOR,
) {
  return crearBdFalsa((sql) => {
    if (sql.includes('FROM mascota m') && sql.includes('m.tutor_id = $2')) {
      return {
        rows:
          opciones.esTutor === false
            ? []
            : [{ id: MASCOTA_ID, peso_kg: null, fotos: [], creado_en: '2026-01-01T00:00:00Z' }],
      };
    }
    if (sql.includes('FROM v_historia_clinica_encabezado')) {
      return {
        rows: [{ mascota_id: MASCOTA_ID, nombre: 'Luna', especie: 'Perro', peso_kg: null }],
      };
    }
    if (sql.includes('FROM v_consulta_detalle WHERE mascota_id = $1')) {
      return { rows: opciones.registros ?? [] };
    }
    if (sql.includes('FROM v_historial_mascota')) {
      expect(sql).not.toContain("estado = 'FINALIZADA'"); // el tutor ve todos los estados
      return { rows: opciones.eventos ?? [] };
    }
    return undefined;
  }, usuario);
}

const ruta = `/api/mascotas/${MASCOTA_ID}/historial`;

describe('HU-011 · historial de la mascota para su tutor', () => {
  it('muestra cada cita cerrada con su fecha y estado; el registro solo si está cerrado', async () => {
    const { db } = bd({
      eventos: [
        evento(C_FINALIZADA, 'FINALIZADA'),
        evento(C_CERRADA, 'FINALIZADA'),
        evento(C_NO_ASISTIO, 'NO_ASISTIO', { recomendaciones: 'no debería verse' }),
      ],
      registros: [registro(C_FINALIZADA, 'ABIERTA'), registro(C_CERRADA, 'CERRADA')],
    });
    const app = await crearApp([ClinicaModule], db);
    const res = await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200);

    expect(res.body.mascota).toEqual({ id: MASCOTA_ID, nombre: 'Luna', especie: 'Perro' });
    const [abierto, cerrado, noAsistio] = res.body.eventos;
    expect(abierto).toMatchObject({
      estado: 'FINALIZADA',
      fecha: '2026-11-20T15:00:00.000Z',
      registro: null,
      registroEnElaboracion: true,
      recomendaciones: 'Dieta blanda',
    });
    expect(cerrado).toMatchObject({
      registro: { estado: 'CERRADA', motivoConsulta: 'Control' },
      registroEnElaboracion: false,
    });
    expect(noAsistio).toMatchObject({
      estado: 'NO_ASISTIO',
      recomendaciones: null,
      registro: null,
    });
    await app.close();
  });

  it('sin citas cerradas devuelve una lista vacía', async () => {
    const { db } = bd({ eventos: [] });
    const app = await crearApp([ClinicaModule], db);
    const res = await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(200);
    expect(res.body.eventos).toEqual([]);
    await app.close();
  });

  it('una mascota de otro tutor responde 404', async () => {
    const { db, consultas } = bd({ esTutor: false });
    const app = await crearApp([ClinicaModule], db);
    await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(404);
    expect(consultas.some((c) => c.sql.includes('v_historial_mascota'))).toBe(false);
    await app.close();
  });

  it('solo el tutor usa este historial (un aliado recibe 403)', async () => {
    const { db } = bd({}, ALIADO);
    const app = await crearApp([ClinicaModule], db);
    await request(app.getHttpServer()).get(ruta).set('Cookie', COOKIE).expect(403);
    await app.close();
  });
});
