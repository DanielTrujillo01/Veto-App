'use client';

/**
 * HU-047 · HU-048-II · HU-050 · Sección "Pedidos" del panel de la tienda.
 *
 * API:
 *   GET   /aliados/:aliadoId/pedidos              → PedidoListado[] (más reciente primero)
 *   GET   /aliados/:aliadoId/pedidos/:pedidoId    → PedidoDetalle (ítems y total)
 *   PATCH /aliados/:aliadoId/pedidos/:pedidoId/estado { estado }
 *         PENDIENTE → CONFIRMADO → DESPACHADO → ENTREGADO. La tienda no cancela (lo hace el tutor).
 *
 * Diseño: workspace-card, list-toolbar, entity-row, workspace-modal, data-table y StatusBadge,
 * como la sección de productos. Sin CSS nuevo.
 */

import { useCallback, useEffect, useState } from 'react';
import type { EstadoPedido, PedidoDetalle, PedidoListado } from '@veto/shared';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';
import { fechaLarga, horaEnColombia } from '@/lib/fechas';
import { formatoPrecio } from '@/lib/formato';
import {
  ESTADO_PEDIDO,
  SIGUIENTE_ESTADO_TIENDA,
  referenciaPedido,
  resumenDeItems,
  totalDeItems,
} from '@/lib/pedidos';

type Filtro = EstadoPedido | 'TODOS';

