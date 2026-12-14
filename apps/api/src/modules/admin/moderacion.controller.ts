import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { ESTADOS_MODERACION } from '@veto/shared';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { AdminModeracionService } from './moderacion.service';

const FiltroSchema = z.object({ estado: z.enum(ESTADOS_MODERACION).optional() });
const ModerarSchema = z
  .object({
    estado: z.enum(ESTADOS_MODERACION),
    motivo: z.string().trim().min(1).max(500).optional(),
  })
  .superRefine(({ estado, motivo }, contexto) => {
    if (estado !== 'PUBLICADO' && !motivo) {
      contexto.addIssue({
        code: 'custom',
        path: ['motivo'],
        message: 'El motivo es obligatorio al marcar u ocultar contenido',
      });
    }
  });

@ApiTags('administracion')
@Controller('admin/moderacion')
@UseGuards(AuthGuard, RolesGuard)
@Roles('EQUIPO_VETO')
export class AdminModeracionController {
  constructor(private readonly moderacion: AdminModeracionService) {}

  @Get('servicios')
  @ApiOperation({ summary: 'Listar servicios para revisión (HU-066)' })
  servicios(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroSchema, query);
    return this.moderacion.listarServicios(request.usuario.id, filtro.estado);
  }

  @Patch('servicios/:id')
  @ApiOperation({ summary: 'Cambiar moderación de un servicio (HU-066)' })
  moderarServicio(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.moderacion.moderarServicio(request.usuario.id, id, validar(ModerarSchema, body));
  }

  @Get('productos')
  @ApiOperation({ summary: 'Listar productos para revisión (HU-066)' })
  productos(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroSchema, query);
    return this.moderacion.listarProductos(request.usuario.id, filtro.estado);
  }

  @Patch('productos/:id')
  @ApiOperation({ summary: 'Cambiar moderación de un producto (HU-066)' })
  moderarProducto(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.moderacion.moderarProducto(request.usuario.id, id, validar(ModerarSchema, body));
  }

  @Get('fotos')
  @ApiOperation({ summary: 'Listar fotos de productos para revisión (HU-066)' })
  fotos(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroSchema, query);
    return this.moderacion.listarFotos(request.usuario.id, filtro.estado);
  }

  @Patch('fotos/:id')
  @ApiOperation({ summary: 'Cambiar moderación de una foto de producto (HU-066)' })
  moderarFoto(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.moderacion.moderarFoto(request.usuario.id, id, validar(ModerarSchema, body));
  }

  @Get('medios-adopcion')
  @ApiOperation({ summary: 'Listar fotos y videos de adopción para revisión (HU-066)' })
  mediosAdopcion(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroSchema, query);
    return this.moderacion.listarMediosAdopcion(request.usuario.id, filtro.estado);
  }

  @Patch('medios-adopcion/:id')
  @ApiOperation({ summary: 'Cambiar moderación de una foto o video de adopción (HU-066)' })
  moderarMedioAdopcion(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.moderacion.moderarMedioAdopcion(
      request.usuario.id,
      id,
      validar(ModerarSchema, body),
    );
  }

  @Get('resenas')
  @ApiOperation({
    summary: 'Listar reseñas para revisión (HU-063)',
    description:
      'Filtro opcional por estado. Incluye id, aliado, calificación, comentario, estado y fecha; omite datos personales del tutor.',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: [...ESTADOS_MODERACION],
    description: 'Filtra por el estado actual de moderación.',
  })
  @ApiOkResponse({
    description: 'Reseñas ordenadas de más recientes a más antiguas.',
    schema: {
      type: 'object',
      required: ['resenas'],
      properties: {
        resenas: {
          type: 'array',
          items: {
            type: 'object',
            required: [
              'id',
              'aliadoNombre',
              'calificacion',
              'comentario',
              'moderacion',
              'creadaEn',
            ],
            properties: {
              id: { type: 'string', format: 'uuid' },
              aliadoNombre: { type: 'string' },
              calificacion: { type: 'integer', minimum: 1, maximum: 5 },
              comentario: { type: 'string', nullable: true },
              moderacion: { type: 'string', enum: [...ESTADOS_MODERACION] },
              creadaEn: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'El filtro de moderación no es válido.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol EQUIPO_VETO.' })
  @ApiInternalServerErrorResponse({ description: 'Error interno al listar las reseñas.' })
  resenas(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroSchema, query);
    return this.moderacion.listarResenas(request.usuario.id, filtro.estado);
  }

  @Patch('resenas/:id')
  @ApiOperation({
    summary: 'Cambiar la moderación de una reseña (HU-063)',
    description:
      'Permite cambiar entre PUBLICADO, MARCADO y OCULTO. Cada decisión queda auditada; MARCADO y OCULTO requieren motivo.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({
    description: 'Estado de moderación actualizado y decisión auditada.',
    schema: {
      type: 'object',
      required: ['resena'],
      properties: {
        resena: {
          type: 'object',
          required: ['id', 'moderacion'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            moderacion: { type: 'string', enum: [...ESTADOS_MODERACION] },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'UUID, estado o motivo inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
  @ApiForbiddenResponse({ description: 'El usuario no tiene rol EQUIPO_VETO.' })
  @ApiNotFoundResponse({ description: 'La reseña no existe.' })
  @ApiInternalServerErrorResponse({
    description: 'La decisión y su auditoría se revierten ante un error.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['estado'],
      properties: {
        estado: { type: 'string', enum: [...ESTADOS_MODERACION] },
        motivo: {
          type: 'string',
          minLength: 1,
          maxLength: 500,
          description: 'Obligatorio para MARCADO u OCULTO; opcional para PUBLICADO.',
        },
      },
    },
  })
  moderarResena(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.moderacion.moderarResena(request.usuario.id, id, validar(ModerarSchema, body));
  }
}
