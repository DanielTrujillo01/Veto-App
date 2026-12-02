import { describe, expect, it } from 'vitest';
import { guardarRegistroClinicoSchema, MAX_TEXTO_CLINICO } from '../src';

function errores(datos: unknown) {
  const r = guardarRegistroClinicoSchema.safeParse(datos);
  if (r.success) return undefined;
  const salida: Record<string, string> = {};
  for (const i of r.error.issues) salida[i.path.join('.')] ??= i.message;
  return salida;
}

describe('HU-017 · registro clínico', () => {
  it('acepta el motivo solo; los demás campos quedan sin dato', () => {
    expect(
      guardarRegistroClinicoSchema.parse({ motivoConsulta: ' Vómito \r\n y decaimiento ' }),
    ).toEqual({
      motivoConsulta: 'Vómito \n y decaimiento',
      descripcionPropietario: null,
      estadoMental: null,
      condicionCorporal: null,
      comportamiento: null,
      estadoGeneral: null,
    });
  });

  it('el motivo de consulta es obligatorio', () => {
    expect(errores({})?.motivoConsulta).toBe('El motivo de consulta es obligatorio');
    expect(errores({ motivoConsulta: '   ' })?.motivoConsulta).toBe(
      'El motivo de consulta es obligatorio',
    );
  });

  it('un campo vacío se guarda como "sin dato"', () => {
    expect(
      guardarRegistroClinicoSchema.parse({ motivoConsulta: 'x', estadoMental: '  ' }).estadoMental,
    ).toBeNull();
  });

  it('cada texto admite hasta 2000 caracteres (un emoji cuenta como uno)', () => {
    expect(errores({ motivoConsulta: '🐶'.repeat(MAX_TEXTO_CLINICO) })).toBeUndefined();
    expect(errores({ motivoConsulta: 'x', comportamiento: 'a'.repeat(2001) })?.comportamiento).toBe(
      'El comportamiento admite máximo 2000 caracteres (escribiste 2001)',
    );
  });

  it('el responsable, si llega, debe ser un id válido', () => {
    expect(errores({ motivoConsulta: 'x', veterinarioId: 'otro' })?.veterinarioId).toBe(
      'Elige un veterinario válido',
    );
  });
});
