import type { ConsultaDetalle } from '@veto/shared';
import { CAMPOS_CONSULTA, CAMPOS_PLAN, SIGNOS } from '@/lib/consultas';

/**
 * HU-037 a HU-039 y HU-043: lectura de una consulta (anamnesis, signos clínicos y plan clínico).
 * La usan el espacio de la consulta del veterinario y el historial que ve el tutor. Solo muestra
 * los campos con dato, con las mismas piezas de RegistroClinicoDetalle (detail-facts,
 * booking-reason).
 */
export function ConsultaDetalleVista({
  consulta,
  secciones = ['anamnesis', 'signos', 'plan'],
}: {
  consulta: ConsultaDetalle;
  secciones?: ('anamnesis' | 'signos' | 'plan')[];
}) {
  const signos = consulta.signosClinicos;
  const conSignos = signos ? SIGNOS.filter(({ campo }) => signos[campo] !== null) : [];
  const plan = consulta.planClinico;

  return (
    <>
      {secciones.includes('anamnesis') &&
        CAMPOS_CONSULTA.map(({ campo, etiqueta }) =>
          consulta[campo] ? (
            <div className="booking-reason" key={campo}>
              <strong>{etiqueta}</strong>
              <p>{consulta[campo]}</p>
            </div>
          ) : null,
        )}

      {secciones.includes('signos') &&
        (conSignos.length > 0 && signos ? (
          <dl className="detail-facts">
            {conSignos.map(({ campo, etiqueta, unidad, referencia }) => (
              <div key={campo}>
                <dt>
                  {etiqueta}
                  {referencia ? ' (ref.)' : ''}
                </dt>
                <dd>
                  {signos[campo]}
                  {unidad ? ` ${unidad}` : ''}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="field__hint">Sin signos clínicos registrados.</p>
        ))}

      {secciones.includes('plan') &&
        (plan ? (
          CAMPOS_PLAN.map(({ campo, etiqueta }) =>
            plan[campo] ? (
              <div className="booking-reason" key={campo}>
                <strong>{etiqueta}</strong>
                <p>{plan[campo]}</p>
              </div>
            ) : null,
          )
        ) : (
          <p className="field__hint">Sin plan clínico registrado.</p>
        ))}
    </>
  );
}
