import { NextRequest, NextResponse } from 'next/server'
import { prisma, getPublishedListings, createAgentListing } from '@/lib/db'
import ZAI from 'z-ai-web-dev-sdk'

// ============================================
// Types
// ============================================

interface AgentListing {
  id: string
  name: string
  description: string
  category: 'agent_wallets' | 'lending_bots' | 'autonomous_defi_agents' | 'tipping_bots'
  developer: string
  developerName?: string
  rating: number
  downloads: number
  price: string
  priceType: 'free' | 'fixed' | 'subscription' | 'usage'
  priceAmount?: number
  chains: string[]
  skills: string[]
  isPublished: boolean
  isVerified: boolean
  createdAt: number
  updatedAt: number
}

// Categories with counts
const categories = [
  { id: 'agent_wallets', name: 'Agent Wallets', count: 1, prize: '$3,000' },
  { id: 'lending_bots', name: 'Lending Bots', count: 2, prize: '$3,000' },
  { id: 'autonomous_defi_agents', name: 'Autonomous DeFi Agents', count: 3, prize: '$3,000' },
  { id: 'tipping_bots', name: 'Tipping Bots', count: 2, prize: '$3,000' }
]

// ============================================
// Marketplace Manager
// ============================================

class MarketplaceManager {
  private zai: Awaited<ReturnType<typeof ZAI.create>> | null = null

  async initialize() {
    if (!this.zai) {
      this.zai = await ZAI.create()
    }
    return this.zai
  }

  // Search agents in database
  async searchAgents(query: string, category?: string) {
    const where: Record<string, unknown> = {
      isPublished: true,
    }

    if (category && category !== 'all') {
      where.agent = {
        type: category.toUpperCase(),
      }
    }

    if (query) {
      // Use Prisma's contains for search
      const agents = await prisma.agentListing.findMany({
        where: {
          isPublished: true,
          OR: [
            {
              agent: {
                name: { contains: query, mode: 'insensitive' },
              },
            },
            {
              agent: {
                description: { contains: query, mode: 'insensitive' },
              },
            },
          ],
        },
        include: {
          agent: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  walletAddress: true,
                },
              },
            },
          },
        },
        orderBy: [
          { rating: 'desc' },
          { downloads: 'desc' },
        ],
        take: 50,
      })

      return agents.map(this.formatListing)
    }

    const listings = await prisma.agentListing.findMany({
      where,
      include: {
        agent: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                walletAddress: true,
              },
            },
          },
        },
      },
      orderBy: [
        { rating: 'desc' },
        { downloads: 'desc' },
      ],
      take: 50,
    })

    return listings.map(this.formatListing)
  }

  // Get agent by ID
  async getAgent(id: string) {
    const listing = await prisma.agentListing.findUnique({
      where: { id },
      include: {
        agent: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                walletAddress: true,
              },
            },
          },
        },
      },
    })

    if (!listing) return null
    return this.formatListing(listing)
  }

  // Publish agent to marketplace
  async publishAgent(userId: string, data: {
    name: string
    description: string
    category: string
    price?: string
    priceType?: string
    priceAmount?: number
    chains?: string[]
    skills?: string[]
  }) {
    // Create agent first
    const agent = await prisma.agent.create({
      data: {
        name: data.name,
        description: data.description,
        type: data.category.toUpperCase() as never,
        userId,
        chains: (data.chains || ['ethereum']).join(','),
        skills: JSON.stringify(data.skills || []),
        status: 'IDLE',
      },
    })

    // Create listing
    const listing = await prisma.agentListing.create({
      data: {
        agentId: agent.id,
        price: data.priceAmount || 0,
        priceType: data.priceType || 'free',
        isPublished: true,
      },
      include: {
        agent: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                walletAddress: true,
              },
            },
          },
        },
      },
    })

    return this.formatListing(listing)
  }

  // Deploy agent for user
  async deployAgent(agentId: string, userId: string, config: Record<string, unknown>) {
    // Get the agent listing
    const listing = await prisma.agentListing.findUnique({
      where: { agentId },
      include: { agent: true },
    })

    if (!listing || !listing.isPublished) {
      return { success: false, error: 'Agent not found or not published' }
    }

    // Create deployment record
    const deployment = await prisma.agentDeployment.create({
      data: {
        agentId: listing.agentId,
        userId,
        status: 'active',
        config: JSON.stringify(config),
      },
    })

    // Increment download count
    await prisma.agentListing.update({
      where: { agentId },
      data: { downloads: { increment: 1 } },
    })

    // Create agent for user (copy)
    const userAgent = await prisma.agent.create({
      data: {
        name: `${listing.agent.name} (Deployed)`,
        description: listing.agent.description,
        type: listing.agent.type,
        userId,
        chains: listing.agent.chains,
        skills: listing.agent.skills,
        config: JSON.stringify(config),
        status: 'ACTIVE',
      },
    })

    return {
      success: true,
      deploymentId: deployment.id,
      agentId: userAgent.id,
      message: `Agent "${listing.agent.name}" deployed successfully`,
    }
  }

  // Get trending agents
  async getTrending() {
    const listings = await prisma.agentListing.findMany({
      where: { isPublished: true },
      include: {
        agent: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                walletAddress: true,
              },
            },
          },
        },
      },
      orderBy: { downloads: 'desc' },
      take: 5,
    })

    return listings.map(this.formatListing)
  }

  // Get top rated agents
  async getTopRated() {
    const listings = await prisma.agentListing.findMany({
      where: { isPublished: true },
      include: {
        agent: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                walletAddress: true,
              },
            },
          },
        },
      },
      orderBy: { rating: 'desc' },
      take: 5,
    })

    return listings.map(this.formatListing)
  }

  // Format listing for API response
  private formatListing(listing: {
    id: string
    price: number
    priceType: string
    downloads: number
    rating: number
    reviews: number
    isPublished: boolean
    isVerified: boolean
    createdAt: Date
    updatedAt: Date
    agent: {
      id: string
      name: string
      description: string | null
      type: string
      chains: string
      skills: string | null
      user: {
        id: string
        name: string | null
        walletAddress: string | null
      }
    }
  }): AgentListing {
    return {
      id: listing.id,
      name: listing.agent.name,
      description: listing.agent.description || '',
      category: listing.agent.type.toLowerCase() as AgentListing['category'],
      developer: listing.agent.user.walletAddress || listing.agent.user.id,
      developerName: listing.agent.user.name || undefined,
      rating: listing.rating,
      downloads: listing.downloads,
      price: listing.priceType === 'free' ? 'Free' : `${listing.price} USDT`,
      priceType: listing.priceType as AgentListing['priceType'],
      priceAmount: listing.price,
      chains: listing.agent.chains.split(','),
      skills: listing.agent.skills ? JSON.parse(listing.agent.skills) : [],
      isPublished: listing.isPublished,
      isVerified: listing.isVerified,
      createdAt: listing.createdAt.getTime(),
      updatedAt: listing.updatedAt.getTime(),
    }
  }

  // Generate skill markdown
  generateSkillMarkdown(agent: AgentListing): string {
    return `---
name: ${agent.name.toLowerCase().replace(/\s+/g, '_')}
description: ${agent.description}
---

# ${agent.name}

${agent.description}

## Details
- **Category:** ${agent.category}
- **Developer:** ${agent.developerName || agent.developer.substring(0, 10) + '...'}
- **Rating:** ${agent.rating.toFixed(1)} / 5.0
- **Downloads:** ${agent.downloads}
- **Price:** ${agent.price}

## Supported Chains
${agent.chains.map(c => `- ${c.toUpperCase()}`).join('\n')}

## Skills
${agent.skills.map(s => `- \`${s}\``).join('\n')}

