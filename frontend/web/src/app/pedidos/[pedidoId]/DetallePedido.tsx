'use client';

/**
 * HU-048-I · HU-049 · HU-050 · Detalle de un pedido del tutor.
 *
 * API:
 *   GET   /pedidos/:pedidoId              → EstadoPedidoTutor (ítems, total e historial)
 *   PATCH /pedidos/:pedidoId/cancelacion  → solo PENDIENTE o CONFIRMADO; 409 si ya no se puede
 *
 * Diseño: la misma ficha que el detalle de cita (clinic-profile, clinic-booking-card,
 * detail-columns, detail-panel, status-timeline) con los tokens de la marca.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EstadoPedidoTutor } from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { formatoPrecio } from '@/lib/formato';
import { ESTADO_PEDIDO, ESTADOS_CANCELABLES, referenciaPedido } from '@/lib/pedidos';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'no-existe' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'listo'; pedido: EstadoPedidoTutor };

export function DetallePedido({
  pedidoId,
  recienCreado = false,
}: {
  pedidoId: string;
  recienCreado?: boolean;
}) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [confirmando, setConfirmando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [errorAccion, setErrorAccion] = useState('');
  const [aviso, setAviso] = useState(
    recienCreado
      ? 'Recibimos tu pedido. La tienda lo confirmará y aquí verás cada cambio de estado.'
      : '',
  );
  const tituloAviso =
    recienCreado && aviso.startsWith('Recibimos') ? '¡Pedido creado!' : 'Cambio guardado';

  const cargar = useCallback(async () => {
    try {
      setEstado({ tipo: 'listo', pedido: await api<EstadoPedidoTutor>(`/pedidos/${pedidoId}`) });
    } catch (causa) {
      if (causa instanceof ApiError && causa.status === 401)
        return setEstado({ tipo: 'sin-sesion' });
      if (causa instanceof ApiError && [400, 403, 404].includes(causa.status)) {
        return setEstado({ tipo: 'no-existe' });
      }
      setEstado({ tipo: 'error' });
    }
  }, [pedidoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function cancelar() {
    setCancelando(true);
    setErrorAccion('');
    try {
      await api(`/pedidos/${pedidoId}/cancelacion`, { method: 'PATCH' });
      setConfirmando(false);
      setAviso('Tu pedido quedó cancelado y la tienda ya fue notificada.');
      await cargar();
    } catch (causa) {
      setErrorAccion(
        causa instanceof ApiError
          ? causa.message
          : 'No pudimos cancelar el pedido. Intenta de nuevo.',
      );
      if (causa instanceof ApiError && causa.status === 409) await cargar();
    } finally {
      setCancelando(false);
    }
  }

  if (estado.tipo === 'cargando') {
    return (
      <div className="clinic-profile" aria-busy="true" aria-label="Cargando pedido">
        <span className="skeleton service-card-skeleton" />
        <span className="skeleton service-card-skeleton" />
      </div>
    );
  }
  if (estado.tipo === 'sin-sesion') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="info" title="Inicia sesión para ver tu pedido">
          <Link
            className="text-action"
            href={`/ingresar?returnTo=${encodeURIComponent(`/pedidos/${pedidoId}`)}`}
          >
            Ingresar
          </Link>
        </AlertBox>
      </div>
    );
  }
  if (estado.tipo === 'no-existe') {
    return (
      <div className="clinic-profile">
        <div className="empty-state catalog-empty">
          <h1>No encontramos este pedido</h1>
          <p>No existe o no pertenece a tu cuenta.</p>
          <Link className="veto-button veto-button--primary" href="/pedidos">
            Ir a mis pedidos
          </Link>
        </div>
      </div>
    );
  }
  if (estado.tipo === 'error') {
    return (
      <div className="clinic-profile">
        <AlertBox tone="error" title="No pudimos cargar el pedido">
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      </div>
    );
  }

  const { pedido } = estado;
  const estadoPedido = ESTADO_PEDIDO[pedido.estado];
  const cancelable = ESTADOS_CANCELABLES.includes(pedido.estado);
  const unidades = pedido.items.reduce((suma, item) => suma + item.cantidad, 0);

  return (
    <div className="clinic-profile">
      <Link className="text-action" href="/pedidos">
        ← Mis pedidos
      </Link>
      {aviso && (
        <AlertBox tone="success" title={tituloAviso}>
          {aviso}
        </AlertBox>
      )}

      <div className="clinic-profile__hero">
        <div className="clinic-profile__copy">
          <StatusBadge tone={estadoPedido.tono}>{estadoPedido.texto}</StatusBadge>
          <h1>Pedido {referenciaPedido(pedido.id)}</h1>
          <p>
            Realizado el {fechaLarga(pedido.creadoEn)} a las {horaEnColombia(pedido.creadoEn)}
          </p>
        </div>
        <aside aria-label="Resumen" className="clinic-booking-card">
          <span className="eyebrow eyebrow--dark">TOTAL</span>
          <strong>{formatoPrecio(pedido.total)}</strong>
          <p>
            {unidades} {unidades === 1 ? 'unidad' : 'unidades'} · {pedido.items.length}{' '}
            {pedido.items.length === 1 ? 'producto' : 'productos'}
          </p>
          <small>El precio es el que pagaste al comprar.</small>
        </aside>
      </div>

      <div className="detail-columns">
        <div className="detail-side">
          <section aria-labelledby="pedido-productos" className="detail-panel">
            <h2 id="pedido-productos">Productos</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Producto</th>
                  <th scope="col">Precio</th>
                  <th scope="col">Cantidad</th>
                  <th scope="col">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {pedido.items.map((item) => (
                  <tr key={item.productoId}>
                    <td>
                      <Link className="text-action" href={`/tienda/productos/${item.productoId}`}>
                        {item.producto}
                      </Link>
                    </td>
                    <td>{formatoPrecio(item.precioUnitario)}</td>
                    <td>{item.cantidad}</td>
                    <td>{formatoPrecio(item.precioUnitario * item.cantidad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {pedido.estado !== 'CANCELADO' && (
            <section aria-labelledby="pedido-cancelar" className="detail-panel">
              <h2 id="pedido-cancelar">Cancelar el pedido</h2>
              {cancelable ? (
                confirmando ? (
                  <>
                    <p className="product-description">
                      ¿Seguro que quieres cancelar este pedido? Los productos vuelven al inventario
                      de la tienda y no podrás deshacerlo.
                    </p>
                    <div className="entity-actions">
                      <VetoButton
                        loading={cancelando}
                        onClick={() => void cancelar()}
                        variant="danger"
                      >
                        Sí, cancelar pedido
                      </VetoButton>
                      <VetoButton
                        disabled={cancelando}
                        onClick={() => setConfirmando(false)}
                        variant="secondary"
                      >
                        Volver
                      </VetoButton>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="product-description">
                      Puedes cancelarlo mientras la tienda no lo haya despachado.
                    </p>
                    <VetoButton onClick={() => setConfirmando(true)} variant="secondary">
                      Cancelar pedido
                    </VetoButton>
                  </>
                )
              ) : (
                <p className="product-description">
                  Este pedido ya fue {pedido.estado === 'ENTREGADO' ? 'entregado' : 'despachado'} y
                  no se puede cancelar.
                </p>
              )}
              {errorAccion && (
                <AlertBox tone="error" title="No se pudo cancelar">
                  {errorAccion}
                </AlertBox>
              )}
            </section>
          )}
        </div>
        <div className="detail-side">
          <section aria-labelledby="pedido-historial" className="detail-panel">
            <h2 id="pedido-historial">Seguimiento</h2>
            {pedido.historial.length === 0 ? (
              <p className="product-description">Aún no hay cambios de estado.</p>
            ) : (
              <ol className="status-timeline">
                {pedido.historial.map((cambio) => (
                  <li key={cambio.cambiadoEn + cambio.estadoNuevo}>
                    <StatusBadge tone={ESTADO_PEDIDO[cambio.estadoNuevo].tono}>
                      {ESTADO_PEDIDO[cambio.estadoNuevo].texto}
                    </StatusBadge>
                    <span>
                      {fechaLarga(cambio.cambiadoEn)} · {horaEnColombia(cambio.cambiadoEn)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
