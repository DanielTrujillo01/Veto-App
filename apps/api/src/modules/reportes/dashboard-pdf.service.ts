import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { DashboardService } from './dashboard.service';

type ReporteDashboard = Awaited<ReturnType<DashboardService['consultar']>>;
type DatoGrafico = { categoria: string; valor: number };

const MARGEN = 44;
const ALTO_PAGINA = 841.89;
const COLOR_TEXTO = '#1F2933';
const COLOR_SECUNDARIO = '#52616B';
const COLOR_ACENTO = '#176B67';
const COLOR_FONDO_BARRA = '#E5EEEC';

@Injectable()
export class DashboardPdfService {
  constructor(private readonly dashboard: DashboardService) {}

  async generar(filtros: Parameters<DashboardService['consultar']>[0]): Promise<Buffer> {
    const reporte = await this.dashboard.consultar(filtros);
    return this.renderizar(reporte);
  }

  private renderizar(reporte: ReporteDashboard): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const documento = new PDFDocument({
        size: 'A4',
        margins: { top: MARGEN, right: MARGEN, bottom: MARGEN + 18, left: MARGEN },
        bufferPages: true,
        info: { Title: 'Reporte del dashboard Veto', Author: 'Equipo Veto' },
      });
      const partes: Buffer[] = [];

      documento.on('data', (parte: Buffer | Uint8Array) => partes.push(Buffer.from(parte)));
      documento.on('error', reject);
      documento.on('end', () => resolve(Buffer.concat(partes)));

