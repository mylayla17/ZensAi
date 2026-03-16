import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { Prisma } from '@prisma/client'
import { randomBytes, createHash } from 'crypto'
import ZAI from 'z-ai-web-dev-sdk'

// ============================================
// Agent Types Configuration
// ============================================

const AGENT_TYPES = {
  agent_wallets: {
    name: 'Multi-Chain Wallet Agent',
    icon: '💳',
    description: 'Autonomous multi-chain wallet management with secure transaction handling',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'TRON', 'TON', 'SOLANA', 'BITCOIN'],
    skills: ['key_generation', 'balance_check', 'transaction_signing', 'address_validation'],
    basePrice: 0,
  },
  lending_bots: {
    name: 'Lending Bot Agent',
    icon: '📈',
    description: 'Automated lending operations with risk management and collateral optimization',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM'],
    skills: ['yield_optimization', 'risk_assessment', 'collateral_management', 'liquidation_protection'],
    basePrice: 10,
  },
  autonomous_defi_agents: {
    name: 'DeFi Agent',
    icon: '🤖',
    description: 'DeFi protocol interactions including yield farming, liquidity provision, and arbitrage',
    chains: ['ETHEREUM', 'POLYGON', 'ARBITRUM', 'SOLANA'],
    skills: ['yield_farming', 'liquidity_provision', 'arbitrage', 'dex_aggregation'],
    basePrice: 25,
  },
  tipping_bots: {
    name: 'Tipping Bot Agent',
    icon: '💸',
    description: 'Social tipping integration for Telegram, Discord, and other platforms',
    chains: ['TRON', 'ETHEREUM', 'POLYGON', 'TON'],
    skills: ['social_integration', 'multi_send', 'streaming_payments', 'qr_generation'],
    basePrice: 5,
  },
}

