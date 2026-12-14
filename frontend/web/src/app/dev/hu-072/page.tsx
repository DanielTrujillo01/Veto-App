import { redirect } from 'next/navigation';

/** HU-072: la pantalla ahora vive en el panel del aliado; se conserva la ruta antigua. */
export default function Redireccion() {
  redirect('/panel/aliado?seccion=ventas');
}
