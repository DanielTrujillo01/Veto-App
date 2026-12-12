'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { CitaDetalle } from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { ESTADO_CITA } from '@/lib/citas';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';

type Filtro = 'proximas' | 'pasadas' | 'todas';

export default function MisCitas() {
  const [citas, setCitas] = useState<CitaDetalle[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('proximas');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      setCitas(await api<CitaDetalle[]>('/citas/mis-citas'));
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar tus citas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const ahora = Date.now();
  // Próximas: solo las que siguen vigentes. Una cita cancelada, finalizada o marcada como no
  // asistió pasa a "Pasadas" aunque su fecha sea futura.
  const vigente = (cita: CitaDetalle) =>
    Date.parse(cita.inicio) > ahora && ['AGENDADA', 'PENDIENTE'].includes(cita.estado);
  const visibles = citas
    .filter((cita) =>
      filtro === 'todas' ? true : filtro === 'proximas' ? vigente(cita) : !vigente(cita),
    )
    .sort((a, b) =>
      filtro === 'proximas'
        ? Date.parse(a.inicio) - Date.parse(b.inicio)
        : Date.parse(b.inicio) - Date.parse(a.inicio),
    );

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow eyebrow--dark">CUIDADO A CADA PASO</p>
          <h1>Mis citas</h1>
          <p>Consulta las próximas atenciones y el recorrido de tus mascotas.</p>
        </div>
        <Link className="veto-button veto-button--secondary" href="/servicios">
          Buscar servicios
        </Link>
        <Link className="veto-button veto-button--secondary" href="/mis-resenas">
          Mis reseñas
        </Link>
        <Link className="veto-button veto-button--secondary" href="/resenas">
          Explorar reseñas
        </Link>
      </div>
      <section className="workspace-card" aria-labelledby="mis-citas-titulo">
        <div className="workspace-card__title-row">
          <h2 id="mis-citas-titulo">Tu agenda</h2>
        </div>
        <nav className="search-result-tags" aria-label="Filtrar mis citas">
          {(
            [
              ['proximas', 'Próximas'],
              ['pasadas', 'Pasadas'],
              ['todas', 'Todas'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              aria-pressed={filtro === valor}
              className={filtro === valor ? 'is-active' : ''}
              key={valor}
              onClick={() => setFiltro(valor)}
              type="button"
            >
              {texto}
            </button>
          ))}
        </nav>
        {cargando ? (
          <p aria-live="polite">Cargando tus citas…</p>
        ) : sinSesion ? (
          <AlertBox tone="info" title="Inicia sesión para ver tus citas">
            <Link className="text-action" href="/ingresar?returnTo=%2Fcitas">
              Ingresar
            </Link>
          </AlertBox>
        ) : error ? (
          <AlertBox tone="error" title="No se pudieron cargar tus citas">
            {error}{' '}
            <VetoButton onClick={() => void cargar()} variant="secondary">
              Reintentar
            </VetoButton>
          </AlertBox>
        ) : visibles.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <span className="empty-state__illustration" aria-hidden="true">
              ♡
            </span>
            <h3>No tienes citas {filtro === 'todas' ? 'registradas' : filtro}</h3>
            <p>Aquí encontrarás la información de tus reservas.</p>
          </div>
        ) : (
          <ul className="agenda-list">
            {visibles.map((cita) => (
              <li className="agenda-item agenda-item--tutor" key={cita.id}>
                <div className="agenda-item__body">
                  <strong>{cita.servicio.nombre}</strong>
                  <span>
                    {cita.mascota.nombre} · {cita.aliado.nombre}
                  </span>
                  <small>
                    {fechaLarga(cita.inicio)} · {horaEnColombia(cita.inicio)}
                  </small>
                </div>
                <div className="agenda-item__actions">
                  <StatusBadge tone={ESTADO_CITA[cita.estado].tono}>
                    {ESTADO_CITA[cita.estado].texto}
                  </StatusBadge>
                  <Link className="veto-button veto-button--secondary" href={`/citas/${cita.id}`}>
                    Ver cita
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
