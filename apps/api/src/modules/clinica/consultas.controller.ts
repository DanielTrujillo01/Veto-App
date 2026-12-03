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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  crearConsultaSchema,
  agregarFotoConsultaSchema,
  crearAnotacionConsultaSchema,
  listarConsultasSchema,
  programarControlSchema,
  registrarAnamnesisSchema,
  registrarPlanClinicoSchema,
} from '@veto/shared';
import { validar } from '../../common/validacion';
import { VeterinarioGuard, type RequestVeterinario } from '../aliados/veterinario.guard';
import { AuthGuard } from '../identidad/auth.guard';
import { Roles, RolesGuard } from '../identidad/roles.guard';
import type { RequestAutenticada } from '../identidad/auth.guard';
import { MascotasService } from '../mascotas/mascotas.service';
import { ConsultasService } from './consultas.service';

/**
 * Consultas del veterinario autenticado (HU-014). El veterinario sale siempre de la sesión
 * (`request.veterinario`), nunca de la URL ni del cuerpo: no hay forma de pedir las de otro.
 */
@ApiTags('clinica')
@Controller('veterinarios/me/consultas')
@UseGuards(AuthGuard, VeterinarioGuard)
export class ConsultasController {
  constructor(private readonly consultas: ConsultasService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar mis consultas (HU-014)',
    description:
      'Solo las consultas asignadas al veterinario autenticado, de la más reciente a la más ' +
      'antigua. Parámetros opcionales: estado (ABIERTA | CERRADA), pagina (desde 1) y limite ' +
      '(1 a 100, por defecto 20).',
  })
  listar(@Req() request: RequestVeterinario, @Query() query: unknown) {
    return this.consultas.listarDelVeterinario(
      request.veterinario.id,
      validar(listarConsultasSchema, query),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Crear una consulta para una cita atendida (HU-037)',
    description:
      'La cita debe estar asignada al veterinario autenticado y estar AGENDADA o FINALIZADA. ' +
      'Recibe citaId y los campos de consulta: motivoConsulta (obligatorio), ' +
      'descripcionPropietario, estadoMental, condicionCorporal, comportamiento y estadoGeneral. ' +
      'Los signos clínicos se registran en el endpoint de anamnesis.',
  })
  crear(@Req() request: RequestVeterinario, @Body() body: unknown) {
    return this.consultas.crear(
      request.usuario.id,
      request.veterinario.id,
      validar(crearConsultaSchema, body),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar el detalle de una consulta propia (HU-014)',
    description: 'Si la consulta no existe o es de otro veterinario responde 404.',
  })
  obtener(@Req() request: RequestVeterinario, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.consultas.obtenerDelVeterinario(request.veterinario.id, id);
  }

  @Patch(':id/cerrar')
  @ApiOperation({
    summary: 'Cerrar una consulta propia (HU-042)',
    description:
      'Solo el veterinario responsable puede cerrar la consulta. El cierre es definitivo y ' +
      'registra el usuario y la fecha/hora; una consulta ya cerrada responde 409.',
  })
  cerrar(@Req() request: RequestVeterinario, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.consultas.cerrar(request.usuario.id, request.veterinario.id, id);
  }

  @Post(':id/anotaciones')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Registrar una corrección a una consulta cerrada (HU-042)',
    description:
      'Recibe { campo, texto }. Solo el veterinario responsable puede anotar una consulta cerrada. ' +
      'La API agrega autor y fecha/hora de la sesión; la anotación no se edita ni se elimina.',
  })
  anotarCorreccion(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.consultas.anotarCorreccion(
      request.usuario.id,
      request.veterinario.id,
      id,
      validar(crearAnotacionConsultaSchema, body),
    );
  }

  @Get(':id/anotaciones')
  @ApiOperation({
    summary: 'Consultar el historial de correcciones de una consulta propia (HU-042)',
    description:
      'Las anotaciones se devuelven en orden cronológico con campo, ID y nombre del autor, texto y fecha/hora.',
  })
  listarAnotaciones(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.consultas.listarAnotaciones(request.veterinario.id, id);
  }

  @Post(':id/fotos')
  @ApiOperation({
    summary: 'Agregar una foto por URL a una consulta (HU-040)',
    description:
      'Solo en consultas abiertas propias. Recibe únicamente { url } con una URL HTTPS; ' +
      'no acepta documentos ni recibe archivos binarios.',
  })
  agregarFoto(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.consultas.agregarFoto(
      request.usuario.id,
      request.veterinario.id,
      id,
      validar(agregarFotoConsultaSchema, body),
    );
  }

  @Get(':id/fotos')
  @ApiOperation({
    summary: 'Listar las fotos de una consulta propia (HU-040)',
    description:
      'Solo el veterinario autenticado responsable puede consultar las URLs de las fotos.',
  })
  listarFotos(@Req() request: RequestVeterinario, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.consultas.listarFotos(request.veterinario.id, id);
  }

  @Post(':id/controles')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Programar un control de seguimiento (HU-041)',
    description:
      'Recibe { fechaControl } con zona horaria. El control dura una hora y reserva ese intervalo ' +
      'del veterinario para que no se pueda reservar ningún servicio en ese horario.',
  })
  programarControl(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.consultas.programarControl(
      request.usuario.id,
      request.veterinario.id,
      id,
      validar(programarControlSchema, body),
    );
  }

  @Get(':id/controles')
  @ApiOperation({
    summary: 'Consultar los controles de seguimiento de una consulta (HU-041)',
    description: 'Solo el veterinario responsable puede ver sus controles programados.',
  })
  listarControles(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.consultas.listarControles(request.veterinario.id, id);
  }

  @Put(':id/controles/:controlId')
  @ApiOperation({
    summary: 'Cambiar la fecha de un control de seguimiento (HU-041)',
    description:
      'Recibe { fechaControl } con zona horaria. El control conserva una duración de una hora ' +
      'y el nuevo horario debe estar disponible para el veterinario.',
  })
  actualizarControl(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('controlId', new ParseUUIDPipe()) controlId: string,
    @Body() body: unknown,
  ) {
    return this.consultas.actualizarControl(
      request.usuario.id,
      request.veterinario.id,
      id,
      controlId,
      validar(programarControlSchema, body),
    );
  }

  @Delete(':id/controles/:controlId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancelar un control de seguimiento (HU-041)',
    description:
      'Elimina el control y libera la hora que reservaba en la agenda del veterinario. Solo el ' +
      'veterinario responsable y solo mientras la consulta está ABIERTA: una consulta ajena o un ' +
      'control inexistente responde 404 y una consulta cerrada 409. Responde 204 sin cuerpo.',
  })
  async cancelarControl(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('controlId', new ParseUUIDPipe()) controlId: string,
  ): Promise<void> {
    await this.consultas.cancelarControl(request.usuario.id, request.veterinario.id, id, controlId);
  }

  @Put(':id/anamnesis')
  @ApiOperation({
    summary: 'Registrar o actualizar los signos clínicos de una consulta (HU-038)',
    description:
      'Solo para consultas abiertas asignadas al veterinario autenticado. Recibe únicamente ' +
      'pesoKg, temperaturaC, frecuenciaCardiaca, frecuenciaRespiratoria, pulso, mucosas, ' +
      'llenadoCapilarSeg, glucemiaMgDl y presionArterial; todos son opcionales.',
  })
  registrarAnamnesis(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.consultas.registrarAnamnesis(
      request.usuario.id,
      request.veterinario.id,
      id,
      validar(registrarAnamnesisSchema, body),
    );
  }

  @Put(':id/plan-clinico')
  @ApiOperation({
    summary: 'Registrar o actualizar el plan clínico de una consulta (HU-039)',
    description:
      'Solo para consultas abiertas asignadas al veterinario autenticado. ' +
      'listaProblemas y diagnosticoPresuntivo son obligatorios; tratamiento, examenes y ' +
      'observaciones son opcionales. Devuelve el detalle actualizado de la consulta.',
  })
  registrarPlanClinico(
    @Req() request: RequestVeterinario,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    return this.consultas.registrarPlanClinico(
      request.usuario.id,
      request.veterinario.id,
      id,
      validar(registrarPlanClinicoSchema, body),
    );
  }
}

