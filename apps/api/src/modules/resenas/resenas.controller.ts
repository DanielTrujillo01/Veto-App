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
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { ResenasService } from './resenas.service';
import { AliadosService } from '../aliados/aliados.service';

const cuerpoResena = z
  .object({
    calificacion: z.number().int().min(1).max(5),
    comentario: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

/** Reseña propia tal como la devuelven los endpoints de creación, edición y consulta (HU-061). */
const esquemaResenaPropia: SchemaObject = {
  type: 'object',
  required: [
    'id',
    'citaId',
    'aliadoId',
    'calificacion',
    'comentario',
    'moderacion',
    'creadaEn',
    'actualizadaEn',
  ],
  properties: {
    id: { type: 'string', format: 'uuid' },
    citaId: { type: 'string', format: 'uuid' },
    aliadoId: {
      type: 'string',
      format: 'uuid',
      description: 'Aliado de la cita; lo fija el servidor, no el cliente.',
    },
    calificacion: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
    comentario: { type: 'string', nullable: true, maxLength: 500, example: 'Excelente atención' },
    moderacion: {
      type: 'string',
      enum: ['PUBLICADO', 'MARCADO', 'OCULTO'],
      description: 'Una reseña nueva inicia en PUBLICADO; la edición no lo modifica.',
    },
    creadaEn: { type: 'string', format: 'date-time' },
    actualizadaEn: { type: 'string', format: 'date-time' },
  },
};

const esquemaRespuestaResena: SchemaObject = {
  type: 'object',
  required: ['resena'],
  properties: { resena: esquemaResenaPropia },
};

@ApiTags('reseñas')
@Controller('citas/:citaId/resenas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class ResenasController {
  constructor(private readonly resenas: ResenasService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Consultar elegibilidad y reseña propia de una cita (HU-061)',
    description:
      'Indica si la cita permite reseña (solo FINALIZADA) y devuelve la reseña propia si existe. ' +
      'La interfaz ofrece crear solo con `elegible: true` y `resena: null`, y ofrece editar si ya existe.',
  })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiOkResponse({
    description:
      'Estado de la cita para reseñar. `elegible` es false si la cita no está FINALIZADA; ' +
      '`resena` es null mientras no exista una reseña propia.',
    schema: {
      type: 'object',
      required: ['elegible', 'resena'],
      properties: {
        elegible: { type: 'boolean', example: true },
        resena: { ...esquemaResenaPropia, nullable: true },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El identificador de la cita no es un UUID válido.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiNotFoundResponse({ description: 'Cita inexistente o ajena al tutor.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al consultar la reseña.' })
  consultar(@Req() request: RequestAutenticada, @Param('citaId', ParseUUIDPipe) citaId: string) {
    return this.resenas.consultarPropia(request.usuario.id, citaId);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear una reseña para una cita finalizada (HU-061)',
    description:
      'El tutor y el aliado se toman de la sesión y de la cita; el cuerpo solo admite `calificacion` y `comentario`. ' +
      'El comentario se recorta y, si queda vacío, se guarda como null. Solo hay una reseña por cita.',
  })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiCreatedResponse({
    description: 'Reseña creada con estado inicial PUBLICADO.',
    schema: esquemaRespuestaResena,
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['calificacion'],
      additionalProperties: false,
      properties: {
        calificacion: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
        comentario: {
          type: 'string',
          nullable: true,
          maxLength: 500,
          example: 'Excelente atención',
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Calificación o comentario inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiConflictResponse({ description: 'Cita no finalizada o reseña duplicada.' })
  @ApiNotFoundResponse({ description: 'Cita inexistente o ajena al tutor.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al guardar la reseña.' })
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
  @ApiOperation({
    summary: 'Editar la reseña propia de una cita finalizada (HU-061)',
    description:
      'Actualiza la reseña existente sin crear otra. La calificación es obligatoria; si se omite el comentario ' +
      'o se envía vacío o null, se elimina. No cambia el estado de moderación ni el aliado. No hay ventana temporal de edición.',
  })
  @ApiParam({ name: 'citaId', format: 'uuid' })
  @ApiOkResponse({ description: 'Reseña actualizada.', schema: esquemaRespuestaResena })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['calificacion'],
      additionalProperties: false,
      properties: {
        calificacion: { type: 'integer', minimum: 1, maximum: 5, example: 4 },
        comentario: {
          type: 'string',
          nullable: true,
          maxLength: 500,
          example: 'Comentario actualizado',
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Calificación o comentario inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiConflictResponse({ description: 'La cita ya no está finalizada.' })
  @ApiNotFoundResponse({ description: 'Cita inexistente o ajena, o sin reseña propia.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al guardar la reseña.' })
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
  @ApiOperation({
    summary: 'Listar aliados activos para explorar reseñas (HU-062)',
    description:
      'Devuelve los aliados con perfil visible para tutores (estado ACTIVO, sin fundaciones), ' +
      'ordenados por nombre y sin paginación. El `id` se usa en GET /aliados/:aliadoId/resenas.',
  })
  @ApiOkResponse({
    description: 'Lista de aliados comparables; vacía si no hay ninguno.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'nombre', 'descripcion', 'tipo'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          nombre: { type: 'string', example: 'Clínica Veterinaria del Norte' },
          descripcion: { type: 'string', nullable: true },
          tipo: { type: 'string', enum: ['CLINICA', 'VET_INDEPENDIENTE', 'TIENDA'] },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al consultar los aliados.' })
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
