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
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { AdminCuentasService } from './cuentas.service';

const FiltroEstadoSchema = z.object({
  estado: z.enum(['ACTIVA', 'SUSPENDIDA', 'ELIMINADA']).optional(),
});

const CambiarEstadoSchema = z
  .object({
    estado: z.enum(['ACTIVA', 'SUSPENDIDA']),
    motivo: z.string().trim().min(1).max(500).optional(),
  })
  .superRefine(({ estado, motivo }, contexto) => {
    if (estado === 'SUSPENDIDA' && !motivo) {
      contexto.addIssue({
        code: 'custom',
        path: ['motivo'],
        message: 'El motivo es obligatorio al suspender una cuenta',
      });
    }
  });

@ApiTags('administracion')
@Controller('admin/cuentas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('EQUIPO_VETO')
export class AdminCuentasController {
  constructor(private readonly cuentas: AdminCuentasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar cuentas y aliados asociados (HU-067)' })
  listar(@Req() request: RequestAutenticada, @Query() query: unknown) {
    const filtro = validar(FiltroEstadoSchema, query);
    return this.cuentas.listar(request.usuario.id, filtro.estado);
  }

  @Patch(':usuarioId/estado')
  @ApiOperation({ summary: 'Suspender o reactivar una cuenta (HU-067)' })
  cambiarEstado(
    @Req() request: RequestAutenticada,
    @Param('usuarioId', new ParseUUIDPipe()) usuarioId: string,
    @Body() body: unknown,
  ) {
    return this.cuentas.cambiarEstado(
      request.usuario.id,
      usuarioId,
      validar(CambiarEstadoSchema, body),
    );
  }
}
