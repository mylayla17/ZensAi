/**
 * Tether WDK-Style Wallet Integration
 * 
 * Implements WDK-compatible wallet functionality for:
 * - Multi-chain wallet creation
 * - USDT transaction management
 * - AI agent wallet operations
 * 
 * For Tether Hackathon WDK Edition 1
 */

import * as bip39 from 'bip39'
import { HDKey } from '@scure/bip32'
import { 
  Wallet as EthWallet, 
  JsonRpcProvider, 
  Contract,
  formatUnits,
  parseUnits,
  TransactionReceipt
} from 'ethers'
import { createHash, randomBytes } from 'crypto'

// ============================================
// Types
// ============================================

export interface WDKConfig {
  network: 'mainnet' | 'testnet' | 'regtest'
  chains: ChainConfig[]
}

export interface ChainConfig {
  chain: 'ethereum' | 'polygon' | 'arbitrum'
  rpcUrl: string
  usdtAddress: string
  chainId: number
  explorerUrl: string
}

export interface WDKWallet {
  id: string
  mnemonic: string
  addresses: Record<string, string>
  createdAt: number
  type: 'user' | 'agent'
}

export interface WDKTransaction {
  hash: string
  from: string
  to: string
  amount: string
  asset: 'USDT' | 'ETH' | 'MATIC'
  chain: string
  status: 'pending' | 'confirmed' | 'failed'
  timestamp: number
}

export interface WDKBalance {
  asset: string
  balance: string
  usdValue?: string
}

// ============================================
// Chain Configurations
// ============================================

export const CHAIN_CONFIGS: Record<string, ChainConfig> = {
  polygon: {
    chain: 'polygon',
    rpcUrl: 'https://rpc-amoy.polygon.technology',
    usdtAddress: '0x0CE3debb9Ff5975C9617e6276f020E7fDdE249B6',
    chainId: 80002,
    explorerUrl: 'https://amoy.polygonscan.com'
  },
  arbitrum: {
    chain: 'arbitrum',
    rpcUrl: 'https://sepolia-rollup.arbitrum.io/rpc',
    usdtAddress: '0xe6B817E3bf3a97fFf5037855DADAd7328c7876e4',
    chainId: 421614,
    explorerUrl: 'https://sepolia.arbiscan.io'
  },
  ethereum: {
    chain: 'ethereum',
    rpcUrl: 'https://eth-sepolia.public.blastapi.io',
    usdtAddress: '0x7169D38820dfd117C3FA1f22a697dBA58d90BA06',
    chainId: 11155111,
    explorerUrl: 'https://sepolia.etherscan.io'
  }
}

// USDT ERC20 ABI (minimal)
const USDT_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)'
]

// ============================================
// WDK Wallet Class
// ============================================

export class WDKWalletManager {
  private wallets: Map<string, WDKWallet> = new Map()
  private providers: Map<string, JsonRpcProvider> = new Map()
  private config: WDKConfig

  constructor(config?: Partial<WDKConfig>) {
    this.config = {
      network: config?.network || 'testnet',
      chains: config?.chains || Object.values(CHAIN_CONFIGS)
    }
    
    // Initialize providers
    this.config.chains.forEach(chain => {
      this.providers.set(chain.chain, new JsonRpcProvider(chain.rpcUrl))
    })
  }

  // ============================================
  // Wallet Creation
  // ============================================

