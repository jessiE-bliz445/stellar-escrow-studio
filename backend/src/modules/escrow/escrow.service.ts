import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClient, EscrowStatus } from '@prisma/client';
import { Contract, Networks, rpc as SorobanRpc, TransactionBuilder, BASE_FEE, xdr } from '@stellar/stellar-sdk';

const prisma = new PrismaClient();

export interface CreateEscrowDto {
  depositor: string;
  beneficiary: string;
  totalAmount: string;
  milestones: { description: string; pct: number }[];
  arbitrators: string[];
  metadata?: string;
}

@Injectable()
export class EscrowService {
  private readonly server: SorobanRpc.Server;
  private readonly factoryContractId: string;
  private readonly network: string;

  constructor() {
    this.network = process.env.STELLAR_NETWORK ?? 'testnet';
    this.server = new SorobanRpc.Server(process.env.STELLAR_RPC_URL!);
    this.factoryContractId = process.env.FACTORY_CONTRACT_ID!;
  }

  // ─── Read from DB ──────────────────────────────────────────────────────────

  async findAll(depositor?: string, beneficiary?: string) {
    return prisma.escrow.findMany({
      where: {
        ...(depositor && { depositor }),
        ...(beneficiary && { beneficiary }),
      },
      include: { milestones: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const escrow = await prisma.escrow.findUnique({
      where: { id },
      include: { milestones: true, disputes: true, events: true },
    });
    if (!escrow) throw new NotFoundException(`Escrow ${id} not found`);
    return escrow;
  }

  async findByContract(contractId: string) {
    const escrow = await prisma.escrow.findUnique({
      where: { contractId },
      include: { milestones: true },
    });
    if (!escrow) throw new NotFoundException(`Contract ${contractId} not found`);
    return escrow;
  }

  // ─── Sync from chain ───────────────────────────────────────────────────────

  /**
   * Build the unsigned XDR transaction that the frontend will sign with Freighter.
   * We never hold private keys — the user signs client-side.
   */
  async buildCreateEscrowTx(dto: CreateEscrowDto): Promise<string> {
    const account = await this.server.getAccount(dto.depositor);
    const contract = new Contract(this.factoryContractId);

    const networkPassphrase =
      this.network === 'mainnet' ? Networks.PUBLIC : Networks.TESTNET;

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(
        contract.call(
          'create_escrow',
          // args are passed as Soroban XDR values — client SDK handles encoding
        ),
      )
      .setTimeout(300)
      .build();

    // Simulate to get footprint
    const simResult = await this.server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(simResult)) {
      throw new Error(`Simulation failed: ${simResult.error}`);
    }

    const preparedTx = SorobanRpc.assembleTransaction(tx, simResult).build();
    return preparedTx.toXDR();
  }

  /**
   * After the user signs and submits, they call this endpoint to record in DB.
   */
  async recordEscrow(
    contractId: string,
    dto: CreateEscrowDto,
    txHash: string,
  ) {
    return prisma.escrow.create({
      data: {
        contractId,
        depositor: dto.depositor,
        beneficiary: dto.beneficiary,
        tokenAddress: process.env.USDC_CONTRACT_ID!,
        totalAmount: BigInt(dto.totalAmount),
        metadata: dto.metadata,
        milestones: {
          create: dto.milestones.map((m, i) => ({
            onChainId: i,
            description: m.description,
            pct: m.pct,
          })),
        },
        events: {
          create: {
            type: 'CREATED',
            payload: { txHash, depositor: dto.depositor },
            ledger: 0,
          },
        },
      },
      include: { milestones: true },
    });
  }

  async updateMilestoneStatus(
    contractId: string,
    milestoneOnChainId: number,
    status: string,
  ) {
    const escrow = await this.findByContract(contractId);
    const milestone = escrow.milestones.find(
      (m) => m.onChainId === milestoneOnChainId,
    );
    if (!milestone) throw new NotFoundException('Milestone not found');

    return prisma.milestone.update({
      where: { id: milestone.id },
      data: {
        status: status as any,
        ...(status === 'SUBMITTED' && { submittedAt: new Date() }),
        ...(status === 'RELEASED' && { releasedAt: new Date() }),
      },
    });
  }

  // ─── Stats ────────────────────────────────────────────────────────────────

  async getStats() {
    const [total, active, completed, totalVolume] = await Promise.all([
      prisma.escrow.count(),
      prisma.escrow.count({ where: { status: EscrowStatus.ACTIVE } }),
      prisma.escrow.count({ where: { status: EscrowStatus.COMPLETED } }),
      prisma.escrow.aggregate({ _sum: { totalAmount: true } }),
    ]);

    return {
      total,
      active,
      completed,
      totalVolume: totalVolume._sum.totalAmount?.toString() ?? '0',
    };
  }
}
