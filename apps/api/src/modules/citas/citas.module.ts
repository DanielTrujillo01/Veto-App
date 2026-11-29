import { Module, forwardRef } from '@nestjs/common';
import { CitasService } from './citas.service';
import { CitasController } from './citas.controller';
import { IdentidadModule } from '../identidad/identidad.module';

/**
 * Módulo citas: Agendamiento y ciclo de vida de la cita.
 *
 * Tablas propias: cita, historial_estado, seleccion_horario
 * Historias:      HU-029–034
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({
  imports: [forwardRef(() => IdentidadModule)],
  controllers: [CitasController],
  providers: [CitasService],
  exports: [CitasService],
})
export class CitasModule {}
