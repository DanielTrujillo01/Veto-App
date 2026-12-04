'use client';

/**
 * HU-014 / HU-042 · "Mis consultas" en el panel del veterinario.
 *
 * API: GET /veterinarios/me/consultas?estado=&pagina=&limite= → PaginaConsultas
 * Cada fila lleva al espacio de la consulta (/consultas/:id).
 * Diseño: workspace-card ally-card, search-result-tags, entity-row y Paginacion. Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CONSULTAS_POR_PAGINA, type EstadoConsulta, type PaginaConsultas } from '@veto/shared';
import { Paginacion } from '@/components/Paginacion';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ESTADO_CONSULTA } from '@/lib/consultas';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';

export function ConsultasVeterinario() {
  const [filtro, setFiltro] = useState<EstadoConsulta | ''>('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<PaginaConsultas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const query = new URLSearchParams({
        pagina: String(pagina),
        limite: String(CONSULTAS_POR_PAGINA),
      });
      if (filtro) query.set('estado', filtro);
      setDatos(await api<PaginaConsultas>(`/veterinarios/me/consultas?${query.toString()}`));
    } catch (causa) {
      setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar tus consultas.');
    } finally {
      setCargando(false);
    }
  }, [filtro, pagina]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.limite)) : 1;

  return (
    <section aria-labelledby="consultas-titulo" className="workspace-card ally-card">
      <div className="ally-card__head">
        <h2 id="consultas-titulo">Mis consultas</h2>
      </div>
      <nav aria-label="Filtrar consultas" className="search-result-tags">
        {(
          [
            ['', 'Todas'],
            ['ABIERTA', 'Abiertas'],
            ['CERRADA', 'Cerradas'],
          ] as const
        ).map(([valor, texto]) => (
          <button
            aria-pressed={filtro === valor}
            className={filtro === valor ? 'is-active' : ''}
            key={texto}
            onClick={() => {
              setFiltro(valor);
              setPagina(1);
            }}
            type="button"
          >
            {texto}
          </button>
        ))}
      </nav>
      {cargando ? (
        <div className="workspace-loading">
          <span className="skeleton pet-skeleton-line" />
          <span className="skeleton pet-skeleton-line" />
        </div>
      ) : error ? (
        <AlertBox tone="error" title="No se pudieron cargar tus consultas">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : !datos || datos.items.length === 0 ? (
        <div className="empty-state empty-state--compact">
          <span className="empty-state__illustration" aria-hidden="true">
            ♡
          </span>
          <h3>{filtro ? 'No hay consultas con ese estado' : 'Aún no has registrado consultas'}</h3>
          <p>Abre una consulta desde el detalle de una cita que atiendas.</p>
        </div>
      ) : (
        <>
          <div className="entity-list">
            {datos.items.map((consulta) => (
              <article className="entity-row" key={consulta.id}>
                <div>
                  <h3>
                    {consulta.mascota.nombre}{' '}
                    <span className="entity-subtle">
                      · {consulta.mascota.especie} · {consulta.servicio}
                    </span>
                  </h3>
                  <p>{consulta.motivoConsulta}</p>
                  <small>
                    {fechaLarga(consulta.fecha)} · {horaEnColombia(consulta.fecha)}
                  </small>
                </div>
                <StatusBadge tone={ESTADO_CONSULTA[consulta.estado].tono}>
                  {ESTADO_CONSULTA[consulta.estado].texto}
                </StatusBadge>
                <div className="entity-actions">
                  <Link className="text-action" href={`/consultas/${consulta.id}`}>
                    {consulta.estado === 'ABIERTA' ? 'Continuar' : 'Ver'}
                  </Link>
                </div>
              </article>
            ))}
          </div>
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
