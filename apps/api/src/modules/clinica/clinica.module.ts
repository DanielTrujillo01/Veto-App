import { Module } from '@nestjs/common';
import { AliadosModule } from '../aliados/aliados.module';
import { CitasModule } from '../citas/citas.module';
import { IdentidadModule } from '../identidad/identidad.module';
import { ConsultasController } from './consultas.controller';
import { ConsultasRepository } from './consultas.repository';
import { ConsultasService } from './consultas.service';

/**
 * Módulo clinica: consulta, signos clínicos, plan clínico, fotos y anotaciones de corrección.
 *
 * Tablas propias: consulta, consulta_signos_clinicos, consulta_plan_clinico, consulta_media,
 *                 consulta_anotacion
 * Historias:      HU-014 (consultas del veterinario), 017, 037–040, 042, 043
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({
  imports: [IdentidadModule, AliadosModule, CitasModule],
  controllers: [ConsultasController],
  providers: [ConsultasService, ConsultasRepository],
  exports: [ConsultasService],
})
export class ClinicaModule {}
