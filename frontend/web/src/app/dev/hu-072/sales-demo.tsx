'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './sales-demo.module.css';

type Periodo = 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
type ItemProducto = { productoId: string; nombre: string; unidadesVendidas: number };
type ItemServicio = { servicioId: string; nombre: string; solicitudes: number };
type RespuestaVentas = {
  periodo: { tipo: Periodo; desde?: string; hasta?: string; zonaHoraria?: string };
  tipoAliado: 'TIENDA' | 'VET_INDEPENDIENTE' | 'CLINICA';
  productos?: { masVendidos: ItemProducto[]; valorBrutoEntregado: number };
  servicios?: { masSolicitados: ItemServicio[]; valorBrutoFinalizado: number };
  valorBrutoCombinado?: number;
};

const PERIODOS: { valor: Periodo; etiqueta: string }[] = [
  { valor: 'HISTORICO', etiqueta: 'Todo el historial' },
  { valor: 'DIA', etiqueta: 'Un día' },
  { valor: 'SEMANA', etiqueta: 'Una semana' },
  { valor: 'MES', etiqueta: 'Un mes' },
  { valor: 'RANGO', etiqueta: 'Rango personalizado' },
];

const TIPO_ALIADO: Record<RespuestaVentas['tipoAliado'], string> = {
  TIENDA: 'Tienda',
  VET_INDEPENDIENTE: 'Veterinario independiente',
  CLINICA: 'Clínica',
};

const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
});

function errorLegible(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Inicia sesión con una cuenta de aliado para ver este reporte.';
    if (error.status === 403)
      return 'El dashboard está disponible para tiendas, veterinarios independientes y clínicas.';
    if (error.status === 404) return 'Tu cuenta no tiene un aliado asociado.';
    if (error.status === 400) return `Revisa el período seleccionado. ${error.message}`;
    return 'No pudimos consultar las ventas. Inténtalo de nuevo.';
  }
  return 'Ocurrió un error al consultar el reporte. No se muestran valores en cero porque la consulta falló.';
}

function queryPeriodo(datos: {
  periodo: Periodo;
  fecha: string;
  mes: string;
  desde: string;
  hasta: string;
}) {
  const query = new URLSearchParams({ periodo: datos.periodo });
  if (datos.periodo === 'DIA' || datos.periodo === 'SEMANA') {
    query.set('fecha', datos.fecha);
  } else if (datos.periodo === 'MES') {
    const [anio, mes] = datos.mes.split('-');
    query.set('anio', anio ?? '');
    query.set('mes', String(Number(mes)));
  } else if (datos.periodo === 'RANGO') {
    query.set('desde', datos.desde);
    query.set('hasta', datos.hasta);
  }
  return `?${query.toString()}`;
}

function periodoLegible(periodo: RespuestaVentas['periodo']) {
  if (periodo.tipo === 'HISTORICO') return 'Todo el historial disponible';
  return `${periodo.desde} – ${periodo.hasta} · America/Bogota`;
}

