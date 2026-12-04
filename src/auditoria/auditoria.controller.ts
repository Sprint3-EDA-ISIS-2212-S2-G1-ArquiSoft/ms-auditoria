import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AuditoriaSqsConsumer } from './auditoria-sqs.consumer';
import { AuditoriaService } from './auditoria.service';
import { CrearEventoDto } from './dtos/crear-evento.dto';
import { ListarEventosQueryDto } from './dtos/listar-eventos.query.dto';
import { Evento } from './entities/evento.entity';

/**
 * No hay @Put, @Patch ni @Delete: el registro es inmutable (append-only).
 */
@Controller()
export class AuditoriaController {
  constructor(
    private readonly auditoriaService: AuditoriaService,
    private readonly sqsConsumer: AuditoriaSqsConsumer,
  ) {}

  /** Contrato HTTP Sprint 2. */
  @Post('eventos')
  registrar(@Body() dto: CrearEventoDto): Promise<{ id: string }> {
    return this.auditoriaService.registrar(dto);
  }

  @Get('eventos/metricas')
  async metricas() {
    return {
      totalPersistidos: await this.auditoriaService.contarEventos(),
      consumidorSqs: this.sqsConsumer.obtenerContadores(),
    };
  }

  @Get('eventos')
  listarEventos(@Query() query: ListarEventosQueryDto): Promise<Evento[]> {
    return this.auditoriaService.listarEventos(query.socioId, query.resultado);
  }

  /** Sin ParseUUIDPipe a proposito: el 404 lo decide el servicio. */
  @Get('eventos/:id')
  getEvento(@Param('id') id: string): Promise<Evento> {
    return this.auditoriaService.getEvento(id);
  }
}
