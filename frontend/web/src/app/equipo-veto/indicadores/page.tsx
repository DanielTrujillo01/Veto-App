'use client';

/**
 * HU-071 · Indicadores de éxito del piloto.
 *
 * API (rol EQUIPO_VETO): GET /admin/reportes/indicadores-piloto?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
 *   → { periodo, indicadores: { aliadosActivos, citasAgendadas, citasFinalizadas,
 *        tutoresRecurrentes, satisfaccion: { disponible, valor, razon } } }
 *
 * Cada tarjeta explica cómo se calcula el indicador (la misma definición del backend). Los que
 * aún no tienen fuente (satisfacción y aliados que pagan) se muestran como "No disponible" o
 * "Pendiente de definición", nunca con una cifra inventada.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import {
  FICHA_EQUIPO_VETO,
  fechaCorta,
  gruposEquipoVeto,
  hoyISO,
  mensajeAdmin,
} from '@/components/equipo-veto/menu';
import { AlertBox, StatusBadge, VetoButton } from '@/components/ui/veto-components';
import { api } from '@/lib/api';

type Indicadores = {
  periodo: { desde: string; hasta: string };
  indicadores: {
    aliadosActivos: number;
    citasAgendadas: number;
    citasFinalizadas: number;
    tutoresRecurrentes: number;
    satisfaccion: { disponible: boolean; valor: number | null; razon?: string };
  };
};

type Periodo = { desde: string; hasta: string };

const inicioDeMes = () => `${hoyISO().slice(0, 8)}01`;

const ATAJOS: { id: string; texto: string; periodo: () => Periodo }[] = [
  { id: '7', texto: 'Últimos 7 días', periodo: () => ({ desde: hoyISO(-6), hasta: hoyISO() }) },
  { id: '30', texto: 'Últimos 30 días', periodo: () => ({ desde: hoyISO(-29), hasta: hoyISO() }) },
  { id: '90', texto: 'Últimos 90 días', periodo: () => ({ desde: hoyISO(-89), hasta: hoyISO() }) },
  { id: 'mes', texto: 'Este mes', periodo: () => ({ desde: inicioDeMes(), hasta: hoyISO() }) },
];

const TARJETAS: {
  clave: 'aliadosActivos' | 'citasAgendadas' | 'citasFinalizadas' | 'tutoresRecurrentes';
  titulo: string;
  definicion: string;
  tono: 'burgundy' | 'peach' | 'sage' | 'honey';
}[] = [
  {
    clave: 'aliadosActivos',
    titulo: 'Aliados activos',
    definicion: 'Aliados registrados dentro del periodo que hoy siguen activos (aliado y cuenta).',
    tono: 'burgundy',
  },
  {
    clave: 'citasAgendadas',
    titulo: 'Citas agendadas',
    definicion: 'Citas con inicio en el periodo que hoy están en estado agendada.',
    tono: 'peach',
  },
  {
    clave: 'citasFinalizadas',
    titulo: 'Citas finalizadas',
    definicion: 'Citas con inicio en el periodo que el aliado marcó como finalizadas.',
    tono: 'sage',
  },
  {
    clave: 'tutoresRecurrentes',
    titulo: 'Tutores recurrentes',
    definicion: 'Tutores activos con al menos una cita agendada dentro del periodo.',
    tono: 'honey',
  },
];

export default function IndicadoresPiloto() {
  const router = useRouter();
  const [atajo, setAtajo] = useState('30');
  const [borrador, setBorrador] = useState<Periodo>(ATAJOS[1].periodo());
  const [errorRango, setErrorRango] = useState('');
  const [datos, setDatos] = useState<Indicadores | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [periodo, setPeriodo] = useState<Periodo>(ATAJOS[1].periodo());
  const solicitud = useRef(0);

  const cargar = useCallback(async ({ desde, hasta }: Periodo) => {
    const numero = ++solicitud.current;
    setCargando(true);
    setError('');
    try {
      const respuesta = await api<Indicadores>(
        `/admin/reportes/indicadores-piloto?desde=${desde}&hasta=${hasta}`,
      );
      if (numero === solicitud.current) setDatos(respuesta);
    } catch (causa) {
      if (numero !== solicitud.current) return;
      setDatos(null);
      setError(mensajeAdmin(causa, 'No pudimos calcular los indicadores. Inténtalo de nuevo.'));
    } finally {
      if (numero === solicitud.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(periodo);
  }, [periodo, cargar]);

  function elegirAtajo(id: string) {
    const elegido = ATAJOS.find((item) => item.id === id);
    if (!elegido) return;
    const nuevo = elegido.periodo();
    setAtajo(id);
    setBorrador(nuevo);
    setErrorRango('');
    setPeriodo(nuevo);
  }

  function aplicar(evento: FormEvent) {
    evento.preventDefault();
    if (!borrador.desde || !borrador.hasta) {
      setErrorRango('Elige la fecha inicial y la final.');
      return;
    }
    if (borrador.desde > borrador.hasta) {
      setErrorRango('La fecha final debe ser igual o posterior a la inicial.');
      return;
    }
    setErrorRango('');
    setAtajo('');
    setPeriodo({ ...borrador });
  }

  const ind = datos?.indicadores;
  const maximoCitas = ind ? Math.max(ind.citasAgendadas, ind.citasFinalizadas) : 0;

  return (
    <PanelShell
      acciones={
        datos ? (
          <StatusBadge tone="neutral">
            {fechaCorta(datos.periodo.desde)} – {fechaCorta(datos.periodo.hasta)}
          </StatusBadge>
        ) : undefined
      }
      ficha={FICHA_EQUIPO_VETO}
      grupos={gruposEquipoVeto('indicadores', router.push)}
      leyenda="Equipo Veto"
      titulo="Indicadores del piloto"
    >
      <p className="workspace-card__intro">
        Métricas de éxito del piloto de Veto. Cada indicador muestra cómo se calcula para que puedas
        contrastarlo con los registros de origen.
      </p>

      <form className="workspace-card admin-period" noValidate onSubmit={aplicar}>
        <div aria-label="Periodos rápidos" className="admin-segmented" role="group">
          {ATAJOS.map((item) => (
            <button
              aria-pressed={atajo === item.id}
              className={atajo === item.id ? 'is-active' : ''}
              key={item.id}
              onClick={() => elegirAtajo(item.id)}
              type="button"
            >
              {item.texto}
            </button>
          ))}
        </div>
        <div className="admin-period__custom">
          <label className="field">
            <span className="field__label">Desde</span>
            <input
              className="control"
              onChange={(e) => setBorrador({ ...borrador, desde: e.target.value })}
              type="date"
              value={borrador.desde}
            />
          </label>
          <label className="field">
            <span className="field__label">Hasta</span>
            <input
              className="control"
              onChange={(e) => setBorrador({ ...borrador, hasta: e.target.value })}
              type="date"
              value={borrador.hasta}
            />
          </label>
          <VetoButton type="submit" variant="secondary">
            Aplicar periodo
          </VetoButton>
        </div>
        {errorRango && (
          <span className="field-error" role="alert">
            {errorRango}
          </span>
        )}
      </form>

      {error ? (
        <AlertBox tone="error" title="No se pudieron calcular los indicadores">
          {error}{' '}
          <VetoButton onClick={() => void cargar(periodo)} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      ) : !ind ? (
        <div className="admin-indicators" aria-busy="true">
          {[0, 1, 2, 3].map((n) => (
            <article className="admin-indicator" key={n}>
              <span className="skeleton pet-skeleton-line" />
              <span className="skeleton pet-skeleton-line pet-skeleton-line--short" />
            </article>
          ))}
        </div>
      ) : (
        <>
          <div className={`admin-indicators${cargando ? ' is-refreshing' : ''}`}>
            {TARJETAS.map((tarjeta) => (
              <article className="admin-indicator" key={tarjeta.clave}>
                <span className={`admin-indicator__bar admin-indicator__bar--${tarjeta.tono}`} />
                <h2>{tarjeta.titulo}</h2>
                <strong>{ind[tarjeta.clave].toLocaleString('es-CO')}</strong>
                <p>{tarjeta.definicion}</p>
              </article>
            ))}
          </div>

          <div className="admin-dashboard__row">
            <section className="workspace-card admin-funnel" aria-labelledby="citas-titulo">
              <h2 id="citas-titulo">Citas del periodo</h2>
              <p className="workspace-card__intro">
                Citas agendadas (por atender) frente a citas ya finalizadas, con inicio en el
                periodo.
              </p>
              {maximoCitas === 0 ? (
                <p className="admin-chart__state">No hubo citas agendadas ni finalizadas.</p>
              ) : (
                [
                  ['Agendadas', ind.citasAgendadas, ''],
                  ['Finalizadas', ind.citasFinalizadas, 'is-sage'],
                ].map(([etiqueta, valor, clase]) => (
                  <div className="admin-funnel__row" key={etiqueta}>
                    <span>{etiqueta}</span>
                    <span
                      aria-label={`${etiqueta}: ${valor} citas`}
                      className="admin-hbars__track"
                      role="img"
                    >
                      <i
                        className={clase as string}
                        style={{ width: `${((valor as number) / maximoCitas) * 100}%` }}
                      />
                    </span>
                    <strong>{(valor as number).toLocaleString('es-CO')}</strong>
                  </div>
                ))
              )}
            </section>

            <section className="workspace-card admin-pending" aria-labelledby="pendientes-titulo">
              <h2 id="pendientes-titulo">Indicadores sin fuente de datos</h2>
              <ul>
                <li>
                  <div>
                    <strong>Satisfacción</strong>
                    <p>
                      {ind.satisfaccion.disponible && ind.satisfaccion.valor !== null
                        ? `${ind.satisfaccion.valor}`
                        : 'Aún no hay una fuente activa de encuestas o reseñas que el backend use para medirla.'}
                    </p>
                  </div>
                  <StatusBadge tone={ind.satisfaccion.disponible ? 'success' : 'neutral'}>
                    {ind.satisfaccion.disponible ? 'Disponible' : 'No disponible'}
                  </StatusBadge>
                </li>
                <li>
                  <div>
                    <strong>Aliados que pagan</strong>
                    <p>
                      El piloto aún no registra planes ni pagos de aliados. Se mostrará cuando el
                      cliente defina el modelo de cobro.
                    </p>
                  </div>
                  <StatusBadge tone="warning">Pendiente de definición</StatusBadge>
                </li>
              </ul>
            </section>
          </div>
        </>
      )}
    </PanelShell>
  );
}