## Configuration
\`\`\`json
{
  "agentId": "${agent.id}",
  "category": "${agent.category}",
  "chains": ${JSON.stringify(agent.chains)}
}
\`\`\`

## Usage Example
\`\`\`javascript
// Deploy and use the agent
const agent = await deployAgent('${agent.id}', {
  chain: 'ethereum',
  // ... other configuration
});

// Execute a skill
const result = await agent.execute('${agent.skills[0] || 'default'}', {
  amount: 100,
  recipient: '0x...'
});
\`\`\`
`
  }
}

const marketplaceManager = new MarketplaceManager()

// ============================================
// Mock Data (fallback)
// ============================================

const mockAgents: AgentListing[] = [
  {
    id: 'agent-1',
    name: 'Yield Maximizer Pro',
    description: 'Autonomous yield farming across multiple DeFi protocols with risk management',
    category: 'autonomous_defi_agents',
    developer: '0x7a3b2c1d...',
    rating: 4.9,
    downloads: 1200,
    price: 'Free',
    priceType: 'free',
    chains: ['ethereum', 'polygon', 'arbitrum'],
    skills: ['yield_optimize', 'rebalance', 'risk_assess'],
    isPublished: true,
    isVerified: true,
    createdAt: Date.now() - 86400000 * 30,
    updatedAt: Date.now() - 86400000,
  },
  {
    id: 'agent-2',
    name: 'Flash Loan Arbitrage',
    description: 'Detect and execute flash loan arbitrage opportunities across DEXs',
    category: 'autonomous_defi_agents',
    developer: '0x9c2d4e5f...',
    rating: 4.7,
    downloads: 890,
    price: '0.5 ETH',
    priceType: 'fixed',
    priceAmount: 500,
    chains: ['ethereum', 'polygon', 'arbitrum'],
    skills: ['arbitrage', 'flash_loan', 'dex_aggregate'],
    isPublished: true,
    isVerified: false,
    createdAt: Date.now() - 86400000 * 45,
    updatedAt: Date.now() - 86400000 * 5,
  },
  {
    id: 'agent-3',
    name: 'Auto Lending Bot',
    description: 'Automated lending with risk management and collateral optimization',
    category: 'lending_bots',
    developer: '0x5e8f1a2b...',
    rating: 4.8,
    downloads: 2100,
    price: 'Free',
    priceType: 'free',
    chains: ['ethereum', 'polygon'],
    skills: ['lend', 'borrow', 'collateral_manage'],
    isPublished: true,
    isVerified: true,
    createdAt: Date.now() - 86400000 * 60,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'agent-4',
    name: 'Multi-Sig Wallet Agent',
    description: 'Autonomous multi-signature wallet management with approval workflows',
    category: 'agent_wallets',
    developer: '0x3d4e5f6a...',
    rating: 4.6,
    downloads: 650,
    price: 'Free',
    priceType: 'free',
    chains: ['ethereum', 'polygon', 'arbitrum', 'tron'],
    skills: ['multi_sign', 'propose_tx', 'approve_tx'],
    isPublished: true,
    isVerified: false,
    createdAt: Date.now() - 86400000 * 20,
    updatedAt: Date.now() - 86400000 * 7,
  },
  {
    id: 'agent-5',
    name: 'Social Tip Bot',
    description: 'Telegram & Discord tipping integration with multi-chain support',
    category: 'tipping_bots',
    developer: '0x1a2b3c4d...',
    rating: 4.5,
    downloads: 3400,
    price: 'Free',
    priceType: 'free',
    chains: ['tron', 'ethereum', 'polygon', 'ton'],
    skills: ['tip', 'subscribe', 'qr_generate'],
    isPublished: true,
    isVerified: true,
    createdAt: Date.now() - 86400000 * 90,
    updatedAt: Date.now() - 86400000 * 3,
  },
  {
    id: 'agent-6',
    name: 'Portfolio Rebalancer',
    description: 'Automated portfolio rebalancing with AI-powered allocation',
    category: 'autonomous_defi_agents',
    developer: '0x8b9c0d1e...',
    rating: 4.8,
    downloads: 1500,
    price: '100 USDT/mo',
    priceType: 'subscription',
    priceAmount: 100,
    chains: ['ethereum', 'polygon', 'arbitrum', 'solana'],
    skills: ['rebalance', 'allocate', 'track'],
    isPublished: true,
    isVerified: true,
    createdAt: Date.now() - 86400000 * 40,
    updatedAt: Date.now() - 86400000 * 4,
  },
  {
    id: 'agent-7',
    name: 'Tron TRC20 Tipping',
    description: 'Energy-efficient TRC20 token tipping for social platforms',
    category: 'tipping_bots',
    developer: '0x4f5a6b7c...',
    rating: 4.4,
    downloads: 2800,
    price: 'Free',
    priceType: 'free',
    chains: ['tron'],
    skills: ['tip_trc20', 'energy_optimize', 'batch_send'],
    isPublished: true,
    isVerified: false,
    createdAt: Date.now() - 86400000 * 75,
    updatedAt: Date.now() - 86400000,
  },
  {
    id: 'agent-8',
    name: 'Aave Strategy Bot',
    description: 'Optimized Aave lending strategies with leverage management',
    category: 'lending_bots',
    developer: '0x2c3d4e5f...',
    rating: 4.7,
    downloads: 980,
    price: '50 USDT/mo',
    priceType: 'subscription',
    priceAmount: 50,
    chains: ['ethereum', 'polygon', 'arbitrum'],
    skills: ['aave_deposit', 'aave_borrow', 'leverage'],
    isPublished: true,
    isVerified: true,
    createdAt: Date.now() - 86400000 * 50,
    updatedAt: Date.now() - 86400000 * 6,
  },
]

