import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { guardarRegistroClinicoSchema } from '@veto/shared';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { HistoriaClinicaService } from './historia-clinica.service';

const DESCRIPCION_CAMPOS =
  'Cuerpo: { veterinarioId?, motivoConsulta, descripcionPropietario?, estadoMental?, ' +
  'condicionCorporal?, comportamiento?, estadoGeneral? }. El motivo es obligatorio; cada texto ' +
  'admite hasta 2000 caracteres y uno vacío queda sin dato. veterinarioId (el responsable) solo ' +
  'lo elige el administrador del aliado; si no llega, el responsable es el veterinario que hace ' +
  'la petición. Errores de validación: 400 { message, errores: { campo: mensaje } }.';

/**
 * HU-017: registro clínico de una cita (anamnesis de HU-037). Lo usan el administrador del aliado
 * de la cita y sus veterinarios activos; para cualquier otra persona la cita "no existe" (404).
 */
@ApiTags('clinica')
@Controller('citas/:citaId/registro-clinico')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ALIADO', 'VETERINARIO')
export class RegistroClinicoController {
  constructor(private readonly historia: HistoriaClinicaService) {}

  @Get()
  @ApiOperation({
    summary: 'Registro clínico de la cita y permisos de quien la atiende (HU-017)',
    description:
      'Devuelve { registro | null, permisos: { crear, editar, elegirResponsable }, ' +
      'motivoNoCrear, veterinarios, veterinarioSugeridoId }.',
  })
  obtener(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
  ) {
    return this.historia.obtenerDeCita(request.usuario.id, citaId);
  }

  @Post()
  @ApiOperation({
    summary: 'Generar el registro clínico de la cita (HU-017)',
    description:
      `${DESCRIPCION_CAMPOS} Solo si la cita ya empezó y está agendada o finalizada ` +
      '(422 CITA_NO_INICIADA; 409 ESTADO_CITA_INVALIDO). 201 con el registro; si ya existía ' +
      '(reintento) 200 con el mismo registro, sin cambios.',
  })
  async crear(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const { registro, creado } = await this.historia.crear(
      request.usuario.id,
      citaId,
      validar(guardarRegistroClinicoSchema, body),
    );
    respuesta.status(creado ? HttpStatus.CREATED : HttpStatus.OK);
    return registro;
  }

  @Put()
  @ApiOperation({
    summary: 'Editar el registro clínico abierto (HU-017)',
    description:
      `${DESCRIPCION_CAMPOS} Reemplaza todos los campos. Solo el responsable o el ` +
      'administrador (403 SIN_PERMISOS_REGISTRO); cerrado responde 409 REGISTRO_CERRADO.',
  })
  actualizar(
    @Req() request: RequestAutenticada,
    @Param('citaId', new ParseUUIDPipe()) citaId: string,
    @Body() body: unknown,
  ) {
    return this.historia.actualizar(
      request.usuario.id,
      citaId,
      validar(guardarRegistroClinicoSchema, body),
    );
  }

  @Patch('cerrar')
  @ApiOperation({
    summary: 'Cerrar el registro clínico (HU-017)',
    description:
      'Queda la fecha y quién lo cerró; el responsable se conserva y ya no se puede modificar ' +
      '(las correcciones son de HU-042). Solo el responsable o el administrador.',
  })
  cerrar(@Req() request: RequestAutenticada, @Param('citaId', new ParseUUIDPipe()) citaId: string) {
    return this.historia.cerrar(request.usuario.id, citaId);
  }
}

/** HU-017: historia clínica completa de una mascota. */
@ApiTags('clinica')
@Controller('mascotas/:mascotaId/historia-clinica')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR', 'ALIADO', 'VETERINARIO')
export class HistoriaClinicaController {
  constructor(private readonly historia: HistoriaClinicaService) {}

  @Get()
  @ApiOperation({
    summary: 'Historia clínica de la mascota (HU-017)',
    description:
      'Encabezado (mascota y tutor, con su documento) y atenciones finalizadas, de la más ' +
      'reciente a la más antigua, cada una con su registro clínico. La ven el tutor (solo los ' +
      'registros cerrados) y quien atiende a la mascota: el administrador o un veterinario ' +
      'activo de un aliado con una cita no cancelada con ella. Para los demás, 404.',
  })
  obtener(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
  ) {
    return this.historia.historiaClinica(request.usuario.id, mascotaId);
  }
}

/** HU-011: historial de una mascota para su tutor. */
@ApiTags('clinica')
@Controller('mascotas/:mascotaId/historial')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class HistorialMascotaController {
  constructor(private readonly historia: HistoriaClinicaService) {}

  @Get()
  @ApiOperation({
    summary: 'Historial de mi mascota (HU-011)',
    description:
      'Citas ya cerradas de la mascota, de la más reciente a la más antigua, cada una con fecha, ' +
      'estado (FINALIZADA, NO_ASISTIO, CANCELADA), servicio, aliado y veterinario. Las ' +
      'finalizadas traen las recomendaciones y el registro clínico si ya está cerrado ' +
      '(registroEnElaboracion = true si existe pero aún no se cierra). Solo para el tutor de ' +
      'la mascota; para cualquier otra, 404.',
  })
  obtener(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
  ) {
    return this.historia.historialDelTutor(request.usuario.id, mascotaId);
  }
}
