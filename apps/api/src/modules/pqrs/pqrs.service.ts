import { Injectable } from '@nestjs/common';
import { CorreoService, type DatosPqrsHU068 } from '../identidad/correo.service';

@Injectable()
export class PqrsService {
  constructor(private readonly correo: CorreoService) {}

  async enviar(datos: DatosPqrsHU068): Promise<void> {
    await this.correo.enviarPqrsHU068(datos);
  }
}
