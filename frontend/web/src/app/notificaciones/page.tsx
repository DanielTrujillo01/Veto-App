'use client';

/**
 * HU-052 · Bandeja de notificaciones internas (tutor, aliado y veterinario).
 *
 * API: GET /notificaciones → { notificaciones: Notificacion[] } (propias, más reciente primero).
 * También muestra los recordatorios de cita (HU-053) y los avisos de pedidos (HU-048).
 *
 * Diseño: workspace-page + workspace-card + agenda-list. Las nuevas desde la última visita usan
 * `agenda-item.is-due` (borde durazno), el mismo realce de la agenda. Sin CSS nuevo.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { diaEnColombia, fechaLarga, horaEnColombia } from '@/lib/fechas';
import {
  leerUltimaVista,
  marcarVistas,
  mensajeLegible,
  presentar,
  type Notificacion,
} from '@/lib/notificaciones';
import type { UsuarioSesion } from '@/lib/session';

type Filtro = 'todas' | 'citas' | 'pedidos';

function etiquetaDia(instante: string): string {
  const hoy = diaEnColombia(new Date());
  const ayer = diaEnColombia(new Date(Date.now() - 86_400_000));
  const dia = diaEnColombia(instante);
  if (dia === hoy) return 'Hoy';
  if (dia === ayer) return 'Ayer';
  return fechaLarga(instante);
}

export default function Notificaciones() {
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [rol, setRol] = useState('');
  const [ultimaVista, setUltimaVista] = useState(0);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      const [{ usuario }, { notificaciones: lista }] = await Promise.all([
        api<{ usuario: UsuarioSesion }>('/identidad/me'),
        api<{ notificaciones: Notificacion[] }>('/notificaciones'),
      ]);
      setRol(usuario.rol);
      setNotificaciones(lista);
      setUltimaVista(leerUltimaVista());
      marcarVistas();
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401) setSinSesion(true);
      else
        setError(
          causa instanceof ApiError ? causa.message : 'No pudimos cargar tus notificaciones.',
        );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = notificaciones.filter((n) =>
    filtro === 'todas'
      ? true
      : filtro === 'citas'
        ? n.tipo.startsWith('CITA_')
        : n.tipo.startsWith('PEDIDO_'),
  );
  const nuevas = notificaciones.filter((n) => Date.parse(n.creadaEn) > ultimaVista).length;

  const grupos = visibles.reduce<[string, Notificacion[]][]>((acumulado, notificacion) => {
    const dia = etiquetaDia(notificacion.creadaEn);
    const grupo = acumulado.find(([nombre]) => nombre === dia);
    if (grupo) grupo[1].push(notificacion);
    else acumulado.push([dia, [notificacion]]);
    return acumulado;
  }, []);

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow eyebrow--dark">SIEMPRE AL TANTO</p>
          <h1>Notificaciones</h1>
          <p>Avisos de tus citas, recordatorios y cambios en tus pedidos.</p>
        </div>
        <VetoButton loading={cargando} onClick={() => void cargar()} variant="secondary">
          Actualizar
        </VetoButton>
      </div>
      <section className="workspace-card" aria-labelledby="notificaciones-titulo">
        <div className="workspace-card__title-row">
          <h2 id="notificaciones-titulo">
            Tu bandeja{' '}
            {nuevas > 0 && !cargando && (
              <StatusBadge tone="warning">
                {nuevas} {nuevas === 1 ? 'nueva' : 'nuevas'}
              </StatusBadge>
            )}
          </h2>
        </div>
        <nav className="search-result-tags" aria-label="Filtrar notificaciones">
          {(
            [
              ['todas', 'Todas'],
              ['citas', 'Citas'],
              ['pedidos', 'Pedidos'],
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
          <p aria-live="polite">Cargando tus notificaciones…</p>
        ) : sinSesion ? (
          <AlertBox tone="info" title="Inicia sesión para ver tus notificaciones">
            <Link className="text-action" href="/ingresar?returnTo=%2Fnotificaciones">
              Ingresar
            </Link>
          </AlertBox>
        ) : error ? (
          <AlertBox tone="error" title="No se pudieron cargar tus notificaciones">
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
            <h3>No tienes notificaciones{filtro === 'todas' ? '' : ` de ${filtro}`}</h3>
            <p>Te avisaremos aquí cuando haya novedades en tus citas o pedidos.</p>
          </div>
        ) : (
          grupos.map(([dia, lista]) => (
            <section aria-label={dia} key={dia}>
              <p className="eyebrow eyebrow--dark">{dia.toUpperCase()}</p>
              <ul className="agenda-list">
                {lista.map((notificacion) => {
                  const vista = presentar(notificacion, rol);
                  const esNueva = Date.parse(notificacion.creadaEn) > ultimaVista;
                  return (
                    <li
                      className={`agenda-item agenda-item--tutor${esNueva ? ' is-due' : ''}`}
                      key={notificacion.id}
                    >
                      <div className="agenda-item__body">
                        <strong>
                          <span aria-hidden="true">{vista.icono} </span>
                          {vista.titulo}
                          {esNueva && <span className="sr-only"> (nueva)</span>}
                        </strong>
                        <span>{mensajeLegible(notificacion.mensaje)}</span>
                        <small>{horaEnColombia(notificacion.creadaEn)}</small>
                      </div>
                      <div className="agenda-item__actions">
                        {esNueva && <StatusBadge tone="warning">Nueva</StatusBadge>}
                        {vista.href && (
                          <Link className="veto-button veto-button--secondary" href={vista.href}>
                            Ver
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </section>
    </div>
  );
}