  /**
   * Create a new WDK wallet
   */
  async createWallet(type: 'user' | 'agent' = 'user'): Promise<WDKWallet> {
    const mnemonic = bip39.generateMnemonic(128) // 12 words
    const seed = await bip39.mnemonicToSeed(mnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
    
    // Derive EVM address (same for all EVM chains)
    const evmPath = "m/44'/60'/0'/0/0"
    const derived = hdKey.derive(evmPath)
    const privateKey = derived.privateKey
    
    if (!privateKey) {
      throw new Error('Failed to derive private key')
    }
    
    const ethWallet = new EthWallet(privateKey)
    const address = ethWallet.address
    
    const wallet: WDKWallet = {
      id: `wdk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      mnemonic,
      addresses: {
        ethereum: address,
        polygon: address,
        arbitrum: address
      },
      createdAt: Date.now(),
      type
    }
    
    this.wallets.set(wallet.id, wallet)
    return wallet
  }

  /**
   * Import wallet from mnemonic
   */
  async importWallet(mnemonic: string, type: 'user' | 'agent' = 'user'): Promise<WDKWallet> {
    if (!bip39.validateMnemonic(mnemonic)) {
      throw new Error('Invalid mnemonic')
    }
    
    const seed = await bip39.mnemonicToSeed(mnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
    const derived = hdKey.derive("m/44'/60'/0'/0/0")
    
    if (!derived.privateKey) {
      throw new Error('Failed to derive private key')
    }
    
    const ethWallet = new EthWallet(derived.privateKey)
    const address = ethWallet.address
    
    const wallet: WDKWallet = {
      id: `wdk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      mnemonic,
      addresses: {
        ethereum: address,
        polygon: address,
        arbitrum: address
      },
      createdAt: Date.now(),
      type
    }
    
    this.wallets.set(wallet.id, wallet)
    return wallet
  }

  /**
   * Get wallet by ID
   */
  getWallet(walletId: string): WDKWallet | undefined {
    return this.wallets.get(walletId)
  }

  /**
   * Get all wallets
   */
  getAllWallets(): WDKWallet[] {
    return Array.from(this.wallets.values())
  }

  // ============================================
  // Balance Operations
  // ============================================

  /**
   * Get USDT balance for a wallet on a specific chain
   */
  async getUSDTBalance(walletId: string, chain: string): Promise<string> {
    const wallet = this.wallets.get(walletId)
    if (!wallet) {
      throw new Error('Wallet not found')
    }
    
    const chainConfig = CHAIN_CONFIGS[chain]
    if (!chainConfig) {
      throw new Error(`Chain ${chain} not supported`)
    }
    
    const provider = this.providers.get(chain)
    if (!provider) {
      throw new Error('Provider not found')
    }
    
    const usdtContract = new Contract(chainConfig.usdtAddress, USDT_ABI, provider)
    const balance = await usdtContract.balanceOf(wallet.addresses[chain])
    const decimals = await usdtContract.decimals()
    
    return formatUnits(balance, decimals)
  }

  /**
   * Get native token balance (ETH, MATIC)
   */
  async getNativeBalance(walletId: string, chain: string): Promise<string> {
    const wallet = this.wallets.get(walletId)
    if (!wallet) {
      throw new Error('Wallet not found')
    }
    
    const provider = this.providers.get(chain)
    if (!provider) {
      throw new Error('Provider not found')
    }
    
    const balance = await provider.getBalance(wallet.addresses[chain])
    return formatUnits(balance, 18)
  }

  /**
   * Get all balances for a wallet
   */
  async getAllBalances(walletId: string): Promise<WDKBalance[]> {
    const balances: WDKBalance[] = []
    
    for (const [chain] of Object.entries(CHAIN_CONFIGS)) {
      try {
        const usdtBalance = await this.getUSDTBalance(walletId, chain)
        const nativeBalance = await this.getNativeBalance(walletId, chain)
        
        const nativeSymbol = chain === 'ethereum' ? 'ETH' : chain === 'polygon' ? 'MATIC' : 'ETH'
        
        balances.push({ asset: `USDT.${chain}`, balance: usdtBalance })
        balances.push({ asset: `${nativeSymbol}.${chain}`, balance: nativeBalance })
      } catch (error) {
        console.error(`Failed to get balances for ${chain}:`, error)
      }
    }
    
    return balances
  }

  // ============================================
  // Transaction Operations
  // ============================================

  /**
   * Send USDT from wallet
   */
  async sendUSDT(
    walletId: string,
    toAddress: string,
    amount: string,
    chain: string
  ): Promise<WDKTransaction> {
    const wallet = this.wallets.get(walletId)
    if (!wallet) {
      throw new Error('Wallet not found')
    }
    
    const chainConfig = CHAIN_CONFIGS[chain]
    if (!chainConfig) {
      throw new Error(`Chain ${chain} not supported`)
    }
    
    const provider = this.providers.get(chain)
    if (!provider) {
      throw new Error('Provider not found')
    }
    
    // Create wallet with private key
    const seed = await bip39.mnemonicToSeed(wallet.mnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
    const derived = hdKey.derive("m/44'/60'/0'/0/0")
    
    if (!derived.privateKey) {
      throw new Error('Failed to derive private key')
    }
    
    const signer = new EthWallet(derived.privateKey, provider)
    
    // Create USDT contract instance
    const usdtContract = new Contract(chainConfig.usdtAddress, USDT_ABI, signer)
    
    // Get decimals
    const decimals = await usdtContract.decimals()
    const amountWei = parseUnits(amount, decimals)
    
    // Send transaction
    const tx = await usdtContract.transfer(toAddress, amountWei)
    
    return {
      hash: tx.hash,
      from: wallet.addresses[chain],
      to: toAddress,
      amount,
      asset: 'USDT',
      chain,
      status: 'pending',
      timestamp: Date.now()
    }
  }

  /**
   * Approve USDT for spending by another contract
   */
  async approveUSDT(
    walletId: string,
    spenderAddress: string,
    amount: string,
    chain: string
  ): Promise<string> {
    const wallet = this.wallets.get(walletId)
    if (!wallet) {
      throw new Error('Wallet not found')
    }
    
    const chainConfig = CHAIN_CONFIGS[chain]
    const provider = this.providers.get(chain)
    
    if (!chainConfig || !provider) {
      throw new Error('Chain not supported')
    }
    
    const seed = await bip39.mnemonicToSeed(wallet.mnemonic)
    const hdKey = HDKey.fromMasterSeed(seed)
    const derived = hdKey.derive("m/44'/60'/0'/0/0")
    
    if (!derived.privateKey) {
      throw new Error('Failed to derive private key')
    }
    
    const signer = new EthWallet(derived.privateKey, provider)
    const usdtContract = new Contract(chainConfig.usdtAddress, USDT_ABI, signer)
    
    const decimals = await usdtContract.decimals()
    const amountWei = parseUnits(amount, decimals)
    
    const tx = await usdtContract.approve(spenderAddress, amountWei)
    return tx.hash
  }

  /**
   * Wait for transaction confirmation
   */
  async waitForTransaction(txHash: string, chain: string): Promise<TransactionReceipt | null> {
    const provider = this.providers.get(chain)
    if (!provider) {
      throw new Error('Provider not found')
    }
    
    return provider.waitForTransaction(txHash)
  }

  // ============================================
  // Utility Functions
  // ============================================

  /**
   * Get explorer URL for transaction
   */
  getExplorerUrl(txHash: string, chain: string): string {
    const chainConfig = CHAIN_CONFIGS[chain]
    if (!chainConfig) {
      throw new Error('Chain not supported')
    }
    return `${chainConfig.explorerUrl}/tx/${txHash}`
  }

  /**
   * Get explorer URL for address
   */
  getAddressUrl(address: string, chain: string): string {
    const chainConfig = CHAIN_CONFIGS[chain]
    if (!chainConfig) {
      throw new Error('Chain not supported')
    }
    return `${chainConfig.explorerUrl}/address/${address}`
  }

  /**
   * Validate address
   */
  isValidAddress(address: string): boolean {
    return /^0x[a-fA-F0-9]{40}$/.test(address)
  }
}

// ============================================
// Singleton Instance
// ============================================

let wdkInstance: WDKWalletManager | null = null

export function getWDK(): WDKWalletManager {
  if (!wdkInstance) {
    wdkInstance = new WDKWalletManager()
  }
  return wdkInstance
}

export default WDKWalletManager