// ============================================
// GET Handler - List Agents / Get Agent Info
// ============================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const userId = searchParams.get('userId')
    const agentId = searchParams.get('agentId')
    const agentType = searchParams.get('type')

    // List marketplace agents
    if (action === 'marketplace') {
      const listings = await prisma.agentListing.findMany({
        where: { isPublished: true },
        include: {
          agent: {
            include: {
              user: {
                select: { id: true, name: true, walletAddress: true },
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

      return NextResponse.json({
        success: true,
        agents: listings.map(listing => ({
          id: listing.id,
          agentId: listing.agentId,
          name: listing.agent.name,
          type: listing.agent.type,
          description: listing.agent.description,
          skills: listing.agent.skills ? JSON.parse(listing.agent.skills) : [],
          chains: listing.agent.chains.split(','),
          price: listing.price,
          priceType: listing.priceType,
          rating: listing.rating,
          downloads: listing.downloads,
          reviews: listing.reviews,
          isVerified: listing.isVerified,
          developer: listing.agent.user,
        })),
      })
    }

    // List user's agents
    if (action === 'my-agents' && userId) {
      const agents = await prisma.agent.findMany({
        where: { userId },
        include: {
          listings: true,
          deployments: true,
          logs: {
            take: 10,
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return NextResponse.json({
        success: true,
        agents: agents.map(agent => ({
          id: agent.id,
          name: agent.name,
          type: agent.type,
          status: agent.status,
          description: agent.description,
          skills: agent.skills ? JSON.parse(agent.skills) : [],
          chains: agent.chains.split(','),
          tasksCompleted: agent.tasksCompleted,
          reputation: agent.reputation,
          isListed: agent.listings.length > 0,
          deployments: agent.deployments.length,
          recentLogs: agent.logs,
          createdAt: agent.createdAt,
        })),
      })
    }

    // Get agent templates
    if (action === 'templates') {
      return NextResponse.json({
        success: true,
        templates: Object.entries(AGENT_TYPES).map(([type, config]) => ({
          type,
          ...config,
        })),
      })
    }

    // Get specific agent
    if (agentId) {
      const agent = await prisma.agent.findUnique({
        where: { id: agentId },
        include: {
          user: {
            select: { id: true, name: true, walletAddress: true },
          },
          listings: true,
        },
      })

      if (!agent) {
        return NextResponse.json({
          success: false,
          error: 'Agent tidak ditemukan',
        }, { status: 404 })
      }

      return NextResponse.json({
        success: true,
        agent: {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          status: agent.status,
          description: agent.description,
          skills: agent.skills ? JSON.parse(agent.skills) : [],
          chains: agent.chains.split(','),
          tasksCompleted: agent.tasksCompleted,
          reputation: agent.reputation,
          config: agent.config ? JSON.parse(agent.config) : {},
          developer: agent.user,
          listing: agent.listings[0] || null,
        },
      })
    }

    // Default: list all available types
    return NextResponse.json({
      success: true,
      agents: Object.entries(AGENT_TYPES).map(([type, config]) => ({
        type,
        ...config,
      })),
    })
  } catch (error) {
    console.error('Agent GET error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to get agents',
    }, { status: 500 })
  }
}

// ============================================
// POST Handler - Create/Execute Agent
// ============================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Create new agent
    if (action === 'create') {
      const { userId, type, name, description, config, skills, chains } = body

      if (!userId || !type || !name) {
        return NextResponse.json({
          success: false,
          error: 'userId, type, dan name diperlukan',
        }, { status: 400 })
      }

      // Validate type
      const typeConfig = AGENT_TYPES[type as keyof typeof AGENT_TYPES]
      if (!typeConfig) {
        return NextResponse.json({
          success: false,
          error: 'Type agent tidak valid',
        }, { status: 400 })
      }

      const agent = await prisma.agent.create({
        data: {
          userId,
          name,
          description: description || typeConfig.description,
          type: type.toUpperCase().replace(/-/g, '_') as any,
          config: config ? JSON.stringify(config) : null,
          skills: JSON.stringify(skills || typeConfig.skills),
          chains: (chains || typeConfig.chains).join(','),
          status: 'IDLE',
        },
      })

      // Create initial log
      await prisma.agentLog.create({
        data: {
          agentId: agent.id,
          level: 'info',
          message: 'Agent created successfully',
          metadata: JSON.stringify({ type, chains }),
        },
      })

      return NextResponse.json({
        success: true,
        agent: {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          status: agent.status,
          createdAt: agent.createdAt,
        },
      })
    }

    // Execute agent task
    if (action === 'execute') {
      const { agentId, task, context, userId, retryCount = 0 } = body

      if (!agentId || !task || !userId) {
        return NextResponse.json({
          success: false,
          error: 'agentId, task, dan userId diperlukan',
        }, { status: 400 })
      }

      // Verify agent ownership
      const agent = await prisma.agent.findFirst({
        where: { id: agentId, userId },
      })

      if (!agent) {
        return NextResponse.json({
          success: false,
          error: 'Agent tidak ditemukan atau bukan milik Anda',
        }, { status: 404 })
      }

      // Parse agent config for auto-restart settings
      const agentConfig = agent.config ? JSON.parse(agent.config) : {}
      const { autoRestart = false, maxRetries = 3, retryDelay = 5 } = agentConfig

      // Update status to busy
      await prisma.agent.update({
        where: { id: agentId },
        data: { status: 'BUSY' },
      })

      try {
        // Execute task using AI
        const zai = await ZAI.create()
        const completion = await zai.chat.completions.create({
          messages: [
            {
              role: 'system',
              content: `Anda adalah ${agent.name}, seorang AI agent untuk ${AGENT_TYPES[agent.type.toLowerCase() as keyof typeof AGENT_TYPES]?.name || 'AgentMesh'}.
              
Kemampuan Anda: ${agent.skills || 'General AI assistance'}
Chain yang didukung: ${agent.chains}

Berikan respons dalam format JSON dengan struktur:
{
  "result": "hasil eksekusi",
  "data": { "data tambahan jika ada" },
  "recommendations": ["rekomendasi 1", "rekomendasi 2"]
}`
            },
            {
              role: 'user',
              content: `Task: ${task}\n\nContext: ${JSON.stringify(context || {})}\n\nRetry attempt: ${retryCount}/${maxRetries}`
            }
          ],
        })

        const responseText = completion.choices[0]?.message?.content || '{}'
        let result
        try {
          result = JSON.parse(responseText)
        } catch {
          result = { result: responseText }
        }

        // Update agent stats
        await prisma.agent.update({
          where: { id: agentId },
          data: {
            status: 'IDLE',
            tasksCompleted: { increment: 1 },
          },
        })

        // Create log
        await prisma.agentLog.create({
          data: {
            agentId,
            level: 'info',
            message: `Task executed successfully: ${task.slice(0, 100)}`,
            metadata: JSON.stringify({ task, result: result.result, retryCount }),
          },
        })

        return NextResponse.json({
          success: true,
          result,
        })
      } catch (execError) {
        const errorMessage = execError instanceof Error ? execError.message : String(execError)
        
        // Check if auto-restart is enabled and retry count is below max
        if (autoRestart && retryCount < maxRetries) {
          // Log retry attempt
          await prisma.agentLog.create({
            data: {
              agentId,
              level: 'warn',
              message: `Task failed, scheduling retry ${retryCount + 1}/${maxRetries}: ${task.slice(0, 100)}`,
              metadata: JSON.stringify({ error: errorMessage, retryCount, retryDelay }),
            },
          })

          // Keep status as BUSY for retry
          await prisma.agent.update({
            where: { id: agentId },
            data: { status: 'BUSY' },
          })

          // Return retry info - client can choose to retry after delay
          return NextResponse.json({
            success: false,
            error: errorMessage,
            retry: {
              shouldRetry: true,
              retryCount: retryCount + 1,
              maxRetries,
              retryDelay,
            },
          }, { status: 500 })
        }

        // No more retries or auto-restart disabled
        await prisma.agent.update({
          where: { id: agentId },
          data: { status: 'ERROR' },
        })

        await prisma.agentLog.create({
          data: {
            agentId,
            level: 'error',
            message: `Task failed after ${retryCount} retries: ${task.slice(0, 100)}`,
            metadata: JSON.stringify({ error: errorMessage, retryCount, maxRetries }),
          },
        })

        return NextResponse.json({
          success: false,
          error: errorMessage,
          retry: {
            shouldRetry: false,
            retryCount,
            maxRetries,
          },
        }, { status: 500 })
      }
    }

    // List agent on marketplace
    if (action === 'list') {
      const { agentId, userId, price, priceType } = body

      if (!agentId || !userId) {
        return NextResponse.json({
          success: false,
          error: 'agentId dan userId diperlukan',
        }, { status: 400 })
      }

      // Verify ownership
      const agent = await prisma.agent.findFirst({
        where: { id: agentId, userId },
      })

      if (!agent) {
        return NextResponse.json({
          success: false,
          error: 'Agent tidak ditemukan atau bukan milik Anda',
        }, { status: 404 })
      }

      // Check if already listed
      const existingListing = await prisma.agentListing.findFirst({
        where: { agentId },
      })

      if (existingListing) {
        return NextResponse.json({
          success: false,
          error: 'Agent sudah terdaftar di marketplace',
        }, { status: 400 })
      }

      // Create listing
      const listing = await prisma.agentListing.create({
        data: {
          agentId,
          price: price || 0,
          priceType: priceType || 'free',
          isPublished: true,
        },
      })

      return NextResponse.json({
        success: true,
        listing: {
          id: listing.id,
          agentId: listing.agentId,
          price: listing.price,
          priceType: listing.priceType,
          isPublished: listing.isPublished,
        },
      })
    }

    // Deploy agent (for buyers)
    if (action === 'deploy') {
      const { listingId, userId, config } = body

      if (!listingId || !userId) {
        return NextResponse.json({
          success: false,
          error: 'listingId dan userId diperlukan',
        }, { status: 400 })
      }

      // Get listing
      const listing = await prisma.agentListing.findUnique({
        where: { id: listingId },
        include: { agent: true },
      })

      if (!listing || !listing.isPublished) {
        return NextResponse.json({
          success: false,
          error: 'Listing tidak ditemukan',
        }, { status: 404 })
      }

      // Create deployment
      const deployment = await prisma.agentDeployment.create({
        data: {
          agentId: listing.agentId,
          userId,
          status: 'active',
          config: config ? JSON.stringify(config) : null,
        },
      })

      // Update download count
      await prisma.agentListing.update({
        where: { id: listingId },
        data: { downloads: { increment: 1 } },
      })

      return NextResponse.json({
        success: true,
        deployment: {
          id: deployment.id,
          agentId: deployment.agentId,
          status: deployment.status,
          createdAt: deployment.createdAt,
        },
      })
    }

    // Create escrow for paid agent
    if (action === 'create-escrow') {
      const { buyerId, sellerId, amount, chain, agentId } = body

      if (!buyerId || !sellerId || !amount) {
        return NextResponse.json({
          success: false,
          error: 'buyerId, sellerId, dan amount diperlukan',
        }, { status: 400 })
      }

      const escrow = await prisma.escrow.create({
        data: {
          buyerId,
          sellerId,
          amount: parseFloat(amount),
          chain: (chain || 'ETHEREUM') as any,
          tokenSymbol: 'USDT',
          agentId,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        },
      })

      return NextResponse.json({
        success: true,
        escrow: {
          id: escrow.id,
          buyerId: escrow.buyerId,
          sellerId: escrow.sellerId,
          amount: escrow.amount,
          chain: escrow.chain,
          status: escrow.status,
          expiresAt: escrow.expiresAt,
        },
      })
    }

    return NextResponse.json({
      success: false,
      error: 'Invalid action',
    })
  } catch (error) {
    console.error('Agent POST error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to process agent action',
    }, { status: 500 })
  }
}

// ============================================
// PUT Handler - Update Agent
// ============================================

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { agentId, userId, name, description, config, status } = body

    if (!agentId || !userId) {
      return NextResponse.json({
        success: false,
        error: 'agentId dan userId diperlukan',
      }, { status: 400 })
    }

    // Verify ownership
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    })

    if (!agent) {
      return NextResponse.json({
        success: false,
        error: 'Agent tidak ditemukan',
      }, { status: 404 })
    }

    const updateData: Prisma.AgentUpdateInput = {}
    if (name) updateData.name = name
    if (description) updateData.description = description
    if (config) updateData.config = JSON.stringify(config)
    if (status) updateData.status = status as any

    const updated = await prisma.agent.update({
      where: { id: agentId },
      data: updateData,
    })

    return NextResponse.json({
      success: true,
      agent: {
        id: updated.id,
        name: updated.name,
        status: updated.status,
        description: updated.description,
      },
    })
  } catch (error) {
    console.error('Agent PUT error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to update agent',
    }, { status: 500 })
  }
}

// ============================================
// DELETE Handler - Remove Agent
// ============================================

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const agentId = searchParams.get('agentId')
    const userId = searchParams.get('userId')

    if (!agentId || !userId) {
      return NextResponse.json({
        success: false,
        error: 'agentId dan userId diperlukan',
      }, { status: 400 })
    }

    // Verify ownership
    const agent = await prisma.agent.findFirst({
      where: { id: agentId, userId },
    })

    if (!agent) {
      return NextResponse.json({
        success: false,
        error: 'Agent tidak ditemukan',
      }, { status: 404 })
    }

    // Delete agent (cascade will handle related records)
    await prisma.agent.delete({
      where: { id: agentId },
    })

    return NextResponse.json({
      success: true,
      message: 'Agent berhasil dihapus',
    })
  } catch (error) {
    console.error('Agent DELETE error:', error)
    return NextResponse.json({
      success: false,
      error: 'Failed to delete agent',
    }, { status: 500 })
  }
}
