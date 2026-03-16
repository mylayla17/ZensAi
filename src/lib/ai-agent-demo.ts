/**
 * ZensAI Agent Demo - AI Agent for Escrow & Payment Operations
 * 
 * This module demonstrates an AI agent that can:
 * - Create and manage escrow contracts
 * - Check wallet balances
 * - Execute USDT payments
 * - Query agent marketplace
 * 
 * For Tether Hackathon WDK Edition 1
 */

import ZAI from 'z-ai-web-dev-sdk'
import { getWDKOfficial, WDKOfficialManager, SUPPORTED_CHAINS } from './wdk-official'

// ============================================
// Types
// ============================================

export interface AgentMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
  metadata?: {
    action?: string
    result?: any
    error?: string
  }
}

export interface AgentAction {
  type: 'create_wallet' | 'check_balance' | 'send_payment' | 'create_escrow' | 'list_agents' | 'check_status'
  params: Record<string, any>
}

export interface AgentContext {
  walletId?: string
  chain?: string
  conversationHistory: AgentMessage[]
}

// ============================================
// ZensAI Agent Class
// ============================================

export class ZensAIAgentDemo {
  private wdk: WDKOfficialManager
  private zai: Awaited<ReturnType<typeof ZAI.create>> | null = null
  private context: AgentContext

  constructor() {
    this.wdk = getWDKOfficial()
    this.context = {
      conversationHistory: []
    }
  }

  /**
   * Initialize the AI SDK
   */
  async initialize(): Promise<void> {
    this.zai = await ZAI.create()
  }

  /**
   * Process user message and execute actions
   */
  async chat(userMessage: string): Promise<AgentMessage> {
    if (!this.zai) {
      await this.initialize()
    }

    // Add user message to history
    this.context.conversationHistory.push({
      role: 'user',
      content: userMessage,
      timestamp: Date.now()
    })

    try {
      // First, detect what action the user wants
      const action = await this.detectAction(userMessage)
      
      let response: string
      let metadata: any = {}

      switch (action.type) {
        case 'create_wallet':
          response = await this.handleCreateWallet(action.params)
          metadata = { action: 'create_wallet' }
          break
          
        case 'check_balance':
          response = await this.handleCheckBalance(action.params)
          metadata = { action: 'check_balance' }
          break
          
        case 'send_payment':
          response = await this.handleSendPayment(action.params)
          metadata = { action: 'send_payment' }
          break
          
        case 'create_escrow':
          response = await this.handleCreateEscrow(action.params)
          metadata = { action: 'create_escrow' }
          break
          
        case 'list_agents':
          response = await this.handleListAgents()
          metadata = { action: 'list_agents' }
          break
          
        case 'check_status':
          response = await this.handleCheckStatus()
          metadata = { action: 'check_status' }
          break
          
        default:
          response = await this.handleGeneralChat(userMessage)
          metadata = { action: 'general_chat' }
      }

      const assistantMessage: AgentMessage = {
        role: 'assistant',
        content: response,
        timestamp: Date.now(),
        metadata
      }

      this.context.conversationHistory.push(assistantMessage)
      return assistantMessage

    } catch (error: any) {
      const errorMessage: AgentMessage = {
        role: 'assistant',
        content: `I encountered an error: ${error.message}. Please try again.`,
        timestamp: Date.now(),
        metadata: { error: error.message }
      }
      this.context.conversationHistory.push(errorMessage)
      return errorMessage
    }
  }

  /**
   * Detect user intent and extract action
   */
  private async detectAction(message: string): Promise<AgentAction> {
    const lowerMessage = message.toLowerCase()

    // Wallet creation
    if (lowerMessage.includes('create') && lowerMessage.includes('wallet')) {
      const type = lowerMessage.includes('agent') ? 'agent' : 'user'
      const chain = this.extractChain(message) || 'polygon'
      return { type: 'create_wallet', params: { type, chain } }
    }

    // Balance check
    if (lowerMessage.includes('balance') || lowerMessage.includes('how much')) {
      return { type: 'check_balance', params: { chain: this.extractChain(message) } }
    }

    // Send payment
    if (lowerMessage.includes('send') || lowerMessage.includes('pay') || lowerMessage.includes('transfer')) {
      const amount = this.extractAmount(message)
      const address = this.extractAddress(message)
      const asset = lowerMessage.includes('usdt') ? 'usdt' : 'native'
      return { type: 'send_payment', params: { amount, address, asset } }
    }

    // Create escrow
    if (lowerMessage.includes('escrow') && lowerMessage.includes('create')) {
      const amount = this.extractAmount(message)
      const seller = this.extractAddress(message)
      return { type: 'create_escrow', params: { amount, seller } }
    }

    // List agents
    if (lowerMessage.includes('list') && lowerMessage.includes('agent')) {
      return { type: 'list_agents', params: {} }
    }

    // Check status
    if (lowerMessage.includes('status') || lowerMessage.includes('help')) {
      return { type: 'check_status', params: {} }
    }

    return { type: 'general', params: {} }
  }

