# SDK Integration Guide

Any Stellar Wave project can add escrow functionality in minutes.

## Install

```bash
npm install @stellar-escrow/sdk
```

## Basic Usage (with Freighter)

```typescript
import { EscrowClient } from '@stellar-escrow/sdk';
import { signTransaction } from '@stellar/freighter-api';

const client = new EscrowClient({
  network: 'testnet',
  signer: async (xdr) => {
    return signTransaction(xdr, { network: 'TESTNET' });
  },
});

// 1. Create escrow
const { contractId, txHash } = await client.create({
  depositor: 'G...',           // your wallet
  beneficiary: 'G...',         // freelancer / counterparty
  amount: 10_000_000n,         // 1 USDC in stroops
  milestones: [
    { description: 'Design phase',      pct: 30 },
    { description: 'Development phase', pct: 70 },
  ],
  arbitrators: ['G...', 'G...', 'G...'], // 3–5 trusted arbitrators
});

console.log('Escrow deployed at:', contractId);

// 2. Beneficiary submits milestone 0
await client.submitMilestone(contractId, beneficiaryPublicKey, 0);

// 3. Depositor approves → funds auto-released
await client.approveMilestone(contractId, depositorPublicKey, 0);

// 4. Read state anytime
const state = await client.getState(contractId);
console.log('Milestones:', state.milestones);
```

## Integration with OFFER-HUB

```typescript
// In your job-completion flow:
import { EscrowClient } from '@stellar-escrow/sdk';

async function createJobEscrow(job: Job, freelancer: string) {
  const client = getEscrowClient();
  const { contractId } = await client.create({
    depositor: job.clientPublicKey,
    beneficiary: freelancer,
    amount: BigInt(job.budgetInStroops),
    milestones: job.deliverables.map((d, i) => ({
      description: d.title,
      pct: Math.floor(100 / job.deliverables.length),
    })),
    arbitrators: PLATFORM_ARBITRATORS,
    metadata: JSON.stringify({ jobId: job.id }),
  });
  return contractId;
}
```

## Integration with SafeTrust (hotel deposits)

```typescript
async function createDepositEscrow(booking: Booking) {
  const client = getEscrowClient();
  const { contractId } = await client.create({
    depositor: booking.guestPublicKey,
    beneficiary: booking.hostPublicKey,
    amount: BigInt(booking.depositInStroops),
    milestones: [
      { description: 'Check-in verification', pct: 50 },
      { description: 'Check-out inspection',  pct: 50 },
    ],
    arbitrators: SAFETRUST_ARBITRATORS,
    metadata: JSON.stringify({ bookingId: booking.id }),
  });
  return contractId;
}
```

## Generating Type-Safe Bindings

For full XDR type safety, generate bindings from the deployed contract:

```bash
soroban contract bindings typescript \
  --network testnet \
  --contract-id $FACTORY_CONTRACT_ID \
  --output-dir ./bindings/escrow-factory

soroban contract bindings typescript \
  --network testnet \
  --contract-id $ESCROW_INSTANCE_CONTRACT_ID \
  --output-dir ./bindings/escrow-instance
```