/** Historial clínico que puede consultar el tutor de una mascota propia. */
@ApiTags('mascotas')
@Controller('mascotas/:mascotaId/consultas')
@UseGuards(AuthGuard, RolesGuard)
@Roles('TUTOR')
export class ConsultasMascotaController {
  constructor(
    private readonly consultas: ConsultasService,
    private readonly mascotas: MascotasService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Listar las consultas asociadas a una mascota propia',
    description:
      'Devuelve resúmenes paginados, de la más reciente a la más antigua. Admite estado (ABIERTA | CERRADA), pagina y limite.',
  })
  async listar(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
    @Query() query: unknown,
  ) {
    await this.mascotas.obtener(request.usuario.id, mascotaId);
    return this.consultas.listarDeMascotaDelTutor(
      request.usuario.id,
      mascotaId,
      validar(listarConsultasSchema, query),
    );
  }

  @Get(':consultaId')
  @ApiOperation({
    summary: 'Ver el detalle de una consulta asociada a una mascota propia',
    description: 'Incluye el motivo, la anamnesis, condición clínica y datos de la cita.',
  })
  async obtener(
    @Req() request: RequestAutenticada,
    @Param('mascotaId', new ParseUUIDPipe()) mascotaId: string,
    @Param('consultaId', new ParseUUIDPipe()) consultaId: string,
  ) {
    await this.mascotas.obtener(request.usuario.id, mascotaId);
    return this.consultas.obtenerDeMascotaDelTutor(request.usuario.id, mascotaId, consultaId);
  }
}
