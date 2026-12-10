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
  ApiNotFoundResponse,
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
  @ApiOperation({ summary: 'Consultar reseñas publicadas de un aliado (HU-062)' })
  @ApiParam({ name: 'aliadoId', format: 'uuid' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol TUTOR.' })
  @ApiNotFoundResponse({ description: 'El aliado no existe o no está activo.' })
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
