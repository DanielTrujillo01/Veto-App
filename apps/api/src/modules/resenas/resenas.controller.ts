import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { ResenasService } from './resenas.service';
import { AliadosService } from '../aliados/aliados.service';

const cuerpoResena = z
  .object({
    calificacion: z.number().int().min(1).max(5),
    comentario: z.string().trim().max(500).optional(),
  })
  .strict();

@ApiTags('reseñas')
@Controller('citas/:citaId/resenas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class ResenasController {
  constructor(private readonly resenas: ResenasService) {}

  @Get('me')
  @ApiOperation({ summary: 'Consultar elegibilidad y reseña propia de una cita (HU-061)' })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiNotFoundResponse({ description: 'Cita inexistente o ajena al tutor.' })
  consultar(@Req() request: RequestAutenticada, @Param('citaId', ParseUUIDPipe) citaId: string) {
    return this.resenas.consultarPropia(request.usuario.id, citaId);
  }

  @Post()
  @ApiOperation({ summary: 'Crear una reseña para una cita finalizada (HU-061)' })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiCreatedResponse({ description: 'Reseña creada con estado inicial PUBLICADO.' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['calificacion'],
      additionalProperties: false,
      properties: {
        calificacion: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
        comentario: { type: 'string', maxLength: 500, example: 'Excelente atención' },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Calificación o comentario inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiConflictResponse({ description: 'Cita no finalizada o reseña duplicada.' })
  @ApiNotFoundResponse({ description: 'Cita inexistente o ajena al tutor.' })
  crear(
    @Req() request: RequestAutenticada,
    @Param('citaId', ParseUUIDPipe) citaId: string,
    @Body() cuerpo: unknown,
  ) {
    const datos = validar(cuerpoResena, cuerpo);
    return this.resenas.crear(
      request.usuario.id,
      citaId,
      datos.calificacion,
      datos.comentario?.trim() || null,
    );
  }

  @Patch('me')
  @ApiOperation({ summary: 'Editar la reseña propia de una cita finalizada (HU-061)' })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['calificacion'],
      additionalProperties: false,
      properties: {
        calificacion: { type: 'integer', minimum: 1, maximum: 5, example: 4 },
        comentario: { type: 'string', maxLength: 500, example: 'Comentario actualizado' },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Calificación o comentario inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiConflictResponse({ description: 'La cita ya no está finalizada.' })
  @ApiNotFoundResponse({ description: 'Cita propia o reseña inexistente.' })
  editar(
    @Req() request: RequestAutenticada,
    @Param('citaId', ParseUUIDPipe) citaId: string,
    @Body() cuerpo: unknown,
  ) {
    const datos = validar(cuerpoResena, cuerpo);
    return this.resenas.editar(
      request.usuario.id,
      citaId,
      datos.calificacion,
      datos.comentario?.trim() || null,
    );
  }
}

@ApiTags('reseñas')
@Controller('aliados/:aliadoId/resenas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class ResenasPublicasController {
  constructor(private readonly resenas: ResenasService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar reseñas publicadas de un aliado (HU-062)',
    description:
      'Devuelve las reseñas PUBLICADO de un aliado con perfil visible para tutores. ' +
      'El conteo y el promedio a una cifra decimal se calculan sobre la misma lista. ' +
      'Se ordenan de más reciente a más antigua y no hay paginación.',
  })
  @ApiParam({ name: 'aliadoId', format: 'uuid' })
  @ApiOkResponse({
    description:
      'Resumen y lista de reseñas publicadas; sin reseñas devuelve cantidad 0 y promedio null.',
    schema: {
      type: 'object',
      required: ['aliadoId', 'cantidadResenas', 'promedio', 'resenas'],
      properties: {
        aliadoId: { type: 'string', format: 'uuid' },
        cantidadResenas: { type: 'integer', minimum: 0 },
        promedio: { type: 'number', nullable: true, example: 4.5 },
        resenas: {
          type: 'array',
          items: {
            type: 'object',
            required: ['tutorNombre', 'calificacion', 'comentario', 'creadaEn'],
            properties: {
              tutorNombre: { type: 'string', example: 'Ana García' },
              calificacion: { type: 'integer', minimum: 1, maximum: 5 },
              comentario: { type: 'string', nullable: true },
              creadaEn: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador del aliado no es un UUID válido.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiNotFoundResponse({ description: 'El aliado no existe o no tiene perfil público disponible.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al consultar las reseñas.' })
  consultar(@Param('aliadoId', ParseUUIDPipe) aliadoId: string) {
    return this.resenas.consultarPublicas(aliadoId);
  }
}

@ApiTags('reseñas')
@Controller('resenas/aliados')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class DirectorioResenasController {
  constructor(private readonly resenas: ResenasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar aliados activos para explorar reseñas (HU-062)' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  listarAliados() {
    return this.resenas.listarAliadosActivos();
  }
}

@ApiTags('reseñas')
@Controller('resenas/me')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class MisResenasController {
  constructor(private readonly resenas: ResenasService) {}

  @Get()
  @ApiOperation({ summary: 'Consultar las reseñas del tutor autenticado' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  listar(@Req() request: RequestAutenticada) {
    return this.resenas.listarPropias(request.usuario.id);
  }
}

@ApiTags('reseñas')
@Controller('aliados/me/resenas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ALIADO')
export class ResenasAliadoController {
  constructor(
    private readonly resenas: ResenasService,
    private readonly aliados: AliadosService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar las calificaciones recibidas por el aliado autenticado (HU-064)',
    description:
      'Resuelve el aliado desde la sesión. Devuelve reseñas PUBLICADO ordenadas de más reciente a más antigua, ' +
      'el promedio de las publicadas y el conteo de todas las reseñas recibidas, sin paginación.',
  })
  @ApiOkResponse({
    description: 'Resumen de reseñas; promedio null y lista vacía si no hay reseñas publicadas.',
    schema: {
      type: 'object',
      required: ['resumen', 'resenas'],
      properties: {
        resumen: {
          type: 'object',
          required: ['cantidadResenas', 'promedioPublicado'],
          properties: {
            cantidadResenas: {
              type: 'integer',
              minimum: 0,
              description: 'Incluye todos los estados.',
            },
            promedioPublicado: { type: 'number', nullable: true, example: 4.5 },
          },
        },
        resenas: {
          type: 'array',
          items: {
            type: 'object',
            required: ['tutorNombre', 'calificacion', 'comentario', 'creadaEn'],
            properties: {
              tutorNombre: { type: 'string', example: 'Ana García' },
              calificacion: { type: 'integer', minimum: 1, maximum: 5 },
              comentario: { type: 'string', nullable: true },
              creadaEn: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol ALIADO.' })
  @ApiNotFoundResponse({ description: 'La cuenta no tiene un aliado asociado.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al consultar las reseñas.' })
  async consultar(@Req() request: RequestAutenticada) {
    const aliado = await this.aliados.obtenerDeUsuario(request.usuario.id);
    return this.resenas.consultarRecibidas(aliado.id);
  }
}