function fechaActualBogota() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const obtener = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${obtener('year')}-${obtener('month')}-${obtener('day')}`;
}

function ListaRanking<T extends ItemProducto | ItemServicio>({
  items,
  tipo,
}: {
  items: T[];
  tipo: 'productos' | 'servicios';
}) {
  if (items.length === 0) {
    return <p className={styles.rankEmpty}>Sin registros en este período.</p>;
  }
  const maximo = Math.max(
    ...items.map((item) => ('unidadesVendidas' in item ? item.unidadesVendidas : item.solicitudes)),
    1,
  );

  return (
    <ol className={styles.ranking}>
      {items.map((item, indice) => {
        const cantidad = 'unidadesVendidas' in item ? item.unidadesVendidas : item.solicitudes;
        return (
          <li
            className={styles.rankItem}
            key={
              tipo === 'productos'
                ? (item as ItemProducto).productoId
                : (item as ItemServicio).servicioId
            }
          >
            <span className={styles.rankPosition}>{String(indice + 1).padStart(2, '0')}</span>
            <div className={styles.rankContent}>
              <div className={styles.rankLine}>
                <strong>{item.nombre}</strong>
                <span>
                  {cantidad}{' '}
                  {tipo === 'productos'
                    ? cantidad === 1
                      ? 'unidad'
                      : 'unidades'
                    : cantidad === 1
                      ? 'solicitud'
                      : 'solicitudes'}
                </span>
              </div>
              <div className={styles.barTrack} aria-hidden="true">
                <span style={{ width: `${(cantidad / maximo) * 100}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Hu072SalesDemo() {
  const hoyBogota = fechaActualBogota();
  const [periodo, setPeriodo] = useState<Periodo>('HISTORICO');
  const [fecha, setFecha] = useState(hoyBogota);
  const [mes, setMes] = useState(hoyBogota.slice(0, 7));
  const [desde, setDesde] = useState(`${hoyBogota.slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(hoyBogota);
  const [reporte, setReporte] = useState<RespuestaVentas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async (query = '') => {
    setCargando(true);
    setError('');
    setReporte(null);
    try {
      setReporte(await api<RespuestaVentas>(`/aliados/me/reportes/ventas${query}`));
    } catch (causa) {
      setError(errorLegible(causa));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (periodo === 'RANGO' && desde > hasta) {
      setError('La fecha final debe ser igual o posterior a la fecha inicial.');
      setReporte(null);
      return;
    }
    const query =
      periodo === 'HISTORICO' ? '' : queryPeriodo({ periodo, fecha, mes, desde, hasta });
    void cargar(query);
  }

  const sinSesion = error.startsWith('Inicia sesión');
  const hayDatos = Boolean(
    reporte &&
    ((reporte.productos?.masVendidos.length ?? 0) > 0 ||
      (reporte.servicios?.masSolicitados.length ?? 0) > 0 ||
      (reporte.productos?.valorBrutoEntregado ?? 0) > 0 ||
      (reporte.servicios?.valorBrutoFinalizado ?? 0) > 0),
  );

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>VETO · PRUEBA DE DESARROLLO · HU-072</p>
            <h1>Ventas y servicios</h1>
            <p>Consulta productos entregados o servicios solicitados en el período que elijas.</p>
          </div>
          {reporte && <span className={styles.typeBadge}>{TIPO_ALIADO[reporte.tipoAliado]}</span>}
        </header>

        {error && (
          <AlertBox title="No se pudo cargar el dashboard" tone="error">
            {error}{' '}
            {sinSesion && (
              <Link className="text-action" href="/ingresar?returnTo=%2Fdev%2Fhu-072">
                Ingresar
              </Link>
            )}
          </AlertBox>
        )}

        <section className={styles.panel} aria-label="Filtros del dashboard de ventas">
          <div className={styles.panelHeading}>
            <p className={styles.sectionLabel}>PERÍODO DEL REPORTE</p>
            <p>Las fechas se interpretan en America/Bogota.</p>
          </div>
          <form className={styles.filters} onSubmit={consultar}>
            <label className={styles.field} htmlFor="periodo">
              <span>Período</span>
              <select
                id="periodo"
                onChange={(event) => setPeriodo(event.target.value as Periodo)}
                value={periodo}
              >
                {PERIODOS.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.etiqueta}
                  </option>
                ))}
              </select>
            </label>
            {(periodo === 'DIA' || periodo === 'SEMANA') && (
              <label className={styles.field} htmlFor="fecha-periodo">
                <span>{periodo === 'DIA' ? 'Día' : 'Fecha de referencia'}</span>
                <input
                  id="fecha-periodo"
                  onChange={(event) => setFecha(event.target.value)}
                  required
                  type="date"
                  value={fecha}
                />
                {periodo === 'SEMANA' && (
                  <small>Se consulta la semana completa, de lunes a domingo.</small>
                )}
              </label>
            )}
            {periodo === 'MES' && (
              <label className={styles.field} htmlFor="mes-periodo">
                <span>Mes</span>
                <input
                  id="mes-periodo"
                  onChange={(event) => setMes(event.target.value)}
                  required
                  type="month"
                  value={mes}
                />
              </label>
            )}
            {periodo === 'RANGO' && (
              <div className={styles.rangeFields}>
                <label className={styles.field} htmlFor="desde-periodo">
                  <span>Desde</span>
                  <input
                    id="desde-periodo"
                    onChange={(event) => setDesde(event.target.value)}
                    required
                    type="date"
                    value={desde}
                  />
                </label>
                <label className={styles.field} htmlFor="hasta-periodo">
                  <span>Hasta</span>
                  <input
                    id="hasta-periodo"
                    min={desde}
                    onChange={(event) => setHasta(event.target.value)}
                    required
                    type="date"
                    value={hasta}
                  />
                  <small>Ambos días se incluyen.</small>
                </label>
              </div>
            )}
            <VetoButton disabled={cargando} loading={cargando} type="submit">
              {error ? 'Reintentar consulta' : 'Consultar'}
            </VetoButton>
          </form>
        </section>

        {cargando && (
          <section className={styles.statePanel} aria-live="polite" role="status">
            <span className={styles.spinner} aria-hidden="true" />
            <strong>Consultando datos del aliado…</strong>
          </section>
        )}

        {!cargando && reporte && !hayDatos && (
          <section className={styles.empty}>
            <span aria-hidden="true">▤</span>
            <h2>No hay actividad en este período</h2>
            <p>Cuando haya pedidos entregados o citas incluidas en el período, aparecerán aquí.</p>
            <small>{periodoLegible(reporte.periodo)}</small>
          </section>
        )}

        {!cargando && reporte && hayDatos && (
          <>
            <div className={styles.reportHeader}>
              <div>
                <p className={styles.sectionLabel}>RESULTADOS</p>
                <h2>{periodoLegible(reporte.periodo)}</h2>
              </div>
              <span className={styles.scopeNote}>
                Valores brutos · No equivalen a pagos recibidos
              </span>
            </div>

            {reporte.tipoAliado === 'CLINICA' && (
              <section
                className={`${styles.combined} ${styles.metricCard}`}
                aria-label="Valor bruto combinado"
              >
                <div>
                  <span className={styles.metricLabel}>Valor bruto combinado</span>
                  <strong>{moneda.format(reporte.valorBrutoCombinado ?? 0)}</strong>
                  <span className={styles.metricHint}>
                    Productos entregados + servicios finalizados
                  </span>
                </div>
                <span className={styles.combinedMark} aria-hidden="true">
                  ＋
                </span>
              </section>
            )}

            <div className={styles.blocks}>
              {reporte.productos && (
                <section className={styles.block} aria-label="Ventas de productos">
                  <div className={styles.blockHeader}>
                    <div>
                      <p className={styles.sectionLabel}>PRODUCTOS ENTREGADOS</p>
                      <h2>Productos más vendidos</h2>
                    </div>
                    <span className={styles.blockIcon} aria-hidden="true">
                      ▣
                    </span>
                  </div>
                  <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Valor bruto entregado</span>
                    <strong>{moneda.format(reporte.productos.valorBrutoEntregado)}</strong>
                    <span className={styles.metricHint}>
                      Calculado con el precio histórico de cada producto.
                    </span>
                  </div>
                  <ListaRanking items={reporte.productos.masVendidos} tipo="productos" />
                </section>
              )}

              {reporte.servicios && (
                <section className={styles.block} aria-label="Servicios del aliado">
                  <div className={styles.blockHeader}>
                    <div>
                      <p className={styles.sectionLabel}>ACTIVIDAD DE SERVICIOS</p>
                      <h2>Servicios más solicitados</h2>
                    </div>
                    <span className={styles.blockIcon} aria-hidden="true">
                      ⌂
                    </span>
                  </div>
                  <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Valor bruto finalizado</span>
                    <strong>{moneda.format(reporte.servicios.valorBrutoFinalizado)}</strong>
                    <span className={styles.metricHint}>
                      Incluye citas finalizadas, no pagos recibidos.
                    </span>
                  </div>
                  <ListaRanking items={reporte.servicios.masSolicitados} tipo="servicios" />
                </section>
              )}
            </div>
          </>
        )}

        <p className={styles.disclaimer}>
          Demanda de servicios incluye citas agendadas, finalizadas y sin asistencia; excluye
          canceladas. Los valores mostrados son brutos; no incluyen impuestos, devoluciones ni
          pagos recibidos.
        </p>
      </div>
    </main>
  );
}
