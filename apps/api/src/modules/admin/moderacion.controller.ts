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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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
}
