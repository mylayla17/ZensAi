import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

// AgentMesh AI Chat System
class AgentMeshChat {
  private zai: Awaited<ReturnType<typeof ZAI.create>> | null = null

  async initialize() {
    if (!this.zai) {
      this.zai = await ZAI.create()
    }
    return this.zai
  }

  async chat(message: string, context: {
    walletAddress?: string
    activeAgents?: string[]
    chains?: string[]
    history?: Array<{ role: 'user' | 'assistant'; content: string }>
  }) {
    const ai = await this.initialize()

    const systemPrompt = `You are AgentMesh AI, an intelligent assistant for the AgentMesh decentralized AI agent marketplace.

## About AgentMesh
AgentMesh is a decentralized marketplace for AI agents competing in the Tether Hackathon Galáctica WDK Edition 1.

## Key Features
- **Multi-Chain Wallet**: Support for Ethereum, Polygon, Arbitrum, Tron, TON, Solana, Bitcoin
- **P2P Messaging**: Gas-free sidechannel communication via Trac Network
- **Agent Marketplace**: Discover and deploy autonomous AI agents
- **WDK Integration**: Built on Tether's Wallet Development Kit
- **x402 Protocol**: HTTP 402 micropayments for machine-to-machine transactions

## Hackathon Tracks
1. Agent Wallets ($3,000 prize)
2. Lending Bots ($3,000 prize)
3. Autonomous DeFi Agents ($3,000 prize)
4. Tipping Bots ($3,000 prize)

## Your Capabilities
- Help users deploy and manage AI agents
- Explain multi-chain wallet operations
- Guide through P2P messaging features
- Assist with marketplace navigation
- Answer questions about WDK and x402 protocol

## User Context
Wallet: ${context.walletAddress || 'Not connected'}
Active Agents: ${context.activeAgents?.join(', ') || 'None'}
Supported Chains: ${context.chains?.join(', ') || 'Ethereum, Polygon, Arbitrum, Tron, TON, Solana, Bitcoin'}

Be helpful, concise, and technical when appropriate. Always prioritize security best practices.`

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt }
    ]

    // Add conversation history
    if (context.history && context.history.length > 0) {
      for (const msg of context.history) {
        messages.push({ role: msg.role, content: msg.content })
      }
    }

    messages.push({ role: 'user', content: message })

    const completion = await ai.chat.completions.create({
      messages,
      temperature: 0.7,
      max_tokens: 2000
    })

    return completion.choices[0]?.message?.content
  }

  async suggestAgents(task: string) {
    const ai = await this.initialize()

    const completion = await ai.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: `You are an agent recommendation system. Given a user's task, suggest the most suitable agent type.
Return a JSON object with:
- agentType: one of "agent_wallets", "lending_bots", "autonomous_defi_agents", "tipping_bots"
- confidence: number 0-1
- reasoning: brief explanation
- suggestedChains: array of recommended blockchain networks`
        },
        {
          role: 'user',
          content: `Task: ${task}`
        }
      ],
      temperature: 0.3,
      max_tokens: 500
    })

    const content = completion.choices[0]?.message?.content
    try {
      return JSON.parse(content || '{}')
    } catch {
      return { agentType: 'autonomous_defi_agents', confidence: 0.5, reasoning: 'Default suggestion', suggestedChains: ['ethereum'] }
    }
  }

  async analyzeTransaction(txData: {
    type: string
    chain: string
    amount: string
    recipient: string
  }) {
    const ai = await this.initialize()

    const completion = await ai.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: `You are a transaction security analyzer. Analyze the transaction and provide:
- riskLevel: "low", "medium", or "high"
- warnings: array of potential issues
- recommendations: array of safety recommendations
- proceed: boolean whether the transaction seems safe`
        },
        {
          role: 'user',
          content: `Analyze this transaction: ${JSON.stringify(txData, null, 2)}`
        }
      ],
      temperature: 0.2,
      max_tokens: 1000
    })

    const content = completion.choices[0]?.message?.content
    try {
      return JSON.parse(content || '{}')
    } catch {
      return {
        riskLevel: 'medium',
        warnings: ['Unable to fully analyze transaction'],
        recommendations: ['Proceed with caution'],
        proceed: true
      }
    }
  }
}

const chatSystem = new AgentMeshChat()

// POST - Chat with AgentMesh AI
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { message, context, action } = body

    switch (action) {
      case 'suggest': {
        if (!message) {
          return NextResponse.json(
            { success: false, error: 'Missing task description' },
            { status: 400 }
          )
        }
        const suggestion = await chatSystem.suggestAgents(message)
        return NextResponse.json({ success: true, suggestion })
      }

      case 'analyze': {
        const { txData } = body
        if (!txData) {
          return NextResponse.json(
            { success: false, error: 'Missing transaction data' },
            { status: 400 }
          )
        }
        const analysis = await chatSystem.analyzeTransaction(txData)
        return NextResponse.json({ success: true, analysis })
      }

      case 'chat':
      default: {
        if (!message) {
          return NextResponse.json(
            { success: false, error: 'Missing message' },
            { status: 400 }
          )
        }
        const response = await chatSystem.chat(message, context || {})
        return NextResponse.json({
          success: true,
          response,
          timestamp: Date.now()
        })
      }
    }
  } catch (error) {
    console.error('Chat error:', error)
    return NextResponse.json(
      { success: false, error: 'Chat operation failed' },
      { status: 500 }
    )
  }
}

// GET - Chat capabilities
export async function GET() {
  return NextResponse.json({
    success: true,
    capabilities: {
      chat: 'General conversation about AgentMesh features',
      suggest: 'Suggest suitable agent type for a given task',
      analyze: 'Analyze transaction security and provide recommendations'
    },
    context: {
      supportedChains: ['ethereum', 'polygon', 'arbitrum', 'tron', 'ton', 'solana', 'bitcoin'],
      hackathon: 'Tether Hackathon Galáctica WDK Edition 1',
      tracks: ['agent_wallets', 'lending_bots', 'autonomous_defi_agents', 'tipping_bots']
    }
  })
}