// ============================================
// API Handlers
// ============================================

// GET - Marketplace listings
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const id = searchParams.get('id')
  const query = searchParams.get('q')
  const category = searchParams.get('category')
  const action = searchParams.get('action')

  try {
    if (action === 'trending') {
      let agents
      try {
        agents = await marketplaceManager.getTrending()
      } catch {
        agents = mockAgents.slice(0, 5)
      }
      return NextResponse.json({ success: true, agents })
    }

    if (action === 'top-rated') {
      let agents
      try {
        agents = await marketplaceManager.getTopRated()
      } catch {
        agents = [...mockAgents].sort((a, b) => b.rating - a.rating).slice(0, 5)
      }
      return NextResponse.json({ success: true, agents })
    }

    if (action === 'categories') {
      return NextResponse.json({
        success: true,
        categories,
        hackathon: {
          name: 'Tether Hackathon Galáctica WDK Edition 1',
          totalPrize: '$12,000',
          deadline: '2025-02-28',
        },
      })
    }

    if (id) {
      let agent
      try {
        agent = await marketplaceManager.getAgent(id)
      } catch {
        agent = mockAgents.find(a => a.id === id)
      }

      if (!agent) {
        return NextResponse.json(
          { success: false, error: 'Agent not found' },
          { status: 404 }
        )
      }

      if (action === 'skill') {
        const markdown = marketplaceManager.generateSkillMarkdown(agent)
        return NextResponse.json({
          success: true,
          agent,
          skillMarkdown: markdown,
        })
      }

      return NextResponse.json({ success: true, agent })
    }

    let agents
    try {
      agents = await marketplaceManager.searchAgents(query || '', category || undefined)
    } catch {
      agents = mockAgents
      if (category && category !== 'all') {
        agents = agents.filter(a => a.category === category)
      }
      if (query) {
        const lowerQuery = query.toLowerCase()
        agents = agents.filter(
          a =>
            a.name.toLowerCase().includes(lowerQuery) ||
            a.description.toLowerCase().includes(lowerQuery)
        )
      }
    }

    return NextResponse.json({
      success: true,
      agents,
      categories,
      total: agents.length,
    })
  } catch (error) {
    console.error('Marketplace GET error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to fetch marketplace data' },
      { status: 500 }
    )
  }
}