export function PedidosTienda({ aliadoId }: { aliadoId: string }) {
  const [pedidos, setPedidos] = useState<PedidoListado[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('TODOS');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [aviso, setAviso] = useState<{ tono: 'success' | 'error'; texto: string } | null>(null);
  const [cambiando, setCambiando] = useState('');
  const [detalle, setDetalle] = useState<PedidoDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      setPedidos(await api<PedidoListado[]>(`/aliados/${aliadoId}/pedidos`));
    } catch (causa) {
      setErrorCarga(
        causa instanceof ApiError ? causa.message : 'No pudimos cargar los pedidos de tu tienda.',
      );
    } finally {
      setCargando(false);
    }
  }, [aliadoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function avanzar(pedido: PedidoListado) {
    const siguiente = SIGUIENTE_ESTADO_TIENDA[pedido.estado];
    if (!siguiente) return;
    setCambiando(pedido.id);
    setAviso(null);
    try {
      await api(`/aliados/${aliadoId}/pedidos/${pedido.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: siguiente.estado }),
      });
      setAviso({
        tono: 'success',
        texto: `El pedido ${referenciaPedido(pedido.id)} quedó ${ESTADO_PEDIDO[siguiente.estado].texto.toLowerCase()}. El tutor fue notificado.`,
      });
      if (detalle?.id === pedido.id) setDetalle({ ...detalle, estado: siguiente.estado });
      await cargar();
    } catch (causa) {
      setAviso({
        tono: 'error',
        texto: causa instanceof ApiError ? causa.message : 'No pudimos cambiar el estado.',
      });
      if (causa instanceof ApiError && causa.status === 409) await cargar();
    } finally {
      setCambiando('');
    }
  }

  async function verDetalle(pedidoId: string) {
    setCargandoDetalle(pedidoId);
    setAviso(null);
    try {
      setDetalle(await api<PedidoDetalle>(`/aliados/${aliadoId}/pedidos/${pedidoId}`));
    } catch (causa) {
      setAviso({
        tono: 'error',
        texto: causa instanceof ApiError ? causa.message : 'No pudimos abrir el pedido.',
      });
    } finally {
      setCargandoDetalle('');
    }
  }

  const visibles = filtro === 'TODOS' ? pedidos : pedidos.filter((p) => p.estado === filtro);
  const cancelados = pedidos.filter((p) => p.estado === 'CANCELADO').length;
  const porAtender = pedidos.filter((p) => p.estado === 'PENDIENTE').length;

  return (
    <section className="workspace-card">
      <div className="workspace-card__title-row">
        <div>
          <h2>Pedidos</h2>
          <p className="workspace-card__intro">
            Confirma, despacha y entrega los pedidos que te hacen los tutores.
          </p>
        </div>
        <VetoButton loading={cargando} onClick={() => void cargar()} variant="secondary">
          Actualizar
        </VetoButton>
      </div>

      {!cargando && !errorCarga && (porAtender > 0 || cancelados > 0) && (
        <AlertBox tone={porAtender > 0 ? 'warning' : 'info'} title="Para revisar">
          {porAtender > 0 &&
            `${porAtender} ${porAtender === 1 ? 'pedido espera' : 'pedidos esperan'} tu confirmación. `}
          {cancelados > 0 &&
            `${cancelados} ${cancelados === 1 ? 'pedido fue cancelado' : 'pedidos fueron cancelados'} por el tutor.`}
        </AlertBox>
      )}

      {aviso && (
        <AlertBox
          tone={aviso.tono}
          title={aviso.tono === 'success' ? 'Estado actualizado' : 'No se pudo completar'}
        >
          {aviso.texto}
        </AlertBox>
      )}

      <div className="list-toolbar">
        <label className="field field--inline">
          <span>Estado</span>
          <select
            className="control"
            onChange={(evento) => setFiltro(evento.target.value as Filtro)}
            value={filtro}
          >
            <option value="TODOS">Todos</option>
            {(Object.keys(ESTADO_PEDIDO) as EstadoPedido[]).map((estado) => (
              <option key={estado} value={estado}>
                {ESTADO_PEDIDO[estado].texto}
              </option>
            ))}
          </select>
        </label>
        <span className="field__hint">
          Solo los tutores pueden cancelar un pedido, antes de que lo despaches.
        </span>
      </div>

      {cargando ? (
        <div className="workspace-loading" aria-live="polite" aria-label="Cargando pedidos">
          <span className="skeleton pet-skeleton-line" />
          <span className="skeleton pet-skeleton-line" />
          <span className="skeleton pet-skeleton-line pet-skeleton-line--short" />
        </div>
      ) : errorCarga ? (
        <AlertBox tone="error" title={errorCarga}>
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : visibles.length ? (
        <div className="entity-list">
          {visibles.map((pedido) => {
            const siguiente = SIGUIENTE_ESTADO_TIENDA[pedido.estado];
            return (
              <article className="entity-row" key={pedido.id}>
                <div>
                  <h3>
                    Pedido {referenciaPedido(pedido.id)}{' '}
                    <span className="entity-subtle">
                      · {formatoPrecio(totalDeItems(pedido.items))}
                    </span>
                  </h3>
                  <p>{resumenDeItems(pedido.items)}</p>
                  <small>
                    {fechaLarga(pedido.creadoEn)} · {horaEnColombia(pedido.creadoEn)}
                  </small>
                </div>
                <StatusBadge tone={ESTADO_PEDIDO[pedido.estado].tono}>
                  {ESTADO_PEDIDO[pedido.estado].texto}
                </StatusBadge>
                <div className="entity-actions">
                  <button
                    className="text-action"
                    disabled={cargandoDetalle === pedido.id}
                    onClick={() => void verDetalle(pedido.id)}
                    type="button"
                  >
                    {cargandoDetalle === pedido.id ? 'Abriendo…' : 'Ver detalle'}
                  </button>
                  {siguiente && (
                    <VetoButton
                      loading={cambiando === pedido.id}
                      disabled={cambiando !== '' && cambiando !== pedido.id}
                      onClick={() => void avanzar(pedido)}
                    >
                      {siguiente.accion}
                    </VetoButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state empty-state--compact">
          <span className="empty-state__illustration" aria-hidden="true">
            ⌂
          </span>
          <h3>
            {pedidos.length === 0
              ? 'Aún no tienes pedidos'
              : `No hay pedidos en estado "${ESTADO_PEDIDO[filtro as EstadoPedido].texto}"`}
          </h3>
          <p>Cuando un tutor compre tus productos, el pedido aparecerá aquí.</p>
        </div>
      )}

      {detalle && (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="pedido-detalle-titulo"
            aria-modal="true"
            className="workspace-modal"
            onKeyDown={(evento) => {
              if (evento.key === 'Escape') setDetalle(null);
            }}
            role="dialog"
          >
            <p className="eyebrow eyebrow--dark">
              {fechaLarga(detalle.creadoEn)} · {horaEnColombia(detalle.creadoEn)}
            </p>
            <h2 id="pedido-detalle-titulo">Pedido {referenciaPedido(detalle.id)}</h2>
            <p>
              <StatusBadge tone={ESTADO_PEDIDO[detalle.estado].tono}>
                {ESTADO_PEDIDO[detalle.estado].texto}
              </StatusBadge>
            </p>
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
                {detalle.items.map((item) => (
                  <tr key={item.productoId}>
                    <td>{item.producto}</td>
                    <td>{formatoPrecio(item.precioUnitario)}</td>
                    <td>{item.cantidad}</td>
                    <td>{formatoPrecio(item.precioUnitario * item.cantidad)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={3} scope="row">
                    Total
                  </th>
                  <td>
                    <strong>{formatoPrecio(detalle.total)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
            <div className="form-actions">
              <VetoButton onClick={() => setDetalle(null)} variant="secondary">
                Cerrar
              </VetoButton>
              {SIGUIENTE_ESTADO_TIENDA[detalle.estado] && (
                <VetoButton
                  loading={cambiando === detalle.id}
                  onClick={() => void avanzar(detalle)}
                >
                  {SIGUIENTE_ESTADO_TIENDA[detalle.estado]!.accion}
                </VetoButton>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
