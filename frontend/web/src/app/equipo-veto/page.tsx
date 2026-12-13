'use client';

/**
 * Dashboard del Equipo Veto.
 *
 *   HU-070 · Dashboard en tiempo real: actividad de usuarios, servicios más pedidos, fechas y
 *            horas más ocupadas y rendimiento. Se vuelve a consultar cada
 *            `frecuenciaActualizacionSegundos` (60 s) mientras la pestaña está visible.
 *   HU-074 · Filtros combinables por fecha, servicio, aliado, especie y estado; se pueden limpiar
 *            y los rangos de fecha inválidos se avisan antes de consultar.
 *   HU-077 · Gráficos de barras que se actualizan con los filtros (componente GraficoBarras).
 *   HU-075 · Descarga del PDF con los mismos filtros aplicados.
 *
 * API (rol EQUIPO_VETO):
 *   GET /admin/reportes/dashboard?desde&hasta&servicioId&aliadoId&especieId&estado
 *   GET /admin/reportes/dashboard/pdf (mismos parámetros) → application/pdf
 *   GET /admin/moderacion/servicios → opciones de servicio y aliado para los filtros
 *   GET /mascotas/especies → opciones de especie
 *
 * Cuando el periodo no tiene citas el backend marca las métricas como SIN_DATOS y entrega null:
 * la pantalla muestra "Sin datos" en lugar de ceros que se puedan confundir con cifras reales.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import { GraficoBarras, type DatoGrafico } from '@/components/equipo-veto/GraficoBarras';
import {
  FICHA_EQUIPO_VETO,
  fechaCorta,
  fechaHora,
  gruposEquipoVeto,
  hoyISO,
  mensajeAdmin,
} from '@/components/equipo-veto/menu';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api, API_URL } from '@/lib/api';

type EstadoCita = 'PENDIENTE' | 'AGENDADA' | 'FINALIZADA' | 'NO_ASISTIO' | 'CANCELADA';
type EstadoMetrica = 'DISPONIBLE' | 'SIN_DATOS';
type Serie = {
  titulo: string;
  datos: { categoria: string; valor: number; referenciaId?: string }[];
};

type Dashboard = {
  periodo: { desde: string; hasta: string };
  consultadoEn: string;
  frecuenciaActualizacionSegundos: number;
  actividadUsuarios: { usuariosConSesion: number; porRol: { rol: string; usuarios: number }[] };
  serviciosMasSolicitados: {
    estado: EstadoMetrica;
    elementos: { id: string; nombre: string; solicitudes: number }[];
  };
  ocupacion: {
    estado: EstadoMetrica;
    fechasMasOcupadas: { fecha: string; solicitudes: number }[];
    horasMasOcupadas: { hora: number; solicitudes: number }[];
  };
  rendimiento: {
    estado: EstadoMetrica;
    totalCitas: number | null;
    citasFinalizadas: number | null;
    citasNoAsistio: number | null;
    citasCanceladas: number | null;
    citasPendientes: number | null;
    citasAgendadas: number | null;
    tasaFinalizacion: number | null;
    tasaInasistencia: number | null;
    tasaCancelacion: number | null;
  };
  graficos: {
    estado: EstadoMetrica;
    serviciosMasSolicitados: Serie;
    citasPorFecha: Serie;
    citasPorHora: Serie;
    citasPorEstado: Serie;
  };
};

type Filtros = {
  desde: string;
  hasta: string;
  servicioId: string;
  aliadoId: string;
  especieId: string;
  estado: '' | EstadoCita;
};

type ServicioOpcion = { id: string; nombre: string; aliadoId: string; aliado: string };

const FILTROS_VACIOS: Filtros = {
  desde: '',
  hasta: '',
  servicioId: '',
  aliadoId: '',
  especieId: '',
  estado: '',
};

const ESTADOS: { valor: EstadoCita; texto: string }[] = [
  { valor: 'PENDIENTE', texto: 'Pendiente' },
  { valor: 'AGENDADA', texto: 'Agendada' },
  { valor: 'FINALIZADA', texto: 'Finalizada' },
  { valor: 'NO_ASISTIO', texto: 'No asistió' },
  { valor: 'CANCELADA', texto: 'Cancelada' },
];

const ROLES: Record<string, string> = {
  TUTOR: 'Tutores',
  ALIADO: 'Aliados',
  VETERINARIO: 'Veterinarios',
  EQUIPO_VETO: 'Equipo Veto',
};

const textoEstado = (estado: string) =>
  ESTADOS.find((item) => item.valor === estado)?.texto ?? estado;

/** Etiqueta corta para el eje de fechas: "13 nov". */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaMes = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;

