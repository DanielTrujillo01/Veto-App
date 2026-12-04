/** Cliente mínimo de la API de Veto. Toda llamada al backend pasa por aquí. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

// Las páginas que se renderizan en el servidor (p. ej. el perfil de una clínica) corren dentro del
// contenedor web, donde "localhost" no es la API: allí se usa API_URL_INTERNA si está definida.
const URL_BASE = typeof window === 'undefined' ? (process.env.API_URL_INTERNA ?? API_URL) : API_URL;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(`${URL_BASE}${ruta}`, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  if (!respuesta.ok) {
    const texto = await respuesta.text();
    let mensaje = texto || `La solicitud falló (${respuesta.status})`;
    let errores: Record<string, string> = {};

    try {
      const cuerpo: unknown = JSON.parse(texto);
      if (typeof cuerpo === 'object' && cuerpo !== null) {
        const respuestaApi = cuerpo as {
          message?: string | string[];
          errores?: Record<string, string>;
          errors?: Record<string, string[]>;
        };
        if (typeof respuestaApi.message === 'string') mensaje = respuestaApi.message;
        if (Array.isArray(respuestaApi.message)) mensaje = respuestaApi.message.join('. ');
        errores = respuestaApi.errores ?? {};
        for (const [campo, mensajes] of Object.entries(respuestaApi.errors ?? {})) {
          if (mensajes[0] && !errores[campo]) errores[campo] = mensajes[0];
        }
      }
    } catch {
      // Algunas respuestas de infraestructura no son JSON; se conserva el texto recibido.
    }

    throw new ApiError(respuesta.status, mensaje, errores);
  }
  if (respuesta.status === 204) return undefined as T;
  // Nest responde 200 con cuerpo vacío cuando el controlador devuelve null (p. ej. HU-090 sin
  // borrador de solicitud): se entrega null en lugar de fallar al leer JSON.
  const cuerpo = await respuesta.text();
  return (cuerpo ? JSON.parse(cuerpo) : null) as T;
}