      try {
        this.construirDocumento(documento, reporte);
        this.agregarNumerosPagina(documento);
        documento.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  private construirDocumento(documento: PDFKit.PDFDocument, reporte: ReporteDashboard): void {
    documento
      .font('Helvetica-Bold')
      .fontSize(19)
      .fillColor(COLOR_TEXTO)
      .text('Reporte del dashboard Veto');
    documento.moveDown(0.35);
    documento
      .font('Helvetica')
      .fontSize(9)
      .fillColor(COLOR_SECUNDARIO)
      .text(`Generado: ${this.formatearFecha(reporte.consultadoEn)}`);
    documento.text(`Periodo: ${reporte.periodo.desde} a ${reporte.periodo.hasta} (America/Bogota)`);

    this.tituloSeccion(documento, 'Filtros aplicados');
    const filtros: [string, string][] = [
      ['Servicio', reporte.filtros.servicioId ?? 'Todos'],
      ['Aliado', reporte.filtros.aliadoId ?? 'Todos'],
      ['Especie', reporte.filtros.especieId?.toString() ?? 'Todas'],
      ['Estado', reporte.filtros.estado ?? 'Todos'],
    ];
    for (const [etiqueta, valor] of filtros) {
      this.lineaTexto(documento, `${etiqueta}: ${valor}`);
    }

    this.tituloSeccion(documento, 'Actividad y rendimiento');
    this.lineaTexto(
      documento,
      `Usuarios con sesión vigente: ${reporte.actividadUsuarios.usuariosConSesion}`,
    );
    this.lineaTexto(documento, `Citas del periodo: ${this.valor(reporte.rendimiento.totalCitas)}`);
    this.lineaTexto(
      documento,
      `Citas finalizadas: ${this.valor(reporte.rendimiento.citasFinalizadas)}`,
    );
    this.lineaTexto(
      documento,
      `Citas no asistidas: ${this.valor(reporte.rendimiento.citasNoAsistio)}`,
    );
    this.lineaTexto(
      documento,
      `Citas canceladas: ${this.valor(reporte.rendimiento.citasCanceladas)}`,
    );
    this.lineaTexto(
      documento,
      `Citas pendientes: ${this.valor(reporte.rendimiento.citasPendientes)}`,
    );
    this.lineaTexto(
      documento,
      `Citas agendadas: ${this.valor(reporte.rendimiento.citasAgendadas)}`,
    );
    this.lineaTexto(
      documento,
      `Tasas sobre ${this.valor(reporte.rendimiento.baseTasas)} citas cerradas: finalización ${this.porcentaje(reporte.rendimiento.tasaFinalizacion)}, inasistencia ${this.porcentaje(reporte.rendimiento.tasaInasistencia)}, cancelación ${this.porcentaje(reporte.rendimiento.tasaCancelacion)}`,
    );

    this.tituloSeccion(documento, 'Gráficos y datos');
    if (reporte.graficos.estado === 'SIN_DATOS') {
      documento
        .font('Helvetica-Oblique')
        .fontSize(10)
        .fillColor(COLOR_SECUNDARIO)
        .text('Sin datos para el periodo y los filtros seleccionados.');
      return;
    }

    this.graficoBarras(
      documento,
      'Citas por servicio',
      reporte.graficos.serviciosMasSolicitados.datos,
    );
    this.graficoBarras(documento, 'Citas por fecha', reporte.graficos.citasPorFecha.datos);
    this.graficoBarras(documento, 'Citas por hora', reporte.graficos.citasPorHora.datos);
    this.graficoBarras(documento, 'Citas por estado', reporte.graficos.citasPorEstado.datos);
  }

  private tituloSeccion(documento: PDFKit.PDFDocument, titulo: string): void {
    this.asegurarEspacio(documento, 28);
    documento.moveDown(0.7);
    documento.font('Helvetica-Bold').fontSize(12).fillColor(COLOR_ACENTO).text(titulo);
    documento.moveDown(0.25);
  }

  private lineaTexto(documento: PDFKit.PDFDocument, texto: string): void {
    documento.font('Helvetica').fontSize(9);
    const altura = documento.heightOfString(texto, { width: 500 });
    this.asegurarEspacio(documento, altura + 4);
    documento.font('Helvetica').fontSize(9).fillColor(COLOR_TEXTO).text(texto, { width: 500 });
  }

  private graficoBarras(documento: PDFKit.PDFDocument, titulo: string, datos: DatoGrafico[]): void {
    this.tituloSeccion(documento, titulo);
    if (datos.length === 0) {
      this.lineaTexto(documento, 'Sin datos para esta categoría.');
      return;
    }

    const anchoEtiqueta = 156;
    const anchoBarra = 292;
    const maximo = Math.max(1, ...datos.map((dato) => dato.valor));
    for (const dato of datos) {
      documento.font('Helvetica').fontSize(8);
      const altoEtiqueta = documento.heightOfString(dato.categoria, {
        width: anchoEtiqueta - 8,
      });
      const altoFila = Math.max(14, altoEtiqueta + 2);
      this.asegurarEspacio(documento, altoFila + 5);
      const y = documento.y;
      const yBarra = y + (altoFila - 7) / 2;
      const anchoValor = (dato.valor / maximo) * anchoBarra;

      documento
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLOR_TEXTO)
        .text(dato.categoria, MARGEN, y, {
          width: anchoEtiqueta - 8,
        });
      documento
        .roundedRect(MARGEN + anchoEtiqueta, yBarra, anchoBarra, 7, 3)
        .fill(COLOR_FONDO_BARRA);
      if (anchoValor > 0) {
        documento
          .roundedRect(MARGEN + anchoEtiqueta, yBarra, Math.max(4, anchoValor), 7, 3)
          .fill(COLOR_ACENTO);
      }
      documento
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(COLOR_TEXTO)
        .text(
          dato.valor.toLocaleString('es-CO'),
          MARGEN + anchoEtiqueta + anchoBarra + 8,
          yBarra - 1,
          {
            width: 42,
            align: 'right',
            lineBreak: false,
          },
        );
      documento.y = y + altoFila + 4;
    }
  }

  private asegurarEspacio(documento: PDFKit.PDFDocument, alto: number): void {
    if (documento.y + alto > ALTO_PAGINA - MARGEN - 18) {
      documento.addPage();
    }
  }

  private agregarNumerosPagina(documento: PDFKit.PDFDocument): void {
    const paginas = documento.bufferedPageRange();
    for (let indice = 0; indice < paginas.count; indice += 1) {
      documento.switchToPage(paginas.start + indice);
      documento
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLOR_SECUNDARIO)
        .text(`Veto | Página ${indice + 1} de ${paginas.count}`, MARGEN, ALTO_PAGINA - 30, {
          width: 507,
          align: 'right',
          lineBreak: false,
        });
    }
  }

  private valor(valor: number | null): string {
    return valor === null ? 'Sin datos' : valor.toLocaleString('es-CO');
  }

  private porcentaje(valor: number | null): string {
    return valor === null ? 'Sin datos' : `${valor.toLocaleString('es-CO')}%`;
  }

  private formatearFecha(fecha: Date): string {
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'America/Bogota',
    }).format(fecha);
  }
}
