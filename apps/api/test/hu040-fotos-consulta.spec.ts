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
const FOTO_ID = '99999999-9999-4999-8999-999999999999';
const FOTO = {
  url: 'https://archivos.ejemplo.test/radiografia-lateral',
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

describe('HU-040 · fotos de consulta por URL', () => {
  it('guarda y lista la URL de foto en una ruta privada', async () => {
    let fotoGuardada = false;
    const { db, consultas } = crearBdFalsa((sql, valores) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: true }] };
      }
      if (sql.includes('INSERT INTO consulta_media')) {
        expect(valores).toEqual([CONSULTA_ID, VETERINARIO_ID, FOTO.url]);
        fotoGuardada = true;
        return {
          rows: [
            {
              id: FOTO_ID,
              url: FOTO.url,
            },
          ],
        };
      }
      if (sql.includes('FROM consulta_media media')) {
        expect(valores).toEqual([CONSULTA_ID, VETERINARIO_ID]);
        return {
          rows: fotoGuardada
            ? [
                {
                  id: FOTO_ID,
                  url: FOTO.url,
                },
              ]
            : [],
        };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    const guardada = await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/fotos`)
      .set('Cookie', COOKIE)
      .send(FOTO)
      .expect(201);
    expect(guardada.body).toMatchObject({ id: FOTO_ID, ...FOTO });

    const listado = await request(app.getHttpServer())
      .get(`/api/veterinarios/me/consultas/${CONSULTA_ID}/fotos`)
      .set('Cookie', COOKIE)
      .expect(200);
    expect(listado.body).toHaveLength(1);
    expect(listado.body[0]).toMatchObject({ id: FOTO_ID, ...FOTO });
    expect(
      consultas.find((consulta) => consulta.sql.includes('INSERT INTO consulta_media'))?.usuarioTx,
    ).toBe(VETERINARIO.id);
    await app.close();
  });

  it.each([
    ['URL no segura', { url: 'http://archivos.ejemplo.test/foto.jpg' }],
    ['URL inválida', { url: 'no-es-una-url' }],
    ['metadatos adicionales', { ...FOTO, mimeType: 'image/jpeg', tamanoBytes: 100 }],
  ])('rechaza %s con un error claro', async (_caso, cuerpo) => {
    const { db, consultas } = crearBdFalsa(
      (sql) => (sql.includes('FROM veterinario v') ? { rows: [perfilVeterinario] } : undefined),
      VETERINARIO,
    );
    const app = await crearApp([ClinicaModule], db);

    const respuesta = await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/fotos`)
      .set('Cookie', COOKIE)
      .send(cuerpo)
      .expect(400);
    expect(respuesta.body.errores).toBeDefined();
    expect(consultas.some((consulta) => consulta.sql.includes('INSERT INTO consulta_media'))).toBe(
      false,
    );
    await app.close();
  });

  it.each([
    ['ajena', false, 404],
    ['cerrada', true, 409],
  ] as const)('no permite agregar fotos a una consulta %s', async (_caso, propia, estadoHttp) => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: propia }] };
      }
      if (sql.includes('INSERT INTO consulta_media')) return { rows: [], rowCount: 0 };
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .post(`/api/veterinarios/me/consultas/${CONSULTA_ID}/fotos`)
      .set('Cookie', COOKIE)
      .send(FOTO)
      .expect(estadoHttp);
    await app.close();
  });

  it('no muestra las fotos de una consulta de otro veterinario', async () => {
    const { db } = crearBdFalsa((sql) => {
      if (sql.includes('FROM veterinario v')) return { rows: [perfilVeterinario] };
      if (sql.includes('SELECT EXISTS') && sql.includes('FROM consulta')) {
        return { rows: [{ ok: false }] };
      }
    }, VETERINARIO);
    const app = await crearApp([ClinicaModule], db);

    await request(app.getHttpServer())
      .get(`/api/veterinarios/me/consultas/${CONSULTA_ID}/fotos`)
      .set('Cookie', COOKIE)
      .expect(404);
    await app.close();
  });
});
