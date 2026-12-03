import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  cambiarEstadoMascotaAdopcionSchema,
  decisionSolicitudAdopcionSchema,
  editarMascotaAdopcionSchema,
  filtrarCatalogoAdopcionSchema,
  listarMascotasAdopcionSchema,
  publicarMascotaAdopcionSchema,
  guardarPasoSolicitudAdopcionSchema,
  PASOS_SOLICITUD_ADOPCION,
  TAMANOS_MASCOTA,
} from '@veto/shared';
import { validar } from '../../common/validacion';
import { AuthGuard, type RequestAutenticada } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import { AdopcionService } from './adopcion.service';

@ApiTags('adopcion')
@Controller('adopciones')
export class AdopcionController {
  constructor(private readonly adopcion: AdopcionService) {}

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Publicar una mascota en adopción (HU-080)',
    description:
      'Solo una fundación autorizada. Obligatorios: nombre, especieId, edadMeses, sexo, tamano y ubicacion. ' +
      'descripcion es opcional; la publicación inicia como DISPONIBLE.',
  })
  publicar(@Req() request: RequestAutenticada, @Body() body: unknown) {
    return this.adopcion.publicar(request.usuario.id, validar(publicarMascotaAdopcionSchema, body));
  }

  @Get('catalogo')
  @ApiOperation({
    summary: 'Consultar el catálogo público de mascotas en adopción (HU-080, HU-088)',
    description:
      'Filtros opcionales por especie, rango inclusivo de edad en meses, tamaño y ubicación exacta. ' +
      'Se admite cualquiera de los límites de edad o ambos; las publicaciones siguen siendo anónimas.',
  })
  @ApiQuery({
    name: 'especieId',
    required: false,
    type: Number,
    description: 'ID positivo del catálogo de especies.',
  })
  @ApiQuery({
    name: 'edadMinMeses',
    required: false,
    type: Number,
    description: 'Límite inferior inclusivo (0–32767). Puede enviarse solo.',
  })
  @ApiQuery({
    name: 'edadMaxMeses',
    required: false,
    type: Number,
    description: 'Límite superior inclusivo (0–32767). Puede enviarse solo.',
  })
  @ApiQuery({ name: 'tamano', required: false, enum: TAMANOS_MASCOTA })
  @ApiQuery({
    name: 'ubicacion',
    required: false,
    type: String,
    description: 'Coincidencia textual exacta, sin normalización.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista anónima de publicaciones disponibles; puede estar vacía.',
  })
  @ApiResponse({ status: 400, description: 'Uno o más filtros no son válidos.' })
  @ApiResponse({ status: 500, description: 'Error interno al consultar el catálogo.' })
  catalogo(@Query() query: unknown) {
    return this.adopcion.listarCatalogo(validar(filtrarCatalogoAdopcionSchema, query));
  }

  @Get('mis-publicaciones')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Listar las publicaciones de la fundación autenticada (HU-085)' })
  propias(@Req() request: RequestAutenticada, @Query() query: unknown) {
    return this.adopcion.listarPropias(
      request.usuario.id,
      validar(listarMascotasAdopcionSchema, query),
    );
  }

  @Get('mis-publicaciones/:mascotaId/solicitudes')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Listar solicitudes recibidas para una mascota propia (HU-093)' })
  solicitudesDeMascota(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
  ) {
    return this.adopcion.listarSolicitudesDeMascota(request.usuario.id, mascotaId);
  }

  @Get('mis-publicaciones/solicitudes/:solicitudId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Consultar el formulario de una solicitud propia (HU-094)' })
  detalleSolicitudDeFundacion(
    @Req() request: RequestAutenticada,
    @Param('solicitudId', new ParseUUIDPipe()) solicitudId: string,
  ) {
    return this.adopcion.obtenerSolicitudParaFundacion(request.usuario.id, solicitudId);
  }

  @Patch('mis-publicaciones/solicitudes/:solicitudId/decision')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Calificar o actualizar el estado de una solicitud (HU-094)' })
  decidirSolicitud(
    @Req() request: RequestAutenticada,
    @Param('solicitudId', new ParseUUIDPipe()) solicitudId: string,
    @Body() body: unknown,
  ) {
    return this.adopcion.decidirSolicitud(
      request.usuario.id,
      solicitudId,
      validar(decisionSolicitudAdopcionSchema, body),
    );
  }

  @Get('mis-solicitudes')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({ summary: 'Consultar las solicitudes de adopción y su estado vigente (HU-091)' })
  misSolicitudes(@Req() request: RequestAutenticada) {
    return this.adopcion.listarSolicitudesDelTutor(request.usuario.id);
  }

  @Patch('mis-solicitudes/:solicitudId/cancelar')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({ summary: 'Cancelar una solicitud propia cuando el estado lo permite (HU-092)' })
  cancelarSolicitud(
    @Req() request: RequestAutenticada,
    @Param('solicitudId', new ParseUUIDPipe()) solicitudId: string,
  ) {
    return this.adopcion.cancelarSolicitud(request.usuario.id, solicitudId);
  }

  @Get(':mascotaId/solicitud')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({
    summary: 'Recuperar el borrador de solicitud del tutor para una mascota (HU-090)',
  })
  obtenerBorradorSolicitud(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
  ) {
    return this.adopcion.obtenerBorradorSolicitud(request.usuario.id, mascotaId);
  }

  @Put(':mascotaId/solicitud/pasos/:paso')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({ summary: 'Guardar respuestas validadas de un paso del formulario (HU-090)' })
  guardarPasoSolicitud(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
    @Param('paso') paso: string,
    @Body() body: unknown,
  ) {
    if (!PASOS_SOLICITUD_ADOPCION.includes(paso as (typeof PASOS_SOLICITUD_ADOPCION)[number])) {
      throw new BadRequestException('El paso del formulario no es válido');
    }
    const datos = validar(guardarPasoSolicitudAdopcionSchema, { paso, respuestas: body });
    return this.adopcion.guardarPasoSolicitud(request.usuario.id, mascotaId, datos, {
      nombreCompleto: request.usuario.nombre,
      telefono: request.usuario.celular,
      cedula: request.usuario.numeroDocumento ?? null,
    });
  }

  @Post(':mascotaId/solicitud')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Enviar la solicitud completa del tutor para una mascota (HU-090)' })
  enviarSolicitud(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
  ) {
    return this.adopcion.enviarSolicitud(request.usuario.id, mascotaId);
  }

  @Put(':id')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Editar una publicación propia de adopción (HU-082)' })
  editar(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.adopcion.editar(request.usuario.id, id, validar(editarMascotaAdopcionSchema, body));
  }

  @Patch(':id/estado')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ALIADO')
  @ApiOperation({ summary: 'Cambiar el estado de una publicación propia (HU-082)' })
  cambiarEstado(
    @Req() request: RequestAutenticada,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.adopcion.cambiarEstado(
      request.usuario.id,
      id,
      validar(cambiarEstadoMascotaAdopcionSchema, body),
    );
  }

  @Get(':mascotaId')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('TUTOR')
  @ApiOperation({ summary: 'Detalle de una mascota en adopción, sin datos de la fundación' })
  obtenerPublica(@Param('mascotaId', new ParseUUIDPipe()) mascotaId: string) {
    return this.adopcion.obtenerPublica(mascotaId);
  }
}
