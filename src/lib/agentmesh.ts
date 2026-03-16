// AgentMesh Core Types and Utilities

// Supported blockchain chains
export const SUPPORTED_CHAINS = [
  'ethereum',
  'polygon', 
  'arbitrum',
  'tron',
  'ton',
  'solana',
  'bitcoin'
] as const

export type Chain = typeof SUPPORTED_CHAINS[number]

// Agent types for hackathon tracks
export const AGENT_TYPES = {
  WALLET: 'agent_wallets',
  LENDING: 'lending_bots',
  DEFI: 'autonomous_defi_agents',
  TIPPING: 'tipping_bots'
} as const

export type AgentType = typeof AGENT_TYPES[keyof typeof AGENT_TYPES]

// Sidechannel configuration
export const SIDECHANNEL_CONFIG = {
  entryChannel: '0000intercom',
  defaultPort: 49222,
  powDifficulty: 12,
  rateLimitBytes: 64000,
  rateLimitBurst: 256000,
  maxStrikes: 3,
  blockDuration: 30000,
  relayTtl: 3,
  maxMessageBytes: 1000000
} as const

// Wallet types
export interface WalletInfo {
  chain: Chain
  address: string
  publicKey?: string
  balance: {
    native: string
    usdt: string
  }
}

// Agent types
export interface Agent {
  id: string
  name: string
  type: AgentType
  status: 'active' | 'idle' | 'stopped'
  chain: Chain | 'Multi'
  reputation: number
  skills?: string[]
  config?: Record<string, unknown>
}

// Message types
export interface SidechannelMessage {
  id: string
  channel: string
  from: string
  origin: string
  message: unknown
  ts: number
  ttl: number
  sig?: string
  pow?: { nonce: number; difficulty: number }
}

// Channel types
export interface Channel {
  name: string
  topic: string
  protocol: string
  peers: number
  messages: number
}

// Marketplace types
export interface AgentListing {
  id: string
  name: string
  description: string
  category: AgentType
  developer: string
  rating: number
  downloads: number
  price: string
  chains: Chain[]
  skills: string[]
  createdAt: number
  updatedAt: number
}

// API Response types
export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
  timestamp?: number
}

// Utility functions
export function truncateAddress(address: string, start: number = 6, end: number = 4): string {
  if (!address) return ''
  if (address.length <= start + end) return address
  return `${address.slice(0, start)}...${address.slice(-end)}`
}

export function formatBalance(balance: string | number, decimals: number = 4): string {
  const num = typeof balance === 'string' ? parseFloat(balance) : balance
  if (isNaN(num)) return '0'
  return num.toFixed(decimals)
}

export function formatTimestamp(ts: number): string {
  const date = new Date(ts)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return date.toLocaleDateString()
}

export function getChainSymbol(chain: Chain): string {
  const symbols: Record<Chain, string> = {
    ethereum: 'ETH',
    polygon: 'MATIC',
    arbitrum: 'ETH',
    tron: 'TRX',
    ton: 'TON',
    solana: 'SOL',
    bitcoin: 'BTC'
  }
  return symbols[chain] || chain.toUpperCase()
}

export function getChainExplorer(chain: Chain): string {
  const explorers: Record<Chain, string> = {
    ethereum: 'https://etherscan.io',
    polygon: 'https://polygonscan.com',
    arbitrum: 'https://arbiscan.io',
    tron: 'https://tronscan.org',
    ton: 'https://tonscan.org',
    solana: 'https://solscan.io',
    bitcoin: 'https://blockstream.info'
  }
  return explorers[chain] || ''
}

// Generate random ID
export function generateId(prefix: string = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

// Validate address format
export function isValidAddress(address: string, chain: Chain): boolean {
  if (!address) return false

  switch (chain) {
    case 'ethereum':
    case 'polygon':
    case 'arbitrum':
      return /^0x[a-fA-F0-9]{40}$/.test(address)
    case 'tron':
      return /^T[A-Za-z1-9]{33}$/.test(address)
    case 'ton':
      return /^EQ[A-Za-z0-9_-]{48}$/.test(address)
    case 'solana':
      return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
    case 'bitcoin':
      return /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,59}$/.test(address)
    default:
      return false
  }
}
