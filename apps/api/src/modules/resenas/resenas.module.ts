import { Module } from '@nestjs/common';
import { IdentidadModule } from '../identidad/identidad.module';
import { AliadosModule } from '../aliados/aliados.module';
import {
  DirectorioResenasController,
  MisResenasController,
  ResenasController,
  ResenasPublicasController,
  ResenasAliadoController,
} from './resenas.controller';
import { ResenasService } from './resenas.service';

@Module({
  imports: [IdentidadModule, AliadosModule],
  controllers: [
    ResenasAliadoController,
    ResenasController,
    ResenasPublicasController,
    DirectorioResenasController,
    MisResenasController,
  ],
  providers: [ResenasService],
  exports: [ResenasService],
})
export class ResenasModule {}
