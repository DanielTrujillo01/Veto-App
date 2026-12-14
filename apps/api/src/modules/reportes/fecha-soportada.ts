/**
 * Las consultas de reportes solo admiten fechas de los años 0001 a 9999. Fuera de ese calendario
 * PostgreSQL rechaza el valor, así que el filtro debe responder 400 antes de consultar.
 */
export function fechaSoportada(fecha: string): boolean {
  return /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(fecha);
}
