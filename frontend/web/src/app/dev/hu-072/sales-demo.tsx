'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './sales-demo.module.css';

type Periodo = 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
type Granularidad = 'HORA' | 'DIA' | 'SEMANA' | 'MES';
type ItemProducto = { productoId: string; nombre: string; unidadesVendidas: number };
type ItemServicio = { servicioId: string; nombre: string; solicitudes: number };
type PuntoTemporal = {
  periodo: string;
  valorBrutoProductos?: number;
  valorBrutoServicios?: number;
  valorBrutoCombinado?: number;
};
type RespuestaVentas = {
  periodo: {
    tipo: Periodo;
    desde?: string;
    hasta?: string;
    granularidad: Granularidad;
    zonaHoraria?: string;
  };
  tipoAliado: 'TIENDA' | 'VET_INDEPENDIENTE' | 'CLINICA';
  serieTemporal: PuntoTemporal[];
  productos?: {
    masVendidos: ItemProducto[];
    unidadesVendidas: number;
    valorBrutoEntregado: number;
  };
  servicios?: {
    masSolicitados: ItemServicio[];
    solicitudes: number;
    valorBrutoFinalizado: number;
  };
  valorBrutoCombinado?: number;
  comparacion?: {
    periodo: { desde: string; hasta: string };
    productos?: { unidadesVendidas: number; valorBrutoEntregado: number };
    servicios?: { solicitudes: number; valorBrutoFinalizado: number };
    valorBrutoCombinado?: number;
  };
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

const ETIQUETA_GRANULARIDAD: Record<Granularidad, string> = {
  HORA: 'por hora',
  DIA: 'por día',
  SEMANA: 'por semana',
  MES: 'por mes',
};

const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
});
const numero = new Intl.NumberFormat('es-CO');
const monedaCompacta = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const porcentaje = new Intl.NumberFormat('es-CO', {
  style: 'percent',
  signDisplay: 'always',
  maximumFractionDigits: 1,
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

function etiquetaFechaSerie(fecha: string, granularidad: Granularidad) {
  if (granularidad === 'HORA') return fecha.slice(-5);
  const fechaBase = new Date(`${fecha.length === 7 ? `${fecha}-01` : fecha}T12:00:00.000Z`);
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'UTC',
    ...(granularidad === 'MES'
      ? { month: 'short', year: '2-digit' }
      : { day: '2-digit', month: 'short' }),
  }).format(fechaBase);
}

function pasoEjeMonetario(maximo: number) {
  const escala = 10 ** Math.floor(Math.log10(maximo / 4));
  const normalizado = maximo / 4 / escala;
  return (normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 5 ? 5 : 10) * escala;
}

