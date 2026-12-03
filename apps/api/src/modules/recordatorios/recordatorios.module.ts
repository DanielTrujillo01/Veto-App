import { Module } from '@nestjs/common';
import { CitasModule } from '../citas/citas.module';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { RecordatoriosService } from './recordatorios.service';

@Module({
  imports: [CitasModule, NotificacionesModule],
  providers: [RecordatoriosService],
})
export class RecordatoriosModule {}
