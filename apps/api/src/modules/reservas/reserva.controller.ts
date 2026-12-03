import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { reprogramarCitaTutorSchema } from '@veto/shared';
import { validar } from '../../common/validacion';
import type { Response } from 'express';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { ReservaService } from './reserva.service';

@ApiTags('reservas')
@Controller('reservas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class ReservaController {
  constructor(private readonly reserva: ReservaService) {}

  @Get('resumen')
  @ApiOperation({
    summary: 'Datos principales de la reserva antes de confirmar (HU-031)',
    description:
      'Devuelve la fecha y hora, el servicio, el veterinario, la mascota, el motivo, el precio ' +
      'para esa mascota y el estado en que quedará la cita (AGENDADA o PENDIENTE). `listo` es ' +
      'true solo si se puede confirmar; si no, `pendientes` dice qué falta o ya no sirve ' +
      '(horario, mascotaId). No crea nada. 404 si no hay una reserva en curso.',
  })
  resumen(@Req() request: RequestAutenticada) {
    return this.reserva.resumen(request.usuario.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Confirma la reserva y crea la cita (HU-031)',
    description:
      'Sin cuerpo: usa lo que el tutor eligió (PUT/PATCH /reservas/seleccion). Vuelve a validar ' +
      'disponibilidad y campos requeridos y responde 201 con la cita (estado según la ' +
      'configuración del aliado). Es seguro repetirla (doble clic, reintento): responde 200 con ' +
      'la misma cita y `repetida: true`. Tras crearla intenta enviar correo de confirmación o ' +
      'recepción de solicitud según su estado, sin alterar la respuesta si falla el correo. ' +
      '400 si falta la mascota o la hora ya pasó; 409 con ' +
      '`razon` (OCUPADO, NO_DISPONIBLE) o `codigo` (ESPECIE_NO_ATENDIDA, DUPLICADA, YA_CONFIRMADA).',
  })
  async confirmar(
    @Req() request: RequestAutenticada,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const reserva = await this.reserva.confirmar(request.usuario.id);
    if (reserva.repetida) respuesta.status(HttpStatus.OK);
    return reserva;
  }
}

@ApiTags('reservas')
@Controller('citas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR', 'ALIADO', 'VETERINARIO')
export class CitaDetalleController {
  constructor(private readonly reserva: ReservaService) {}

  @Get()
  @Roles('ALIADO', 'VETERINARIO')
  @ApiOperation({
    summary: 'Agenda de citas del aliado o del veterinario (HU-032)',
    description:
      'El administrador del aliado ve todas las citas de su aliado; un veterinario activo, las ' +
      'asignadas a él. Más recientes primero. Filtros opcionales: ?estado=PENDIENTE|AGENDADA|' +
      'FINALIZADA|NO_ASISTIO|CANCELADA y ?limite=1..200 (100 por defecto).',
  })
  agenda(@Req() request: RequestAutenticada, @Query() query: unknown) {
    return this.reserva.agenda(request.usuario.id, query);
  }

  @Get(':citaId')
  @ApiOperation({
    summary: 'Detalle de una cita, con el motivo (HU-030)',
    description:
      'Lo ve el tutor de la cita, el administrador del aliado y los veterinarios activos de ese ' +
      'aliado. Para cualquier otra persona responde 404, igual que si la cita no existiera.',
  })
  obtener(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
  ) {
    return this.reserva.detalleDeCita(request.usuario.id, citaId);
  }

  @Delete(':citaId')
  @Roles('TUTOR')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancela una cita futura del tutor',
    description:
      'Solo cancela una cita propia que siga PENDIENTE o AGENDADA y cuya hora de inicio aún no haya llegado. ' +
      'Tras confirmar la cancelación intenta avisar por correo al administrador del aliado; el fallo no revierte la cancelación.',
  })
  async cancelar(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
  ) {
    await this.reserva.cancelar(request.usuario.id, citaId);
  }

  @Patch(':citaId/reprogramar')
  @Roles('TUTOR')
  @ApiOperation({
    summary: 'Reprograma una cita futura del tutor',
    description:
      'Body { inicio }. Conserva el servicio, mascota y veterinario; la API calcula el fin y valida disponibilidad, bloqueos, cruces y citas duplicadas. ' +
      'Tras confirmar el cambio intenta avisar por correo al administrador del aliado con la nueva fecha y hora; el fallo no revierte la reprogramación.',
  })
  reprogramar(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
    @Body() body: unknown,
  ) {
    return this.reserva.reprogramar(
      request.usuario.id,
      citaId,
      validar(reprogramarCitaTutorSchema, body),
    );
  }
}
