import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditoriaController } from './auditoria.controller';
import { AuditoriaService } from './auditoria.service';
import { ConsentimientoConsumer } from './consentimiento.consumer';
import { Evento } from './entities/evento.entity';

/**
 * Dominio de Auditoria: registro inmutable de eventos de seguridad.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Evento])],
  controllers: [AuditoriaController],
  providers: [AuditoriaService, ConsentimientoConsumer],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
