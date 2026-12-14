import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import { AliadosModule } from '../aliados/aliados.module';
import { DashboardController } from './dashboard.controller';
import { DashboardPdfService } from './dashboard-pdf.service';
import { DashboardService } from './dashboard.service';
import { IndicadoresPilotoController } from './indicadores-piloto.controller';
import { IndicadoresPilotoService } from './indicadores-piloto.service';
import { CitasAliadoController } from './citas-aliado.controller';
import { CitasAliadoService } from './citas-aliado.service';
import { VentasAliadoController } from './ventas-aliado.controller';
import { VentasAliadoService } from './ventas-aliado.service';

/**
 * Módulo reportes: Dashboards y reportes (solo lectura sobre las vistas).
 *
 * Tablas propias: v_citas_reporte, v_ventas_productos
 * Historias:      HU-070–072, 073–075, 077
 *
 * Regla: solo este módulo escribe en sus tablas. Si otro módulo necesita un dato,
 * lo pide a través de un servicio exportado por este módulo, nunca con SQL directo.
 */
@Module({
  imports: [IdentidadModule, AliadosModule],
  controllers: [
    DashboardController,
    IndicadoresPilotoController,
    CitasAliadoController,
    VentasAliadoController,
  ],
  providers: [
    DashboardService,
    DashboardPdfService,
    IndicadoresPilotoService,
    CitasAliadoService,
    VentasAliadoService,
  ],
})
export class ReportesModule {}
