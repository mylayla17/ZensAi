/**
 * ZensAI Contract Hooks
 * 
 * React hooks for interacting with smart contracts
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  connectWallet,
  getWalletState,
  switchNetwork,
  getContracts,
  getUSDTBalance,
  getUserReputation,
  createEscrow as createEscrowTx,
  fundEscrow as fundEscrowTx,
  releaseEscrow as releaseEscrowTx,
  openDispute as openDisputeTx,
  approveUSDT as approveUSDXTx,
} from './index';
import { DEFAULT_CHAIN_ID, CHAIN_NAMES, CONTRACT_ADDRESSES } from './addresses';
import type { WalletState, Contracts } from './index';

// ============================================
// useWallet Hook
// ============================================

export function useWallet() {
  const [wallet, setWallet] = useState<WalletState>({
    address: null,
    chainId: null,
    isConnected: false,
    isCorrectChain: false,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check wallet state on mount
  useEffect(() => {
    const checkWallet = async () => {
      try {
        const state = await getWalletState();
        setWallet(state);
      } catch (err) {
        console.error('Failed to check wallet:', err);
      }
    };

    checkWallet();

    // Listen for account/chain changes
    if (typeof window !== 'undefined' && window.ethereum) {
      window.ethereum.on('accountsChanged', (accounts: string[]) => {
        setWallet(prev => ({
          ...prev,
          address: accounts[0] || null,
          isConnected: accounts.length > 0,
        }));
      });

      window.ethereum.on('chainChanged', (chainIdHex: string) => {
        const chainId = parseInt(chainIdHex, 16);
        setWallet(prev => ({
          ...prev,
          chainId,
          isCorrectChain: chainId === DEFAULT_CHAIN_ID,
        }));
      });
    }

    return () => {
      if (typeof window !== 'undefined' && window.ethereum) {
        window.ethereum.removeAllListeners?.();
      }
    };
  }, []);

  const connect = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const state = await connectWallet();
      setWallet(state);
      return state;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const switchChain = useCallback(async (chainId: number = DEFAULT_CHAIN_ID) => {
    setIsLoading(true);
    setError(null);
    try {
      await switchNetwork(chainId);
      setWallet(prev => ({
        ...prev,
        chainId,
        isCorrectChain: chainId === DEFAULT_CHAIN_ID,
      }));
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    ...wallet,
    isLoading,
    error,
    connect,
    switchChain,
    chainName: wallet.chainId ? CHAIN_NAMES[wallet.chainId] : null,
  };
}

// ============================================
// useContracts Hook
// ============================================

export function useContracts(chainId?: number) {
  const [contracts, setContracts] = useState<Contracts | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadContracts = async () => {
      setIsLoading(true);
      try {
        const instances = await getContracts(chainId || DEFAULT_CHAIN_ID);
        setContracts(instances);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    loadContracts();
  }, [chainId]);

  return {
    contracts,
    isLoading,
    error,
    isDeployed: contracts?.escrow !== null,
  };
}

// ============================================
// useUSDTBalance Hook
// ============================================

export function useUSDTBalance(address: string | null, chainId?: number) {
  const [balance, setBalance] = useState<bigint>(0n);
  const [isLoading, setIsLoading] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    try {
      const bal = await getUSDTBalance(address, chainId);
      setBalance(bal);
    } catch {
      setBalance(0n);
    } finally {
      setIsLoading(false);
    }
  }, [address, chainId]);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  return {
    balance,
    formatted: (Number(balance) / 1e6).toFixed(2), // USDT has 6 decimals
    isLoading,
    refetch: fetchBalance,
  };
}

// ============================================
// useReputation Hook
// ============================================

export function useReputation(address: string | null, chainId?: number) {
  const [reputation, setReputation] = useState<{
    totalRatings: number;
    averageRating: number;
    trustScore: number;
    completedEscrows: number;
    disputedEscrows: number;
    disputesWon: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchReputation = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    try {
      const rep = await getUserReputation(address, chainId);
      setReputation(rep);
    } catch {
      setReputation(null);
    } finally {
      setIsLoading(false);
    }
  }, [address, chainId]);

  useEffect(() => {
    fetchReputation();
  }, [fetchReputation]);

  return {
    reputation,
    isLoading,
    refetch: fetchReputation,
  };
}

// ============================================
// useEscrow Hook
// ============================================

export function useEscrow(chainId?: number) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(async (
    seller: string,
    amount: bigint,
    duration: number,
    agentId?: string,
    metadata?: string
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await createEscrowTx(seller, amount, duration, agentId, metadata, chainId);
      return result;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [chainId]);

  const approve = useCallback(async (amount: bigint) => {
    setIsLoading(true);
    setError(null);
    try {
      const txHash = await approveUSDXTx(amount, chainId);
      return txHash;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [chainId]);

  const fund = useCallback(async (escrowId: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const txHash = await fundEscrowTx(escrowId, chainId);
      return txHash;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [chainId]);

  const release = useCallback(async (escrowId: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const txHash = await releaseEscrowTx(escrowId, chainId);
      return txHash;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [chainId]);

  const dispute = useCallback(async (escrowId: number, reason: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const txHash = await openDisputeTx(escrowId, reason, chainId);
      return txHash;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [chainId]);

  return {
    create,
    approve,
    fund,
    release,
    dispute,
    isLoading,
    error,
  };
}

// ============================================
// useContractEvents Hook
// ============================================

export function useContractEvents(
  contractAddress: string,
  eventName: string,
  chainId?: number
) {
  const [events, setEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // This would require ethers.js event listening
    // Implementation depends on specific needs
  }, [contractAddress, eventName, chainId]);

  return {
    events,
    isLoading,
  };
}
