import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditoriaSqsConsumer } from './auditoria-sqs.consumer';
import { AuditoriaController } from './auditoria.controller';
import { AuditoriaService } from './auditoria.service';
import { Evento } from './entities/evento.entity';

/**
 * Dominio de Auditoria: registro inmutable (append-only) de eventos.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Evento])],
  controllers: [AuditoriaController],
  providers: [AuditoriaService, AuditoriaSqsConsumer],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
