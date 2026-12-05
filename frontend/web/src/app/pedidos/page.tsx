'use client';

/**
 * HU-048-I / HU-050 · Mis pedidos (tutor).
 *
 * API: GET /pedidos → PedidoListado[] (solo los pedidos del tutor autenticado; [] si no hay).
 * Diseño: workspace-page + workspace-card + agenda-list, el mismo patrón de "Mis citas".
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EstadoPedido, PedidoListado } from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { formatoPrecio } from '@/lib/formato';
import { ESTADO_PEDIDO, referenciaPedido, resumenDeItems, totalDeItems } from '@/lib/pedidos';

type Filtro = 'activos' | 'cerrados' | 'todos';
const ACTIVOS: readonly EstadoPedido[] = ['PENDIENTE', 'CONFIRMADO', 'DESPACHADO'];

export default function MisPedidos() {
  const [pedidos, setPedidos] = useState<PedidoListado[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [sinSesion, setSinSesion] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    setSinSesion(false);
    try {
      setPedidos(await api<PedidoListado[]>('/pedidos'));
    } catch (causa) {
      if (causa instanceof ApiError && (causa.status === 401 || causa.status === 403)) {
        setSinSesion(true);
      } else {
        setError(causa instanceof ApiError ? causa.message : 'No pudimos cargar tus pedidos.');
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = pedidos.filter((pedido) =>
    filtro === 'todos'
      ? true
      : filtro === 'activos'
        ? ACTIVOS.includes(pedido.estado)
        : !ACTIVOS.includes(pedido.estado),
  );

  return (
    <div className="workspace-page">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow eyebrow--dark">TUS COMPRAS</p>
          <h1>Mis pedidos</h1>
          <p>Revisa el estado de cada compra, sus productos y su historial.</p>
        </div>
        <Link className="veto-button veto-button--secondary" href="/tienda">
          Ir a la tienda
        </Link>
      </div>
      <section className="workspace-card" aria-labelledby="mis-pedidos-titulo">
        <div className="workspace-card__title-row">
          <h2 id="mis-pedidos-titulo">Historial de compras</h2>
        </div>
        <nav className="search-result-tags" aria-label="Filtrar mis pedidos">
          {(
            [
              ['todos', 'Todos'],
              ['activos', 'En curso'],
              ['cerrados', 'Entregados y cancelados'],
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
          <p aria-live="polite">Cargando tus pedidos…</p>
        ) : sinSesion ? (
          <AlertBox tone="info" title="Inicia sesión como tutor para ver tus pedidos">
            <Link className="text-action" href="/ingresar?returnTo=%2Fpedidos">
              Ingresar
            </Link>
          </AlertBox>
        ) : error ? (
          <AlertBox tone="error" title="No se pudieron cargar tus pedidos">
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
            <h3>{pedidos.length === 0 ? 'Todavía no tienes pedidos' : 'No hay pedidos aquí'}</h3>
            <p>Cuando compres en la tienda, verás aquí el estado de cada pedido.</p>
          </div>
        ) : (
          <ul className="agenda-list">
            {visibles.map((pedido) => (
              <li className="agenda-item agenda-item--tutor" key={pedido.id}>
                <div className="agenda-item__body">
                  <strong>
                    Pedido {referenciaPedido(pedido.id)} ·{' '}
                    {formatoPrecio(totalDeItems(pedido.items))}
                  </strong>
                  <span>{resumenDeItems(pedido.items)}</span>
                  <small>
                    {fechaLarga(pedido.creadoEn)} · {horaEnColombia(pedido.creadoEn)}
                  </small>
                </div>
                <div className="agenda-item__actions">
                  <StatusBadge tone={ESTADO_PEDIDO[pedido.estado].tono}>
                    {ESTADO_PEDIDO[pedido.estado].texto}
                  </StatusBadge>
                  <Link
                    className="veto-button veto-button--secondary"
                    href={`/pedidos/${pedido.id}`}
                  >
                    Ver pedido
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
