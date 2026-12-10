import { Module } from '@nestjs/common';
import { AliadosModule } from '../aliados/aliados.module';
import { IdentidadModule } from '../identidad/identidad.module';
import { ComercioModule } from '../comercio/comercio.module';
import { ServiciosModule } from '../servicios/servicios.module';
import { AdopcionModule } from '../adopcion/adopcion.module';
import { ResenasModule } from '../resenas/resenas.module';
import { AdminFundacionesController } from './fundaciones.controller';
import { AdminFundacionesService } from './fundaciones.service';
import { AdminCuentasController } from './cuentas.controller';
import { AdminCuentasService } from './cuentas.service';
import { AdminModeracionController } from './moderacion.controller';
import { AdminModeracionService } from './moderacion.service';

/**
 * Módulo admin: Moderación y estado de cuentas del Equipo Veto.
 *
 * Tablas propias: accion_admin
 * Historias:      HU-065, 066, 067
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({
  imports: [
    IdentidadModule,
    AliadosModule,
    ComercioModule,
    ServiciosModule,
    AdopcionModule,
    ResenasModule,
  ],
  controllers: [AdminFundacionesController, AdminModeracionController, AdminCuentasController],
  providers: [AdminFundacionesService, AdminModeracionService, AdminCuentasService],
})
export class AdminModule {}
