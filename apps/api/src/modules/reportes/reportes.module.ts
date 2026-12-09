import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import { DashboardController } from './dashboard.controller';
import { DashboardPdfService } from './dashboard-pdf.service';
import { DashboardService } from './dashboard.service';
import { IndicadoresPilotoController } from './indicadores-piloto.controller';
import { IndicadoresPilotoService } from './indicadores-piloto.service';

/**
 * Módulo reportes: Dashboards y reportes (solo lectura sobre las vistas).
 *
 * Tablas propias: v_citas_reporte, v_ventas_productos
 * Historias:      HU-070, 071, 073, 074, 075, 077
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({
  imports: [IdentidadModule],
  controllers: [DashboardController, IndicadoresPilotoController],
  providers: [DashboardService, DashboardPdfService, IndicadoresPilotoService],
})
export class ReportesModule {}
