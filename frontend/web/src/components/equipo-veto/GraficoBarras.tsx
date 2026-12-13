'use client';

/**
 * HU-077 · Gráfico de barras de una sola serie (un solo tono burgundy, sin leyenda): cada barra
 * lleva su etiqueta y su valor, muestra un tooltip al pasar el cursor o enfocarla con el teclado
 * y el gráfico se puede ver como tabla. Sin datos o con error muestra el estado correspondiente
 * en lugar de barras vacías.
 */

import { useState } from 'react';

export type DatoGrafico = { clave: string; etiqueta: string; valor: number; detalle?: string };

export function GraficoBarras({
  titulo,
  descripcion,
  datos,
  orientacion = 'horizontal',
  unidad = 'citas',
  error,
}: {
  titulo: string;
  descripcion?: string;
  datos: DatoGrafico[];
  orientacion?: 'horizontal' | 'vertical';
  unidad?: string;
  error?: string;
}) {
  const [verTabla, setVerTabla] = useState(false);
  const [activo, setActivo] = useState<string | null>(null);
  const maximo = Math.max(1, ...datos.map((dato) => dato.valor));
  const total = datos.reduce((suma, dato) => suma + dato.valor, 0);
  const id = `grafico-${titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <section aria-labelledby={id} className="workspace-card admin-chart">
      <div className="admin-chart__head">
        <div>
          <h2 id={id}>{titulo}</h2>
          {descripcion && <p>{descripcion}</p>}
        </div>
        {datos.length > 0 && !error && (
          <button
            aria-pressed={verTabla}
            className="admin-chart__toggle"
            onClick={() => setVerTabla((valor) => !valor)}
            type="button"
          >
            {verTabla ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        )}
      </div>

      {error ? (
        <p className="admin-chart__state admin-chart__state--error" role="alert">
          {error}
        </p>
      ) : datos.length === 0 ? (
        <p className="admin-chart__state">Sin registros para los filtros seleccionados.</p>
      ) : verTabla ? (
        <table className="admin-table admin-table--compact">
          <thead>
            <tr>
              <th scope="col">Categoría</th>
              <th className="is-number" scope="col">
                {unidad[0].toUpperCase() + unidad.slice(1)}
              </th>
            </tr>
          </thead>
          <tbody>
            {datos.map((dato) => (
              <tr key={dato.clave}>
                <td>{dato.etiqueta}</td>
                <td className="is-number">{dato.valor}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="is-number">{total}</td>
            </tr>
          </tfoot>
        </table>
      ) : orientacion === 'horizontal' ? (
        <ul className="admin-hbars">
          {datos.map((dato) => (
            <li
              key={dato.clave}
              onMouseEnter={() => setActivo(dato.clave)}
              onMouseLeave={() => setActivo(null)}
            >
              <span className="admin-hbars__label" title={dato.etiqueta}>
                {dato.etiqueta}
              </span>
              <span
                aria-label={`${dato.etiqueta}: ${dato.valor} ${unidad}`}
                className="admin-hbars__track"
                onBlur={() => setActivo(null)}
                onFocus={() => setActivo(dato.clave)}
                role="img"
                tabIndex={0}
              >
                <i
                  style={{
                    width: `${(dato.valor / maximo) * 100}%`,
                    minWidth: dato.valor > 0 ? 4 : 0,
                  }}
                />
                {activo === dato.clave && (
                  <span className="admin-tooltip" role="tooltip">
                    <strong>{dato.etiqueta}</strong>
                    {dato.valor} {unidad}
                    {total > 0 && ` · ${Math.round((dato.valor / total) * 100)} %`}
                    {dato.detalle && <small>{dato.detalle}</small>}
                  </span>
                )}
              </span>
              <span className="admin-hbars__value">{dato.valor}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="admin-vbars" role="list">
          {datos.map((dato, indice) => {
            // Con muchas columnas solo se rotulan algunas para que las etiquetas no se monten.
            const paso = Math.ceil(datos.length / 8);
            const rotulada = indice % paso === 0 || indice === datos.length - 1;
            return (
              <div
                className="admin-vbars__col"
                key={dato.clave}
                onMouseEnter={() => setActivo(dato.clave)}
                onMouseLeave={() => setActivo(null)}
                role="listitem"
              >
                <span
                  aria-label={`${dato.etiqueta}: ${dato.valor} ${unidad}`}
                  className="admin-vbars__track"
                  onBlur={() => setActivo(null)}
                  onFocus={() => setActivo(dato.clave)}
                  role="img"
                  tabIndex={0}
                >
                  <i
                    style={{
                      height: dato.valor > 0 ? `${Math.max((dato.valor / maximo) * 100, 2)}%` : 0,
                    }}
                  />
                  {activo === dato.clave && (
                    <span className="admin-tooltip admin-tooltip--top" role="tooltip">
                      <strong>{dato.etiqueta}</strong>
                      {dato.valor} {unidad}
                    </span>
                  )}
                </span>
                <small aria-hidden="true">{rotulada ? dato.etiqueta : ''}</small>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
