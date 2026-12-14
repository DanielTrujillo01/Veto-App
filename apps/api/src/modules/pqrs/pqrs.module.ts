import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import { PqrsController } from './pqrs.controller';
import { PqrsService } from './pqrs.service';

@Module({
  imports: [IdentidadModule],
  controllers: [PqrsController],
  providers: [PqrsService],
})
export class PqrsModule {}
