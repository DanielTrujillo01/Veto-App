'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertBox, VetoButton } from '@/components/ui/veto-components';
import { ApiError, api } from '@/lib/api';
import styles from './appointments-demo.module.css';

type Periodo = 'HISTORICO' | 'DIA' | 'SEMANA' | 'MES' | 'RANGO';
type RespuestaCitas = {
  periodo: { tipo: Periodo; desde?: string; hasta?: string; zonaHoraria?: string };
  totalCitas: number;
  agendadas: number;
  finalizadas: number;
  canceladas: number;
  inasistencias: number;
};

const PERIODOS: { valor: Periodo; etiqueta: string }[] = [
  { valor: 'HISTORICO', etiqueta: 'Todo el historial' },
  { valor: 'DIA', etiqueta: 'Un día' },
  { valor: 'SEMANA', etiqueta: 'Una semana' },
  { valor: 'MES', etiqueta: 'Un mes' },
  { valor: 'RANGO', etiqueta: 'Rango personalizado' },
];

const numero = new Intl.NumberFormat('es-CO');
const porcentaje = new Intl.NumberFormat('es-CO', {
  style: 'percent',
  maximumFractionDigits: 1,
});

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

function construirQuery(datos: {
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

function textoError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Inicia sesión con una cuenta de aliado para consultar este reporte.';
    if (error.status === 403) return 'El reporte está disponible para cuentas con rol aliado.';
    if (error.status === 404) return 'Tu cuenta no tiene un aliado asociado.';
    if (error.status === 400) return `Revisa el período seleccionado. ${error.message}`;
    return 'No pudimos consultar las citas. Inténtalo de nuevo.';
  }
  return 'Ocurrió un error al consultar el reporte. Inténtalo de nuevo.';
}

function periodoLegible(periodo: RespuestaCitas['periodo']) {
  if (periodo.tipo === 'HISTORICO') return 'Todo el historial disponible';
  return `${periodo.desde} – ${periodo.hasta} · America/Bogota`;
}

