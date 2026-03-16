/**
 * AgentMesh RPC Client
 * 
 * Real blockchain balance queries for all 7 supported chains.
 * Supports EVM chains (via ethers.js) and non-EVM chains (via REST APIs).
 */

import { ethers } from 'ethers'

// ============================================
// Types
// ============================================

export interface ChainBalance {
  native: string
  usdt: string
  timestamp: number
}

export interface RPCConfig {
  primary: string
  fallback?: string
}

// ============================================
// Configuration
// ============================================

const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
]

// USDT Contract Addresses
export const USDT_ADDRESSES: Record<string, string> = {
  ethereum: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  polygon: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  arbitrum: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
  // Tron USDT is native TRC-20, not ERC-20
  tron: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
  // Solana USDT (SPL token)
  solana: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  // TON USDT (Jetton)
  ton: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',
}

// RPC URLs from environment
export const RPC_URLS: Record<string, RPCConfig> = {
  ethereum: {
    primary: process.env.ETHEREUM_RPC || 'https://eth.drpc.org',
    fallback: process.env.ETHEREUM_RPC_FALLBACK || 'https://ethereum.publicnode.com'
  },
  polygon: {
    primary: process.env.POLYGON_RPC || 'https://polygon.drpc.org',
    fallback: process.env.POLYGON_RPC_FALLBACK || 'https://polygon.publicnode.com'
  },
  arbitrum: {
    primary: process.env.ARBITRUM_RPC || 'https://arbitrum.drpc.org',
    fallback: process.env.ARBITRUM_RPC_FALLBACK || 'https://arbitrum.publicnode.com'
  },
  bitcoin: {
    primary: process.env.BITCOIN_RPC || 'https://blockstream.info/api'
  },
  solana: {
    primary: process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com'
  },
  tron: {
    primary: process.env.TRON_RPC || 'https://api.trongrid.io'
  },
  ton: {
    primary: process.env.TON_RPC || 'https://toncenter.com/api/v2'
  },
}

// ============================================
// Provider Cache
// ============================================

const providerCache = new Map<string, ethers.JsonRpcProvider>()

function getProvider(chain: string, useFallback = false): ethers.JsonRpcProvider | null {
  const config = RPC_URLS[chain]
  if (!config) return null
  
  const url = useFallback && config.fallback ? config.fallback : config.primary
  const cacheKey = `${chain}:${url}`
  
  if (providerCache.has(cacheKey)) {
    return providerCache.get(cacheKey)!
  }
  
  try {
    const provider = new ethers.JsonRpcProvider(url)
    providerCache.set(cacheKey, provider)
    return provider
  } catch (error) {
    console.error(`Failed to create provider for ${chain}:`, error)
    return null
  }
}

// ============================================
// EVM Chain Queries
// ============================================

/**
 * Get balance for EVM chains (Ethereum, Polygon, Arbitrum)
 */
export async function getEVMBalance(chain: string, address: string): Promise<ChainBalance> {
  const startTime = Date.now()
  
  try {
    // Try primary RPC first
    let provider = getProvider(chain, false)
    
    if (!provider) {
      throw new Error(`No provider for ${chain}`)
    }
    
    // Native balance (ETH/MATIC/ARB)
    let nativeBalance: bigint
    try {
      nativeBalance = await provider.getBalance(address)
    } catch (error) {
      // Try fallback
      provider = getProvider(chain, true)
      if (provider) {
        nativeBalance = await provider.getBalance(address)
      } else {
        throw error
      }
    }
    
    const native = ethers.formatEther(nativeBalance)
    
    // USDT balance
    const usdtAddress = USDT_ADDRESSES[chain]
    let usdt = '0'
    
    if (usdtAddress) {
      try {
        const usdtContract = new ethers.Contract(usdtAddress, ERC20_ABI, provider)
        const [usdtBalance, decimals] = await Promise.all([
          usdtContract.balanceOf(address),
          usdtContract.decimals()
        ])
        usdt = ethers.formatUnits(usdtBalance, decimals)
      } catch (error) {
        console.warn(`USDT balance query failed for ${chain}:`, error)
        // Continue without USDT
      }
    }
    
    return {
      native,
      usdt,
      timestamp: Date.now()
    }
  } catch (error) {
    console.error(`EVM balance query failed for ${chain}:`, error)
    return {
      native: '0',
      usdt: '0',
      timestamp: Date.now()
    }
  }
}

// ============================================
// Bitcoin Query
// ============================================

/**
 * Get Bitcoin balance via Blockstream API
 */
export async function getBitcoinBalance(address: string): Promise<ChainBalance> {
  try {
    const response = await fetch(
      `${RPC_URLS.bitcoin.primary}/address/${address}`,
      { 
        headers: { 'Accept': 'application/json' },
        next: { revalidate: 30 } // Cache for 30 seconds
      }
    )
    
    if (!response.ok) {
      throw new Error(`Bitcoin API error: ${response.status}`)
    }
    
    const data = await response.json()
    
    // Calculate balance from funded - spent
    const funded = data.chain_stats?.funded_txo_sum || 0
    const spent = data.chain_stats?.spent_txo_sum || 0
    const balanceSatoshis = funded - spent
    
    // Convert satoshis to BTC
    const native = (balanceSatoshis / 100000000).toFixed(8)
    
    return {
      native,
      usdt: '0', // No USDT on Bitcoin
      timestamp: Date.now()
    }
  } catch (error) {
    console.error('Bitcoin balance query failed:', error)
    return {
      native: '0',
      usdt: '0',
      timestamp: Date.now()
    }
  }
}

// ============================================
// Solana Query
// ============================================

