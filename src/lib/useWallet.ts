'use client'

import { useState, useCallback, useEffect } from 'react'
import { Chain, WalletInfo, SUPPORTED_CHAINS, getChainSymbol } from './agentmesh'

// Wallet state
interface WalletState {
  address: string | null
  chains: Record<Chain, WalletInfo | null>
  activeChain: Chain
  isLoading: boolean
  error: string | null
}

// x402 Payment request
interface X402Payment {
  chain: Chain
  amount: string
  recipient: string
  memo?: string
}

// Use Wallet Hook
export function useWallet() {
  const [state, setState] = useState<WalletState>({
    address: null,
    chains: {} as Record<Chain, WalletInfo | null>,
    activeChain: 'ethereum',
    isLoading: false,
    error: null
  })

  // Generate wallet for chain
  const generateWallet = useCallback(async (chain: Chain) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }))
    
    try {
      const response = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', chain })
      })
      
      const data = await response.json()
      
      if (data.success) {
        const walletInfo: WalletInfo = {
          chain,
          address: data.address,
          publicKey: data.publicKey,
          balance: {
            native: '0',
            usdt: '0'
          }
        }
        
        setState(prev => ({
          ...prev,
          address: data.address,
          chains: {
            ...prev.chains,
            [chain]: walletInfo
          },
          isLoading: false
        }))
        
        return walletInfo
      } else {
        throw new Error(data.error || 'Failed to generate wallet')
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setState(prev => ({ ...prev, isLoading: false, error: errorMessage }))
      return null
    }
  }, [])

  // Get balance for chain/address
  const getBalance = useCallback(async (chain: Chain, address?: string) => {
    const targetAddress = address || state.address
    
    if (!targetAddress) {
      return null
    }

    try {
      const response = await fetch(`/api/wallet?chain=${chain}&address=${targetAddress}`)
      const data = await response.json()
      
      if (data.success) {
        setState(prev => ({
          ...prev,
          chains: {
            ...prev.chains,
            [chain]: {
              chain,
              address: targetAddress,
              balance: {
                native: data.native,
                usdt: data.usdt
              }
            }
          }
        }))
        
        return data
      }
      return null
    } catch (error) {
      console.error('Failed to get balance:', error)
      return null
    }
  }, [state.address])

  // Prepare x402 payment
  const prepareX402Payment = useCallback(async (payment: X402Payment) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }))
    
    try {
      const response = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'x402',
          ...payment
        })
      })
      
      const data = await response.json()
      
      if (data.success) {
        setState(prev => ({ ...prev, isLoading: false }))
        return {
          paymentUrl: data.paymentUrl,
          qrCode: data.qrCode,
          expiresAt: data.expiresAt
        }
      } else {
        throw new Error(data.error || 'Failed to prepare payment')
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setState(prev => ({ ...prev, isLoading: false, error: errorMessage }))
      return null
    }
  }, [])

  // Sign transaction
  const signTransaction = useCallback(async (chain: Chain, txData: Record<string, unknown>) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }))
    
    try {
      const response = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sign',
          chain,
          txData
        })
      })
      
      const data = await response.json()
      
      if (data.success) {
        setState(prev => ({ ...prev, isLoading: false }))
        return {
          signature: data.signature,
          txHash: data.txHash
        }
      } else {
        throw new Error(data.error || 'Failed to sign transaction')
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      setState(prev => ({ ...prev, isLoading: false, error: errorMessage }))
      return null
    }
  }, [])

  // Set active chain
  const setActiveChain = useCallback((chain: Chain) => {
    setState(prev => ({ ...prev, activeChain: chain }))
  }, [])

  // Refresh all balances
  const refreshBalances = useCallback(async () => {
    if (!state.address) return

    const promises = SUPPORTED_CHAINS.map(chain => 
      getBalance(chain, state.address!)
    )
    
    await Promise.all(promises)
  }, [state.address, getBalance])

  // Initialize wallet on mount
  useEffect(() => {
    if (!state.address) {
      generateWallet('ethereum')
    }
  }, [])

  return {
    address: state.address,
    chains: state.chains,
    activeChain: state.activeChain,
    isLoading: state.isLoading,
    error: state.error,
    generateWallet,
    getBalance,
    prepareX402Payment,
    signTransaction,
    setActiveChain,
    refreshBalances
  }
}

// Format wallet balance for display
export function formatWalletBalance(wallet: WalletInfo | null): {
  native: string
  usdt: string
  total: string
} {
  if (!wallet) {
    return { native: '0', usdt: '0', total: '0' }
  }

  const nativeBalance = parseFloat(wallet.balance.native) || 0
  const usdtBalance = parseFloat(wallet.balance.usdt) || 0
  
  return {
    native: nativeBalance.toFixed(4),
    usdt: usdtBalance.toFixed(2),
    total: `$${(usdtBalance + nativeBalance * 2000).toFixed(2)}` // Rough ETH price estimate
  }
}

// Get chain config
export function getChainConfig(chain: Chain) {
  const configs: Record<Chain, { name: string; symbol: string; type: string; explorer: string }> = {
    ethereum: { name: 'Ethereum', symbol: 'ETH', type: 'evm', explorer: 'https://etherscan.io' },
    polygon: { name: 'Polygon', symbol: 'MATIC', type: 'evm', explorer: 'https://polygonscan.com' },
    arbitrum: { name: 'Arbitrum', symbol: 'ETH', type: 'evm', explorer: 'https://arbiscan.io' },
    tron: { name: 'Tron', symbol: 'TRX', type: 'tron', explorer: 'https://tronscan.org' },
    ton: { name: 'TON', symbol: 'TON', type: 'ton', explorer: 'https://tonscan.org' },
    solana: { name: 'Solana', symbol: 'SOL', type: 'solana', explorer: 'https://solscan.io' },
    bitcoin: { name: 'Bitcoin', symbol: 'BTC', type: 'bitcoin', explorer: 'https://blockstream.info' }
  }
  
  return configs[chain]
}
