import { useState, useEffect, useCallback } from 'react';
import {
  getPublicKey,
  isConnected,
  signTransaction,
  setAllowed,
  getNetworkDetails,
} from '@stellar/freighter-api';

export interface WalletState {
  publicKey: string | null;
  network: string | null;
  connected: boolean;
  loading: boolean;
  error: string | null;
}

export function useFreighter() {
  const [state, setState] = useState<WalletState>({
    publicKey: null,
    network: null,
    connected: false,
    loading: true,
    error: null,
  });

  const checkConnection = useCallback(async () => {
    try {
      const connected = await isConnected();
      if (connected) {
        const [pubKey, networkDetails] = await Promise.all([
          getPublicKey(),
          getNetworkDetails(),
        ]);
        setState({
          publicKey: pubKey,
          network: networkDetails.network,
          connected: true,
          loading: false,
          error: null,
        });
      } else {
        setState((s) => ({ ...s, connected: false, loading: false }));
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        loading: false,
        error: 'Freighter not installed or not accessible',
      }));
    }
  }, []);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  const connect = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      await setAllowed();
      await checkConnection();
    } catch (err) {
      setState((s) => ({
        ...s,
        loading: false,
        error: 'Failed to connect wallet',
      }));
    }
  }, [checkConnection]);

  const sign = useCallback(
    async (xdr: string): Promise<string> => {
      if (!state.publicKey) throw new Error('Wallet not connected');
      const result = await signTransaction(xdr, {
        network: state.network ?? 'TESTNET',
        accountToSign: state.publicKey,
      });
      return result;
    },
    [state.publicKey, state.network],
  );

  return { ...state, connect, sign };
}
