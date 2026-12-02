import { Module } from '@nestjs/common';
import { AliadosModule } from '../aliados/aliados.module';
import { CitasModule } from '../citas/citas.module';
import { IdentidadModule } from '../identidad/identidad.module';
import { MascotasModule } from '../mascotas/mascotas.module';
import { ServiciosModule } from '../servicios/servicios.module';
import { ConsultasController, ConsultasMascotaController } from './consultas.controller';
import { ConsultasRepository } from './consultas.repository';
import { ConsultasService } from './consultas.service';
import {
  HistoriaClinicaController,
  HistorialMascotaController,
  RegistroClinicoController,
} from './historia-clinica.controller';
import { HistoriaClinicaRepository } from './historia-clinica.repository';
import { HistoriaClinicaService } from './historia-clinica.service';

/**
 * Módulo clinica: consulta, signos clínicos, plan clínico, fotos y anotaciones de corrección.
 *
 * Tablas propias: consulta, consulta_signos_clinicos, consulta_plan_clinico, consulta_media,
 *                 consulta_control, consulta_anotacion (y la vista v_consulta_detalle)
 * Historias:      HU-014 (consultas del veterinario), 017, 037–043
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({ 
  imports: [IdentidadModule, AliadosModule, CitasModule, MascotasModule, ServiciosModule],
  controllers: [
    ConsultasController,
    ConsultasMascotaController,
    RegistroClinicoController,
    HistoriaClinicaController,
    HistorialMascotaController,
  ],
  providers: [
    ConsultasService,
    ConsultasRepository,
    HistoriaClinicaService,
    HistoriaClinicaRepository,
  ],
  exports: [ConsultasService],
})
export class ClinicaModule {}