// POST - Deploy/Publish agent
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, agentId, userId, config, name, description, category, price, priceType, chains, skills } = body

    switch (action) {
      case 'deploy': {
        if (!agentId || !userId) {
          return NextResponse.json(
            { success: false, error: 'Missing agentId or userId' },
            { status: 400 }
          )
        }

        let result
        try {
          result = await marketplaceManager.deployAgent(agentId, userId, config || {})
        } catch {
          // Fallback mock deployment
          result = {
            success: true,
            deploymentId: `deploy-${agentId}-${Date.now()}`,
            message: 'Agent deployed successfully (demo)',
          }
        }

        return NextResponse.json(result)
      }

      case 'publish': {
        if (!name || !description || !category) {
          return NextResponse.json(
            { success: false, error: 'Missing required fields: name, description, category' },
            { status: 400 }
          )
        }

        const validCategories = ['agent_wallets', 'lending_bots', 'autonomous_defi_agents', 'tipping_bots']
        if (!validCategories.includes(category)) {
          return NextResponse.json(
            { success: false, error: `Invalid category. Valid: ${validCategories.join(', ')}` },
            { status: 400 }
          )
        }

        let agent
        try {
          agent = await marketplaceManager.publishAgent(userId || 'anonymous', {
            name,
            description,
            category,
            price,
            priceType: priceType || 'free',
            priceAmount: price ? parseFloat(price) : 0,
            chains,
            skills,
          })
        } catch {
          // Fallback mock publish
          agent = {
            id: `agent-${Date.now()}`,
            name,
            description,
            category,
            developer: userId || 'anonymous',
            rating: 0,
            downloads: 0,
            price: price || 'Free',
            priceType: priceType || 'free',
            chains: chains || ['ethereum'],
            skills: skills || [],
            isPublished: true,
            isVerified: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }
        }

        return NextResponse.json({
          success: true,
          agent,
          message: 'Agent published successfully',
        })
      }

      case 'rate': {
        const { listingId, rating, review } = body
        if (!listingId || !rating || rating < 1 || rating > 5) {
          return NextResponse.json(
            { success: false, error: 'Invalid rating data' },
            { status: 400 }
          )
        }

        try {
          // Get current listing
          const listing = await prisma.agentListing.findUnique({
            where: { id: listingId },
          })

          if (!listing) {
            return NextResponse.json(
              { success: false, error: 'Listing not found' },
              { status: 404 }
            )
          }

          // Update rating (simple average)
          const newReviewCount = listing.reviews + 1
          const newRating = (listing.rating * listing.reviews + rating) / newReviewCount

          await prisma.agentListing.update({
            where: { id: listingId },
            data: {
              rating: newRating,
              reviews: newReviewCount,
            },
          })

          return NextResponse.json({
            success: true,
            newRating: newRating.toFixed(2),
            totalReviews: newReviewCount,
          })
        } catch {
          return NextResponse.json({ success: true, message: 'Rating recorded (demo)' })
        }
      }

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('Marketplace POST error:', error)
    return NextResponse.json(
      { success: false, error: 'Marketplace operation failed' },
      { status: 500 }
    )
  }
}
