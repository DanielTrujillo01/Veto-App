import type { Metadata } from 'next';
import PqrsForm from './PqrsForm';

export const metadata: Metadata = {
  title: 'Ayuda y PQRS | Veto',
  description: 'Comunícate con el Equipo Veto y continúa la conversación por correo.',
};

export default function PqrsPage() {
  return <PqrsForm />;
}
