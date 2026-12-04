'use client';

/**
 * HU-043 · Registros de consulta de la mascota para su tutor.
 *
 * API:
 *   GET /mascotas/:mascotaId/consultas?pagina=&limite=   → PaginaConsultas (más reciente primero)
 *   GET /mascotas/:mascotaId/consultas/:consultaId       → ConsultaDetalle
 * Solo el tutor de la mascota; la API filtra lo que puede ver.
 *
 * Diseño: detail-panel + agenda-list del historial y ConsultaDetalleVista para el detalle.
 */

import { useCallback, useEffect, useState } from 'react';
import type { ConsultaDetalle, PaginaConsultas } from '@veto/shared';
import { ConsultaDetalleVista } from '@/components/ConsultaDetalleVista';
import { Paginacion } from '@/components/Paginacion';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ESTADO_CONSULTA } from '@/lib/consultas';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';

const POR_PAGINA = 10;

export function ConsultasMascota({ mascotaId, nombre }: { mascotaId: string; nombre: string }) {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<PaginaConsultas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [abierta, setAbierta] = useState<ConsultaDetalle | null>(null);
  const [abriendo, setAbriendo] = useState('');
  const [errorDetalle, setErrorDetalle] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setDatos(
        await api<PaginaConsultas>(
          `/mascotas/${mascotaId}/consultas?pagina=${pagina}&limite=${POR_PAGINA}`,
        ),
      );
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar las consultas.');
    } finally {
      setCargando(false);
    }
  }, [mascotaId, pagina]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function alternar(consultaId: string) {
    if (abierta?.id === consultaId) return setAbierta(null);
    setAbriendo(consultaId);
    setErrorDetalle('');
    try {
      setAbierta(await api<ConsultaDetalle>(`/mascotas/${mascotaId}/consultas/${consultaId}`));
    } catch (causa) {
      setErrorDetalle(
        causa instanceof ApiError ? causa.message : 'No pudimos abrir el registro de consulta.',
      );
    } finally {
      setAbriendo('');
    }
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.limite)) : 1;

  return (
    <section aria-labelledby="historial-consultas" className="detail-panel">
      <h2 id="historial-consultas">Registros de consulta</h2>
      <p className="field__hint">
        Lo que el veterinario registró en cada consulta: motivo, signos clínicos, diagnóstico y
        tratamiento.
      </p>
      {cargando ? (
        <div className="workspace-loading" aria-live="polite">
          <span className="skeleton pet-skeleton-line" />
          <span className="skeleton pet-skeleton-line" />
        </div>
      ) : error ? (
        <AlertBox tone="error" title="No se pudieron cargar las consultas">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : !datos || datos.items.length === 0 ? (
        <div className="empty-state empty-state--compact">
          <h3>{nombre} todavía no tiene registros de consulta</h3>
          <p>Cuando un veterinario registre una consulta, la verás aquí en orden cronológico.</p>
        </div>
      ) : (
        <>
          {errorDetalle && (
            <AlertBox tone="error" title="No se pudo abrir">
              {errorDetalle}
            </AlertBox>
          )}
          <ul className="historial-consultas">
            {datos.items.map((consulta) => {
              const estado = ESTADO_CONSULTA[consulta.estado];
              const expandida = abierta?.id === consulta.id;
              return (
                <li key={consulta.id}>
                  <article className="detail-panel" aria-labelledby={`consulta-${consulta.id}`}>
                    <div className="detail-panel__head">
                      <div>
                        <p className="eyebrow eyebrow--dark">
                          {fechaLarga(consulta.fecha)} · {horaEnColombia(consulta.fecha)}
                        </p>
                        <h3 id={`consulta-${consulta.id}`}>{consulta.servicio}</h3>
                        <small className="field__hint">{consulta.motivoConsulta}</small>
                      </div>
                      <StatusBadge tone={estado.tono}>
                        {consulta.estado === 'CERRADA' ? 'Registro cerrado' : 'En elaboración'}
                      </StatusBadge>
                    </div>
                    {expandida && abierta && <ConsultaDetalleVista consulta={abierta} />}
                    <button
                      aria-expanded={expandida}
                      className="text-action"
                      disabled={abriendo === consulta.id}
                      onClick={() => void alternar(consulta.id)}
                      type="button"
                    >
                      {abriendo === consulta.id
                        ? 'Abriendo…'
                        : expandida
                          ? 'Ocultar detalle'
                          : 'Ver detalle'}
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
          <Paginacion
            etiqueta="consultas"
            onCambiar={setPagina}
            pagina={pagina}
            totalPaginas={totalPaginas}
          />
        </>
      )}
    </section>
  );
}
