import {
  Controller,
  Get,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { DatabaseService } from '../../database/database.service';
import { CitasService } from './citas.service';
import { listarAgendaCitasSchema } from '@veto/shared';
import { validar } from '../../common/validacion';

@ApiTags('citas')
@Controller('citas')
export class CitasController {
  constructor(
    private readonly citas: CitasService,
    private readonly database: DatabaseService,
  ) {}

  @Get('mis-citas')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({
    summary: 'Consultar todas las citas del tutor autenticado',
    description:
      'Devuelve las citas próximas y pasadas del tutor, independientemente de su estado. ' +
      'Las citas se ordenan de la más reciente a la más antigua.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de citas del tutor autenticado. Puede estar vacía.',
  })
  @ApiResponse({
    status: 401,
    description: 'El usuario no está autenticado.',
  })
  @ApiResponse({
    status: 403,
    description: 'El usuario no tiene el rol de TUTOR.',
  })
  misCitas(@Req() request: RequestAutenticada) {
    return this.database.withUser(request.usuario.id, async (client) => {
      return this.citas.citasDelTutor(client, request.usuario.id);
    });
  }

  @Get('agenda')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO', 'VETERINARIO')
  @ApiOperation({
    summary: 'Consultar agenda del aliado o veterinario autenticado',
  })
  @ApiQuery({ name: 'estado', required: false })
  @ApiQuery({ name: 'limite', required: false, type: Number })
  agenda(
    @Req() request: RequestAutenticada,
    @Query() query: unknown,
  ) {
    const filtros = validar(listarAgendaCitasSchema, query);

    return this.database.withUser(request.usuario.id, async (client) => {
      return this.citas.agendaPara(
        client,
        request.usuario.id,
        filtros,
      );
    });
  }
}