const porcentaje = (valor: number | null) =>
  valor === null ? 'Sin datos' : `${valor.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;

function consulta(filtros: Filtros) {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) if (valor) parametros.set(clave, valor);
  const texto = parametros.toString();
  return texto ? `?${texto}` : '';
}

/** HU-074: valida el rango antes de consultar (el backend aplica la misma regla). */
function validarRango({ desde, hasta }: Filtros) {
  if (!desde && !hasta) return '';
  if (!desde || !hasta) return 'Elige la fecha inicial y la final, o deja ambas vacías.';
  if (desde > hasta) return 'La fecha final debe ser igual o posterior a la inicial.';
  if (hasta > hoyISO(365)) return 'El rango no puede terminar más de un año en el futuro.';
  return '';
}

export default function DashboardEquipoVeto() {
  const router = useRouter();
  const [borrador, setBorrador] = useState<Filtros>(FILTROS_VACIOS);
  const [aplicados, setAplicados] = useState<Filtros>(FILTROS_VACIOS);
  const [errorRango, setErrorRango] = useState('');
  const [datos, setDatos] = useState<Dashboard | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [servicios, setServicios] = useState<ServicioOpcion[]>([]);
  const [especies, setEspecies] = useState<{ id: number; nombre: string }[]>([]);
  const [descargando, setDescargando] = useState(false);
  const [errorPdf, setErrorPdf] = useState('');
  const solicitud = useRef(0);

  const cargar = useCallback(async (filtros: Filtros, silencioso = false) => {
    const numero = ++solicitud.current;
    if (!silencioso) setCargando(true);
    try {
      const respuesta = await api<Dashboard>(`/admin/reportes/dashboard${consulta(filtros)}`);
      if (numero !== solicitud.current) return;
      setDatos(respuesta);
      setError('');
    } catch (causa) {
      if (numero !== solicitud.current) return;
      // Con un error se ocultan las cifras anteriores para no mostrar datos de otros filtros.
      setDatos(null);
      setError(mensajeAdmin(causa, 'No pudimos cargar el dashboard. Inténtalo de nuevo.'));
    } finally {
      if (numero === solicitud.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(aplicados);
  }, [aplicados, cargar]);

  // HU-070: actualización periódica, solo con la pestaña visible.
  const frecuencia = datos?.frecuenciaActualizacionSegundos ?? 60;
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar(aplicados, true);
    }, frecuencia * 1000);
    return () => window.clearInterval(intervalo);
  }, [aplicados, cargar, frecuencia]);

  useEffect(() => {
    api<{ servicios: ServicioOpcion[] }>('/admin/moderacion/servicios').then(
      (respuesta) => setServicios(respuesta.servicios),
      () => setServicios([]),
    );
    api<{ id: number; nombre: string }[]>('/mascotas/especies').then(setEspecies, () =>
      setEspecies([]),
    );
  }, []);

  const aliados = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const servicio of servicios) mapa.set(servicio.aliadoId, servicio.aliado);
    return [...mapa]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [servicios]);

  const serviciosVisibles = borrador.aliadoId
    ? servicios.filter((servicio) => servicio.aliadoId === borrador.aliadoId)
    : servicios;

  const filtrosActivos = Object.values(aplicados).filter(Boolean).length;

  function aplicar(evento: FormEvent) {
    evento.preventDefault();
    const mensaje = validarRango(borrador);
    setErrorRango(mensaje);
    if (mensaje) return;
    setAplicados({ ...borrador });
  }

  function limpiar() {
    setBorrador(FILTROS_VACIOS);
    setErrorRango('');
    setAplicados(FILTROS_VACIOS);
  }

  // HU-075: el PDF usa los filtros aplicados (los mismos de las cifras visibles).
  async function descargarPdf() {
    setDescargando(true);
    setErrorPdf('');
    try {
      const respuesta = await fetch(
        `${API_URL}/admin/reportes/dashboard/pdf${consulta(aplicados)}`,
        {
          credentials: 'include',
          cache: 'no-store',
        },
      );
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      const archivo = await respuesta.blob();
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(archivo);
      const periodo = datos ? `${datos.periodo.desde}_a_${datos.periodo.hasta}` : hoyISO();
      enlace.download = `reporte-dashboard-veto_${periodo}.pdf`;
      enlace.click();
      URL.revokeObjectURL(enlace.href);
    } catch {
      setErrorPdf('No pudimos generar el PDF. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setDescargando(false);
    }
  }

  const serie = (
    clave: keyof Omit<Dashboard['graficos'], 'estado'>,
    formato?: (c: string) => string,
  ) =>
    (datos?.graficos[clave].datos ?? []).map<DatoGrafico>((item) => ({
      clave: item.referenciaId ?? item.categoria,
      etiqueta: formato ? formato(item.categoria) : item.categoria,
      valor: item.valor,
    }));

  const r = datos?.rendimiento;
  const sinCitas = datos?.rendimiento.estado === 'SIN_DATOS';

  return (
    <PanelShell
      acciones={
        <VetoButton
          disabled={!datos || cargando}
          loading={descargando}
          onClick={() => void descargarPdf()}
          variant="secondary"
        >
          Descargar PDF
        </VetoButton>
      }
      ficha={FICHA_EQUIPO_VETO}
      grupos={gruposEquipoVeto('dashboard', router.push)}
      leyenda="Equipo Veto"
      titulo="Dashboard"
    >
      <div className="admin-dashboard__intro">
        <p className="workspace-card__intro">
          Actividad de la plataforma en tiempo real. Se actualiza sola cada {frecuencia} segundos.
        </p>
        {datos && (
          <span className="admin-live" aria-live="polite">
            <i aria-hidden="true" />
            {fechaCorta(datos.periodo.desde)} – {fechaCorta(datos.periodo.hasta)} · actualizado{' '}
            {fechaHora(datos.consultadoEn)}
          </span>
        )}
      </div>

      <form className="workspace-card admin-filters" noValidate onSubmit={aplicar}>
        <div className="admin-filters__grid">
          <label className="field">
            <span className="field__label">Desde</span>
            <input
              aria-invalid={Boolean(errorRango)}
              className="control"
              max={borrador.hasta || undefined}
              onChange={(e) => setBorrador({ ...borrador, desde: e.target.value })}
              type="date"
              value={borrador.desde}
            />
          </label>
          <label className="field">
            <span className="field__label">Hasta</span>
            <input
              aria-invalid={Boolean(errorRango)}
              className="control"
              min={borrador.desde || undefined}
              onChange={(e) => setBorrador({ ...borrador, hasta: e.target.value })}
              type="date"
              value={borrador.hasta}
            />
          </label>
          <label className="field">
            <span className="field__label">Aliado</span>
            <select
              className="control"
              onChange={(e) =>
                setBorrador({ ...borrador, aliadoId: e.target.value, servicioId: '' })
              }
              value={borrador.aliadoId}
            >
              <option value="">Todos los aliados</option>
              {aliados.map((aliado) => (
                <option key={aliado.id} value={aliado.id}>
                  {aliado.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Servicio</span>
            <select
              className="control"
              onChange={(e) => setBorrador({ ...borrador, servicioId: e.target.value })}
              value={borrador.servicioId}
            >
              <option value="">Todos los servicios</option>
              {serviciosVisibles.map((servicio) => (
                <option key={servicio.id} value={servicio.id}>
                  {borrador.aliadoId ? servicio.nombre : `${servicio.nombre} · ${servicio.aliado}`}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Especie</span>
            <select
              className="control"
              onChange={(e) => setBorrador({ ...borrador, especieId: e.target.value })}
              value={borrador.especieId}
            >
              <option value="">Todas</option>
              {especies.map((especie) => (
                <option key={especie.id} value={especie.id}>
                  {especie.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Estado de la cita</span>
            <select
              className="control"
              onChange={(e) =>
                setBorrador({ ...borrador, estado: e.target.value as Filtros['estado'] })
              }
              value={borrador.estado}
            >
              <option value="">Todos</option>
              {ESTADOS.map((estado) => (
                <option key={estado.valor} value={estado.valor}>
                  {estado.texto}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="admin-filters__foot">
          <span className="admin-filters__hint">
            {errorRango ? (
              <span className="field-error" role="alert">
                {errorRango}
              </span>
            ) : filtrosActivos ? (
              `${filtrosActivos} ${filtrosActivos === 1 ? 'filtro aplicado' : 'filtros aplicados'}`
            ) : (
              'Sin fechas se muestran los últimos 30 días.'
            )}
          </span>
          <div className="form-actions form-actions--left">
            <VetoButton
              disabled={!filtrosActivos && !Object.values(borrador).some(Boolean)}
              onClick={limpiar}
              type="button"
              variant="secondary"
            >
              Limpiar filtros
            </VetoButton>
            <VetoButton type="submit">Aplicar filtros</VetoButton>
          </div>
        </div>
      </form>

      {errorPdf && (
        <AlertBox tone="error" title="No se descargó el reporte">
          {errorPdf}
        </AlertBox>
      )}

      {error ? (
        <AlertBox tone="error" title="No se pudo cargar el dashboard">
          {error}{' '}
          <VetoButton onClick={() => void cargar(aplicados)} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : cargando && !datos ? (
        <div className="ally-kpis" aria-busy="true">
          {[0, 1, 2, 3].map((n) => (
            <article className="ally-kpi" key={n}>
              <span className="skeleton pet-skeleton-line" />
              <span className="skeleton pet-skeleton-line pet-skeleton-line--short" />
            </article>
          ))}
        </div>
      ) : datos && r ? (
        <div className={`admin-dashboard${cargando ? ' is-refreshing' : ''}`}>
          {sinCitas && (
            <AlertBox tone="info" title="Sin citas en este periodo">
              No hay citas que coincidan con los filtros. Las métricas de citas aparecen como
              &quot;Sin datos&quot; en lugar de cero.
            </AlertBox>
          )}

          <div className="ally-kpis">
            <article className="ally-kpi">
              <span className="ally-icon ally-icon--burgundy">●</span>
              <strong>{datos.actividadUsuarios.usuariosConSesion}</strong>
              <span>Usuarios con sesión activa ahora</span>
            </article>
            <article className="ally-kpi">
              <span className="ally-icon ally-icon--peach">▦</span>
              <strong>{r.totalCitas ?? '—'}</strong>
              <span>Citas en el periodo</span>
            </article>
            <article className="ally-kpi">
              <span className="ally-icon ally-icon--sage">✓</span>
              <strong>{porcentaje(r.tasaFinalizacion)}</strong>
              <span>Tasa de finalización</span>
            </article>
            <article className="ally-kpi">
              <span className="ally-icon ally-icon--honey">!</span>
              <strong>{porcentaje(r.tasaInasistencia)}</strong>
              <span>Tasa de inasistencia</span>
            </article>
          </div>

          <div className="admin-dashboard__row">
            <GraficoBarras
              datos={serie('serviciosMasSolicitados')}
              descripcion="Citas solicitadas por servicio en el periodo"
              titulo="Servicios más solicitados"
            />
            <section className="workspace-card admin-chart" aria-labelledby="rendimiento-titulo">
              <div className="admin-chart__head">
                <div>
                  <h2 id="rendimiento-titulo">Rendimiento</h2>
                  <p>Tasas sobre citas cerradas (finalizadas, no asistió y canceladas)</p>
                </div>
              </div>
              {sinCitas ? (
                <p className="admin-chart__state">Sin datos para los filtros seleccionados.</p>
              ) : (
                <dl className="admin-metrics">
                  {[
                    ['Finalizadas', r.citasFinalizadas, 'success'],
                    ['Agendadas', r.citasAgendadas, 'info'],
                    ['Pendientes', r.citasPendientes, 'warning'],
                    ['No asistió', r.citasNoAsistio, 'error'],
                    ['Canceladas', r.citasCanceladas, 'neutral'],
                  ].map(([texto, valor, tono]) => (
                    <div key={texto as string}>
                      <dt>
                        <StatusBadge tone={tono as 'success'}>{texto as string}</StatusBadge>
                      </dt>
                      <dd>{(valor as number | null) ?? '—'}</dd>
                    </div>
                  ))}
                  <div className="admin-metrics__total">
                    <dt>Tasa de cancelación</dt>
                    <dd>{porcentaje(r.tasaCancelacion)}</dd>
                  </div>
                </dl>
              )}
            </section>
          </div>

          <GraficoBarras
            datos={serie('citasPorFecha', diaMes)}
            descripcion="Fechas con citas dentro del periodo"
            orientacion="vertical"
            titulo="Citas por fecha"
          />

          <div className="admin-dashboard__row">
            <GraficoBarras
              datos={serie('citasPorHora').filter((dato) => dato.valor > 0)}
              descripcion="Horas con citas (hora de Colombia)"
              orientacion="vertical"
              titulo="Horas más ocupadas"
            />
            <GraficoBarras
              datos={serie('citasPorEstado', textoEstado)}
              descripcion="Distribución de las citas según su estado"
              titulo="Citas por estado"
            />
          </div>

          <section className="workspace-card admin-chart" aria-labelledby="actividad-titulo">
            <div className="admin-chart__head">
              <div>
                <h2 id="actividad-titulo">Actividad de usuarios</h2>
                <p>Personas con una sesión vigente en este momento, por tipo de cuenta</p>
              </div>
            </div>
            {datos.actividadUsuarios.porRol.length === 0 ? (
              <p className="admin-chart__state">Nadie tiene una sesión activa ahora.</p>
            ) : (
              <ul className="admin-roles">
                {datos.actividadUsuarios.porRol.map((item) => (
                  <li key={item.rol}>
                    <strong>{item.usuarios}</strong>
                    <span>{ROLES[item.rol] ?? item.rol}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </PanelShell>
  );
}
