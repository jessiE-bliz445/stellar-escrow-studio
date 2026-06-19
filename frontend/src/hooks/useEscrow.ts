import { useState, useCallback } from 'react';
import { useFreighter } from './useFreighter';
import { rpc as SorobanRpc } from '@stellar/stellar-sdk';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export interface MilestoneInput {
  description: string;
  pct: number;
}

export interface CreateEscrowInput {
  beneficiary: string;
  totalAmount: string;
  milestones: MilestoneInput[];
  arbitrators: string[];
  metadata?: string;
}

export function useEscrow() {
  const { publicKey, sign } = useFreighter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ─── Create Escrow ───────────────────────────────────────────────────────

  const createEscrow = useCallback(
    async (input: CreateEscrowInput) => {
      if (!publicKey) throw new Error('Connect wallet first');
      setLoading(true);
      setError(null);

      try {
        // 1. Get unsigned XDR from backend
        const buildRes = await fetch(`${API}/escrows/build-tx`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...input, depositor: publicKey }),
        });
        const { xdr } = await buildRes.json();

        // 2. Sign with Freighter
        const signedXdr = await sign(xdr);

        // 3. Submit to Stellar network
        const server = new SorobanRpc.Server(
          process.env.NEXT_PUBLIC_RPC_URL ?? 'https://soroban-testnet.stellar.org',
        );
        const txResult = await server.sendTransaction(
          // parse signed XDR
          require('@stellar/stellar-sdk').TransactionBuilder.fromXDR(
            signedXdr,
            require('@stellar/stellar-sdk').Networks.TESTNET,
          ),
        );

        // 4. Wait for confirmation
        let status = txResult;
        while (status.status === 'PENDING' || status.status === 'TRY_AGAIN_LATER') {
          await new Promise((r) => setTimeout(r, 2000));
          status = await server.getTransaction(txResult.hash);
        }

        if (status.status !== 'SUCCESS') {
          throw new Error(`Transaction failed: ${status.status}`);
        }

        // 5. Extract deployed contract ID from result meta
        // and record in DB
        const contractId = 'C...'; // parsed from returnValue
        await fetch(`${API}/escrows/record`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contractId,
            txHash: txResult.hash,
            dto: { ...input, depositor: publicKey },
          }),
        });

        return { contractId, txHash: txResult.hash };
      } catch (err: any) {
        setError(err.message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [publicKey, sign],
  );

  // ─── Submit Milestone ────────────────────────────────────────────────────

  const submitMilestone = useCallback(
    async (contractId: string, milestoneId: number) => {
      if (!publicKey) throw new Error('Connect wallet first');
      // Similar pattern: build → sign → submit → record
      console.log(`Submitting milestone ${milestoneId} for ${contractId}`);
    },
    [publicKey, sign],
  );

  // ─── Approve Milestone ───────────────────────────────────────────────────

  const approveMilestone = useCallback(
    async (contractId: string, milestoneId: number) => {
      if (!publicKey) throw new Error('Connect wallet first');
      console.log(`Approving milestone ${milestoneId} for ${contractId}`);
    },
    [publicKey, sign],
  );

  return { createEscrow, submitMilestone, approveMilestone, loading, error };
}
