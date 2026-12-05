'use client';

/**
 * HU-037 · Abrir la consulta de una cita desde su detalle (solo el veterinario asignado).
 *
 * API:
 *   GET  /veterinarios/me/consultas?pagina=&limite=100 → busca la consulta de esta cita
 *        (403 si la cuenta no tiene perfil de veterinario: entonces no se muestra nada)
 *   POST /veterinarios/me/consultas { citaId, motivoConsulta, …anamnesis } → ConsultaDetalle
 *
 * Con la consulta creada lleva al espacio /consultas/:id (signos, plan, fotos, controles y cierre).
 * Diseño: detail-panel + booking-form, igual que "Cerrar la cita".
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  crearConsultaSchema,
  type CitaDetalle,
  type ConsultaDetalle,
  type ConsultaResumen,
  type PaginaConsultas,
} from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { CAMPOS_CONSULTA, ESTADO_CONSULTA } from '@/lib/consultas';
import { erroresPorCampo } from '@/lib/errores';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'oculto' }
  | { tipo: 'error' }
  | { tipo: 'listo'; consulta: ConsultaResumen | null };

async function buscarConsultaDeCita(citaId: string): Promise<ConsultaResumen | null> {
  for (let pagina = 1; pagina <= 20; pagina += 1) {
    const resultado = await api<PaginaConsultas>(
      `/veterinarios/me/consultas?pagina=${pagina}&limite=100`,
    );
    const encontrada = resultado.items.find((consulta) => consulta.citaId === citaId);
    if (encontrada) return encontrada;
    if (pagina * resultado.limite >= resultado.total) return null;
  }
  return null;
}

export function ConsultaDeCita({ cita }: { cita: CitaDetalle }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [abierto, setAbierto] = useState(false);
  const [campos, setCampos] = useState<Record<string, string>>({
    motivoConsulta: cita.motivo ?? '',
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setEstado({ tipo: 'listo', consulta: await buscarConsultaDeCita(cita.id) });
    } catch (causa) {
      setEstado(
        causa instanceof ApiError && [401, 403].includes(causa.status)
          ? { tipo: 'oculto' }
          : { tipo: 'error' },
      );
    }
  }, [cita.id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function crear(evento: FormEvent) {
    evento.preventDefault();
    const cuerpo = {
      citaId: cita.id,
      ...Object.fromEntries(
        CAMPOS_CONSULTA.map(({ campo }) => {
          const valor = (campos[campo] ?? '').trim();
          return [campo, campo === 'motivoConsulta' ? valor : valor || null];
        }),
      ),
    };
    const validado = crearConsultaSchema.safeParse(cuerpo);
    if (!validado.success) return setErrores(erroresPorCampo(validado.error));
    setGuardando(true);
    setErrores({});
    try {
      const consulta = await api<ConsultaDetalle>('/veterinarios/me/consultas', {
        method: 'POST',
        body: JSON.stringify(validado.data),
      });
      router.push(`/consultas/${consulta.id}`);
    } catch (causa) {
      setErrores({
        ...(causa instanceof ApiError ? causa.fieldErrors : {}),
        general: causa instanceof ApiError ? causa.message : 'No pudimos abrir la consulta.',
      });
      setGuardando(false);
    }
  }

  if (estado.tipo === 'cargando' || estado.tipo === 'oculto') return null;
  if (estado.tipo === 'error') {
    return (
      <section aria-labelledby="cita-consulta" className="detail-panel">
        <h2 id="cita-consulta">Registro de consulta</h2>
        <AlertBox tone="error" title="No pudimos consultar el registro">
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      </section>
    );
  }

  const { consulta } = estado;
  const puedeAbrir = cita.estado === 'AGENDADA' || cita.estado === 'FINALIZADA';

  return (
    <section aria-labelledby="cita-consulta" className="detail-panel">
      <div className="detail-panel__head">
        <h2 id="cita-consulta">Registro de consulta</h2>
        {consulta && (
          <StatusBadge tone={ESTADO_CONSULTA[consulta.estado].tono}>
            {ESTADO_CONSULTA[consulta.estado].texto}
          </StatusBadge>
        )}
      </div>
      {consulta ? (
        <>
          <p className="product-description">
            Motivo: {consulta.motivoConsulta}. Registra signos clínicos, plan, fotos y controles de
            seguimiento.
          </p>
          <Link className="veto-button veto-button--primary" href={`/consultas/${consulta.id}`}>
            {consulta.estado === 'ABIERTA' ? 'Continuar la consulta' : 'Ver la consulta'}
          </Link>
        </>
      ) : !puedeAbrir ? (
        <p className="product-description">
          Solo se registra la consulta de citas agendadas o finalizadas.
        </p>
      ) : !abierto ? (
        <>
          <p className="product-description">
            Abre la consulta con la anamnesis para registrar luego los signos clínicos, el
            diagnóstico, el tratamiento y los controles.
          </p>
          <VetoButton onClick={() => setAbierto(true)}>Abrir consulta</VetoButton>
        </>
      ) : (
        <form className="booking-form" noValidate onSubmit={crear}>
          {CAMPOS_CONSULTA.map(({ campo, etiqueta }) => {
            const obligatorio = campo === 'motivoConsulta';
            const largo = campo === 'descripcionPropietario';
            return (
              <label className="field" key={campo}>
                <span>
                  {etiqueta} {obligatorio ? '*' : '(opcional)'}
                </span>
                <textarea
                  className={`control textarea${errores[campo] ? ' control--error' : ''}`}
                  maxLength={obligatorio ? 500 : largo ? 2000 : 500}
                  onChange={(e) => setCampos({ ...campos, [campo]: e.target.value })}
                  rows={largo ? 3 : 2}
                  value={campos[campo] ?? ''}
                />
                {errores[campo] && <small className="field-error">{errores[campo]}</small>}
              </label>
            );
          })}
          {errores.general && (
            <AlertBox tone="error" title="No se pudo abrir la consulta">
              {errores.general}
            </AlertBox>
          )}
          <div className="form-actions">
            <VetoButton onClick={() => setAbierto(false)} variant="secondary">
              Cancelar
            </VetoButton>
            <VetoButton loading={guardando} type="submit">
              Abrir consulta
            </VetoButton>
          </div>
        </form>
      )}
    </section>
  );
}