  /**
   * Extract chain from message
   */
  private extractChain(message: string): string | undefined {
    const lowerMessage = message.toLowerCase()
    if (lowerMessage.includes('polygon') || lowerMessage.includes('matic')) return 'polygon'
    if (lowerMessage.includes('arbitrum') || lowerMessage.includes('arb')) return 'arbitrum'
    if (lowerMessage.includes('ethereum') || lowerMessage.includes('eth')) return 'ethereum'
    return undefined
  }

  /**
   * Extract amount from message
   */
  private extractAmount(message: string): string {
    const match = message.match(/(\d+\.?\d*)/)
    return match ? match[1] : '0'
  }

  /**
   * Extract Ethereum address from message
   */
  private extractAddress(message: string): string {
    const match = message.match(/0x[a-fA-F0-9]{40}/)
    return match ? match[0] : ''
  }

  // ============================================
  // Action Handlers
  // ============================================

  /**
   * Handle wallet creation
   */
  private async handleCreateWallet(params: { type: 'user' | 'agent'; chain: string }): Promise<string> {
    try {
      const wallet = await this.wdk.createWallet(params.type, params.chain)
      this.context.walletId = wallet.id
      this.context.chain = params.chain

      const chainConfig = SUPPORTED_CHAINS[params.chain]
      
      return `✅ Wallet Created Successfully!

**Wallet Details:**
- **ID:** ${wallet.id}
- **Type:** ${wallet.type}
- **Address:** ${wallet.address}
- **Chain:** ${chainConfig?.name || params.chain}
- **Explorer:** ${this.wdk.getAddressUrl(wallet.address, params.chain)}

⚠️ **Important:** Save your seed phrase securely! It's the only way to recover your wallet.

**Available Commands:**
- "Check my balance"
- "Send 10 USDT to 0x..."
- "Create escrow for 100 USDT with seller 0x..."
- "List available agents"`
    } catch (error: any) {
      throw new Error(`Failed to create wallet: ${error.message}`)
    }
  }

  /**
   * Handle balance check
   */
  private async handleCheckBalance(params: { chain?: string }): Promise<string> {
    if (!this.context.walletId) {
      return "❌ No wallet found. Please create a wallet first by saying 'Create a wallet'."
    }

    try {
      const chain = params.chain || this.context.chain || 'polygon'
      const balances = await this.wdk.getAllBalances(this.context.walletId)
      
      if (Object.keys(balances).length === 0) {
        return "No balance information available. Your wallets may be empty."
      }

      let response = "📊 **Your Wallet Balances:**\n\n"
      
      for (const [chainName, balance] of Object.entries(balances)) {
        const chainConfig = SUPPORTED_CHAINS[chainName]
        response += `**${chainConfig?.name || chainName}:**\n`
        response += `- Native (${chainConfig?.nativeSymbol}): ${balance.native} wei\n`
        response += `- USDT: ${balance.usdt} (smallest unit)\n\n`
      }

      response += `_Last updated: ${new Date().toLocaleString()}_`
      return response
    } catch (error: any) {
      throw new Error(`Failed to check balance: ${error.message}`)
    }
  }

  /**
   * Handle send payment
   */
  private async handleSendPayment(params: { amount: string; address: string; asset: string }): Promise<string> {
    if (!this.context.walletId) {
      return "❌ No wallet found. Please create a wallet first."
    }

    if (!params.address || !this.wdk.isValidAddress(params.address)) {
      return "❌ Invalid recipient address. Please provide a valid Ethereum address (0x...)."
    }

    if (!params.amount || parseFloat(params.amount) <= 0) {
      return "❌ Invalid amount. Please specify a valid amount to send."
    }

    try {
      const chain = this.context.chain || 'polygon'
      
      // For demo, convert amount to smallest unit (simplified)
      const amountWei = (parseFloat(params.amount) * 1e6).toString() // USDT has 6 decimals
      
      let result
      if (params.asset === 'usdt') {
        result = await this.wdk.sendUSDT(
          this.context.walletId,
          params.address,
          amountWei,
          chain
        )
      } else {
        const amountNative = (parseFloat(params.amount) * 1e18).toString()
        result = await this.wdk.sendNative(
          this.context.walletId,
          params.address,
          amountNative,
          chain
        )
      }

      return `✅ **Transaction Sent Successfully!**

**Transaction Details:**
- **Hash:** ${result.hash}
- **From:** ${result.from}
- **To:** ${result.to}
- **Amount:** ${params.amount} ${result.asset}
- **Chain:** ${result.chain}
- **Status:** ${result.status}

**View on Explorer:** ${result.explorerUrl}

_The transaction is pending confirmation. Check the explorer for real-time status._`
    } catch (error: any) {
      throw new Error(`Failed to send payment: ${error.message}`)
    }
  }

