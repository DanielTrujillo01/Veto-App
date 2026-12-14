'use client';

/**
 * HU-067 (incluye HU-065) · Gestión del estado de las cuentas de usuario.
 *
 * API (rol EQUIPO_VETO):
 *   GET   /admin/cuentas?estado=ACTIVA|SUSPENDIDA|ELIMINADA → { cuentas: Cuenta[] }
 *   PATCH /admin/cuentas/:usuarioId/estado { estado: 'ACTIVA'|'SUSPENDIDA', motivo? }
 *         → { cuenta: { id, estado }, aliado: { id, estado } | null }
 *
 * Suspender exige motivo; una cuenta suspendida no puede iniciar sesión y, si tiene un aliado
 * asociado, el aliado también queda suspendido y deja de aparecer para nuevas operaciones. Al
 * reactivar se restaura el aliado si se suspendió por esta cuenta. Cada cambio queda registrado
 * con responsable, fecha y motivo. Nadie puede cambiar el estado de su propia cuenta (403).
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PanelShell } from '@/components/panel/PanelShell';
import {
  FICHA_EQUIPO_VETO,
  fechaCorta,
  gruposEquipoVeto,
  mensajeAdmin,
} from '@/components/equipo-veto/menu';
import {
  AlertBox,
  formatearCelular,
  StatusBadge,
  VetoButton,
} from '@/components/ui/veto-components';
import { api, ApiError } from '@/lib/api';

type EstadoCuenta = 'ACTIVA' | 'SUSPENDIDA' | 'ELIMINADA';

type Cuenta = {
  id: string;
  nombre: string;
  celular: string;
  correo: string;
  rol: 'TUTOR' | 'ALIADO' | 'VETERINARIO' | 'EQUIPO_VETO';
  estado: EstadoCuenta;
  creadoEn: string;
  aliadoId: string | null;
  tipoAliado: string | null;
  nombreAliado: string | null;
  estadoAliado: string | null;
};

const ESTADOS: { valor: EstadoCuenta; texto: string; tono: 'success' | 'error' | 'neutral' }[] = [
  { valor: 'ACTIVA', texto: 'Activa', tono: 'success' },
  { valor: 'SUSPENDIDA', texto: 'Suspendida', tono: 'error' },
  { valor: 'ELIMINADA', texto: 'Eliminada', tono: 'neutral' },
];

const ROLES: Record<Cuenta['rol'], string> = {
  TUTOR: 'Tutor',
  ALIADO: 'Aliado',
  VETERINARIO: 'Veterinario',
  EQUIPO_VETO: 'Equipo Veto',
};

const TIPOS_ALIADO: Record<string, string> = {
  CLINICA: 'Clínica',
  VET_INDEPENDIENTE: 'Veterinario independiente',
  TIENDA: 'Tienda',
  FUNDACION: 'Fundación',
};

const ESTADOS_ALIADO: Record<string, string> = {
  ACTIVO: 'activo',
  SUSPENDIDO: 'suspendido',
  PENDIENTE: 'pendiente de aprobación',
  RECHAZADO: 'rechazado',
};

export default function GestionCuentas() {
  const router = useRouter();
  const [estado, setEstado] = useState<'' | EstadoCuenta>('');
  const [rol, setRol] = useState<'' | Cuenta['rol']>('');
  const [busqueda, setBusqueda] = useState('');
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [error, setError] = useState('');
  const [accion, setAccion] = useState<{ cuenta: Cuenta; estado: 'ACTIVA' | 'SUSPENDIDA' } | null>(
    null,
  );
  const [motivo, setMotivo] = useState('');
  const [errorMotivo, setErrorMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<{ tono: 'success' | 'error'; texto: string } | null>(
    null,
  );

  const cargar = useCallback(async () => {
    setCuentas(null);
    setError('');
    try {
      const respuesta = await api<{ cuentas: Cuenta[] }>(
        `/admin/cuentas${estado ? `?estado=${estado}` : ''}`,
      );
      setCuentas(respuesta.cuentas);
    } catch (causa) {
      setCuentas([]);
      setError(mensajeAdmin(causa, 'No pudimos cargar las cuentas.'));
    }
  }, [estado]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return (cuentas ?? []).filter(
      (cuenta) =>
        (!rol || cuenta.rol === rol) &&
        (!termino ||
          [cuenta.nombre, cuenta.correo, cuenta.celular, cuenta.nombreAliado ?? '']
            .join(' ')
            .toLowerCase()
            .includes(termino)),
    );
  }, [cuentas, rol, busqueda]);

  const resumen = useMemo(() => {
    const lista = cuentas ?? [];
    return {
      total: lista.length,
      activas: lista.filter((c) => c.estado === 'ACTIVA').length,
      suspendidas: lista.filter((c) => c.estado === 'SUSPENDIDA').length,
      aliados: lista.filter((c) => c.aliadoId).length,
    };
  }, [cuentas]);

  function abrir(cuenta: Cuenta, nuevo: 'ACTIVA' | 'SUSPENDIDA') {
    setAccion({ cuenta, estado: nuevo });
    setMotivo('');
    setErrorMotivo('');
    setResultado(null);
  }

  async function confirmar() {
    if (!accion) return;
    if (accion.estado === 'SUSPENDIDA' && !motivo.trim()) {
      setErrorMotivo('El motivo es obligatorio para suspender una cuenta.');
      return;
    }
    setGuardando(true);
    try {
      const respuesta = await api<{
        cuenta: { id: string; estado: EstadoCuenta };
        aliado: { id: string; estado: string } | null;
      }>(`/admin/cuentas/${accion.cuenta.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: accion.estado,
          ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
        }),
      });
      setCuentas((actuales) =>
        (actuales ?? [])
          .map((cuenta) =>
            cuenta.id === accion.cuenta.id
              ? {
                  ...cuenta,
                  estado: respuesta.cuenta.estado,
                  estadoAliado: respuesta.aliado?.estado ?? cuenta.estadoAliado,
                }
              : cuenta,
          )
          .filter((cuenta) => !estado || cuenta.estado === estado),
      );
      const suspendida = accion.estado === 'SUSPENDIDA';
      const extraAliado = respuesta.aliado
        ? ` Su perfil de aliado quedó ${ESTADOS_ALIADO[respuesta.aliado.estado] ?? respuesta.aliado.estado.toLowerCase()}.`
        : '';
      setResultado({
        tono: 'success',
        texto: `${accion.cuenta.nombre} ${suspendida ? 'ya no puede iniciar sesión' : 'puede volver a iniciar sesión'}.${extraAliado} El cambio quedó registrado con tu nombre, la fecha y el motivo.`,
      });
      setAccion(null);
    } catch (causa) {
      if (causa instanceof ApiError && causa.fieldErrors.motivo) {
        setErrorMotivo(causa.fieldErrors.motivo);
      } else {
        setResultado({
          tono: 'error',
          texto: mensajeAdmin(causa, 'No pudimos cambiar el estado. Inténtalo de nuevo.'),
        });
        setAccion(null);
      }
    } finally {
      setGuardando(false);
    }
  }

  return (
    <PanelShell
      acciones={
        <StatusBadge tone={resumen.suspendidas ? 'warning' : 'success'}>
          {cuentas === null
            ? 'Cargando…'
            : `${resumen.suspendidas} ${resumen.suspendidas === 1 ? 'suspendida' : 'suspendidas'}`}
        </StatusBadge>
      }
      ficha={FICHA_EQUIPO_VETO}
      grupos={gruposEquipoVeto('cuentas', router.push)}
      leyenda="Equipo Veto"
      titulo="Cuentas de usuarios"
    >
      <p className="workspace-card__intro">
        Suspende o reactiva cuentas de tutores, veterinarios y aliados. Una cuenta suspendida no
        puede iniciar sesión y, si es un aliado, deja de aparecer para nuevas citas y compras.
      </p>

      <div className="ally-kpis admin-kpis--compact">
        {[
          ['Cuentas', resumen.total, 'burgundy'],
          ['Activas', resumen.activas, 'sage'],
          ['Suspendidas', resumen.suspendidas, 'peach'],
          ['Con perfil de aliado', resumen.aliados, 'honey'],
        ].map(([textoKpi, valor, tono]) => (
          <article className="ally-kpi" key={textoKpi as string}>
            <span className={`admin-dot admin-dot--${tono as string}`} aria-hidden="true" />
            <strong>{cuentas === null ? '—' : (valor as number)}</strong>
            <span>
              {textoKpi as string}
              {estado ? ` (${ESTADOS.find((e) => e.valor === estado)?.texto.toLowerCase()})` : ''}
            </span>
          </article>
        ))}
      </div>

      <div className="admin-toolbar">
        <div aria-label="Filtrar por estado" className="admin-segmented" role="group">
          {[{ valor: '' as const, texto: 'Todas' }, ...ESTADOS].map((item) => (
            <button
              aria-pressed={estado === item.valor}
              className={estado === item.valor ? 'is-active' : ''}
              key={item.valor || 'todas'}
              onClick={() => setEstado(item.valor)}
              type="button"
            >
              {item.texto}
            </button>
          ))}
        </div>
        <div className="admin-toolbar__fields">
          <label className="field">
            <span className="sr-only">Tipo de cuenta</span>
            <select
              className="control"
              onChange={(e) => setRol(e.target.value as '' | Cuenta['rol'])}
              value={rol}
            >
              <option value="">Todos los tipos</option>
              {Object.entries(ROLES).map(([valor, textoRol]) => (
                <option key={valor} value={valor}>
                  {textoRol}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="sr-only">Buscar cuenta</span>
            <input
              className="control"
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre, correo o celular"
              type="search"
              value={busqueda}
            />
          </label>
        </div>
      </div>

      {resultado && (
        <AlertBox
          tone={resultado.tono}
          title={resultado.tono === 'success' ? 'Estado actualizado' : 'No se cambió el estado'}
        >
          {resultado.texto}
        </AlertBox>
      )}
      {error && (
        <AlertBox tone="error" title="No se pudieron cargar las cuentas">
          {error}{' '}
          <VetoButton onClick={() => void cargar()} variant="secondary">
            Reintentar
          </VetoButton>
        </AlertBox>
      )}

      <section className="workspace-card admin-list">
        {cuentas === null ? (
          <div className="workspace-loading">
            <span className="skeleton pet-skeleton-line" />
            <span className="skeleton pet-skeleton-line" />
            <span className="skeleton pet-skeleton-line pet-skeleton-line--short" />
          </div>
        ) : visibles.length === 0 ? (
          <div className="empty-state empty-state--compact">
            <h3>No hay cuentas con estos filtros</h3>
            <p>Prueba con otro estado, tipo de cuenta o búsqueda.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Usuario</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Registro</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((cuenta) => {
                  const badge = ESTADOS.find((e) => e.valor === cuenta.estado) ?? ESTADOS[0];
                  const abierta = accion?.cuenta.id === cuenta.id;
                  return (
                    <Fragment key={cuenta.id}>
                      <tr className={abierta ? 'is-active' : ''}>
                        <td>
                          <strong>{cuenta.nombre}</strong>
                          <small>
                            {cuenta.correo} · {formatearCelular(cuenta.celular)}
                          </small>
                        </td>
                        <td>
                          {ROLES[cuenta.rol]}
                          {cuenta.nombreAliado && (
                            <small>
                              {TIPOS_ALIADO[cuenta.tipoAliado ?? ''] ?? cuenta.tipoAliado}:{' '}
                              {cuenta.nombreAliado}
                              {cuenta.estadoAliado &&
                                ` (${ESTADOS_ALIADO[cuenta.estadoAliado] ?? cuenta.estadoAliado.toLowerCase()})`}
                            </small>
                          )}
                        </td>
                        <td>
                          <StatusBadge tone={badge.tono}>{badge.texto}</StatusBadge>
                        </td>
                        <td>{fechaCorta(cuenta.creadoEn)}</td>
                        <td className="is-number">
                          {cuenta.estado === 'ACTIVA' && cuenta.rol !== 'EQUIPO_VETO' && (
                            <button
                              className="admin-action admin-action--error"
                              onClick={() => abrir(cuenta, 'SUSPENDIDA')}
                              type="button"
                            >
                              Suspender
                            </button>
                          )}
                          {cuenta.estado === 'SUSPENDIDA' && (
                            <button
                              className="admin-action admin-action--success"
                              onClick={() => abrir(cuenta, 'ACTIVA')}
                              type="button"
                            >
                              Reactivar
                            </button>
                          )}
                        </td>
                      </tr>
                      {abierta && accion && (
                        <tr className="admin-table__confirm">
                          <td colSpan={5}>
                            <div
                              aria-labelledby="confirmar-cuenta"
                              className="admin-detail__confirm"
                              role="dialog"
                            >
                              <strong id="confirmar-cuenta">
                                {accion.estado === 'SUSPENDIDA'
                                  ? `¿Suspender la cuenta de ${cuenta.nombre}?`
                                  : `¿Reactivar la cuenta de ${cuenta.nombre}?`}
                              </strong>
                              <p>
                                {accion.estado === 'SUSPENDIDA'
                                  ? `No podrá iniciar sesión y se cerrarán sus sesiones abiertas.${cuenta.nombreAliado ? ` ${cuenta.nombreAliado} también quedará suspendido y no recibirá nuevas citas ni pedidos.` : ''}`
                                  : `Podrá volver a iniciar sesión.${cuenta.nombreAliado ? ` Si ${cuenta.nombreAliado} se suspendió por esta cuenta, también se reactivará.` : ''}`}{' '}
                                El cambio queda registrado con tu nombre y la fecha.
                              </p>
                              <label className="field">
                                <span className="field__label">
                                  Motivo{' '}
                                  {accion.estado === 'SUSPENDIDA' ? <span>*</span> : '(opcional)'}
                                </span>
                                <textarea
                                  aria-invalid={Boolean(errorMotivo)}
                                  className="control admin-textarea"
                                  maxLength={500}
                                  onChange={(e) => {
                                    setMotivo(e.target.value);
                                    setErrorMotivo('');
                                  }}
                                  placeholder={
                                    accion.estado === 'SUSPENDIDA'
                                      ? 'Ej.: incumplimientos reiterados de citas confirmadas'
                                      : 'Ej.: el aliado corrigió la información reportada'
                                  }
                                  rows={3}
                                  value={motivo}
                                />
                                {errorMotivo && (
                                  <span className="field-error" role="alert">
                                    {errorMotivo}
                                  </span>
                                )}
                              </label>
                              <div className="form-actions form-actions--left">
                                <VetoButton
                                  disabled={guardando}
                                  onClick={() => setAccion(null)}
                                  variant="secondary"
                                >
                                  Cancelar
                                </VetoButton>
                                <VetoButton loading={guardando} onClick={() => void confirmar()}>
                                  {accion.estado === 'SUSPENDIDA'
                                    ? 'Sí, suspender'
                                    : 'Sí, reactivar'}
                                </VetoButton>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PanelShell>
  );
}
