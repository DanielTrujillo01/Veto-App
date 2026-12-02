import { CAMPOS_ANAMNESIS, type RegistroClinico } from '@veto/shared';
import { StatusBadge } from '@/components/ui/veto-components';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { ESTADO_REGISTRO } from '@/lib/historia-clinica';

/**
 * HU-017: lectura de un registro clínico (anamnesis de la cita) con su veterinario responsable.
 * Lo usan el detalle de la cita y la historia clínica de la mascota. Solo muestra los campos con
 * dato, respetando los saltos de línea.
 */
export function RegistroClinicoDetalle({ registro }: { registro: RegistroClinico }) {
  const estado = ESTADO_REGISTRO[registro.estado];
  return (
    <>
      <dl className="detail-facts">
        <div>
          <dt>Responsable</dt>
          <dd>{registro.responsable.nombre}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>
            <StatusBadge tone={estado.tono}>{estado.texto}</StatusBadge>
          </dd>
        </div>
        {registro.cerradaEn && (
          <div>
            <dt>Cerrado</dt>
            <dd>
              {fechaLarga(registro.cerradaEn)} · {horaEnColombia(registro.cerradaEn)}
            </dd>
          </div>
        )}
      </dl>
      {CAMPOS_ANAMNESIS.map(({ campo, etiqueta }) =>
        registro[campo] ? (
          <div className="booking-reason" key={campo}>
            <strong>{etiqueta}</strong>
            <p>{registro[campo]}</p>
          </div>
        ) : null,
      )}
    </>
  );
}