function GraficoEvolucion({
  serie,
  granularidad,
  tipoAliado,
}: {
  serie: PuntoTemporal[];
  granularidad: Granularidad;
  tipoAliado: RespuestaVentas['tipoAliado'];
}) {
  const valores = serie.map(
    (punto) =>
      punto.valorBrutoCombinado ??
      (punto.valorBrutoProductos ?? 0) + (punto.valorBrutoServicios ?? 0),
  );
  const maximo = Math.max(...valores, 0);

  if (serie.length === 0 || maximo === 0) {
    return (
      <section className={styles.timelineEmpty} aria-label="Evolución de ingresos">
        <h2>Evolución del ingreso bruto</h2>
        <p>No hay ingresos completados en este período para graficar.</p>
      </section>
    );
  }

  const paso = pasoEjeMonetario(maximo);
  const maximoEje = paso * 4;
  const marcas = Array.from({ length: 5 }, (_, indice) => paso * indice);
  const anchoMinimo = Math.max(480, serie.length * 38);
  const intervaloEtiquetas = Math.max(1, Math.ceil(serie.length / 8));
  const leyenda =
    tipoAliado === 'CLINICA'
      ? [
          { etiqueta: 'Productos entregados', clase: styles.productSegment },
          { etiqueta: 'Servicios finalizados', clase: styles.serviceSegment },
        ]
      : [
          {
            etiqueta: tipoAliado === 'TIENDA' ? 'Productos entregados' : 'Servicios finalizados',
            clase: tipoAliado === 'TIENDA' ? styles.productSegment : styles.serviceSegment,
          },
        ];

  return (
    <section className={styles.timeline} aria-label="Evolución del ingreso bruto">
      <div className={styles.timelineHeading}>
        <div>
          <p className={styles.sectionLabel}>TENDENCIA DEL PERÍODO</p>
          <h2>Evolución del ingreso bruto</h2>
        </div>
        <span>Agrupado {ETIQUETA_GRANULARIDAD[granularidad]}</span>
      </div>
      <div className={styles.timelineLegend} aria-label="Leyenda del gráfico">
        {leyenda.map((item) => (
          <span key={item.etiqueta}>
            <i className={item.clase} aria-hidden="true" />
            {item.etiqueta}
          </span>
        ))}
      </div>
      <p className={styles.timelineYAxis}>Valor bruto en COP · eje Y</p>
      <div className={styles.timelineScroller}>
        <div className={styles.timelineGrid} style={{ minWidth: `${anchoMinimo}px` }}>
          <div className={styles.timelineTicks}>
            {[...marcas].reverse().map((marca) => (
              <span key={marca}>{monedaCompacta.format(marca)}</span>
            ))}
          </div>
          <div className={styles.timelinePlot}>
            {marcas.slice(1).map((marca) => (
              <span
                aria-hidden="true"
                className={styles.timelineGridline}
                key={marca}
                style={{ bottom: `${(marca / maximoEje) * 100}%` }}
              />
            ))}
            <ol className={styles.timelineBars}>
              {serie.map((punto) => {
                const productos = punto.valorBrutoProductos ?? 0;
                const servicios = punto.valorBrutoServicios ?? 0;
                const total = punto.valorBrutoCombinado ?? productos + servicios;
                const descripcion = [
                  etiquetaFechaSerie(punto.periodo, granularidad),
                  `Total ${moneda.format(total)}`,
                  ...(tipoAliado === 'CLINICA'
                    ? [
                        `productos ${moneda.format(productos)}`,
                        `servicios ${moneda.format(servicios)}`,
                      ]
                    : []),
                ].join(' · ');
                return (
                  <li
                    aria-label={descripcion}
                    className={styles.timelinePoint}
                    key={punto.periodo}
                    title={descripcion}
                  >
                    <div className={styles.timelineStack}>
                      {tipoAliado === 'CLINICA' && (
                        <span
                          className={styles.serviceSegment}
                          style={{ height: `${(servicios / maximoEje) * 100}%` }}
                        />
                      )}
                      <span
                        className={
                          tipoAliado === 'VET_INDEPENDIENTE'
                            ? styles.serviceSegment
                            : styles.productSegment
                        }
                        style={{
                          height: `${((tipoAliado === 'VET_INDEPENDIENTE' ? servicios : productos) / maximoEje) * 100}%`,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <span className={styles.timelineXAxis}>Fecha · eje X</span>
          <ol className={styles.timelineDateTicks} aria-label="Fechas del gráfico">
            {serie.map((punto, indice) => (
              <li key={punto.periodo} title={punto.periodo}>
                {indice === 0 || indice === serie.length - 1 || indice % intervaloEtiquetas === 0
                  ? etiquetaFechaSerie(punto.periodo, granularidad)
                  : ''}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function MetricaComparacion({
  titulo,
  actual,
  anterior,
  formato,
}: {
  titulo: string;
  actual: number;
  anterior: number;
  formato: (valor: number) => string;
}) {
  const diferencia = anterior === 0 ? null : (actual - anterior) / anterior;
  return (
    <article className={styles.comparisonCard}>
      <span>{titulo}</span>
      <strong>{formato(actual)}</strong>
      <small>Período anterior: {formato(anterior)}</small>
      <small className={styles.comparisonChange}>
        {diferencia === null
          ? actual === 0
            ? 'Sin actividad en ambos períodos'
            : 'Sin base anterior'
          : `${porcentaje.format(diferencia)} frente al período anterior`}
      </small>
    </article>
  );
}

function ListaRanking<T extends ItemProducto | ItemServicio>({
  items,
  tipo,
}: {
  items: T[];
  tipo: 'productos' | 'servicios';
}) {
  const titulo =
    tipo === 'productos' ? 'Unidades vendidas por producto' : 'Solicitudes por servicio';

  if (items.length === 0) {
    return (
      <section className={styles.chart} aria-label={`Gráfico de barras: ${titulo.toLowerCase()}`}>
        <h3 className={styles.chartTitle}>{titulo}</h3>
        <p className={styles.rankEmpty}>Sin registros en este período.</p>
      </section>
    );
  }
  const maximo = Math.max(
    ...items.map((item) => ('unidadesVendidas' in item ? item.unidadesVendidas : item.solicitudes)),
    1,
  );
  const incrementoEje = Math.max(1, Math.ceil(maximo / 4));
  const maximoEje = incrementoEje * 4;
  const marcasEje = Array.from({ length: 5 }, (_, indice) => incrementoEje * indice);

  return (
    <section className={styles.chart} aria-label={`Gráfico de barras: ${titulo.toLowerCase()}`}>
      <h3 className={styles.chartTitle}>{titulo}</h3>
      <div className={styles.chartAxes}>
        <span>{tipo === 'productos' ? 'Producto' : 'Servicio'} · eje Y</span>
        <span>{tipo === 'productos' ? 'Unidades vendidas' : 'Solicitudes'} · eje X</span>
      </div>
      <ol className={styles.ranking}>
        {items.map((item, indice) => {
          const cantidad = 'unidadesVendidas' in item ? item.unidadesVendidas : item.solicitudes;
          const unidad =
            tipo === 'productos'
              ? cantidad === 1
                ? 'unidad'
                : 'unidades'
              : cantidad === 1
                ? 'solicitud'
                : 'solicitudes';
          return (
            <li
              className={styles.rankItem}
              key={'productoId' in item ? item.productoId : item.servicioId}
            >
              <div className={styles.chartCategory}>
                <span className={styles.rankPosition}>{String(indice + 1).padStart(2, '0')}</span>
                <strong title={item.nombre}>{item.nombre}</strong>
              </div>
              <div className={styles.chartBarGroup}>
                <div className={styles.barTrack} aria-hidden="true">
                  <span
                    className={tipo === 'productos' ? styles.productBar : styles.serviceBar}
                    style={{ width: `${(cantidad / maximoEje) * 100}%` }}
                  />
                </div>
                <span className={styles.chartValue}>
                  {cantidad} {unidad}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <div className={styles.chartAxis} aria-hidden="true">
        <span />
        <div className={styles.chartScale}>
          <span className={styles.xAxisLine} />
          <div className={styles.axisTicks}>
            {marcasEje.map((marca, indice) => (
              <span className={indice === 0 ? styles.axisTickStart : ''} key={marca}>
                {marca}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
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
            <p className={styles.eyebrow}>VETO · REPORTES DEL ALIADO · HU-072</p>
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

            <GraficoEvolucion
              granularidad={reporte.periodo.granularidad}
              serie={reporte.serieTemporal}
              tipoAliado={reporte.tipoAliado}
            />

            {reporte.comparacion ? (
              <section className={styles.comparison} aria-label="Comparación con período anterior">
                <div className={styles.comparisonHeading}>
                  <div>
                    <p className={styles.sectionLabel}>COMPARACIÓN</p>
                    <h2>Frente al período anterior</h2>
                  </div>
                  <span>
                    {reporte.comparacion.periodo.desde} – {reporte.comparacion.periodo.hasta}
                  </span>
                </div>
                <div className={styles.comparisonCards}>
                  {reporte.productos && reporte.comparacion.productos && (
                    <>
                      <MetricaComparacion
                        actual={reporte.productos.valorBrutoEntregado}
                        anterior={reporte.comparacion.productos.valorBrutoEntregado}
                        formato={(valor) => moneda.format(valor)}
                        titulo="Valor bruto de productos"
                      />
                      <MetricaComparacion
                        actual={reporte.productos.unidadesVendidas}
                        anterior={reporte.comparacion.productos.unidadesVendidas}
                        formato={(valor) => `${numero.format(valor)} unidades`}
                        titulo="Unidades entregadas"
                      />
                    </>
                  )}
                  {reporte.servicios && reporte.comparacion.servicios && (
                    <>
                      <MetricaComparacion
                        actual={reporte.servicios.valorBrutoFinalizado}
                        anterior={reporte.comparacion.servicios.valorBrutoFinalizado}
                        formato={(valor) => moneda.format(valor)}
                        titulo="Valor bruto de servicios"
                      />
                      <MetricaComparacion
                        actual={reporte.servicios.solicitudes}
                        anterior={reporte.comparacion.servicios.solicitudes}
                        formato={(valor) => `${numero.format(valor)} solicitudes`}
                        titulo="Solicitudes de servicio"
                      />
                    </>
                  )}
                  {reporte.tipoAliado === 'CLINICA' &&
                    reporte.valorBrutoCombinado !== undefined &&
                    reporte.comparacion.valorBrutoCombinado !== undefined && (
                      <MetricaComparacion
                        actual={reporte.valorBrutoCombinado}
                        anterior={reporte.comparacion.valorBrutoCombinado}
                        formato={(valor) => moneda.format(valor)}
                        titulo="Valor bruto combinado"
                      />
                    )}
                </div>
              </section>
            ) : (
              reporte.periodo.tipo === 'HISTORICO' && (
                <p className={styles.comparisonHint}>
                  Selecciona un período acotado para compararlo con el intervalo anterior
                  equivalente.
                </p>
              )
            )}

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
                  <ListaRanking items={reporte.productos.masVendidos} tipo="productos" />
                  <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Valor bruto entregado</span>
                    <strong>{moneda.format(reporte.productos.valorBrutoEntregado)}</strong>
                    <span className={styles.metricHint}>
                      Calculado con el precio histórico de cada producto.
                    </span>
                  </div>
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
                  <ListaRanking items={reporte.servicios.masSolicitados} tipo="servicios" />
                  <div className={styles.metricCard}>
                    <span className={styles.metricLabel}>Valor bruto finalizado</span>
                    <strong>{moneda.format(reporte.servicios.valorBrutoFinalizado)}</strong>
                    <span className={styles.metricHint}>
                      Incluye citas finalizadas, no pagos recibidos.
                    </span>
                  </div>
                </section>
              )}
            </div>
          </>
        )}

        <p className={styles.disclaimer}>
          Demanda de servicios incluye citas agendadas, finalizadas y sin asistencia; excluye
          canceladas. Los valores mostrados son brutos; no incluyen impuestos, devoluciones ni pagos
          recibidos.
        </p>
      </div>
    </main>
  );
}
