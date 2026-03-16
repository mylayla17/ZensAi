/**
 * ZensAI Agent - AI Agent Integration for Escrow Operations
 * 
 * This module provides AI agent functionality for:
 * - Creating and managing escrow contracts
 * - Checking wallet balances
 * - Executing USDT transactions
 * - Providing conversational AI interface
 * 
 * For Tether Hackathon WDK Edition 1
 */

import ZAI from 'z-ai-web-dev-sdk'

// ============================================
// Types
// ============================================

export interface AgentContext {
  walletId: string
  userAddress: string
  chain: 'polygon' | 'arbitrum' | 'ethereum'
  conversationHistory: Message[]
}

export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

export interface AgentAction {
  type: 'create_escrow' | 'check_balance' | 'send_payment' | 'check_escrow' | 'resolve_dispute'
  params: Record<string, any>
}

export interface EscrowParams {
  seller: string
  amount: string
  duration: number // seconds
  agentId?: string
  metadata?: string
}

export interface PaymentParams {
  to: string
  amount: string
  chain: string
}

// ============================================
// ZensAI Agent Class
// ============================================

export class ZensAIAgent {
  private zai: Awaited<ReturnType<typeof ZAI.create>> | null = null
  private context: AgentContext | null = null

  constructor() {
    this.initZAI()
  }

  private async initZAI() {
    try {
      this.zai = await ZAI.create()
    } catch (error) {
      console.error('Failed to initialize ZAI:', error)
    }
  }

  // ============================================
  // Context Management
  // ============================================

  setContext(context: Partial<AgentContext>) {
    this.context = {
      walletId: context.walletId || '',
      userAddress: context.userAddress || '',
      chain: context.chain || 'polygon',
      conversationHistory: context.conversationHistory || []
    }
  }

  clearContext() {
    this.context = null
  }

  // ============================================
  // AI Conversation
  // ============================================

