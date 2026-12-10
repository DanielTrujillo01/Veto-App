import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import {
  DirectorioResenasController,
  MisResenasController,
  ResenasController,
  ResenasPublicasController,
} from './resenas.controller';
import { ResenasService } from './resenas.service';

@Module({
  imports: [IdentidadModule],
  controllers: [
    ResenasController,
    ResenasPublicasController,
    DirectorioResenasController,
    MisResenasController,
  ],
  providers: [ResenasService],
  exports: [ResenasService],
})
export class ResenasModule {}
