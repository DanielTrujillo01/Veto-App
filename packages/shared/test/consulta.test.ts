import { describe, expect, it } from 'vitest';
import { listarConsultasSchema, registrarAnamnesisSchema } from '../src';

describe('listarConsultasSchema (HU-014)', () => {
  it('sin parámetros usa la página 1 y 20 por página', () => {
    expect(listarConsultasSchema.parse({})).toEqual({ pagina: 1, limite: 20 });
  });

  it('convierte los números que llegan como texto en la URL', () => {
    expect(listarConsultasSchema.parse({ estado: 'ABIERTA', pagina: '2', limite: '50' })).toEqual({
      estado: 'ABIERTA',
      pagina: 2,
      limite: 50,
    });
  });

  it.each([
    ['estado inexistente', { estado: 'PENDIENTE' }],
    ['página 0', { pagina: '0' }],
    ['página negativa', { pagina: '-1' }],
    ['página decimal', { pagina: '1.5' }],
    ['límite 0', { limite: '0' }],
    ['límite sobre el máximo', { limite: '101' }],
    ['límite no numérico', { limite: 'muchos' }],
    ['estado repetido', { estado: ['ABIERTA', 'CERRADA'] }],
  ])('rechaza %s', (_nombre, entrada) => {
    expect(listarConsultasSchema.safeParse(entrada).success).toBe(false);
  });

  it('ignora parámetros que no conoce (no permite elegir a otro veterinario)', () => {
    const r = listarConsultasSchema.parse({ veterinarioId: 'otro' });
    expect(r).not.toHaveProperty('veterinarioId');
  });
});

describe('registrarAnamnesisSchema · decimales (HU-038)', () => {
  it('acepta valores clínicos con uno o dos decimales aunque el producto por 100 no sea exacto', () => {
    // 38.7 * 100 === 3870.0000000000005 en coma flotante: antes se rechazaba por error.
    const temperaturas = [35.2, 36.7, 37.3, 38.2, 38.7, 39.8, 40.3, 40.8, 38.55];
    for (const temperaturaC of temperaturas) {
      expect(registrarAnamnesisSchema.safeParse({ temperaturaC }).success).toBe(true);
    }
    for (const pesoKg of [1.1, 0.14, 0.29, 12.5, 9999.99]) {
      expect(registrarAnamnesisSchema.safeParse({ pesoKg }).success).toBe(true);
    }
    expect(
      registrarAnamnesisSchema.safeParse({ glucemiaMgDl: 95.25, llenadoCapilarSeg: 1.1 }).success,
    ).toBe(true);
  });

  it('acepta todo valor con dos decimales del rango de temperatura', () => {
    for (let centesimas = 0; centesimas <= 9_999; centesimas++) {
      const temperaturaC = centesimas / 100;
      expect(registrarAnamnesisSchema.safeParse({ temperaturaC }).success).toBe(true);
    }
  });

  it('sigue rechazando más de dos decimales, negativos y valores fuera de rango', () => {
    for (const temperaturaC of [38.456, 38.501, 37.123, 36.999, -0.01, 100]) {
      expect(registrarAnamnesisSchema.safeParse({ temperaturaC }).success).toBe(false);
    }
    expect(registrarAnamnesisSchema.safeParse({ pesoKg: 5.123 }).success).toBe(false);
    expect(registrarAnamnesisSchema.safeParse({ pesoKg: 10_000 }).success).toBe(false);
  });
});
