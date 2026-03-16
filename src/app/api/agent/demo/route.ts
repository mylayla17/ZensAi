/**
 * ZensAI Agent Demo API Endpoint
 * 
 * Provides a chat interface for the AI agent demo
 * For Tether Hackathon WDK Edition 1
 */

import { NextRequest, NextResponse } from 'next/server'
import { getZensAIAgent } from '@/lib/ai-agent-demo'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { message, action, params } = body

    const agent = getZensAIAgent()

    // Handle direct actions
    if (action) {
      switch (action) {
        case 'create_wallet': {
          // Import WDK
          const { getWDKOfficial } = await import('@/lib/wdk-official')
          const wdk = getWDKOfficial()
          const wallet = await wdk.createWallet(
            params?.type || 'user',
            params?.chain || 'polygon'
          )
          return NextResponse.json({
            success: true,
            action: 'create_wallet',
            data: {
              id: wallet.id,
              address: wallet.address,
              type: wallet.type,
              createdAt: wallet.createdAt
            }
          })
        }

        case 'check_balance': {
          if (!params?.walletId) {
            return NextResponse.json({
              success: false,
              error: 'walletId required'
            }, { status: 400 })
          }
          
          const { getWDKOfficial } = await import('@/lib/wdk-official')
          const wdk = getWDKOfficial()
          const balances = await wdk.getAllBalances(params.walletId)
          return NextResponse.json({
            success: true,
            action: 'check_balance',
            data: balances
          })
        }

        case 'list_agents': {
          return NextResponse.json({
            success: true,
            action: 'list_agents',
            data: [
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
                description: 'Generate high-quality content',
                price: '5 USDT/1000 words',
                rating: 4.7,
                totalTasks: 2100
              }
            ]
          })
        }

        case 'get_history': {
          return NextResponse.json({
            success: true,
            action: 'get_history',
            data: agent.getHistory()
          })
        }

        case 'clear_history': {
          agent.clearHistory()
          return NextResponse.json({
            success: true,
            action: 'clear_history'
          })
        }

        default:
          return NextResponse.json({
            success: false,
            error: 'Unknown action'
          }, { status: 400 })
      }
    }

    // Handle chat message
    if (!message) {
      return NextResponse.json({
        success: false,
        error: 'message or action required'
      }, { status: 400 })
    }

    const response = await agent.chat(message)

    return NextResponse.json({
      success: true,
      message: response
    })

  } catch (error: any) {
    console.error('Agent demo error:', error)
    return NextResponse.json({
      success: false,
      error: error.message || 'Internal server error'
    }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  const agent = getZensAIAgent()
  
  return NextResponse.json({
    success: true,
    agent: {
      name: 'ZensAI Agent Demo',
      version: '1.0.0',
      description: 'AI agent for wallet operations, payments, and escrow management',
      capabilities: [
        'create_wallet',
        'check_balance',
        'send_payment',
        'create_escrow',
        'list_agents',
        'chat'
      ],
      supportedChains: ['polygon', 'arbitrum', 'ethereum'],
      walletConnected: false
    }
  })
}
