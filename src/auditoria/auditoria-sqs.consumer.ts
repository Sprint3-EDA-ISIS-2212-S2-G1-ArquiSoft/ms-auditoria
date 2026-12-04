import { Message, SQSClient } from '@aws-sdk/client-sqs';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { configAws } from '../eventos/aws-config';
import { ConsumidorSqs } from '../eventos/consumidor-sqs';
import { leerSobre } from '../eventos/sobre';
import { AuditoriaService } from './auditoria.service';

/**
 * Consumidor puro SQS para ms-auditoria (Sprint 3 EDA).
 *
 * Aislamiento PCI-DSS: este servicio NO tiene credenciales ni acceso a Vault.
 * Almacena la traza append-only con correlationId y referencias tokenizadas.
 */
@Injectable()
export class AuditoriaSqsConsumer
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(AuditoriaSqsConsumer.name);
  private readonly consumidores: ConsumidorSqs[] = [];
  private procesados = 0;
  private duplicadosIgnorados = 0;
  private errores = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly auditoriaService: AuditoriaService,
  ) {}

  onApplicationBootstrap(): void {
    const lista = this.config.get<string>('SQS_COLAS_AUDITORIA', '');
    const colaSiniestros = this.config.get<string>(
      'SQS_COLA_SINIESTROS_URL',
      '',
    );
    const urls = Array.from(
      new Set(
        [...lista.split(','), colaSiniestros]
          .map((u) => u.trim())
          .filter(Boolean),
      ),
    );

    if (urls.length === 0) {
      this.logger.log(
        'Sin colas SQS configuradas (SQS_COLAS_AUDITORIA / SQS_COLA_SINIESTROS_URL): consumidor inactivo',
      );
      return;
    }

    const cliente = new SQSClient(configAws(this.config));
    const concurrencia = Number(
      this.config.get<string>('SQS_CONCURRENCIA', '2'),
    );
    const maxMensajes = Number(
      this.config.get<string>('SQS_MAX_MENSAJES', '5'),
    );

    urls.forEach((colaUrl, idx) => {
      const c = new ConsumidorSqs({
        nombre: `auditoria-sqs-${idx + 1}`,
        colaUrl,
        cliente,
        concurrencia,
        maxMensajes,
        procesar: (m) => this.procesar(m),
        logger: this.logger,
      });
      c.iniciar();
      this.consumidores.push(c);
    });
  }

  private async procesar(mensaje: Message): Promise<void> {
    try {
      const sobre = leerSobre<Record<string, unknown>>(mensaje.Body);
      const { insertado } =
        await this.auditoriaService.registrarDesdeSobre(sobre);
      if (insertado) {
        this.procesados++;
      } else {
        this.duplicadosIgnorados++;
      }
    } catch (err) {
      this.errores++;
      throw err;
    }
  }

  obtenerContadores() {
    return {
      colasActivas: this.consumidores.length,
      procesados: this.procesados,
      duplicadosIgnorados: this.duplicadosIgnorados,
      errores: this.errores,
      vaultAccess: false,
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled(this.consumidores.map((c) => c.detener()));
  }
}