  /**
   * Handle create escrow
   */
  private async handleCreateEscrow(params: { amount: string; seller: string }): Promise<string> {
    if (!this.context.walletId) {
      return "❌ No wallet found. Please create a wallet first."
    }

    if (!params.seller || !this.wdk.isValidAddress(params.seller)) {
      return "❌ Invalid seller address. Please provide a valid Ethereum address (0x...)."
    }

    const wallet = this.wdk.getWallet(this.context.walletId)
    
    return `✅ **Escrow Creation Initiated**

**Escrow Details:**
- **Buyer (You):** ${wallet?.address}
- **Seller:** ${params.seller}
- **Amount:** ${params.amount} USDT
- **Chain:** ${this.context.chain || 'polygon'}

**Next Steps:**
1. Approve USDT spending for the escrow contract
2. Fund the escrow with the specified amount
3. Wait for service delivery
4. Release funds to seller

_To complete this escrow, use the web interface or the escrow API._

**API Example:**
\`\`\`json
POST /api/escrow
{
  "buyer": "${wallet?.address}",
  "seller": "${params.seller}",
  "amount": "${params.amount}",
  "chain": "${this.context.chain || 'polygon'}",
  "duration": 86400
}
\`\`\``
  }

  /**
   * Handle list agents
   */
  private async handleListAgents(): Promise<string> {
    // Return demo agents
    const agents = [
      {
        id: 'agent_001',
        name: 'Code Review Assistant',
        description: 'AI-powered code review and suggestions',
        price: '10 USDT/task',
        rating: 4.8,
        totalTasks: 1250
      },
      {
        id: 'agent_002',
        name: 'Data Analyzer',
        description: 'Analyze datasets and generate insights',
        price: '25 USDT/analysis',
        rating: 4.9,
        totalTasks: 890
      },
      {
        id: 'agent_003',
        name: 'Content Writer',
        description: 'Generate high-quality content and articles',
        price: '5 USDT/1000 words',
        rating: 4.7,
        totalTasks: 2100
      },
      {
        id: 'agent_004',
        name: 'Smart Contract Auditor',
        description: 'Security audit for smart contracts',
        price: '500 USDT/audit',
        rating: 5.0,
        totalTasks: 45
      }
    ]

    let response = "🤖 **Available AI Agents:**\n\n"
    
    for (const agent of agents) {
      response += `**${agent.name}** ⭐ ${agent.rating}\n`
      response += `${agent.description}\n`
      response += `💰 Price: ${agent.price} | 📊 Tasks: ${agent.totalTasks}\n\n`
    }

    response += "_To hire an agent, use: 'Create escrow for [amount] USDT with seller [agent_id]'_"
    return response
  }

  /**
   * Handle check status
   */
  private async handleCheckStatus(): Promise<string> {
    const wallet = this.context.walletId ? this.wdk.getWallet(this.context.walletId) : null
    
    return `📊 **ZensAI Agent Status**

**Wallet Status:**
${wallet ? `
- ✅ Connected
- Address: ${wallet.address}
- Type: ${wallet.type}
- Created: ${new Date(wallet.createdAt).toLocaleString()}
` : '- ❌ No wallet connected'}

**Available Commands:**
1. **Create a wallet** - Set up a new self-custodial wallet
2. **Check balance** - View your token balances
3. **Send [amount] USDT to [address]** - Transfer USDT
4. **Create escrow for [amount] with seller [address]** - Set up secure payment
5. **List agents** - Browse available AI agents

**Supported Chains:**
- Polygon Amoy (Testnet)
- Arbitrum Sepolia (Testnet)  
- Ethereum Sepolia (Testnet)

_How can I help you today?_`
  }

  /**
   * Handle general chat using AI
   */
  private async handleGeneralChat(message: string): Promise<string> {
    if (!this.zai) {
      return "I'm here to help you with wallet operations, payments, and escrow management. Try saying 'create a wallet' to get started!"
    }

    try {
      const completion = await this.zai.chat.completions.create({
        messages: [
          {
            role: 'system',
            content: `You are ZensAI Assistant, a helpful AI for the ZensAI decentralized AI agent marketplace. 
            You help users with:
            - Creating self-custodial wallets using Tether WDK
            - Checking balances on multiple chains
            - Sending USDT payments
            - Creating escrow contracts
            - Browsing AI agents in the marketplace
            
            Be helpful and concise. If asked about complex topics, explain them simply.
            Always encourage security best practices for wallet management.`
          },
          ...this.context.conversationHistory.slice(-10).map(m => ({
            role: m.role as 'user' | 'assistant',
            content: m.content
          })),
          { role: 'user', content: message }
        ],
        temperature: 0.7,
        max_tokens: 500
      })

      return completion.choices[0]?.message?.content || 
        "I'm not sure how to help with that. Try asking about wallets, payments, or escrow!"
    } catch (error) {
      return "I'm here to help with wallet and payment operations. Try commands like 'create wallet', 'check balance', or 'list agents'."
    }
  }

  /**
   * Get conversation history
   */
  getHistory(): AgentMessage[] {
    return this.context.conversationHistory
  }

  /**
   * Clear conversation history
   */
  clearHistory(): void {
    this.context.conversationHistory = []
  }
}

// ============================================
// Singleton Instance
// ============================================

let agentInstance: ZensAIAgentDemo | null = null

export function getZensAIAgent(): ZensAIAgentDemo {
  if (!agentInstance) {
    agentInstance = new ZensAIAgentDemo()
  }
  return agentInstance
}

export default ZensAIAgentDemo
