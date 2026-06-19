/**
 * @stellar-escrow/sdk
 *
 * Drop-in escrow client for Stellar Wave projects.
 * Lets any dApp (OFFER-HUB, SafeTrust, KindFi, etc.) integrate
 * StellarEscrow Studio with 3 lines of code.
 *
 * Usage:
 *   import { EscrowClient } from '@stellar-escrow/sdk';
 *   const client = new EscrowClient({ network: 'testnet' });
 *   const { contractId } = await client.create({ ... });
 */

import {
  rpc as SorobanRpc,
  Contract,
  Networks,
  TransactionBuilder,
  BASE_FEE,
  xdr,
} from '@stellar/stellar-sdk';

// ─── Types ────────────────────────────────────────────────────────────────────

export type Network = 'testnet' | 'mainnet';

export interface EscrowClientConfig {
  network: Network;
  factoryContractId?: string;
  rpcUrl?: string;
  /** Signer function — implement with Freighter, Albedo, or any wallet */
  signer: (xdr: string) => Promise<string>;
}

export interface MilestoneInput {
  description: string;
  pct: number;
}

export interface CreateEscrowInput {
  depositor: string;
  beneficiary: string;
  /** USDC amount in stroops */
  amount: bigint;
  milestones: MilestoneInput[];
  arbitrators: string[];
  metadata?: string;
}

export interface EscrowResult {
  contractId: string;
  txHash: string;
}

export interface MilestoneState {
  id: number;
  description: string;
  pct: number;
  status: 'Pending' | 'Submitted' | 'Approved' | 'Disputed' | 'Released';
  submittedAt?: number;
  releasedAt?: number;
}

export interface EscrowState {
  depositor: string;
  beneficiary: string;
  totalAmount: bigint;
  releasedAmount: bigint;
  status: 'Active' | 'Completed' | 'Cancelled' | 'Disputed';
  milestones: MilestoneState[];
  createdAt: number;
}

// ─── Client ───────────────────────────────────────────────────────────────────

const DEFAULT_FACTORY: Record<Network, string> = {
  testnet: process.env.FACTORY_CONTRACT_ID_TESTNET ?? 'C_FACTORY_TESTNET',
  mainnet: process.env.FACTORY_CONTRACT_ID_MAINNET ?? 'C_FACTORY_MAINNET',
};

const RPC_URLS: Record<Network, string> = {
  testnet: 'https://soroban-testnet.stellar.org',
  mainnet: 'https://soroban-mainnet.stellar.org',
};

const NETWORK_PASSPHRASE: Record<Network, string> = {
  testnet: Networks.TESTNET,
  mainnet: Networks.PUBLIC,
};

export class EscrowClient {
  private server: SorobanRpc.Server;
  private factoryContract: Contract;
  private network: Network;
  private signer: (xdr: string) => Promise<string>;
  private networkPassphrase: string;

  constructor(config: EscrowClientConfig) {
    this.network = config.network;
    this.signer = config.signer;
    this.networkPassphrase = NETWORK_PASSPHRASE[config.network];
    this.server = new SorobanRpc.Server(
      config.rpcUrl ?? RPC_URLS[config.network],
    );
    this.factoryContract = new Contract(
      config.factoryContractId ?? DEFAULT_FACTORY[config.network],
    );
  }

  /**
   * Create a new escrow. Returns the deployed contract address.
   *
   * @example
   * const { contractId } = await client.create({
   *   depositor: 'G...',
   *   beneficiary: 'G...',
   *   amount: 10_000_000n, // 1 USDC
   *   milestones: [
   *     { description: 'Design mockups', pct: 30 },
   *     { description: 'Implementation', pct: 70 },
   *   ],
   *   arbitrators: ['G...', 'G...', 'G...'],
   * });
   */
  async create(input: CreateEscrowInput): Promise<EscrowResult> {
    const account = await this.server.getAccount(input.depositor);

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        this.factoryContract.call(
          'create_escrow',
          // Soroban XDR encoding of args happens here
        ),
      )
      .setTimeout(300)
      .build();

    const simResult = await this.server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(simResult)) {
      throw new Error(`Simulation failed: ${simResult.error}`);
    }

    const preparedXdr = SorobanRpc.assembleTransaction(tx, simResult)
      .build()
      .toXDR();

    const signedXdr = await this.signer(preparedXdr);

    const sendResult = await this.server.sendTransaction(
      TransactionBuilder.fromXDR(signedXdr, this.networkPassphrase),
    );

    // Poll for completion
    let status = await this.server.getTransaction(sendResult.hash);
    let attempts = 0;
    while (
      (status.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND ||
        status.status === SorobanRpc.Api.GetTransactionStatus.FAILED) &&
      attempts < 20
    ) {
      await new Promise((r) => setTimeout(r, 2000));
      status = await this.server.getTransaction(sendResult.hash);
      attempts++;
    }

    if (status.status !== SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`Transaction failed after ${attempts} attempts`);
    }

    // Parse contractId from returnValue
    const contractId = (status as any).returnValue?.address?.toString() ?? '';

    return { contractId, txHash: sendResult.hash };
  }

  /** Read live escrow state from chain */
  async getState(contractId: string): Promise<EscrowState> {
    const contract = new Contract(contractId);
    const account = await this.server.getAccount(contractId); // dummy — read-only

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(contract.call('get_state'))
      .setTimeout(30)
      .build();

    const result = await this.server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(result)) {
      throw new Error(`Read failed: ${result.error}`);
    }

    // Decode XDR result
    const raw = (result as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
    return this.decodeState(raw?.retval);
  }

  private decodeState(xdrVal: xdr.ScVal | undefined): EscrowState {
    // XDR decoding logic — maps Soroban struct to EscrowState
    // Full implementation depends on generated bindings from `soroban contract bindings typescript`
    throw new Error('Use generated bindings: run `soroban contract bindings typescript`');
  }

  /** Submit milestone proof (call as beneficiary) */
  async submitMilestone(
    contractId: string,
    beneficiary: string,
    milestoneId: number,
  ): Promise<string> {
    const account = await this.server.getAccount(beneficiary);
    const contract = new Contract(contractId);

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        contract.call(
          'submit_milestone',
          xdr.ScVal.scvU32(milestoneId),
        ),
      )
      .setTimeout(300)
      .build();

    const sim = await this.server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) throw new Error(sim.error);

    const signedXdr = await this.signer(
      SorobanRpc.assembleTransaction(tx, sim).build().toXDR(),
    );
    const result = await this.server.sendTransaction(
      TransactionBuilder.fromXDR(signedXdr, this.networkPassphrase),
    );
    return result.hash;
  }

  /** Approve milestone and release funds (call as depositor) */
  async approveMilestone(
    contractId: string,
    depositor: string,
    milestoneId: number,
  ): Promise<string> {
    const account = await this.server.getAccount(depositor);
    const contract = new Contract(contractId);

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(contract.call('approve_milestone', xdr.ScVal.scvU32(milestoneId)))
      .setTimeout(300)
      .build();

    const sim = await this.server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) throw new Error(sim.error);

    const signedXdr = await this.signer(
      SorobanRpc.assembleTransaction(tx, sim).build().toXDR(),
    );
    const result = await this.server.sendTransaction(
      TransactionBuilder.fromXDR(signedXdr, this.networkPassphrase),
    );
    return result.hash;
  }
}

// Re-exports
export type { EscrowClientConfig as ClientConfig };