/**
 * Get Solana balance via JSON-RPC
 */
export async function getSolanaBalance(address: string): Promise<ChainBalance> {
  try {
    const response = await fetch(RPC_URLS.solana.primary, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getBalance',
        params: [address]
      }),
      next: { revalidate: 30 }
    })
    
    const data = await response.json()
    
    if (data.error) {
      throw new Error(data.error.message)
    }
    
    // Convert lamports to SOL
    const lamports = data.result?.value || 0
    const native = (lamports / 1000000000).toFixed(9)
    
    // Note: SPL token balances require separate query
    // For now, return 0 for USDT
    return {
      native,
      usdt: '0',
      timestamp: Date.now()
    }
  } catch (error) {
    console.error('Solana balance query failed:', error)
    return {
      native: '0',
      usdt: '0',
      timestamp: Date.now()
    }
  }
}

// ============================================
// Tron Query
// ============================================

/**
 * Get Tron balance via TronGrid API
 */
export async function getTronBalance(address: string): Promise<ChainBalance> {
  try {
    const apiKey = process.env.TRON_API_KEY || ''
    const headers: Record<string, string> = {
      'Accept': 'application/json'
    }
    if (apiKey) {
      headers['TRON-PRO-API-KEY'] = apiKey
    }
    
    // Get native TRX balance
    const response = await fetch(
      `${RPC_URLS.tron.primary}/v1/accounts/${address}`,
      { headers, next: { revalidate: 30 } }
    )
    
    if (!response.ok) {
      throw new Error(`TronGrid API error: ${response.status}`)
    }
    
    const data = await response.json()
    const balanceSun = data.data?.[0]?.balance || 0
    const native = (balanceSun / 1000000).toFixed(6) // Sun to TRX
    
    // Get USDT TRC-20 balance
    let usdt = '0'
    try {
      const usdtContract = USDT_ADDRESSES.tron
      const usdtResponse = await fetch(
        `${RPC_URLS.tron.primary}/v1/accounts/${address}/transactions/trc20?limit=1&contract_address=${usdtContract}`,
        { headers }
      )
      
      if (usdtResponse.ok) {
        // Note: This gets recent transactions, not balance
        // For actual balance, need to use different endpoint or smart contract call
        // Simplified for now
      }
    } catch (error) {
      console.warn('Tron USDT query failed:', error)
    }
    
    return {
      native,
      usdt,
      timestamp: Date.now()
    }
  } catch (error) {
    console.error('Tron balance query failed:', error)
    return {
      native: '0',
      usdt: '0',
      timestamp: Date.now()
    }
  }
}

// ============================================
// TON Query
// ============================================

/**
 * Get TON balance via TON Center API
 */
export async function getTONBalance(address: string): Promise<ChainBalance> {
  try {
    const apiKey = process.env.TON_API_KEY || ''
    const url = `${RPC_URLS.ton.primary}/getAddressBalance?address=${encodeURIComponent(address)}${apiKey ? `&api_key=${apiKey}` : ''}`
    
    const response = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      next: { revalidate: 30 }
    })
    
    const data = await response.json()
    
    if (!data.ok) {
      throw new Error(data.error || 'TON API error')
    }
    
    // Convert nanotons to TON
    const nanotons = parseInt(data.result) || 0
    const native = (nanotons / 1000000000).toFixed(9)
    
    // Note: Jetton (USDT) balances require separate query
    return {
      native,
      usdt: '0',
      timestamp: Date.now()
    }
  } catch (error) {
    console.error('TON balance query failed:', error)
    return {
      native: '0',
      usdt: '0',
      timestamp: Date.now()
    }
  }
}

// ============================================
// Unified Query Function
// ============================================

/**
 * Get balance for any supported chain
 */
export async function getChainBalance(
  chain: string,
  address: string
): Promise<ChainBalance> {
  const chainLower = chain.toLowerCase()
  
  switch (chainLower) {
    case 'ethereum':
    case 'polygon':
    case 'arbitrum':
      return getEVMBalance(chainLower, address)
    
    case 'bitcoin':
      return getBitcoinBalance(address)
    
    case 'solana':
      return getSolanaBalance(address)
    
    case 'tron':
      return getTronBalance(address)
    
    case 'ton':
      return getTONBalance(address)
    
    default:
      console.warn(`Unsupported chain: ${chain}`)
      return {
        native: '0',
        usdt: '0',
        timestamp: Date.now()
      }
  }
}

// ============================================
// Balance Cache
// ============================================

interface CachedBalance {
  data: ChainBalance
  timestamp: number
}

const balanceCache = new Map<string, CachedBalance>()
const CACHE_TTL = 30000 // 30 seconds

/**
 * Get balance with caching
 */
export async function getBalanceWithCache(
  chain: string,
  address: string
): Promise<ChainBalance> {
  const cacheKey = `${chain}:${address}`
  const cached = balanceCache.get(cacheKey)
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  
  const balance = await getChainBalance(chain, address)
  balanceCache.set(cacheKey, { data: balance, timestamp: Date.now() })
  
  return balance
}

/**
 * Clear balance cache
 */
export function clearBalanceCache(chain?: string, address?: string): void {
  if (chain && address) {
    balanceCache.delete(`${chain}:${address}`)
  } else {
    balanceCache.clear()
  }
}

// ============================================
// Exports
// ============================================

export default {
  getChainBalance,
  getBalanceWithCache,
  clearBalanceCache,
  getEVMBalance,
  getBitcoinBalance,
  getSolanaBalance,
  getTronBalance,
  getTONBalance,
  USDT_ADDRESSES,
  RPC_URLS
}
