import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Sobre } from '../eventos/sobre';
import { CrearEventoDto } from './dtos/crear-evento.dto';
import { Evento } from './entities/evento.entity';

@Injectable()
export class AuditoriaService {
  constructor(
    @InjectRepository(Evento)
    private readonly eventoRepository: Repository<Evento>,
  ) {}

  /**
   * Registra un evento de seguridad vía HTTP (contrato Sprint 2).
   * Tabla append-only: no hay actualizar ni borrar.
   */
  async registrar(dto: CrearEventoDto): Promise<{ id: string }> {
    const evento = await this.eventoRepository.save(
      this.eventoRepository.create({
        socioId: dto.socioId,
        accion: dto.accion,
        recurso: dto.recurso,
        resultado: dto.resultado,
        detalle: dto.detalle ?? null,
        fecha: new Date(dto.fecha),
      }),
    );
    return { id: evento.id };
  }

  /**
   * Registra de forma idempotente un evento consumido desde SQS (Sprint 3 EDA).
   * Auditoria NO tiene acceso a Vault: guarda el evento tokenizado/cifrado tal
   * cual llega del broker (0 PII/PAN en claro).
   */
  async registrarDesdeSobre(
    sobre: Sobre<Record<string, unknown>>,
  ): Promise<{ insertado: boolean }> {
    const recurso =
      typeof sobre.data?.siniestroId === 'string'
        ? `siniestros/${sobre.data.siniestroId}`
        : typeof sobre.data?.originacionId === 'string'
          ? `originaciones/${sobre.data.originacionId}`
          : sobre.producer;

    try {
      await this.eventoRepository.save(
        this.eventoRepository.create({
          socioId: sobre.actor || 'system',
          accion: sobre.type,
          recurso,
          resultado: 'REGISTRADO_EDA',
          detalle: JSON.stringify(sobre.data),
          fecha: new Date(sobre.occurredAt || Date.now()),
          eventId: isUUID(sobre.eventId) ? sobre.eventId : null,
          correlationId: sobre.correlationId ?? null,
          tipoEvento: sobre.type,
        }),
      );
      return { insertado: true };
    } catch (error) {
      const pgCode = this.extraerCodigoPg(error);
      if (pgCode === '23505') {
        return { insertado: false };
      }
      throw error;
    }
  }

  async listarEventos(socioId?: string, resultado?: string): Promise<Evento[]> {
    const where: FindOptionsWhere<Evento> = {};
    if (socioId) {
      where.socioId = socioId;
    }
    if (resultado) {
      where.resultado = resultado;
    }
    return this.eventoRepository.find({
      where,
      order: { registradoEn: 'DESC' },
      take: 250,
    });
  }

  async contarEventos(): Promise<number> {
    return this.eventoRepository.count();
  }

  async getEvento(idEvento: string): Promise<Evento> {
    if (!isUUID(idEvento)) {
      throw new NotFoundException(
        `Evento de auditoria con id ${idEvento} no encontrado`,
      );
    }
    const evento = await this.eventoRepository.findOne({
      where: { id: idEvento },
    });
    if (!evento) {
      throw new NotFoundException(
        `Evento de auditoria con id ${idEvento} no encontrado`,
      );
    }
    return evento;
  }

  private extraerCodigoPg(error: unknown): string | undefined {
    if (error && typeof error === 'object') {
      const obj = error as { code?: unknown; driverError?: { code?: unknown } };
      if (typeof obj.code === 'string') return obj.code;
      if (obj.driverError && typeof obj.driverError.code === 'string') {
        return obj.driverError.code;
      }
    }
    return undefined;
  }
}
