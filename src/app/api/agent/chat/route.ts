import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

// Simple response templates for demo
const RESPONSES: Record<string, { pattern: RegExp; response: string }> = {
  balance: {
    pattern: /balance|how much|usdt/i,
    response: `I'll check your USDT balance for you. 

Your balance: **Loading...** 

To see your actual balance, please make sure your wallet is connected and I can query the blockchain.

Would you like me to check balances on a specific chain (Polygon, Arbitrum, or Ethereum)?`
  },
  escrow: {
    pattern: /create.*escrow|new escrow|start escrow/i,
    response: `Great! I can help you create an escrow. Please provide:

1. **Seller address** - Who will receive the USDT?
2. **Amount** - How much USDT? (e.g., "100 USDT")
3. **Duration** - How long? (e.g., "7 days")

Example: "Create escrow for 0x123...abc, 100 USDT, 7 days"`
  },
  status: {
    pattern: /status|my escrow|escrows/i,
    response: `Here's your escrow status:

📋 **Active Escrows:** 0
✅ **Completed:** 0
⏳ **Pending:** 0

You don't have any active escrows yet. Would you like to create one?`
  },
  help: {
    pattern: /help|what can you|commands/i,
    response: `I can help you with:

**💼 Wallet Operations:**
- Check USDT balance
- View native token balance

**🔒 Escrow Management:**
- Create new escrow
- Check escrow status
- Release escrow (as buyer)

**💸 Payments:**
- Send USDT to address
- View transaction history

**🤖 Agent Features:**
- AI agent escrow
- Automated payments

Just ask me naturally, like "What's my balance?" or "Create escrow for 100 USDT"`
  },
  default: {
    pattern: /.*/,
    response: `I understand you're asking about "${'{{message}}'}".

I'm here to help with:
- Checking balances
- Creating escrows
- Sending USDT
- Managing AI agents

What would you like to do?`
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { message, walletId, userAddress, chain, history } = body

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    // Find matching response
    let response = RESPONSES.default.response
    let action: any = null

    for (const [key, config] of Object.entries(RESPONSES)) {
      if (key !== 'default' && config.pattern.test(message)) {
        response = config.response
        break
      }
    }

    // Replace placeholders
    response = response.replace('{{message}}', message.substring(0, 50))

    // For balance check, try to get actual balance
    if (/balance/i.test(message) && userAddress) {
      try {
        const balanceResponse = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ''}/api/wallet/${walletId}/balance?address=${userAddress}&chain=${chain}&asset=USDT`
        )
        if (balanceResponse.ok) {
          const balanceData = await balanceResponse.json()
          if (balanceData.balance) {
            response = `Your **USDT** balance on **${chain}**:

💰 **${balanceData.balance} USDT**

Address: \`${userAddress.slice(0, 6)}...${userAddress.slice(-4)}\``
          }
        }
      } catch (e) {
        console.error('Balance check failed:', e)
      }
    }

    // Try using ZAI SDK for better responses
    try {
      const zai = await ZAI.create()
      
      const systemPrompt = `You are ZensAI Agent, a helpful AI assistant for the ZensAI decentralized escrow platform built on Tether WDK.

Context:
- Chain: ${chain || 'polygon'}
- User Address: ${userAddress || 'not connected'}
- Wallet ID: ${walletId || 'not connected'}

Be concise and helpful. For actions like creating escrows or checking balances, guide users through the process.`
      
      const completion = await zai.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          ...(history || []).slice(-10).map((m: any) => ({ role: m.role, content: m.content })),
          { role: 'user', content: message }
        ],
        temperature: 0.7,
        max_tokens: 500
      })

      if (completion.choices[0]?.message?.content) {
        response = completion.choices[0].message.content
      }
    } catch (aiError) {
      // Fall back to template response
      console.log('Using template response')
    }

    return NextResponse.json({
      success: true,
      response,
      action
    })

  } catch (error: any) {
    console.error('Agent chat error:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
