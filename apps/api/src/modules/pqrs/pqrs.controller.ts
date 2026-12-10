import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { z } from 'zod';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { PqrsService } from './pqrs.service';

const solicitudPqrs = z
  .object({
    asunto: z.string().trim().min(1).max(500),
    descripcion: z.string().trim().min(1).max(500),
  })
  .strict();

@ApiTags('pqrs')
@Controller('pqrs')
@UseGuards(AuthGuard)
export class PqrsController {
  constructor(private readonly pqrs: PqrsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Enviar una PQRS al correo de Equipo Veto (HU-068)',
    description:
      'Requiere sesión. El nombre y correo del remitente se toman de la cuenta autenticada. ' +
      'El contenido se envía al buzón configurado en PQRS_DESTINO sin guardar un caso en Veto. ' +
      'La respuesta exitosa indica aceptación SMTP, no lectura o entrega final.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['asunto', 'descripcion'],
      additionalProperties: false,
      properties: {
        asunto: {
          type: 'string',
          minLength: 1,
          maxLength: 500,
          example: 'Consulta sobre mi cuenta',
        },
        descripcion: {
          type: 'string',
          minLength: 1,
          maxLength: 500,
          example: 'Necesito ayuda para actualizar mis datos.',
        },
      },
    },
  })
  @ApiOkResponse({
    description: 'El servidor SMTP aceptó el mensaje. No representa confirmación de lectura.',
    schema: {
      type: 'object',
      required: ['confirmacion'],
      properties: {
        confirmacion: { type: 'string', example: 'Mensaje enviado al correo de Equipo Veto' },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Asunto o descripción vacíos, excedidos o con campos adicionales.',
  })
  @ApiUnauthorizedResponse({ description: 'Falta una sesión válida.' })
  @ApiServiceUnavailableResponse({
    description: 'El buzón o SMTP no está configurado o no aceptó el mensaje.',
  })
  @ApiInternalServerErrorResponse({ description: 'Fallo interno; no se confirma el envío.' })
  async enviar(@Req() request: RequestAutenticada, @Body() body: unknown) {
    const datos = validar(solicitudPqrs, body);
    await this.pqrs.enviar({
      ...datos,
      usuarioNombre: request.usuario.nombre,
      usuarioCorreo: request.usuario.correo,
    });
    return { confirmacion: 'Mensaje enviado al correo de Equipo Veto' };
  }
}