export default function Hu073AppointmentsDemo() {
  const [periodo, setPeriodo] = useState<Periodo>('HISTORICO');
  const [fecha, setFecha] = useState('');
  const [mes, setMes] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [reporte, setReporte] = useState<RespuestaCitas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async (query = '') => {
    setCargando(true);
    setError('');
    setReporte(null);
    try {
      setReporte(await api<RespuestaCitas>(`/aliados/me/reportes/citas${query}`));
    } catch (causa) {
      setError(textoError(causa));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const hoyBogota = fechaActualBogota();
    setFecha(hoyBogota);
    setMes(hoyBogota.slice(0, 7));
    setDesde(`${hoyBogota.slice(0, 7)}-01`);
    setHasta(hoyBogota);
    void cargar();
  }, [cargar]);

  function consultar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (periodo === 'RANGO' && desde > hasta) {
      setError('La fecha final debe ser igual o posterior a la fecha inicial.');
      setReporte(null);
      return;
    }
    void cargar(construirQuery({ periodo, fecha, mes, desde, hasta }));
  }

  const sinSesion = error.startsWith('Inicia sesión');
  const citasPorEstado = reporte
    ? [
        { label: 'Agendadas', value: reporte.agendadas, className: styles.scheduledBar },
        { label: 'Finalizadas', value: reporte.finalizadas, className: styles.finishedBar },
        { label: 'Canceladas', value: reporte.canceladas, className: styles.cancelledBar },
        { label: 'Inasistencias', value: reporte.inasistencias, className: styles.absentBar },
      ]
    : [];

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>VETO · REPORTES DEL ALIADO · HU-073</p>
            <h1>Reporte de citas</h1>
            <p>Revisa la actividad de citas de tu aliado en el período que elijas.</p>
          </div>
          <span className={styles.accountBadge}>
            <span aria-hidden="true">▦</span> Actividad del aliado
          </span>
        </header>

        {error && (
          <div className={styles.errorGroup}>
            <AlertBox title="No se pudo cargar el reporte" tone="error">
              {error}{' '}
              {sinSesion && (
                <Link className="text-action" href="/ingresar?returnTo=%2Fdev%2Fhu-073">
                  Ingresar
                </Link>
              )}
            </AlertBox>
            {!sinSesion && (
              <VetoButton
                disabled={cargando}
                onClick={() => void cargar(construirQuery({ periodo, fecha, mes, desde, hasta }))}
                variant="secondary"
              >
                Reintentar
              </VetoButton>
            )}
          </div>
        )}

        <section className={styles.panel} aria-label="Filtros del reporte de citas">
          <div className={styles.panelHeading}>
            <div>
              <p className={styles.sectionLabel}>PERÍODO DEL REPORTE</p>
              <h2>Elige las fechas que quieres consultar</h2>
            </div>
            <p>Calendario America/Bogota</p>
          </div>
          <form className={styles.filters} onSubmit={consultar}>
            <label className={styles.field} htmlFor="periodo-citas">
              <span>Período</span>
              <select
                id="periodo-citas"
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
              <label className={styles.field} htmlFor="fecha-citas">
                <span>{periodo === 'DIA' ? 'Día' : 'Fecha de referencia'}</span>
                <input
                  id="fecha-citas"
                  onChange={(event) => setFecha(event.target.value)}
                  required
                  type="date"
                  value={fecha}
                />
                {periodo === 'SEMANA' && <small>La semana va de lunes a domingo.</small>}
              </label>
            )}
            {periodo === 'MES' && (
              <label className={styles.field} htmlFor="mes-citas">
                <span>Mes</span>
                <input
                  id="mes-citas"
                  onChange={(event) => setMes(event.target.value)}
                  required
                  type="month"
                  value={mes}
                />
              </label>
            )}
            {periodo === 'RANGO' && (
              <div className={styles.rangeFields}>
                <label className={styles.field} htmlFor="desde-citas">
                  <span>Desde</span>
                  <input
                    id="desde-citas"
                    onChange={(event) => setDesde(event.target.value)}
                    required
                    type="date"
                    value={desde}
                  />
                </label>
                <label className={styles.field} htmlFor="hasta-citas">
                  <span>Hasta</span>
                  <input
                    id="hasta-citas"
                    min={desde}
                    onChange={(event) => setHasta(event.target.value)}
                    required
                    type="date"
                    value={hasta}
                  />
                  <small>Se incluyen ambos días.</small>
                </label>
              </div>
            )}
            <VetoButton disabled={cargando} loading={cargando} type="submit">
              Consultar
            </VetoButton>
          </form>
        </section>

        {cargando && (
          <section className={styles.loading} aria-live="polite" role="status">
            <span className={styles.spinner} aria-hidden="true" />
            <strong>Consultando citas del aliado…</strong>
          </section>
        )}

        {!cargando && reporte && (
          <>
            <div className={styles.reportHeading}>
              <div>
                <p className={styles.sectionLabel}>RESULTADOS</p>
                <h2>{periodoLegible(reporte.periodo)}</h2>
              </div>
              <span>Estados actuales de las citas</span>
            </div>

            {reporte.totalCitas === 0 && (
              <section className={styles.empty} aria-label="Período sin citas">
                <span aria-hidden="true">▦</span>
                <div>
                  <h3>No hay citas en este período</h3>
                  <p>El reporte muestra cero actividad para las fechas seleccionadas.</p>
                </div>
              </section>
            )}

            <section className={styles.chart} aria-labelledby="appointments-chart-title">
              <div className={styles.chartHeader}>
                <h2 id="appointments-chart-title">Citas por estado</h2>
                <p>Distribución de las citas del período seleccionado.</p>
              </div>
              <ol className={styles.chartBars}>
                {citasPorEstado.map((estado) => {
                  const proporcion =
                    reporte.totalCitas === 0 ? 0 : estado.value / reporte.totalCitas;
                  return (
                    <li className={styles.chartItem} key={estado.label}>
                      <div className={styles.chartLabel}>
                        <strong>{estado.label}</strong>
                        <span>
                          {numero.format(estado.value)} ({porcentaje.format(proporcion)})
                        </span>
                      </div>
                      <div className={styles.barTrack} aria-hidden="true">
                        <span
                          className={estado.className}
                          style={{ width: `${proporcion * 100}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className={styles.metrics} aria-label="Total y citas por estado">
              <article className={`${styles.metric} ${styles.total}`}>
                <span>Total de citas</span>
                <strong>{numero.format(reporte.totalCitas)}</strong>
                <small>En el período seleccionado</small>
              </article>
              <article className={`${styles.metric} ${styles.scheduled}`}>
                <span>Agendadas</span>
                <strong>{numero.format(reporte.agendadas)}</strong>
                <small>Estado actual: AGENDADA</small>
              </article>
              <article className={`${styles.metric} ${styles.finished}`}>
                <span>Finalizadas</span>
                <strong>{numero.format(reporte.finalizadas)}</strong>
                <small>Estado actual: FINALIZADA</small>
              </article>
              <article className={`${styles.metric} ${styles.cancelled}`}>
                <span>Canceladas</span>
                <strong>{numero.format(reporte.canceladas)}</strong>
                <small>Estado actual: CANCELADA</small>
              </article>
              <article className={`${styles.metric} ${styles.absent}`}>
                <span>Inasistencias</span>
                <strong>{numero.format(reporte.inasistencias)}</strong>
                <small>Estado actual: NO_ASISTIO</small>
              </article>
            </section>
            <p className={styles.note}>
              Cada cita se cuenta una vez según su estado actual y la fecha de inicio en
              America/Bogota. Este reporte no incluye ventas ni ingresos.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