  /**
   * Process user message and generate AI response
   */
  async chat(userMessage: string): Promise<string> {
    if (!this.zai) {
      await this.initZAI()
    }

    const systemPrompt = this.buildSystemPrompt()

    const messages = [
      { role: 'system', content: systemPrompt },
      ...(this.context?.conversationHistory || []).map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content
      })),
      { role: 'user', content: userMessage }
    ]

    try {
      const completion = await this.zai!.chat.completions.create({
        messages,
        temperature: 0.7,
        max_tokens: 1000
      })

      const response = completion.choices[0]?.message?.content || 'Sorry, I could not process your request.'

      // Update conversation history
      if (this.context) {
        this.context.conversationHistory.push(
          { role: 'user', content: userMessage, timestamp: Date.now() },
          { role: 'assistant', content: response, timestamp: Date.now() }
        )
      }

      return response
    } catch (error: any) {
      console.error('Chat error:', error)
      return `Error: ${error.message}`
    }
  }

  /**
   * Parse user message to determine intended action
   */
  async parseAction(userMessage: string): Promise<AgentAction | null> {
    if (!this.zai) {
      await this.initZAI()
    }

    const parsePrompt = `You are an action parser. Analyze the user message and extract the intended action.
Return a JSON object with "type" and "params" fields. If no action is detected, return null.

Available actions:
- create_escrow: Create new escrow (params: seller, amount, duration, agentId?, metadata?)
- check_balance: Check wallet balance (params: asset?, chain?)
- send_payment: Send USDT payment (params: to, amount, chain)
- check_escrow: Check escrow status (params: escrowId)
- resolve_dispute: Resolve escrow dispute (params: escrowId, winner, buyerPercent)

User message: "${userMessage}"

Respond ONLY with the JSON object or null.`

    try {
      const completion = await this.zai!.chat.completions.create({
        messages: [
          { role: 'system', content: parsePrompt },
          { role: 'user', content: userMessage }
        ],
        temperature: 0,
        max_tokens: 200
      })

      const response = completion.choices[0]?.message?.content?.trim()
      
      if (response && response !== 'null') {
        return JSON.parse(response) as AgentAction
      }
      
      return null
    } catch (error) {
      console.error('Parse action error:', error)
      return null
    }
  }

  // ============================================
  // Escrow Operations
  // ============================================

  /**
   * Create escrow via API
   */
  async createEscrow(params: EscrowParams): Promise<{ success: boolean; escrowId?: string; error?: string }> {
    try {
      const response = await fetch('/api/escrow/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyer: this.context?.userAddress,
          seller: params.seller,
          amount: params.amount,
          duration: params.duration,
          agentId: params.agentId,
          metadata: params.metadata,
          chain: this.context?.chain
        })
      })

      const data = await response.json()
      
      if (response.ok) {
        return { success: true, escrowId: data.escrowId }
      } else {
        return { success: false, error: data.error || 'Failed to create escrow' }
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  /**
   * Check escrow status
   */
  async checkEscrow(escrowId: string): Promise<any> {
    try {
      const response = await fetch(`/api/escrow/${escrowId}?chain=${this.context?.chain}`)
      return await response.json()
    } catch (error: any) {
      return { error: error.message }
    }
  }

  /**
   * Release escrow to seller
   */
  async releaseEscrow(escrowId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`/api/escrow/${escrowId}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chain: this.context?.chain })
      })

      const data = await response.json()
      return { success: response.ok, error: data.error }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // ============================================
  // Wallet Operations
  // ============================================

  /**
   * Check wallet balance
   */
  async checkBalance(asset: string = 'USDT'): Promise<string> {
    try {
      const response = await fetch(
        `/api/wallet/${this.context?.walletId}/balance?asset=${asset}&chain=${this.context?.chain}`
      )
      const data = await response.json()
      return data.balance || '0'
    } catch (error: any) {
      return `Error: ${error.message}`
    }
  }

  /**
   * Send USDT payment
   */
  async sendPayment(params: PaymentParams): Promise<{ success: boolean; txHash?: string; error?: string }> {
    try {
      const response = await fetch('/api/wallet/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletId: this.context?.walletId,
          to: params.to,
          amount: params.amount,
          chain: params.chain || this.context?.chain
        })
      })

      const data = await response.json()
      return {
        success: response.ok,
        txHash: data.txHash,
        error: data.error
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // ============================================
  // Helper Methods
  // ============================================

  private buildSystemPrompt(): string {
    return `You are ZensAI Agent, an AI assistant for the ZensAI decentralized escrow platform built on Tether WDK.

Your capabilities:
- Create and manage USDT escrow contracts
- Check wallet balances (USDT, native tokens)
- Execute USDT payments on Polygon, Arbitrum, and Ethereum
- Provide information about escrow status
- Help users resolve disputes

Current context:
- Chain: ${this.context?.chain || 'polygon'}
- User Address: ${this.context?.userAddress || 'Not connected'}
- Wallet ID: ${this.context?.walletId || 'Not connected'}

Guidelines:
1. Be helpful, concise, and accurate
2. Always confirm sensitive actions before executing
3. Explain blockchain concepts simply when needed
4. Warn users about transaction fees and confirmations
5. Provide transaction links to block explorers when available

Respond naturally and help users accomplish their goals efficiently.`
  }

  /**
   * Generate transaction URL for block explorer
   */
  getExplorerUrl(txHash: string): string {
    const explorers: Record<string, string> = {
      polygon: 'https://amoy.polygonscan.com/tx/',
      arbitrum: 'https://sepolia.arbiscan.io/tx/',
      ethereum: 'https://sepolia.etherscan.io/tx/'
    }
    
    const chain = this.context?.chain || 'polygon'
    return `${explorers[chain]}${txHash}`
  }
}

// ============================================
// Singleton Instance
// ============================================

let agentInstance: ZensAIAgent | null = null

export function getAgent(): ZensAIAgent {
  if (!agentInstance) {
    agentInstance = new ZensAIAgent()
  }
  return agentInstance
}

export default ZensAIAgent
