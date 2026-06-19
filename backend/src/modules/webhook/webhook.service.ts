import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Horizon } from '@stellar/stellar-sdk';
import { EscrowService } from '../escrow/escrow.service';

/**
 * Polls Stellar Horizon for contract events emitted by the factory
 * and escrow instance contracts, then syncs state into PostgreSQL.
 */
@Injectable()
export class WebhookService implements OnModuleInit {
  private readonly logger = new Logger(WebhookService.name);
  private server: Horizon.Server;
  private lastLedger = 0;

  constructor(private readonly escrowService: EscrowService) {
    const horizonUrl =
      process.env.STELLAR_NETWORK === 'mainnet'
        ? 'https://horizon.stellar.org'
        : 'https://horizon-testnet.stellar.org';
    this.server = new Horizon.Server(horizonUrl);
  }

  onModuleInit() {
    this.startPolling();
  }

  private startPolling() {
    // Poll every 6 seconds (roughly one Stellar ledger)
    setInterval(() => this.poll(), 6_000);
    this.logger.log('🔄 Stellar event poller started');
  }

  private async poll() {
    try {
      const factoryId = process.env.FACTORY_CONTRACT_ID;
      if (!factoryId) return;

      // Stream contract events from Horizon
      // In production, use Horizon's /transactions or /effects streaming
      // Here we demonstrate the pattern with ledger-based polling
      const ledger = await this.server.ledgers().order('desc').limit(1).call();
      const currentLedger = ledger.records[0].sequence;

      if (currentLedger <= this.lastLedger) return;

      this.logger.debug(`Processing ledger ${this.lastLedger} → ${currentLedger}`);
      // TODO: Query Soroban RPC getEvents() for contract-specific events
      // and call escrowService.updateMilestoneStatus() accordingly

      this.lastLedger = currentLedger;
    } catch (err) {
      this.logger.error('Polling error', err);
    }
  }

  /**
   * Handle inbound webhook from external indexer (e.g. Stellar Quest, SubQuery)
   */
  async handleWebhook(payload: {
    type: string;
    contractId: string;
    data: Record<string, unknown>;
    ledger: number;
  }) {
    this.logger.log(`Webhook received: ${payload.type} for ${payload.contractId}`);

    switch (payload.type) {
      case 'MILESTONE_SUBMITTED':
        await this.escrowService.updateMilestoneStatus(
          payload.contractId,
          payload.data.milestoneId as number,
          'SUBMITTED',
        );
        break;
      case 'MILESTONE_RELEASED':
        await this.escrowService.updateMilestoneStatus(
          payload.contractId,
          payload.data.milestoneId as number,
          'RELEASED',
        );
        break;
      default:
        this.logger.warn(`Unknown event type: ${payload.type}`);
    }
  }
}
